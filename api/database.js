import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { APP_CONFIG } from '../config/app-config.js';
import { getEnvConfig } from './config.js';

const { rootDir } = getEnvConfig();
const DATA_DIR = path.join(rootDir, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const LEVELS = [
  { name: 'Beginner', minXp: 0, maxXp: 199 },
  { name: 'Explorer', minXp: 200, maxXp: 499 },
  { name: 'Learner', minXp: 500, maxXp: 999 },
  { name: 'Scholar', minXp: 1000, maxXp: 1999 },
  { name: 'Achiever', minXp: 2000, maxXp: 3499 },
  { name: 'Master', minXp: 3500, maxXp: 5999 },
  { name: 'Grand Scholar', minXp: 6000, maxXp: 1000000 },
];

export function getLevelForXp(xp) {
  return LEVELS.find((lvl) => xp >= lvl.minXp && xp <= lvl.maxXp) ?? LEVELS[LEVELS.length - 1];
}

function createEmptyDb() {
  const now = new Date().toISOString();
  return {
    users: {},
    userPrivateInfo: {},
    passwordResets: {},
    emailVerifications: {},
    documents: {},
    knowledgeNodes: {},
    aiMemory: {},
    tutorSessions: {},
    tutorMessages: {},
    quizzes: {},
    schedules: {},
    notes: {},
    notifications: {},
    leaderboardEntries: {},
    adminLeaderboardEntries: {},
    certificates: {},
    communityRooms: Object.fromEntries(
      APP_CONFIG.defaultCommunityRooms.map((room) => [
        room.id,
        { ...room, createdAt: now },
      ])
    ),
    communityMessages: {},
    communityPolls: {},
    pollVotes: {},
    reviews: {},
    announcements: {
      ann_welcome_1: {
        id: 'ann_welcome_1',
        title: 'Selamat Datang di BelajarKuy (BKUY!)',
        body: 'Platform pembelajaran adaptif gratis tanpa iklan. Unggah materi atau coba fitur AI Tutor & Papan Tulis Realistis sekarang!',
        kind: 'announcement',
        isPublished: true,
        createdAt: now,
      },
      faq_1: {
        id: 'faq_1',
        title: 'Apakah semua fitur BelajarKuy benar-benar gratis?',
        body: 'Ya! Seluruh fitur belajar inti termasuk Knowledge Vault, AI Tutor Bu Elina & Kak Handi, Kuis Adaptif, dan Papan Tulis tersedia gratis tanpa paywall.',
        kind: 'faq',
        isPublished: true,
        createdAt: now,
      },
      poll_roadmap_1: {
        id: 'poll_roadmap_1',
        title: 'Voting Fitur Baru BelajarKuy',
        body: 'Bantu kami menentukan prioritas pembaruan fitur berikutnya untuk kenyamanan belajarmu.',
        kind: 'update_poll',
        pollQuestion: 'Fitur belajar apa yang paling ingin kamu tingkatkan selanjutnya?',
        pollOptions: [
          'Simulasi Lab IPA Interaktif',
          'Bank Soal Tryout SNBT & Ujian Nasional',
          'Mode Belajar Kelompok Suara (Voice Study Room)',
        ],
        isPublished: true,
        createdAt: now,
      },
    },
    announcementPollVotes: {},
    messageReports: {},
    adminLetters: {},
    admins: {},
    auditLogs: {},
    emailLogs: [],
  };
}

let dbCache = null;
let writeChain = Promise.resolve();

async function ensureDbLoaded() {
  if (dbCache) return dbCache;
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const defaults = createEmptyDb();
    dbCache = { ...defaults, ...parsed };
    if (!dbCache.communityRooms || Object.keys(dbCache.communityRooms).length === 0) {
      dbCache.communityRooms = defaults.communityRooms;
    }
  } catch {
    dbCache = createEmptyDb();
    await flushDb(dbCache);
  }
  return dbCache;
}

async function flushDb(snapshot) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${DB_PATH}.${process.pid}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
  await fs.rename(tmpPath, DB_PATH);
}

export async function readDb() {
  return ensureDbLoaded();
}

export async function mutateDb(mutator) {
  let result;
  writeChain = writeChain.then(async () => {
    const db = await ensureDbLoaded();
    result = await mutator(db);
    await flushDb(db);
  });
  await writeChain;
  return result;
}

export function makeId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

export function getLocalDayStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function syncLeaderboardForUser(db, user) {
  if (!user || !user.uid) return;
  const isStaff = user.role === 'admin' || user.role === 'super_admin';
  const common = {
    uid: user.uid,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || '',
    city: user.city || '',
    regency: user.regency || '',
    province: user.province || '',
    xp: Number(user.xp || 0),
    weeklyXp: Number(user.weeklyXp ?? user.xp ?? 0),
    monthlyXp: Number(user.monthlyXp ?? user.xp ?? 0),
    level: user.level || getLevelForXp(Number(user.xp || 0)).name,
    badgesCount: Array.isArray(user.badges) ? user.badges.length : 0,
    updatedAt: new Date().toISOString(),
  };

  if (isStaff) {
    delete db.leaderboardEntries[user.uid];
    db.adminLeaderboardEntries[user.uid] = {
      ...common,
      role: user.role === 'super_admin' ? 'super_admin' : 'admin',
    };
  } else {
    delete db.adminLeaderboardEntries[user.uid];
    db.leaderboardEntries[user.uid] = {
      ...common,
      isPublic: !user.hidePublicIdentity,
    };
  }
}

export function publicUserView(user) {
  if (!user) return null;
  const { passwordHash, passwordSalt, googleSub, ...safe } = user;
  return safe;
}
