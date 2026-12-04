import crypto from 'crypto';
import express from 'express';
import { getEnvConfig } from './config.js';
import { requireAdmin } from './auth.js';
import { getLevelForXp, makeId, mutateDb, publicUserView, readDb, syncLeaderboardForUser } from './database.js';
import { getAiTelemetryStats } from './gemini.js';
import { checkRateLimit } from './safety.js';

export function createAdminRouter() {
  const router = express.Router();

  // Telemetry & Overview
  router.get('/ai-telemetry', requireAdmin, (_req, res) => {
    res.json(getAiTelemetryStats());
  });

  router.get('/dashboard', requireAdmin, async (_req, res) => {
    const db = await readDb();
    const users = Object.values(db.users || {}).map((u) => {
      const priv = db.userPrivateInfo[u.uid];
      return { ...publicUserView(u), email: priv?.email || '' };
    });
    const docsCount = Object.keys(db.documents || {}).length;
    const quizzesCount = Object.keys(db.quizzes || {}).length;
    const certificates = Object.values(db.certificates || {}).sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
    const rooms = Object.values(db.communityRooms || {});
    const announcements = Object.values(db.announcements || {}).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const reports = Object.values(db.messageReports || {}).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const reviews = Object.values(db.reviews || {}).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const adminLetters = Object.values(db.adminLetters || {}).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const auditLogs = Object.values(db.auditLogs || {}).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 50);

    res.json({
      users,
      stats: {
        usersCount: users.length,
        docsCount,
        quizzesCount,
        certificatesCount: certificates.length,
        roomsCount: rooms.length,
        pendingReportsCount: reports.filter((r) => r.status === 'pending').length,
        unreadLettersCount: adminLetters.filter((l) => l.status === 'unread').length,
      },
      certificates,
      rooms,
      announcements,
      announcementVotes: db.announcementPollVotes || {},
      reports,
      reviews,
      adminLetters,
      auditLogs,
    });
  });

  // Update User Role or XP/Streak or Send Direct Notification
  router.patch('/users/:targetUid', requireAdmin, async (req, res) => {
    const { targetUid } = req.params;
    const outcome = await mutateDb(async (db) => {
      const user = db.users[targetUid];
      if (!user) return { error: 'User tidak ditemukan.', status: 404 };
      const priv = db.userPrivateInfo[targetUid];
      const { rootAdminEmail } = getEnvConfig();
      const isRoot = priv?.email?.toLowerCase() === rootAdminEmail;

      if (typeof req.body?.role === 'string' && !isRoot) {
        const nextRole = ['user', 'moderator', 'admin', 'super_admin'].includes(req.body.role) ? req.body.role : 'user';
        user.role = nextRole;
        if (nextRole === 'admin' || nextRole === 'super_admin') {
          db.admins[targetUid] = { uid: targetUid, role: nextRole, email: priv?.email || '', grantedAt: new Date().toISOString() };
        } else {
          delete db.admins[targetUid];
        }
      }
      if (Number.isFinite(Number(req.body?.xp))) {
        user.xp = Math.max(0, Math.round(Number(req.body.xp)));
        user.level = getLevelForXp(user.xp).name;
      }
      if (Number.isFinite(Number(req.body?.streakDays))) {
        user.streakDays = Math.max(0, Math.round(Number(req.body.streakDays)));
      }
      user.updatedAt = new Date().toISOString();
      syncLeaderboardForUser(db, user);

      const logId = makeId('aud');
      db.auditLogs[logId] = {
        id: logId,
        actorUid: req.user.uid,
        action: `Update akun ${user.username}`,
        createdAt: new Date().toISOString(),
      };
      return { user: { ...publicUserView(user), email: priv?.email || '' } };
    });

    if (outcome.error) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome);
  });

  // Admin Gift XP / Badge (Single or All)
  router.post('/gift', requireAdmin, async (req, res) => {
    const mode = req.body?.mode === 'all' ? 'all' : 'single';
    const targetUid = String(req.body?.targetUid || '');
    const xpAmount = Math.max(0, Math.min(50000, Number(req.body?.xpAmount || 100)));
    const title = String(req.body?.title || 'Hadiah Apresiasi dari Admin BelajarKuy').trim();
    const message = String(req.body?.message || `Selamat! Kamu menerima hadiah +${xpAmount} XP.`).trim();
    const badgeId = typeof req.body?.badgeId === 'string' ? req.body.badgeId.trim() : '';

    const count = await mutateDb(async (db) => {
      const targets = mode === 'all'
        ? Object.values(db.users)
        : db.users[targetUid] ? [db.users[targetUid]] : [];

      for (const u of targets) {
        u.xp = Number(u.xp || 0) + xpAmount;
        u.weeklyXp = Number(u.weeklyXp || 0) + xpAmount;
        u.monthlyXp = Number(u.monthlyXp || 0) + xpAmount;
        u.level = getLevelForXp(u.xp).name;
        if (badgeId) {
          const b = new Set(u.badges || []);
          b.add(badgeId);
          u.badges = Array.from(b);
        }
        u.updatedAt = new Date().toISOString();
        syncLeaderboardForUser(db, u);

        const nid = makeId('ntf');
        db.notifications[nid] = {
          id: nid,
          uid: u.uid,
          title,
          body: message,
          category: 'reward',
          read: false,
          createdAt: new Date().toISOString(),
        };
      }

      const logId = makeId('aud');
      db.auditLogs[logId] = {
        id: logId,
        actorUid: req.user.uid,
        action: `Kirim hadiah (+${xpAmount} XP) ke ${targets.length} pengguna`,
        createdAt: new Date().toISOString(),
      };
      return targets.length;
    });

    res.json({ ok: true, deliveredCount: count });
  });

  // Admin Direct Notification
  router.post('/notify', requireAdmin, async (req, res) => {
    const targetUid = String(req.body?.targetUid || '').trim();
    const title = String(req.body?.title || 'Pemberitahuan Admin').trim();
    const body = String(req.body?.body || '').trim();
    if (!targetUid || !body) {
      res.status(400).json({ error: 'Target user dan isi pesan wajib diisi.' });
      return;
    }
    await mutateDb(async (db) => {
      const nid = makeId('ntf');
      db.notifications[nid] = {
        id: nid,
        uid: targetUid,
        title,
        body,
        category: 'system',
        read: false,
        createdAt: new Date().toISOString(),
      };
    });
    res.json({ ok: true });
  });

  // Issue & Revoke Certificates
  router.post('/certificates', requireAdmin, async (req, res) => {
    const targetUid = String(req.body?.uid || '').trim();
    const db = await readDb();
    const targetUser = db.users[targetUid];
    if (!targetUser) {
      res.status(404).json({ error: 'Pengguna target tidak ditemukan.' });
      return;
    }
    const certId = `BKUY-CERT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const cert = {
      certId,
      uid: targetUid,
      recipientName: String(req.body?.recipientName || targetUser.displayName),
      studentId: targetUser.studentId,
      periodLabel: String(req.body?.periodLabel || 'Penghargaan Khusus'),
      achievementTitle: String(req.body?.achievementTitle || 'Penghargaan Pelajar Berprestasi BelajarKuy'),
      totalActivities: Number(req.body?.totalActivities || 10),
      issuedAt: new Date().toISOString(),
    };
    await mutateDb(async (mutDb) => {
      mutDb.certificates[certId] = cert;
      const nid = makeId('ntf');
      mutDb.notifications[nid] = {
        id: nid,
        uid: targetUid,
        title: 'Sertifikat Resmi Diterbitkan Admin',
        body: `Selamat! Sertifikat ${cert.certId} telah diterbitkan untuk akunmu.`,
        category: 'certificate',
        read: false,
        createdAt: new Date().toISOString(),
      };
    });
    res.status(201).json({ certificate: cert });
  });

  router.delete('/certificates/:certId', requireAdmin, async (req, res) => {
    const { certId } = req.params;
    await mutateDb(async (db) => {
      delete db.certificates[certId];
    });
    res.json({ ok: true });
  });

  // Community Rooms CRUD
  router.post('/rooms', requireAdmin, async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const subject = String(req.body?.subject || name).trim();
    const description = String(req.body?.description || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Nama grup komunitas wajib diisi.' });
      return;
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || makeId('room');
    const room = {
      id: slug,
      slug,
      name,
      subject,
      description,
      isPublic: true,
      createdAt: new Date().toISOString(),
    };
    await mutateDb(async (db) => {
      db.communityRooms[room.id] = room;
    });
    res.status(201).json({ room });
  });

  router.delete('/rooms/:roomId', requireAdmin, async (req, res) => {
    const { roomId } = req.params;
    await mutateDb(async (db) => {
      delete db.communityRooms[roomId];
    });
    res.json({ ok: true });
  });

  // Announcements, FAQ & Update Polls CRUD
  router.post('/announcements', requireAdmin, async (req, res) => {
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    const kind = ['announcement', 'faq', 'update_poll'].includes(req.body?.kind) ? req.body.kind : 'announcement';
    const pollQuestion = String(req.body?.pollQuestion || title).trim();
    const pollOptions = Array.isArray(req.body?.pollOptions)
      ? req.body.pollOptions.map((o) => String(o).trim()).filter(Boolean)
      : [];

    if (!title || !body) {
      res.status(400).json({ error: 'Judul dan isi konten wajib diisi.' });
      return;
    }
    if (kind === 'update_poll' && pollOptions.length < 2) {
      res.status(400).json({ error: 'Voting fitur wajib memiliki minimal 2 opsi pilihan.' });
      return;
    }

    const id = makeId(kind === 'faq' ? 'faq' : kind === 'update_poll' ? 'poll' : 'ann');
    const item = {
      id,
      title,
      body,
      kind,
      ...(kind === 'update_poll' ? { pollQuestion, pollOptions } : {}),
      isPublished: true,
      createdAt: new Date().toISOString(),
    };
    await mutateDb(async (db) => {
      db.announcements[id] = item;
    });
    res.status(201).json({ announcement: item });
  });

  router.delete('/announcements/:id', requireAdmin, async (req, res) => {
    const { id } = req.params;
    await mutateDb(async (db) => {
      delete db.announcements[id];
      delete db.announcementPollVotes[id];
    });
    res.json({ ok: true });
  });

  // Moderation Reports
  router.post('/reports/:reportId/resolve', requireAdmin, async (req, res) => {
    const { reportId } = req.params;
    const deleteMessage = req.body?.deleteMessage === true;
    await mutateDb(async (db) => {
      const rep = db.messageReports[reportId];
      if (!rep) return;
      rep.status = 'resolved';
      if (deleteMessage && rep.messageId && db.communityMessages[rep.messageId]) {
        db.communityMessages[rep.messageId].isDeleted = true;
        db.communityMessages[rep.messageId].content = '[Pesan dihapus oleh Moderator]';
      }
    });
    res.json({ ok: true });
  });

  // Review Admin Response
  router.post('/reviews/:reviewId/respond', requireAdmin, async (req, res) => {
    const { reviewId } = req.params;
    const adminResponse = String(req.body?.adminResponse || '').trim();
    const updated = await mutateDb(async (db) => {
      const rev = db.reviews[reviewId];
      if (!rev) return null;
      rev.adminResponse = adminResponse;
      return rev;
    });
    if (!updated) {
      res.status(404).json({ error: 'Ulasan tidak ditemukan.' });
      return;
    }
    res.json({ review: updated });
  });

  // Admin Secret Letters
  router.patch('/letters/:letterId/status', requireAdmin, async (req, res) => {
    const { letterId } = req.params;
    await mutateDb(async (db) => {
      if (db.adminLetters[letterId]) {
        db.adminLetters[letterId].status = req.body?.status === 'unread' ? 'unread' : 'read';
      }
    });
    res.json({ ok: true });
  });

  router.delete('/letters/:letterId', requireAdmin, async (req, res) => {
    const { letterId } = req.params;
    await mutateDb(async (db) => {
      delete db.adminLetters[letterId];
    });
    res.json({ ok: true });
  });

  // Resend Mail Dispatch & Logs
  router.get('/email-logs', requireAdmin, async (_req, res) => {
    const db = await readDb();
    res.json({
      providerConfigured: Boolean(getEnvConfig().resendApiKey),
      logs: db.emailLogs || [],
    });
  });

  router.post('/send-mail', requireAdmin, async (req, res) => {
    const uid = req.user.uid;
    if (!checkRateLimit(`admin_mail:${uid}`, 10, 60_000)) {
      res.status(429).json({ error: 'Batas pengiriman email admin tercapai.' });
      return;
    }

    const subject = String(req.body?.subject || '').trim();
    const body = String(req.body?.body || '').trim();
    const segment = String(req.body?.segment || 'Semua Pengguna');
    const recipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
    if (!subject || !body) {
      res.status(400).json({ error: 'Subjek dan isi email wajib diisi.' });
      return;
    }

    const { resendApiKey } = getEnvConfig();
    let status = 'Antrean internal tercatat (tambahkan RESEND_API_KEY di .env untuk pengiriman email langsung)';
    if (resendApiKey && recipients.length > 0) {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'BelajarKuy <onboarding@resend.dev>',
            to: recipients.slice(0, 50),
            subject,
            html: `<div style="font-family:sans-serif;line-height:1.6;">${body.replace(/\n/g, '<br/>')}<hr/><p style="font-size:12px;color:#64748b;">BelajarKuy — No One Is Left Behind.</p></div>`,
          }),
        });
        status = resp.ok ? 'Terkirim via Resend' : `Gagal via Resend (${resp.status})`;
      } catch (err) {
        status = `Error pengiriman: ${err instanceof Error ? err.message : 'Unknown'}`;
      }
    }

    const entry = {
      id: `mail_${Date.now()}`,
      subject,
      segment,
      recipientCount: recipients.length,
      status,
      providerConfigured: Boolean(resendApiKey),
      sentAt: new Date().toISOString(),
    };
    await mutateDb(async (db) => {
      if (!Array.isArray(db.emailLogs)) db.emailLogs = [];
      db.emailLogs.unshift(entry);
      if (db.emailLogs.length > 50) db.emailLogs.length = 50;
    });
    res.json(entry);
  });

  return router;
}
