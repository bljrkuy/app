import express from 'express';
import { requireAuth } from './auth.js';
import { makeId, mutateDb, readDb } from './database.js';
import { generateCommunityAssistantReply } from './gemini.js';
import { checkRateLimit, moderateText } from './safety.js';

export function createCommunityRouter() {
  const router = express.Router();

  // Public Reviews (used by index.html & Review page)
  router.get('/reviews', async (_req, res) => {
    const db = await readDb();
    const list = Object.values(db.reviews || {})
      .filter((r) => r?.isPublic !== false)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ reviews: list });
  });

  router.post('/reviews', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const content = String(req.body?.content || '').trim();
    const rating = Math.max(1, Math.min(5, Math.round(Number(req.body?.rating || 5))));
    const category = ['pengalaman', 'saran', 'kritik', 'bug'].includes(req.body?.category)
      ? req.body.category
      : 'pengalaman';

    const mod = moderateText(content);
    if (!mod.allowed) {
      res.status(400).json({ error: mod.reason });
      return;
    }

    const id = makeId('rev');
    const review = {
      id,
      uid,
      authorName: req.user.displayName || req.user.username,
      authorLevel: req.user.level || 'Pelajar',
      rating,
      category,
      content: mod.sanitizedText,
      isPublic: true,
      createdAt: new Date().toISOString(),
    };
    await mutateDb(async (db) => {
      db.reviews[id] = review;
    });
    res.status(201).json({ review });
  });

  router.delete('/reviews/:reviewId', requireAuth, async (req, res) => {
    const { reviewId } = req.params;
    const uid = req.user.uid;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    const outcome = await mutateDb(async (db) => {
      const rev = db.reviews[reviewId];
      if (!rev) return { error: 'Ulasan tidak ditemukan.', status: 404 };
      if (rev.uid !== uid && !isAdmin) return { error: 'Tidak diizinkan menghapus ulasan ini.', status: 403 };
      delete db.reviews[reviewId];
      return { ok: true };
    });
    if (outcome.error) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true });
  });

  // Secret Letters to Admin
  router.post('/admin-letters', requireAuth, async (req, res) => {
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();
    if (subject.length < 2 || message.length < 5) {
      res.status(400).json({ error: 'Subjek dan isi surat ke admin wajib diisi.' });
      return;
    }
    const id = makeId('ltr');
    const letter = {
      id,
      uid: req.user.uid,
      senderName: req.user.displayName,
      senderUsername: req.user.username,
      subject: subject.slice(0, 140),
      message: message.slice(0, 4000),
      status: 'unread',
      createdAt: new Date().toISOString(),
    };
    await mutateDb(async (db) => {
      db.adminLetters[id] = letter;
    });
    res.status(201).json({ letter });
  });

  // Published Announcements, FAQs & Update Polls
  router.get('/announcements', async (_req, res) => {
    const db = await readDb();
    const list = Object.values(db.announcements || {})
      .filter((a) => a?.isPublished !== false)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const votes = db.announcementPollVotes || {};
    res.json({ announcements: list, votes });
  });

  router.post('/announcements/:announcementId/vote', requireAuth, async (req, res) => {
    const { announcementId } = req.params;
    const optionIndex = Number(req.body?.optionIndex);
    const uid = req.user.uid;

    const outcome = await mutateDb(async (db) => {
      const ann = db.announcements[announcementId];
      if (!ann || !Array.isArray(ann.pollOptions) || optionIndex < 0 || optionIndex >= ann.pollOptions.length) {
        return { error: 'Opsi voting tidak valid.', status: 400 };
      }
      if (!db.announcementPollVotes[announcementId]) {
        db.announcementPollVotes[announcementId] = {};
      }
      db.announcementPollVotes[announcementId][uid] = {
        uid,
        optionIndex,
        updatedAt: new Date().toISOString(),
      };
      return { votes: db.announcementPollVotes[announcementId] };
    });

    if (outcome.error) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome);
  });

  // Community Rooms
  router.get('/rooms', requireAuth, async (_req, res) => {
    const db = await readDb();
    const rooms = Object.values(db.communityRooms || {}).sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''))
    );
    res.json({ rooms });
  });

  // Messages inside Room
  router.get('/rooms/:roomId/messages', requireAuth, async (req, res) => {
    const { roomId } = req.params;
    const db = await readDb();
    const messages = Object.values(db.communityMessages || {})
      .filter((m) => m?.roomId === roomId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .slice(-100);
    const polls = Object.values(db.communityPolls || {})
      .filter((p) => p?.roomId === roomId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const pollVotes = {};
    for (const p of polls) {
      pollVotes[p.id] = db.pollVotes?.[p.id] || {};
    }
    res.json({ messages, polls, pollVotes });
  });

  router.post('/rooms/:roomId/messages', requireAuth, async (req, res) => {
    const { roomId } = req.params;
    const rawContent = String(req.body?.content || '').trim();
    const isAi = req.body?.isAiAssistant === true;

    if (!isAi) {
      const mod = moderateText(rawContent);
      if (!mod.allowed) {
        res.status(400).json({ error: mod.reason });
        return;
      }
    }

    const id = makeId('cmsg');
    const message = {
      id,
      uid: isAi ? 'ai_assistant' : req.user.uid,
      roomId,
      authorName: isAi ? 'AI Community Assistant' : req.user.displayName || req.user.username,
      authorLevel: isAi ? 'Mentor' : req.user.level || 'Beginner',
      authorAvatarUrl: isAi ? '' : req.user.avatarUrl || '',
      authorProfileTheme: isAi ? 'default' : req.user.activeProfileTheme || 'default',
      content: rawContent.slice(0, 12000),
      replyToId: req.body?.replyToId || undefined,
      isAiAssistant: isAi,
      isDeleted: false,
      likesCount: 0,
      likedBy: [],
      createdAt: new Date().toISOString(),
    };

    await mutateDb(async (db) => {
      db.communityMessages[id] = message;
    });
    res.status(201).json({ message });
  });

  router.post('/messages/:messageId/like', requireAuth, async (req, res) => {
    const { messageId } = req.params;
    const uid = req.user.uid;
    const updated = await mutateDb(async (db) => {
      const msg = db.communityMessages[messageId];
      if (!msg) return null;
      const liked = new Set(Array.isArray(msg.likedBy) ? msg.likedBy : []);
      if (liked.has(uid)) liked.delete(uid);
      else liked.add(uid);
      msg.likedBy = Array.from(liked);
      msg.likesCount = msg.likedBy.length;
      return msg;
    });
    if (!updated) {
      res.status(404).json({ error: 'Pesan tidak ditemukan.' });
      return;
    }
    res.json({ message: updated });
  });

  router.post('/messages/:messageId/report', requireAuth, async (req, res) => {
    const { messageId } = req.params;
    const reason = String(req.body?.reason || 'Melanggar aturan diskusi').trim();
    const id = makeId('rep');
    await mutateDb(async (db) => {
      const msg = db.communityMessages[messageId];
      db.messageReports[id] = {
        id,
        messageId,
        roomId: msg?.roomId || req.body?.roomId || '',
        reporterUid: req.user.uid,
        reporterName: req.user.displayName,
        contentSnapshot: msg?.content || '',
        reason,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
    });
    res.status(201).json({ ok: true });
  });

  // Community Room Polls
  router.post('/rooms/:roomId/polls', requireAuth, async (req, res) => {
    const { roomId } = req.params;
    const question = String(req.body?.question || '').trim();
    const description = String(req.body?.description || '').trim();
    const options = Array.isArray(req.body?.options)
      ? req.body.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 6)
      : [];

    if (!question || options.length < 2) {
      res.status(400).json({ error: 'Pertanyaan voting dan minimal 2 opsi wajib diisi.' });
      return;
    }

    const id = makeId('poll');
    const poll = {
      id,
      roomId,
      createdByUid: req.user.uid,
      question,
      description,
      options,
      isOpen: true,
      createdAt: new Date().toISOString(),
    };
    await mutateDb(async (db) => {
      db.communityPolls[id] = poll;
      db.pollVotes[id] = {};
    });
    res.status(201).json({ poll });
  });

  router.post('/polls/:pollId/vote', requireAuth, async (req, res) => {
    const { pollId } = req.params;
    const optionIndex = Number(req.body?.optionIndex);
    const uid = req.user.uid;
    const outcome = await mutateDb(async (db) => {
      const poll = db.communityPolls[pollId];
      if (!poll) return { error: 'Voting tidak ditemukan.', status: 404 };
      if (!poll.isOpen) return { error: 'Voting ini sudah ditutup.', status: 400 };
      if (optionIndex < 0 || optionIndex >= poll.options.length) {
        return { error: 'Pilihan voting tidak valid.', status: 400 };
      }
      if (!db.pollVotes[pollId]) db.pollVotes[pollId] = {};
      db.pollVotes[pollId][uid] = { uid, optionIndex, updatedAt: new Date().toISOString() };
      return { votes: db.pollVotes[pollId] };
    });
    if (outcome.error) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome);
  });

  router.patch('/polls/:pollId/toggle', requireAuth, async (req, res) => {
    const { pollId } = req.params;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    const outcome = await mutateDb(async (db) => {
      const poll = db.communityPolls[pollId];
      if (!poll) return { error: 'Voting tidak ditemukan.', status: 404 };
      if (poll.createdByUid !== req.user.uid && !isAdmin) {
        return { error: 'Hanya pembuat atau Admin yang dapat menutup voting.', status: 403 };
      }
      poll.isOpen = !poll.isOpen;
      return { poll };
    });
    if (outcome.error) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome);
  });

  router.delete('/polls/:pollId', requireAuth, async (req, res) => {
    const { pollId } = req.params;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    await mutateDb(async (db) => {
      const poll = db.communityPolls[pollId];
      if (poll && (poll.createdByUid === req.user.uid || isAdmin)) {
        delete db.communityPolls[pollId];
        delete db.pollVotes[pollId];
      }
    });
    res.json({ ok: true });
  });

  router.post('/moderate', requireAuth, (req, res) => {
    const result = moderateText(req.body?.text || '');
    if (!result.allowed) {
      res.status(400).json({ allowed: false, reason: result.reason });
      return;
    }
    res.json({ allowed: true, sanitizedText: result.sanitizedText });
  });

  router.post('/assistant', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    if (!checkRateLimit(`comm_ai:${uid}`, 10, 60_000)) {
      res.status(429).json({ error: 'Batas penggunaan AI Komunitas tercapai.' });
      return;
    }
    const mod = moderateText(req.body?.question || '');
    if (!mod.allowed) {
      res.status(400).json({ error: mod.reason });
      return;
    }
    const result = await generateCommunityAssistantReply({
      roomSubject: req.body?.roomSubject || 'Umum',
      question: mod.sanitizedText,
    });
    res.json(result);
  });

  // Leaderboards
  router.get('/leaderboard', requireAuth, async (req, res) => {
    const db = await readDb();
    const publicList = Object.values(db.leaderboardEntries || {}).sort((a, b) => Number(b.xp || 0) - Number(a.xp || 0));
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    const adminList = isAdmin
      ? Object.values(db.adminLeaderboardEntries || {}).sort((a, b) => Number(b.xp || 0) - Number(a.xp || 0))
      : [];
    res.json({ publicEntries: publicList, adminEntries: adminList });
  });

  return router;
}
