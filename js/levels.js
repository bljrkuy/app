/* Levels, Badge Catalog, and Subject Channels */
import { APP_CONFIG } from '../config/app-config.js';

export const LEVELS = [
  { name: 'Beginner', minXp: 0, maxXp: 199 },
  { name: 'Explorer', minXp: 200, maxXp: 499 },
  { name: 'Learner', minXp: 500, maxXp: 999 },
  { name: 'Scholar', minXp: 1000, maxXp: 1999 },
  { name: 'Achiever', minXp: 2000, maxXp: 3499 },
  { name: 'Master', minXp: 3500, maxXp: 5999 },
  { name: 'Grand Scholar', minXp: 6000, maxXp: 1000000 },
];

export function getLevelForXp(xp = 0) {
  const val = Number(xp || 0);
  return LEVELS.find((l) => val >= l.minXp && val <= l.maxXp) || LEVELS[LEVELS.length - 1];
}

export const BADGE_CATALOG = [
  {
    id: 'first_step',
    title: 'First Step',
    description: 'Menyelesaikan diagnostik awal dan memulai perjalanan belajar.',
    criteria: 'Selesaikan diagnostik BelajarKuy',
  },
  {
    id: 'knowledge_seeker',
    title: 'Knowledge Seeker',
    description: 'Menambahkan materi pertama ke Knowledge Vault pribadi.',
    criteria: 'Proses minimal 1 materi belajar',
  },
  {
    id: 'consistent_learner',
    title: 'Consistent Learner',
    description: 'Belajar rutin tanpa menyerah selama 3 hari berturut-turut.',
    criteria: 'Streak aktif ≥ 3 hari',
  },
  {
    id: 'quiz_champion',
    title: 'Quiz Champion',
    description: 'Meraih skor evaluasi 85% atau lebih pada kuis adaptif.',
    criteria: 'Skor kuis ≥ 85',
  },
  {
    id: 'critical_thinker',
    title: 'Critical Thinker',
    description: 'Aktif berdiskusi dan menguji pemahaman bersama AI Tutor.',
    criteria: 'Selesaikan sesi diskusi dengan Bu Elina atau Kak Handi',
  },
  {
    id: 'community_helper',
    title: 'Community Helper',
    description: 'Berbagi pertanyaan atau membantu teman di ruang komunitas.',
    criteria: 'Berpartisipasi di ruang komunitas',
  },
  {
    id: 'monthly_achiever',
    title: 'Monthly Achiever',
    description: 'Mencapai konsistensi belajar bermakna untuk sertifikat digital.',
    criteria: 'Kumpulkan ≥ 1500 XP atau ≥ 10 aktivitas bermakna',
  },
];

export const SUBJECT_CHANNELS = APP_CONFIG.defaultCommunityRooms;
