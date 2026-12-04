import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import { APP_CONFIG } from '../config/app-config.js';
import { getEnvConfig } from './config.js';
import {
  mutateDb,
  publicUserView,
  syncLeaderboardForUser,
} from './database.js';
import {
  provisionUserRecord,
  setSessionCookie,
  signSessionToken,
} from './auth.js';

export function createGoogleAuthRouter() {
  const router = express.Router();

  router.get('/config', (_req, res) => {
    const env = getEnvConfig();
    res.json({
      enabled: Boolean(env.googleClientId),
      clientId: env.googleClientId || '',
      localSimulationAvailable: !env.googleClientId && env.nodeEnv !== 'production',
    });
  });

  // Verify real Google Identity Services ID token (credential JWT)
  router.post('/token', async (req, res) => {
    const env = getEnvConfig();
    const credential = String(req.body?.credential || req.body?.idToken || '').trim();

    if (!env.googleClientId) {
      res.status(400).json({
        error: 'GOOGLE_CLIENT_ID belum dikonfigurasi di file .env server.',
      });
      return;
    }

    if (!credential) {
      res.status(400).json({ error: 'Token Google tidak ditemukan.' });
      return;
    }

    try {
      const client = new OAuth2Client(env.googleClientId);
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: env.googleClientId,
      });
      const payload = ticket.getPayload();
      if (!payload?.email || payload.email_verified === false) {
        res.status(401).json({ error: 'Akun Google tidak memiliki email terverifikasi.' });
        return;
      }

      const email = payload.email.toLowerCase();
      const displayName = payload.name || email.split('@')[0];
      const avatarUrl = payload.picture || '';
      const googleSub = payload.sub || '';

      const outcome = await mutateDb(async (db) => {
        const existingPriv = Object.values(db.userPrivateInfo).find(
          (p) => String(p.email || '').toLowerCase() === email
        );

        if (existingPriv && db.users[existingPriv.uid]) {
          const user = db.users[existingPriv.uid];
          user.googleSub = googleSub || user.googleSub;
          user.emailVerified = true;
          if (!user.avatarUrl && avatarUrl) user.avatarUrl = avatarUrl;
          if (email === env.rootAdminEmail) {
            user.role = 'super_admin';
            db.admins[user.uid] = { uid: user.uid, role: 'super_admin', email, grantedAt: new Date().toISOString() };
          }
          user.updatedAt = new Date().toISOString();
          syncLeaderboardForUser(db, user);
          return { user, privateInfo: existingPriv };
        }

        return provisionUserRecord(db, {
          displayName,
          email,
          avatarUrl,
          googleSub,
          authProvider: 'google',
          emailVerified: true,
        });
      });

      const token = signSessionToken(outcome.user, APP_CONFIG.sessionTtlMs);
      setSessionCookie(res, token, true);
      res.json({
        token,
        user: publicUserView(outcome.user),
        privateInfo: outcome.privateInfo,
        needsEmailVerification: false,
      });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? `Verifikasi Google gagal: ${error.message}` : 'Token Google tidak valid.',
      });
    }
  });

  // Explicit Local Development Google Account Picker when GOOGLE_CLIENT_ID is not yet set in .env
  router.post('/local-dev', async (req, res) => {
    const env = getEnvConfig();
    if (env.googleClientId || env.nodeEnv === 'production') {
      res.status(403).json({
        error: 'Mode simulasi Google lokal hanya tersedia saat GOOGLE_CLIENT_ID belum dikonfigurasi pada environment development.',
      });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const displayName = String(req.body?.displayName || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Masukkan alamat email Google yang valid.' });
      return;
    }

    const outcome = await mutateDb(async (db) => {
      const existingPriv = Object.values(db.userPrivateInfo).find(
        (p) => String(p.email || '').toLowerCase() === email
      );
      if (existingPriv && db.users[existingPriv.uid]) {
        const user = db.users[existingPriv.uid];
        user.emailVerified = true;
        if (email === env.rootAdminEmail) {
          user.role = 'super_admin';
          db.admins[user.uid] = { uid: user.uid, role: 'super_admin', email, grantedAt: new Date().toISOString() };
        }
        user.updatedAt = new Date().toISOString();
        syncLeaderboardForUser(db, user);
        return { user, privateInfo: existingPriv };
      }
      return provisionUserRecord(db, {
        displayName: displayName || email.split('@')[0],
        email,
        authProvider: 'google',
        emailVerified: true,
      });
    });

    const token = signSessionToken(outcome.user, APP_CONFIG.sessionTtlMs);
    setSessionCookie(res, token, true);
    res.json({
      token,
      user: publicUserView(outcome.user),
      privateInfo: outcome.privateInfo,
      needsEmailVerification: false,
    });
  });

  return router;
}
