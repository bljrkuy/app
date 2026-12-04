import express from 'express';
import multer from 'multer';
import { requireAuth } from './auth.js';
import { parseUploadedFile } from './document-parser.js';
import {
  evaluateQuizWithDiagnosis,
  generateAdaptiveQuiz,
  generateLearningReport,
  generateTutorReply,
  generateVisualSceneForTopic,
  processLearningDocument,
  semanticRankDocuments,
} from './gemini.js';
import { checkRateLimit, isAllowedExtension, MAX_FILE_SIZE_BYTES } from './safety.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    fieldSize: 5 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!isAllowedExtension(file.originalname)) {
      cb(new Error('Format file tidak didukung. Gunakan PDF, DOCX, PPTX, XLSX, TXT, CSV, MD, atau gambar (PNG/JPG/WEBP).'));
      return;
    }
    cb(null, true);
  },
});

const maybeUploadSingle = (req, res, next) => {
  if (req.is('multipart/form-data')) {
    upload.single('file')(req, res, next);
    return;
  }
  next();
};

function getAiErrorStatus(error) {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('Kuota permintaan AI') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return 429;
  }
  return 500;
}

export function createLearningAiRouter() {
  const router = express.Router();

  router.post('/process-document', requireAuth, maybeUploadSingle, async (req, res) => {
    try {
      const uid = req.user.uid;
      if (!checkRateLimit(`doc:${uid}`, 15, 60_000)) {
        res.status(429).json({ error: 'Terlalu banyak permintaan pemrosesan dokumen. Coba lagi sebentar.' });
        return;
      }

      const educationLevel = typeof req.body?.educationLevel === 'string' ? req.body.educationLevel : 'Umum';
      const textInput = typeof req.body?.textContent === 'string' ? req.body.textContent.trim() : '';
      const topicInput = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';

      if (req.file) {
        const parsed = await parseUploadedFile(req.file.buffer, req.file.originalname, req.file.mimetype);
        const aiResult = await processLearningDocument({
          textContent: parsed.textContent,
          fileBuffer: parsed.fileBuffer,
          mimeType: parsed.mimeType,
          fileName: req.file.originalname,
          educationLevel,
        });
        res.json({
          sourceType: parsed.sourceType,
          fileName: req.file.originalname,
          fileSize: req.file.size,
          ...aiResult,
        });
        return;
      }

      if (textInput || topicInput) {
        const combined =
          textInput.length > 0
            ? textInput
            : `Jelaskan secara menyeluruh, sederhana, dan terstruktur topik pembelajaran berikut: ${topicInput}`;
        if (combined.trim().length < 2) {
          res.status(400).json({ error: 'Teks atau topik terlalu singkat untuk diproses.' });
          return;
        }
        const aiResult = await processLearningDocument({
          textContent: combined,
          fileName: topicInput || 'Materi Teks',
          educationLevel,
        });
        res.json({
          sourceType: topicInput && !textInput ? 'topic' : 'text',
          fileName: topicInput || 'Catatan Teks',
          fileSize: Buffer.byteLength(combined, 'utf8'),
          ...aiResult,
        });
        return;
      }

      res.status(400).json({ error: 'Unggah file, tempel teks materi, atau masukkan topik terlebih dahulu.' });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Gagal memproses materi belajar.',
      });
    }
  });

  router.post('/tutor-chat', requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      if (!checkRateLimit(`tutor:${uid}`, 30, 60_000)) {
        res.status(429).json({ error: 'Terlalu banyak pesan dalam 1 menit. Beri jeda sejenak ya.' });
        return;
      }
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!message) {
        res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
        return;
      }
      const result = await generateTutorReply({
        persona: req.body?.persona || 'bu_elina',
        mode: req.body?.mode || 'step_by_step',
        roomFeature: req.body?.roomFeature || 'tutor',
        message,
        history: Array.isArray(req.body?.history) ? req.body.history : [],
        documentContext: typeof req.body?.documentContext === 'string' ? req.body.documentContext : undefined,
        memoryContext: typeof req.body?.memoryContext === 'string' ? req.body.memoryContext : undefined,
        educationLevel: typeof req.body?.educationLevel === 'string' ? req.body.educationLevel : undefined,
        includeVisual: req.body?.includeVisual !== false,
        brainstormMode: req.body?.brainstormMode === true,
      });
      res.json({
        reply: result.reply,
        ...(result.visualScene ? { visualScene: result.visualScene } : {}),
        persona: req.body?.persona || 'bu_elina',
        mode: req.body?.mode || 'step_by_step',
      });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Gagal menghubungi AI Tutor.',
      });
    }
  });

  router.post('/visualize-topic', requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      if (!checkRateLimit(`vis:${uid}`, 25, 60_000)) {
        res.status(429).json({ error: 'Terlalu banyak permintaan visual. Tunggu sebentar ya.' });
        return;
      }
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const context = typeof req.body?.context === 'string' ? req.body.context.trim() : '';
      if (!title && !context) {
        res.status(400).json({ error: 'Judul atau konteks materi wajib diisi.' });
        return;
      }
      const visualScene = await generateVisualSceneForTopic({
        title: title || context.slice(0, 80),
        subject: req.body?.subject,
        context,
        educationLevel: req.body?.educationLevel,
      });
      res.json({ visualScene });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Gagal membuat visualisasi materi.',
      });
    }
  });

  router.post('/generate-quiz', requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      if (!checkRateLimit(`quiz:${uid}`, 12, 60_000)) {
        res.status(429).json({ error: 'Batas pembuatan kuis tercapai. Coba lagi sebentar.' });
        return;
      }
      const questions = await generateAdaptiveQuiz({
        subject: req.body?.subject || 'Umum',
        topic: req.body?.topic || 'Materi Pembelajaran',
        quizType: req.body?.quizType || 'topic',
        difficulty: req.body?.difficulty || 'Sedang',
        questionCount: Number(req.body?.questionCount || 5),
        educationLevel: req.body?.educationLevel,
        documentContext: req.body?.documentContext,
        memoryContext: req.body?.memoryContext,
        previousQuestions: Array.isArray(req.body?.previousQuestions) ? req.body.previousQuestions : [],
        expandKnowledge: req.body?.expandKnowledge !== false,
      });
      res.json({ questions });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Gagal membuat kuis.',
      });
    }
  });

  router.post('/evaluate-quiz', requireAuth, async (req, res) => {
    try {
      const { subject, title, questions, answers } = req.body ?? {};
      if (!Array.isArray(questions) || !questions.length) {
        res.status(400).json({ error: 'Daftar soal tidak valid.' });
        return;
      }
      const evaluation = await evaluateQuizWithDiagnosis({
        subject: subject || 'Umum',
        title: title || 'Evaluasi Belajar',
        questions,
        answers: answers || {},
      });
      res.json(evaluation);
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Gagal mengevaluasi jawaban kuis.',
      });
    }
  });

  router.post('/learning-report', requireAuth, async (req, res) => {
    try {
      const report = await generateLearningReport({
        displayName: req.body?.displayName || req.user.displayName || 'Pelajar',
        educationLevel: req.body?.educationLevel || req.user.educationLevel || 'Umum',
        xp: Number(req.body?.xp ?? req.user.xp ?? 0),
        streakDays: Number(req.body?.streakDays ?? req.user.streakDays ?? 1),
        documentsCount: Number(req.body?.documentsCount ?? 0),
        quizzes: Array.isArray(req.body?.quizzes) ? req.body.quizzes : [],
        memories: Array.isArray(req.body?.memories) ? req.body.memories : [],
      });
      res.json(report);
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Gagal membuat laporan belajar.',
      });
    }
  });

  router.post('/semantic-search', requireAuth, async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim();
      const documents = Array.isArray(req.body?.documents) ? req.body.documents : [];
      const results = await semanticRankDocuments(query, documents);
      res.json({ results });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Gagal mencari di Knowledge Vault.',
      });
    }
  });

  return router;
}
