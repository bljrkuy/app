import crypto from 'crypto';
import express from 'express';
import QRCode from 'qrcode';
import { APP_CONFIG } from '../config/app-config.js';
import { requireAuth } from './auth.js';
import { mutateDb, readDb } from './database.js';

export function createCertificatesRouter() {
  const router = express.Router();

  // Public Certificate Verifier
  router.get('/verify/:certId', async (req, res) => {
    const certId = String(req.params.certId || '').trim().toUpperCase();
    const db = await readDb();
    const cert = db.certificates?.[certId] || Object.values(db.certificates || {}).find((c) => c.certId.toUpperCase() === certId);
    if (!cert) {
      res.status(404).json({ valid: false, error: 'Sertifikat tidak ditemukan dalam catatan BelajarKuy.' });
      return;
    }
    res.json({ valid: true, certificate: cert });
  });

  router.post('/qr', async (req, res) => {
    try {
      const url = String(req.body?.url || '').trim();
      if (!url || !/^https?:\/\//i.test(url)) {
        res.status(400).json({ error: 'URL verifikasi tidak valid.' });
        return;
      }
      const dataUrl = await QRCode.toDataURL(url, {
        width: 240,
        margin: 1,
        color: { dark: '#0B1936', light: '#FFFFFF' },
      });
      res.json({ dataUrl });
    } catch {
      res.status(500).json({ error: 'Gagal membuat QR verifikasi.' });
    }
  });

  router.get('/mine', requireAuth, async (req, res) => {
    const db = await readDb();
    const list = Object.values(db.certificates || {})
      .filter((c) => c?.uid === req.user.uid)
      .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
    res.json({ certificates: list });
  });

  router.post('/issue', requireAuth, async (req, res) => {
    const uid = req.user.uid;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    const periodLabel = String(req.body?.periodLabel || `Periode ${new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`);
    const achievementTitle = String(req.body?.achievementTitle || 'Penghargaan Konsistensi Belajar 30 Hari BelajarKuy');

    const db = await readDb();
    const docsCount = Object.values(db.documents || {}).filter((d) => d.uid === uid).length;
    const quizzesCount = Object.values(db.quizzes || {}).filter((q) => q.uid === uid).length;
    const totalActivities = docsCount + quizzesCount;

    const { minStreakDays, minXp, minActivities } = APP_CONFIG.certificateEligibility;
    const eligible =
      isAdmin ||
      Number(req.user.streakDays || 0) >= minStreakDays ||
      (Number(req.user.xp || 0) >= minXp && totalActivities >= minActivities);

    if (!eligible) {
      res.status(400).json({
        error: `Belum memenuhi syarat sertifikat (butuh streak >= ${minStreakDays} hari, atau >= ${minXp} XP dengan ${minActivities} aktivitas).`,
      });
      return;
    }

    const certId = `BKUY-CERT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const cert = {
      certId,
      uid,
      recipientName: req.user.displayName,
      studentId: req.user.studentId,
      periodLabel,
      achievementTitle,
      totalActivities: Math.max(totalActivities, isAdmin ? 10 : totalActivities),
      issuedAt: new Date().toISOString(),
    };

    await mutateDb(async (mutDb) => {
      mutDb.certificates[certId] = cert;
      const nId = `ntf_${Date.now()}`;
      mutDb.notifications[nId] = {
        id: nId,
        uid,
        title: 'Sertifikat Digital Diterbitkan!',
        body: `Selamat! Sertifikat resmi ${certId} siap diunduh dan diverifikasi.`,
        category: 'certificate',
        read: false,
        createdAt: new Date().toISOString(),
      };
    });

    res.status(201).json({ certificate: cert });
  });

  return router;
}
