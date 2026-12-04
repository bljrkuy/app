import express from 'express';
import { requireAuth } from './auth.js';
import {
  getLevelForXp,
  getLocalDayStr,
  makeId,
  mutateDb,
  publicUserView,
  readDb,
  syncLeaderboardForUser,
} from './database.js';

const PROFILE_THEME_PRICES = {
  default: 0,
  'casual-senja': 2000,
  'casual-mint': 2200,
  'independence-day': 2500,
  halloween: 2800,
  'merry-christmas': 3000,
  'ramadan-lentera': 2600,
  'band-dongker': 2600,
  'band-panturas': 2800,
  'band-changcuters': 2500,
  'band-hindia': 3000,
  'band-dipha-barus': 2900,
  'band-sal-priadi': 2700,
  'band-nadin-amizah': 2800,
  'band-fstvlst': 2700,
  'band-lomba-sihir': 2900,
  'band-alkateri': 2400,
};

function sortDescByTime(list) {
  return [...list].sort((a, b) => {
    const ta = new Date(a?.updatedAt || a?.createdAt || 0).getTime();
    const tb = new Date(b?.updatedAt || b?.createdAt || 0).getTime();
    return tb - ta;
  });
}

export function createUserRouter() {
  const router = express.Router();

  // Bootstrap full user workspace snapshot
  router.get('/bootstrap', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const db = await readDb();

    const filterByUid = (map) => sortDescByTime(Object.values(map || {}).filter((item) => item?.uid === uid));

    const docs = filterByUid(db.documents);
    const notes = filterByUid(db.notes);
    const quizzes = filterByUid(db.quizzes);
    const schedules = [...Object.values(db.schedules || {}).filter((s) => s?.uid === uid)].sort((a, b) =>
      String(a.scheduledDate || '').localeCompare(String(b.scheduledDate || ''))
    );
    const memories = filterByUid(db.aiMemory);
    const sessions = filterByUid(db.tutorSessions);
    const notifications = filterByUid(db.notifications);
    const certificates = filterByUid(db.certificates);
    const nodes = Object.values(db.knowledgeNodes || {}).filter((n) => n?.uid === uid);

    res.json({
      profile: publicUserView(req.user),
      privateInfo: req.privateInfo,
      documents: docs,
      knowledgeNodes: nodes,
      notes,
      quizzes,
      schedules,
      memories,
      sessions,
      notifications,
      certificates,
    });
  });

  // Update Profile
  router.put('/profile', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const allowedFields = [
      'displayName', 'username', 'educationLevel', 'gradeOrSemester', 'city',
      'regency', 'province', 'bio', 'avatarUrl', 'theme', 'onboardingCompleted',
      'soundEnabled', 'hidePublicIdentity', 'diagnostic',
    ];

    const outcome = await mutateDb(async (db) => {
      const user = db.users[uid];
      if (!user) return { error: 'Pengguna tidak ditemukan.' };

      if (typeof req.body?.username === 'string') {
        const cleanU = req.body.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32);
        if (cleanU.length < 3) return { error: 'Username minimal 3 karakter.' };
        const clash = Object.values(db.users).some((u) => u.uid !== uid && String(u.username || '').toLowerCase() === cleanU);
        if (clash) return { error: 'Username sudah dipakai pengguna lain.' };
        user.username = cleanU;
      }

      for (const key of allowedFields) {
        if (key === 'username') continue;
        if (req.body && Object.prototype.hasOwnProperty.call(req.body, key)) {
          user[key] = req.body[key];
        }
      }
      user.updatedAt = new Date().toISOString();
      syncLeaderboardForUser(db, user);
      return { user: publicUserView(user) };
    });

    if (outcome.error) {
      res.status(400).json({ error: outcome.error });
      return;
    }
    res.json(outcome);
  });

  // Update Private Info
  router.put('/private-info', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const updated = await mutateDb(async (db) => {
      const prev = db.userPrivateInfo[uid] || { uid };
      db.userPrivateInfo[uid] = {
        ...prev,
        birthDayMonth: typeof req.body?.birthDayMonth === 'string' ? req.body.birthDayMonth.slice(0, 40) : prev.birthDayMonth,
        institution: typeof req.body?.institution === 'string' ? req.body.institution.slice(0, 120) : prev.institution,
        studyReminderTime: typeof req.body?.studyReminderTime === 'string' ? req.body.studyReminderTime.slice(0, 16) : prev.studyReminderTime,
        emailNotifications: typeof req.body?.emailNotifications === 'boolean' ? req.body.emailNotifications : prev.emailNotifications,
        marketingOptIn: typeof req.body?.marketingOptIn === 'boolean' ? req.body.marketingOptIn : prev.marketingOptIn,
        updatedAt: new Date().toISOString(),
      };
      return db.userPrivateInfo[uid];
    });
    res.json({ privateInfo: updated });
  });

  // Award Learning XP, Daily Streak, Study Minutes, Badges
  router.post('/xp', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const xpDelta = Math.max(0, Math.min(1000, Number(req.body?.xpDelta || 0)));
    const studyMinutesDelta = Math.max(0, Math.min(300, Number(req.body?.studyMinutesDelta || 0)));
    const documentsDelta = Math.max(0, Math.min(10, Number(req.body?.documentsDelta || 0)));
    const quizzesDelta = Math.max(0, Math.min(10, Number(req.body?.quizzesDelta || 0)));
    const badgeId = typeof req.body?.badgeId === 'string' ? req.body.badgeId.trim() : '';

    const outcome = await mutateDb(async (db) => {
      const user = db.users[uid];
      if (!user) return null;
      const now = new Date();
      const today = getLocalDayStr(now);
      const yesterday = getLocalDayStr(new Date(now.getTime() - 86_400_000));

      const prevXp = Number(user.xp || 0);
      const prevLevel = getLevelForXp(prevXp).name;
      const newXp = prevXp + xpDelta;
      const newLevelObj = getLevelForXp(newXp);

      let newStreak = Number(user.streakDays || 1);
      if (user.lastActiveDate !== today) {
        if (user.lastActiveDate === yesterday) newStreak += 1;
        else if (!user.lastActiveDate) newStreak = Math.max(1, newStreak);
        else newStreak = 1;
      }

      const badges = new Set(Array.isArray(user.badges) ? user.badges : []);
      if (badgeId) badges.add(badgeId);
      if (newStreak >= 3) badges.add('consistent_learner');
      if (newXp >= 1500) badges.add('monthly_achiever');

      user.xp = newXp;
      user.weeklyXp = Number(user.weeklyXp || 0) + xpDelta;
      user.monthlyXp = Number(user.monthlyXp || 0) + xpDelta;
      user.level = newLevelObj.name;
      user.streakDays = newStreak;
      user.longestStreak = Math.max(Number(user.longestStreak || 0), newStreak);
      user.lastActiveDate = today;
      user.totalStudyMinutes = Number(user.totalStudyMinutes || 0) + studyMinutesDelta;
      user.totalDocuments = Number(user.totalDocuments || 0) + documentsDelta;
      user.totalQuizzes = Number(user.totalQuizzes || 0) + quizzesDelta;
      user.badges = Array.from(badges);
      user.updatedAt = now.toISOString();

      syncLeaderboardForUser(db, user);
      return {
        profile: publicUserView(user),
        leveledUp: newLevelObj.name !== prevLevel ? newLevelObj.name : null,
        badgeAdded: badgeId && !new Set(req.user.badges || []).has(badgeId) ? badgeId : null,
      };
    });

    res.json(outcome);
  });

  // Daily Reward Check-in
  router.post('/daily-reward', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const today = getLocalDayStr();
    const outcome = await mutateDb(async (db) => {
      const user = db.users[uid];
      if (!user) return { error: 'User tidak ditemukan.' };
      if (user.lastDailyRewardDate === today) {
        return { alreadyClaimed: true, profile: publicUserView(user) };
      }
      user.xp = Number(user.xp || 0) + 40;
      user.weeklyXp = Number(user.weeklyXp || 0) + 40;
      user.monthlyXp = Number(user.monthlyXp || 0) + 40;
      user.level = getLevelForXp(user.xp).name;
      user.lastDailyRewardDate = today;
      user.updatedAt = new Date().toISOString();
      syncLeaderboardForUser(db, user);
      return { alreadyClaimed: false, rewardXp: 40, profile: publicUserView(user) };
    });
    res.json(outcome);
  });

  // Purchase or Equip Profile Theme
  router.post('/profile-theme', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const themeId = String(req.body?.themeId || '').trim();
    if (!Object.prototype.hasOwnProperty.call(PROFILE_THEME_PRICES, themeId)) {
      res.status(400).json({ error: 'Tema profil tidak ditemukan.' });
      return;
    }

    const isAdminUser = req.user.role === 'admin' || req.user.role === 'super_admin';
    const price = isAdminUser ? 0 : PROFILE_THEME_PRICES[themeId];

    const outcome = await mutateDb(async (db) => {
      const user = db.users[uid];
      if (!user) return { error: 'User tidak ditemukan.', status: 404 };
      const owned = new Set(Array.isArray(user.ownedProfileThemes) ? user.ownedProfileThemes : ['default']);
      if (!owned.has(themeId) && !isAdminUser) {
        if (Number(user.xp || 0) < price) {
          return { error: `XP belum cukup (butuh ${price} XP untuk membuka tema ini).`, status: 400 };
        }
        user.xp -= price;
        user.level = getLevelForXp(user.xp).name;
      }
      owned.add(themeId);
      user.ownedProfileThemes = Array.from(owned);
      user.activeProfileTheme = themeId;
      user.updatedAt = new Date().toISOString();
      syncLeaderboardForUser(db, user);
      return { profile: publicUserView(user) };
    });

    if (outcome.error) {
      res.status(outcome.status || 400).json({ error: outcome.error });
      return;
    }
    res.json(outcome);
  });

  // Documents & Knowledge Nodes
  router.post('/documents', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const docId = makeId('doc');
    const now = new Date().toISOString();
    const docRecord = {
      id: docId,
      uid,
      title: String(req.body?.title || 'Materi Belajar').slice(0, 200),
      subject: String(req.body?.subject || 'Umum').slice(0, 80),
      educationLevel: String(req.body?.educationLevel || 'Umum'),
      language: String(req.body?.language || 'Indonesia'),
      sourceType: req.body?.sourceType || 'text',
      fileName: req.body?.fileName || '',
      fileSize: Number(req.body?.fileSize || 0),
      summary: String(req.body?.summary || ''),
      deepExplanation: String(req.body?.deepExplanation || ''),
      sourceExcerpt: String(req.body?.sourceExcerpt || ''),
      learningObjectives: Array.isArray(req.body?.learningObjectives) ? req.body.learningObjectives : [],
      concepts: Array.isArray(req.body?.concepts) ? req.body.concepts : [],
      tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
      flashcards: Array.isArray(req.body?.flashcards) ? req.body.flashcards : [],
      mindMap: req.body?.mindMap || { center: req.body?.title || 'Topik', branches: [] },
      references: Array.isArray(req.body?.references) ? req.body.references : [],
      masteryScore: Number(req.body?.masteryScore ?? 45),
      createdAt: now,
      updatedAt: now,
    };

    const createdNodes = [];
    await mutateDb(async (db) => {
      db.documents[docId] = docRecord;
      for (const c of docRecord.concepts) {
        if (!c?.label) continue;
        const nid = makeId('node');
        const node = {
          id: nid,
          uid,
          label: c.label,
          subject: docRecord.subject,
          definition: c.definition || '',
          formula: c.formula || '',
          documentId: docId,
          relatedLabels: Array.isArray(c.relatedLabels) ? c.relatedLabels : [],
          mastery: 50,
          createdAt: now,
        };
        db.knowledgeNodes[nid] = node;
        createdNodes.push(node);
      }
    });

    res.status(201).json({ document: docRecord, nodes: createdNodes });
  });

  router.patch('/documents/:docId/visuals', requireAuth, async (req, res) => {
    const { docId } = req.params;
    const uid = req.user.uid;
    const visualScenes = Array.isArray(req.body?.visualScenes) ? req.body.visualScenes : [];
    const updated = await mutateDb(async (db) => {
      const doc = db.documents[docId];
      if (!doc || doc.uid !== uid) return null;
      doc.mindMap = { ...(doc.mindMap || { center: doc.title, branches: [] }), visualScenes };
      doc.updatedAt = new Date().toISOString();
      return doc;
    });
    if (!updated) {
      res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      return;
    }
    res.json({ document: updated });
  });

  router.delete('/documents/:docId', requireAuth, async (req, res) => {
    const { docId } = req.params;
    const uid = req.user.uid;
    await mutateDb(async (db) => {
      if (db.documents[docId]?.uid === uid) {
        delete db.documents[docId];
        for (const [nid, node] of Object.entries(db.knowledgeNodes)) {
          if (node?.uid === uid && node?.documentId === docId) delete db.knowledgeNodes[nid];
        }
      }
    });
    res.json({ ok: true });
  });

  // Notes & Smart Highlights
  router.post('/notes', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const title = String(req.body?.title || '').trim();
    const content = String(req.body?.content || '').trim();
    if (!title || !content) {
      res.status(400).json({ error: 'Judul dan isi catatan wajib diisi.' });
      return;
    }
    const id = makeId('note');
    const now = new Date().toISOString();
    const note = {
      id,
      uid,
      documentId: req.body?.documentId || undefined,
      title: title.slice(0, 200),
      content: content.slice(0, 20000),
      createdAt: now,
      updatedAt: now,
    };
    await mutateDb(async (db) => {
      db.notes[id] = note;
    });
    res.status(201).json({ note });
  });

  router.put('/notes/:noteId', requireAuth, async (req, res) => {
    const { noteId } = req.params;
    const uid = req.user.uid;
    const updated = await mutateDb(async (db) => {
      const note = db.notes[noteId];
      if (!note || note.uid !== uid) return null;
      if (typeof req.body?.title === 'string') note.title = req.body.title;
      if (typeof req.body?.content === 'string') note.content = req.body.content;
      note.updatedAt = new Date().toISOString();
      return note;
    });
    if (!updated) {
      res.status(404).json({ error: 'Catatan tidak ditemukan.' });
      return;
    }
    res.json({ note: updated });
  });

  router.delete('/notes/:noteId', requireAuth, async (req, res) => {
    const { noteId } = req.params;
    const uid = req.user.uid;
    await mutateDb(async (db) => {
      if (db.notes[noteId]?.uid === uid) delete db.notes[noteId];
    });
    res.json({ ok: true });
  });

  // Quizzes CRUD
  router.post('/quizzes', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const id = makeId('quiz');
    const now = new Date().toISOString();
    const quiz = {
      id,
      uid,
      title: String(req.body?.title || 'Kuis BelajarKuy'),
      subject: String(req.body?.subject || 'Umum'),
      quizType: String(req.body?.quizType || 'topic'),
      difficulty: String(req.body?.difficulty || 'Sedang'),
      documentId: req.body?.documentId || undefined,
      questions: Array.isArray(req.body?.questions) ? req.body.questions : [],
      answers: {},
      status: 'in_progress',
      createdAt: now,
    };
    await mutateDb(async (db) => {
      db.quizzes[id] = quiz;
    });
    res.status(201).json({ quiz });
  });

  router.put('/quizzes/:quizId/complete', requireAuth, async (req, res) => {
    const { quizId } = req.params;
    const uid = req.user.uid;
    const updated = await mutateDb(async (db) => {
      const q = db.quizzes[quizId];
      if (!q || q.uid !== uid) return null;
      q.answers = req.body?.answers || q.answers || {};
      q.score = Number(req.body?.score ?? 0);
      q.correctCount = Number(req.body?.correctCount ?? 0);
      q.totalQuestions = q.questions?.length || Number(req.body?.totalQuestions ?? 0);
      q.diagnosticFeedback = String(req.body?.diagnosticFeedback || '');
      q.weakConcepts = Array.isArray(req.body?.weakConcepts) ? req.body.weakConcepts : [];
      q.questionEvaluations = req.body?.questionEvaluations || {};
      q.status = 'completed';
      q.completedAt = new Date().toISOString();
      return q;
    });
    if (!updated) {
      res.status(404).json({ error: 'Kuis tidak ditemukan.' });
      return;
    }
    res.json({ quiz: updated });
  });

  // Schedules CRUD
  router.post('/schedules', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const id = makeId('sch');
    const now = new Date().toISOString();
    const schedule = {
      id,
      uid,
      title: String(req.body?.title || 'Sesi Belajar'),
      subject: String(req.body?.subject || 'Umum'),
      documentId: req.body?.documentId || undefined,
      scheduledDate: String(req.body?.scheduledDate || getLocalDayStr()),
      scheduledTime: String(req.body?.scheduledTime || '19:00'),
      durationMinutes: Number(req.body?.durationMinutes || 30),
      kind: req.body?.kind || 'spaced_repetition',
      repetitionIntervalDays: Number(req.body?.repetitionIntervalDays || 1),
      confidence: Number(req.body?.confidence || 3),
      completed: false,
      createdAt: now,
      updatedAt: now,
    };
    await mutateDb(async (db) => {
      db.schedules[id] = schedule;
    });
    res.status(201).json({ schedule });
  });

  router.patch('/schedules/:id/toggle', requireAuth, async (req, res) => {
    const { id } = req.params;
    const uid = req.user.uid;
    const updated = await mutateDb(async (db) => {
      const s = db.schedules[id];
      if (!s || s.uid !== uid) return null;
      s.completed = typeof req.body?.completed === 'boolean' ? req.body.completed : !s.completed;
      s.updatedAt = new Date().toISOString();
      return s;
    });
    if (!updated) {
      res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
      return;
    }
    res.json({ schedule: updated });
  });

  router.delete('/schedules/:id', requireAuth, async (req, res) => {
    const { id } = req.params;
    const uid = req.user.uid;
    await mutateDb(async (db) => {
      if (db.schedules[id]?.uid === uid) delete db.schedules[id];
    });
    res.json({ ok: true });
  });

  // AI Memories CRUD
  router.post('/memories', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const id = makeId('mem');
    const mem = {
      id,
      uid,
      subject: String(req.body?.subject || 'Umum'),
      topic: String(req.body?.topic || 'Konsep Belajar'),
      understoodConcepts: String(req.body?.understoodConcepts || ''),
      needsPractice: String(req.body?.needsPractice || ''),
      recommendedAction: String(req.body?.recommendedAction || ''),
      updatedAt: new Date().toISOString(),
    };
    await mutateDb(async (db) => {
      db.aiMemory[id] = mem;
    });
    res.status(201).json({ memory: mem });
  });

  router.delete('/memories/:id', requireAuth, async (req, res) => {
    const { id } = req.params;
    const uid = req.user.uid;
    await mutateDb(async (db) => {
      if (db.aiMemory[id]?.uid === uid) delete db.aiMemory[id];
    });
    res.json({ ok: true });
  });

  // Tutor Sessions & Messages
  router.get('/tutor-sessions/:sessionId/messages', requireAuth, async (req, res) => {
    const { sessionId } = req.params;
    const uid = req.user.uid;
    const db = await readDb();
    const session = db.tutorSessions[sessionId];
    if (!session || session.uid !== uid) {
      res.status(404).json({ error: 'Sesi tutor tidak ditemukan.' });
      return;
    }
    const messages = Object.values(db.tutorMessages || {})
      .filter((m) => m?.sessionId === sessionId && m?.uid === uid)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    res.json({ messages });
  });

  router.post('/tutor-sessions', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const id = makeId('tsess');
    const now = new Date().toISOString();
    const session = {
      id,
      uid,
      persona: req.body?.persona || 'bu_elina',
      mode: req.body?.mode || 'step_by_step',
      roomFeature: req.body?.roomFeature || 'tutor',
      title: String(req.body?.title || 'Sesi Belajar Baru').slice(0, 120),
      documentId: req.body?.documentId || undefined,
      createdAt: now,
      updatedAt: now,
    };
    await mutateDb(async (db) => {
      db.tutorSessions[id] = session;
    });
    res.status(201).json({ session });
  });

  router.post('/tutor-sessions/:sessionId/messages', requireAuth, async (req, res) => {
    const { sessionId } = req.params;
    const uid = req.user.uid;
    const msgId = makeId('tmsg');
    const now = new Date().toISOString();
    const msg = {
      id: msgId,
      sessionId,
      uid,
      sender: req.body?.sender === 'ai' ? 'ai' : 'user',
      persona: req.body?.persona || undefined,
      content: String(req.body?.content || ''),
      visualScene: req.body?.visualScene || undefined,
      createdAt: now,
    };
    await mutateDb(async (db) => {
      const sess = db.tutorSessions[sessionId];
      if (!sess || sess.uid !== uid) return;
      sess.updatedAt = now;
      if (req.body?.sessionTitle) sess.title = String(req.body.sessionTitle).slice(0, 120);
      db.tutorMessages[msgId] = msg;
    });
    res.status(201).json({ message: msg });
  });

  // Notifications
  router.post('/notifications/:id/read', requireAuth, async (req, res) => {
    const { id } = req.params;
    const uid = req.user.uid;
    await mutateDb(async (db) => {
      const n = db.notifications[id];
      if (n && n.uid === uid) n.read = true;
    });
    res.json({ ok: true });
  });

  // Full Personal Data Export
  router.get('/export', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const db = await readDb();
    const own = (m) => Object.values(m || {}).filter((x) => x?.uid === uid);
    res.json({
      exportedAt: new Date().toISOString(),
      profile: publicUserView(req.user),
      privateInfo: req.privateInfo,
      documents: own(db.documents),
      notes: own(db.notes),
      quizzes: own(db.quizzes),
      schedules: own(db.schedules),
      memories: own(db.aiMemory),
      certificates: own(db.certificates),
    });
  });

  return router;
}
