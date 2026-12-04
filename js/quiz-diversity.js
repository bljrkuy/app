/* Quiz Question Diversity & Wawasan Tambahan Splitter */
import { resolveUnifiedSubject } from '/js/subject-grouping.js';

function normalizeTopicKey(text) {
  return String(text || '')
    .replace(/^kuis\s*:\s*/i, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSignificantTokens(text) {
  const stopWords = new Set([
    'yang', 'dan', 'atau', 'dari', 'untuk', 'pada', 'dalam', 'tentang',
    'materi', 'latihan', 'kuis', 'dasar', 'pengertian', 'konsep', 'belajar', 'pembelajaran',
  ]);
  return normalizeTopicKey(text)
    .split(' ')
    .filter((w) => w.length >= 4 && !stopWords.has(w));
}

export function collectPreviousQuestionsForTopic(quizzes, target) {
  if (!Array.isArray(quizzes) || !quizzes.length) {
    return { previousQuestions: [], matchedQuizCount: 0 };
  }

  const targetTopicNorm = normalizeTopicKey(target.topic);
  const targetTokens = new Set(extractSignificantTokens(target.topic));
  const targetParentSubject =
    target.subject && !String(target.subject).toLowerCase().startsWith('otomatis')
      ? resolveUnifiedSubject(target.subject, target.topic).parentSubject.toLowerCase()
      : resolveUnifiedSubject(undefined, target.topic).parentSubject.toLowerCase();

  const matchedQuizzes = quizzes.filter((quiz) => {
    if (target.documentId && quiz.documentId && quiz.documentId === target.documentId) {
      return true;
    }

    const quizTopicNorm = normalizeTopicKey(quiz.title);
    if (targetTopicNorm && quizTopicNorm) {
      if (
        quizTopicNorm === targetTopicNorm ||
        quizTopicNorm.includes(targetTopicNorm) ||
        targetTopicNorm.includes(quizTopicNorm)
      ) {
        return true;
      }
    }

    const quizParentSubject = resolveUnifiedSubject(quiz.subject, quiz.title).parentSubject.toLowerCase();
    if (quizParentSubject === targetParentSubject && targetTokens.size > 0) {
      const quizTokens = extractSignificantTokens(quiz.title);
      if (quizTokens.some((w) => targetTokens.has(w))) {
        return true;
      }
    }

    return false;
  });

  const seenPrompts = new Set();
  const previousQuestions = [];

  for (const quiz of matchedQuizzes) {
    for (const q of quiz.questions || []) {
      const prompt = String(q.prompt || '').trim();
      if (!prompt) continue;
      const key = prompt.toLowerCase();
      if (seenPrompts.has(key)) continue;
      seenPrompts.add(key);
      previousQuestions.push(prompt.slice(0, 220));
      if (previousQuestions.length >= 25) {
        return { previousQuestions, matchedQuizCount: matchedQuizzes.length };
      }
    }
  }

  return { previousQuestions, matchedQuizCount: matchedQuizzes.length };
}

export function splitExplanationAndInsight(rawExplanation) {
  const text = String(rawExplanation || '').trim();
  const match = text.match(/([\s\S]*?)\bWawasan\s+Tambahan\s*:\s*([\s\S]+)$/i);
  if (!match) {
    return { mainExplanation: text, extraInsight: null };
  }
  const mainExplanation = match[1].trim();
  const extraInsight = match[2].trim();
  return {
    mainExplanation: mainExplanation || text,
    extraInsight: extraInsight || null,
  };
}
