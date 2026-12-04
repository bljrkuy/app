import crypto from 'crypto';
import express from 'express';
import { APP_CONFIG } from '../config/app-config.js';
import { getEnvConfig } from './config.js';
import {
  getLevelForXp,
  makeId,
  mutateDb,
  publicUserView,
  readDb,
  syncLeaderboardForUser,
} from './database.js';
import { checkRateLimit } from './safety.js';

export function hashPassword(password, existingSalt = null) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password, storedHash, salt) {
  if (!storedHash || !salt) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

export function signSessionToken(payload, ttlMs = APP_CONFIG.sessionShortTtlMs) {
  const { sessionSecret } = getEnvConfig();
  const data = {
    uid: payload.uid,
    role: payload.role || 'user',
    exp: Date.now() + ttlMs,
    nonce: crypto.randomBytes(6).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const { sessionSecret } = getEnvConfig();
  const expectedSig = crypto.createHmac('sha256', sessionSecret).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed?.uid || !parsed?.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function extractTokenFromRequest(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t && t !== 'null' && t !== 'undefined') return t;
  }
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${APP_CONFIG.sessionCookieName}=`));
  if (match) {
    return decodeURIComponent(match.slice(APP_CONFIG.sessionCookieName.length + 1));
  }
  return '';
}

export function setSessionCookie(res, token, rememberMe = false) {
  const maxAgeSec = Math.floor(
    (rememberMe ? APP_CONFIG.sessionTtlMs : APP_CONFIG.sessionShortTtlMs) / 1000
  );
  const parts = [
    `${APP_CONFIG.sessionCookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (rememberMe) {
    parts.push(`Max-Age=${maxAgeSec}`);
  }
  if (getEnvConfig().nodeEnv === 'production') {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${APP_CONFIG.sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

export async function resolveUserFromToken(token) {
  const verified = verifySessionToken(token);
  if (!verified) return null;
  const db = await readDb();
  const user = db.users[verified.uid];
  if (!user) return null;
  const { rootAdminEmail } = getEnvConfig();
  const priv = db.userPrivateInfo[verified.uid];
  const isRoot = priv?.email?.toLowerCase() === rootAdminEmail;
  const effectiveRole = isRoot
    ? 'super_admin'
    : db.admins?.[verified.uid]?.role || user.role || 'user';
  return { user: { ...user, role: effectiveRole }, privateInfo: priv || null };
}

export async function requireAuth(req, res, next) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  const resolved = await resolveUserFromToken(token);
  if (!resolved) {
    res.status(401).json({ error: 'Sesi berakhir atau tidak valid. Silakan masuk ulang.' });
    return;
  }
  req.user = resolved.user;
  req.privateInfo = resolved.privateInfo;
  req.sessionToken = token;
  next();
}

export async function requireAdmin(req, res, next) {
  await requireAuth(req, res, () => {
    const role = req.user?.role;
    const isRoot = req.privateInfo?.email?.toLowerCase() === getEnvConfig().rootAdminEmail;
    if (role !== 'admin' && role !== 'super_admin' && !isRoot) {
      res.status(403).json({ error: 'Akses ditolak. Diperlukan hak Admin BelajarKuy.' });
      return;
    }
    next();
  });
}

export function buildUniqueUsername(db, requestedUsername, fallbackName) {
  const raw = (requestedUsername || fallbackName || 'pelajar')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 24);
  const base = raw.length >= 3 ? raw : `pelajar${Math.floor(100 + Math.random() * 899)}`;
  let candidate = base;
  let counter = 1;
  const taken = new Set(
    Object.values(db.users).map((u) => String(u.username || '').toLowerCase())
  );
  while (taken.has(candidate)) {
    candidate = `${base.slice(0, 20)}${counter}`;
    counter++;
  }
  return candidate;
}

export function generateStudentId() {
  const yr = new Date().getFullYear();
  const rnd = crypto.randomInt(1000, 9999);
  return `BKUY-${yr}-${rnd}`;
}

export async function provisionUserRecord(db, params) {
  const now = new Date().toISOString();
  const { rootAdminEmail } = getEnvConfig();
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const isRoot = Boolean(cleanEmail && cleanEmail === rootAdminEmail);
  const uid = params.uid || makeId('usr');
  const username = buildUniqueUsername(db, params.username, params.displayName || cleanEmail.split('@')[0]);
  const role = isRoot ? 'super_admin' : params.role || 'user';
  const xp = 0;

  const user = {
    uid,
    displayName: String(params.displayName || username).trim().slice(0, 80),
    username,
    studentId: generateStudentId(),
    educationLevel: 'SMA',
    gradeOrSemester: 'Kelas 11',
    city: 'Jakarta Selatan',
    regency: 'Jakarta Selatan',
    province: 'DKI Jakarta',
    bio: '',
    avatarUrl: params.avatarUrl || '',
    theme: 'dark-blue',
    role,
    xp,
    weeklyXp: 0,
    monthlyXp: 0,
    level: getLevelForXp(xp).name,
    streakDays: 1,
    longestStreak: 1,
    lastActiveDate: '',
    totalStudyMinutes: 0,
    totalDocuments: 0,
    totalQuizzes: 0,
    onboardingCompleted: false,
    soundEnabled: true,
    hidePublicIdentity: false,
    emailVerified: Boolean(params.emailVerified),
    authProvider: params.authProvider || 'password',
    activeProfileTheme: 'default',
    ownedProfileThemes: ['default'],
    badges: [],
    passwordHash: params.passwordHash || '',
    passwordSalt: params.passwordSalt || '',
    googleSub: params.googleSub || '',
    createdAt: now,
    updatedAt: now,
  };

  db.users[uid] = user;
  db.userPrivateInfo[uid] = {
    uid,
    email: cleanEmail,
    birthDayMonth: '',
    institution: '',
    emailNotifications: true,
    marketingOptIn: false,
    studyReminderTime: '19:30',
    updatedAt: now,
  };

  if (isRoot) {
    db.admins[uid] = { uid, role: 'super_admin', email: cleanEmail, grantedAt: now };
  }

  const welcomeNotifId = makeId('ntf');
  db.notifications[welcomeNotifId] = {
    id: welcomeNotifId,
    uid,
    title: 'Selamat Datang di BelajarKuy!',
    body: 'No One Is Left Behind — Mulai dari diagnostik singkat dan proses materi pertamamu untuk mendapat +100 XP.',
    category: 'system',
    read: false,
    createdAt: now,
  };

  syncLeaderboardForUser(db, user);
  return { user, privateInfo: db.userPrivateInfo[uid] };
}

export function createAuthRouter() {
  const router = express.Router();

  router.get('/session', async (req, res) => {
    const token = extractTokenFromRequest(req);
    if (!token) {
      res.json({ authenticated: false, user: null, privateInfo: null });
      return;
    }
    const resolved = await resolveUserFromToken(token);
    if (!resolved) {
      clearSessionCookie(res);
      res.json({ authenticated: false, user: null, privateInfo: null });
      return;
    }
    res.json({
      authenticated: true,
      token,
      user: publicUserView(resolved.user),
      privateInfo: resolved.privateInfo,
      needsEmailVerification:
        resolved.user.authProvider === 'password' && !resolved.user.emailVerified,
    });
  });

  router.post('/register', async (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`reg:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan pendaftaran. Coba lagi sebentar.' });
      return;
    }

    const displayName = String(req.body?.displayName || '').trim();
    const rawUsername = String(req.body?.username || '').trim().toLowerCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirmPassword || password);

    if (displayName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[a-z0-9_.-]{3,32}$/.test(rawUsername)) {
      res.status(400).json({ error: 'Username wajib 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau strip).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Format alamat email tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Konfirmasi kata sandi tidak cocok.' });
      return;
    }

    const result = await mutateDb(async (db) => {
      const emailTaken = Object.values(db.userPrivateInfo).some(
        (info) => String(info.email || '').toLowerCase() === email
      );
      if (emailTaken) {
        return { error: 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.', status: 409 };
      }
      const usernameTaken = Object.values(db.users).some(
        (u) => String(u.username || '').toLowerCase() === rawUsername
      );
      if (usernameTaken) {
        return { error: 'Username sudah dipakai pengguna lain. Pilih username berbeda.', status: 409 };
      }

      const { hash, salt } = hashPassword(password);
      const { resendApiKey } = getEnvConfig();
      const autoVerified = !resendApiKey;

      const { user, privateInfo } = await provisionUserRecord(db, {
        displayName,
        username: rawUsername,
        email,
        passwordHash: hash,
        passwordSalt: salt,
        authProvider: 'password',
        emailVerified: autoVerified,
      });

      const verifyToken = crypto.randomBytes(20).toString('hex');
      db.emailVerifications[verifyToken] = {
        token: verifyToken,
        uid: user.uid,
        email,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      };

      return { user, privateInfo, verifyToken, autoVerified };
    });

    if (result.error) {
      res.status(result.status || 400).json({ error: result.error });
      return;
    }

    const env = getEnvConfig();
    if (env.resendApiKey && !result.autoVerified) {
      const verifyUrl = `${env.appOrigin}/login.html?verify=${result.verifyToken}`;
      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'BelajarKuy <onboarding@resend.dev>',
            to: [email],
            subject: 'Verifikasi Email Akun BelajarKuy Kamu',
            html: `<p>Halo ${result.user.displayName}, klik tautan berikut untuk memverifikasi akun BelajarKuy:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
          }),
        });
      } catch {
        // Keep verification token valid even if email delivery fails
      }
    }

    const token = signSessionToken(result.user, APP_CONFIG.sessionTtlMs);
    setSessionCookie(res, token, true);
    res.status(201).json({
      token,
      user: publicUserView(result.user),
      privateInfo: result.privateInfo,
      needsEmailVerification: !result.user.emailVerified,
      devVerifyToken: env.nodeEnv !== 'production' ? result.verifyToken : undefined,
    });
  });

  router.post('/login', async (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`login:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan masuk. Tunggu 1 menit.' });
      return;
    }

    const identifier = String(req.body?.identifier || req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rememberMe = req.body?.rememberMe !== false;

    if (!identifier || !password) {
      res.status(400).json({ error: 'Email/Username dan kata sandi wajib diisi.' });
      return;
    }

    const db = await readDb();
    let targetUid = null;

    if (identifier.includes('@')) {
      const priv = Object.values(db.userPrivateInfo).find(
        (info) => String(info.email || '').toLowerCase() === identifier
      );
      targetUid = priv?.uid || null;
    } else {
      const userByUsername = Object.values(db.users).find(
        (u) => String(u.username || '').toLowerCase() === identifier
      );
      targetUid = userByUsername?.uid || null;
    }

    if (!targetUid || !db.users[targetUid]) {
      res.status(401).json({ error: 'Email/username atau kata sandi salah.' });
      return;
    }

    const user = db.users[targetUid];
    if (!user.passwordHash || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Email/username atau kata sandi salah.' });
      return;
    }

    const { rootAdminEmail } = getEnvConfig();
    const priv = db.userPrivateInfo[targetUid];
    const isRoot = priv?.email?.toLowerCase() === rootAdminEmail;
    const effectiveRole = isRoot ? 'super_admin' : db.admins?.[targetUid]?.role || user.role || 'user';
    const enrichedUser = { ...user, role: effectiveRole };

    const ttl = rememberMe ? APP_CONFIG.sessionTtlMs : APP_CONFIG.sessionShortTtlMs;
    const token = signSessionToken(enrichedUser, ttl);
    setSessionCookie(res, token, rememberMe);

    res.json({
      token,
      user: publicUserView(enrichedUser),
      privateInfo: priv || null,
      needsEmailVerification: enrichedUser.authProvider === 'password' && !enrichedUser.emailVerified,
    });
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.post('/verify-email', async (req, res) => {
    const tokenInput = String(req.body?.token || '').trim();
    const authToken = extractTokenFromRequest(req);

    const outcome = await mutateDb(async (db) => {
      if (tokenInput && db.emailVerifications[tokenInput]) {
        const rec = db.emailVerifications[tokenInput];
        if (Date.now() > rec.expiresAt) {
          delete db.emailVerifications[tokenInput];
          return { error: 'Token verifikasi sudah kedaluwarsa.', status: 400 };
        }
        const user = db.users[rec.uid];
        if (!user) return { error: 'Akun tidak ditemukan.', status: 404 };
        user.emailVerified = true;
        user.updatedAt = new Date().toISOString();
        delete db.emailVerifications[tokenInput];
        return { user };
      }

      if (authToken) {
        const verified = verifySessionToken(authToken);
        if (verified && db.users[verified.uid] && !getEnvConfig().resendApiKey) {
          db.users[verified.uid].emailVerified = true;
          db.users[verified.uid].updatedAt = new Date().toISOString();
          return { user: db.users[verified.uid] };
        }
      }

      return { error: 'Token verifikasi tidak valid.', status: 400 };
    });

    if (outcome.error) {
      res.status(outcome.status || 400).json({ error: outcome.error });
      return;
    }

    res.json({ ok: true, user: publicUserView(outcome.user) });
  });

  router.post('/resend-verification', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const verifyToken = crypto.randomBytes(20).toString('hex');
    await mutateDb(async (db) => {
      db.emailVerifications[verifyToken] = {
        token: verifyToken,
        uid,
        email: req.privateInfo?.email || '',
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      };
    });
    const env = getEnvConfig();
    res.json({
      ok: true,
      message: 'Tautan verifikasi email telah dibuat ulang.',
      devVerifyToken: env.nodeEnv !== 'production' ? verifyToken : undefined,
    });
  });

  router.post('/forgot-password', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
      return;
    }

    const resetToken = crypto.randomBytes(16).toString('hex');
    const found = await mutateDb(async (db) => {
      const priv = Object.values(db.userPrivateInfo).find(
        (p) => String(p.email || '').toLowerCase() === email
      );
      if (!priv) return false;
      db.passwordResets[resetToken] = {
        token: resetToken,
        uid: priv.uid,
        email,
        expiresAt: Date.now() + 30 * 60 * 1000,
      };
      return true;
    });

    const env = getEnvConfig();
    if (found && env.resendApiKey) {
      const resetUrl = `${env.appOrigin}/login.html?reset=${resetToken}`;
      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'BelajarKuy <onboarding@resend.dev>',
            to: [email],
            subject: 'Reset Kata Sandi BelajarKuy',
            html: `<p>Gunakan tautan ini untuk mengatur ulang kata sandimu (berlaku 30 menit):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
          }),
        });
      } catch {
        // Silent email transport fallback
      }
    }

    res.json({
      ok: true,
      message: 'Jika email terdaftar, instruksi reset kata sandi telah disiapkan.',
      devResetToken: found && env.nodeEnv !== 'production' ? resetToken : undefined,
    });
  });

  router.post('/reset-password', async (req, res) => {
    const token = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }

    const outcome = await mutateDb(async (db) => {
      const rec = db.passwordResets[token];
      if (!rec || Date.now() > rec.expiresAt) {
        return { error: 'Token reset kata sandi tidak valid atau kedaluwarsa.' };
      }
      const user = db.users[rec.uid];
      if (!user) return { error: 'Akun tidak ditemukan.' };
      const { hash, salt } = hashPassword(newPassword);
      user.passwordHash = hash;
      user.passwordSalt = salt;
      user.updatedAt = new Date().toISOString();
      delete db.passwordResets[token];
      return { ok: true };
    });

    if (outcome.error) {
      res.status(400).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true, message: 'Kata sandi berhasil diperbarui. Silakan masuk.' });
  });

  router.post('/change-password', requireAuth, async (req, res) => {
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    await mutateDb(async (db) => {
      const user = db.users[req.user.uid];
      if (!user) return;
      const { hash, salt } = hashPassword(newPassword);
      user.passwordHash = hash;
      user.passwordSalt = salt;
      user.updatedAt = new Date().toISOString();
    });
    res.json({ ok: true, message: 'Kata sandi akun berhasil diperbarui.' });
  });

  router.delete('/account', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    await mutateDb(async (db) => {
      delete db.users[uid];
      delete db.userPrivateInfo[uid];
      delete db.leaderboardEntries[uid];
      delete db.adminLeaderboardEntries[uid];
      delete db.admins[uid];

      const pruneByUid = (map) => {
        for (const [id, item] of Object.entries(map || {})) {
          if (item?.uid === uid) delete map[id];
        }
      };
      pruneByUid(db.documents);
      pruneByUid(db.knowledgeNodes);
      pruneByUid(db.aiMemory);
      pruneByUid(db.tutorSessions);
      pruneByUid(db.tutorMessages);
      pruneByUid(db.quizzes);
      pruneByUid(db.schedules);
      pruneByUid(db.notes);
      pruneByUid(db.notifications);
      pruneByUid(db.certificates);
      pruneByUid(db.reviews);
      pruneByUid(db.adminLetters);
    });
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  return router;
}
