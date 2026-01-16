// File: utils/database.js

import fs from 'fs/promises';
import path from 'path';
import * as tar from 'tar'; // <-- Import library baru

const DB_PATH = path.resolve('./database');
const USERS_FILE_PATH = path.join(DB_PATH, 'users.json');
const GROUPS_FILE_PATH = path.join(DB_PATH, 'groups.json');
const ARCHIVE_PATH = path.join(DB_PATH, 'archives'); // Folder untuk menyimpan file .tar.gz

// In-Memory Cache
let userCache = new Map();
let groupCache = new Map();

// Struktur data default
const DEFAULT_USER = {
  profile: {
    name: null,
    tier: 'free', // Tingkatan pengguna: 'free' atau 'premium'
    premiumExpiresAt: null, // Waktu kedaluwarsa status premium
    lastActive: 0,
    weight: null,
    height: null,
    eyeGrade: null,
    // --- Tambahan baru ---
    birthdate: null,            // YYYY-MM-DD
    birthdayNotify: false,      // apakah ingin diingatkan
    birthdayNotifyAsked: false  // sudah ditanya atau belum
  },
  learning: {},
  workout: {
    currentSession: null,
    history: [],
    chatHistory: [],
    weeklyPlan: null,
    personalBests: {
      fastestKm: null,
      longestRun: null
    }
  }
};

const DEFAULT_GROUP = { 
  settings: { antilink: false }, 
  participants: {}, 
  left_participants: {},
  message_count: {
    total: 0,
    users: {} // { 'jid': count }
  }
};

async function _saveData(filePath, cache) {
  const tempPath = `${filePath}.${Date.now()}.tmp`;
  try {
    const data = JSON.stringify(Array.from(cache.entries()), null, 2);
    await fs.writeFile(tempPath, data, 'utf-8');
    await fs.rename(tempPath, filePath);
  } catch (error) {
    console.error(`Gagal menyimpan data ke ${filePath}:`, error);
    try { await fs.unlink(tempPath); } catch {}
  }
}

export async function initializeDatabase() {
  console.log('Menginisialisasi Database Abadi...');
  await fs.mkdir(DB_PATH, { recursive: true });
  await fs.mkdir(ARCHIVE_PATH, { recursive: true });

  try {
    const usersData = await fs.readFile(USERS_FILE_PATH, 'utf-8');
    userCache = new Map(JSON.parse(usersData));
    console.log(`✅ ${userCache.size} pengguna dimuat ke dalam cache.`);
  } catch {
    console.warn(`File 'users.json' tidak ditemukan. Memulai dengan cache pengguna kosong.`);
    userCache = new Map();
  }

  try {
    const groupsData = await fs.readFile(GROUPS_FILE_PATH, 'utf-8');
    groupCache = new Map(JSON.parse(groupsData));
    console.log(`✅ ${groupCache.size} grup dimuat ke dalam cache.`);
  } catch {
    console.warn(`File 'groups.json' tidak ditemukan. Memulai dengan cache grup kosong.`);
    groupCache = new Map();
  }
}

// --- FUNGSI UNTUK PENGGUNA ---
export function getUser(userId) {
  const existing = userCache.get(userId);
  if (!existing) {
    return JSON.parse(JSON.stringify(DEFAULT_USER));
  }
  // merge agar user lama dapat field baru
  return {
    ...JSON.parse(JSON.stringify(DEFAULT_USER)),
    ...existing,
    profile: {
      ...JSON.parse(JSON.stringify(DEFAULT_USER.profile)),
      ...existing.profile
    },
    workout: {
      ...JSON.parse(JSON.stringify(DEFAULT_USER.workout)),
      ...existing.workout
    }
  };
}

export function saveUser(userId, data) {
  const merged = {
    ...JSON.parse(JSON.stringify(DEFAULT_USER)),
    ...data,
    profile: {
      ...JSON.parse(JSON.stringify(DEFAULT_USER.profile)),
      ...data.profile
    },
    workout: {
      ...JSON.parse(JSON.stringify(DEFAULT_USER.workout)),
      ...data.workout
    }
  };
  userCache.set(userId, merged);
  _saveData(USERS_FILE_PATH, userCache);
}

// --- FUNGSI UNTUK GRUP ---
export function getGroup(groupId) {
  return groupCache.get(groupId) || JSON.parse(JSON.stringify(DEFAULT_GROUP));
}

export function saveGroup(groupId, data) {
  groupCache.set(groupId, data);
  _saveData(GROUPS_FILE_PATH, groupCache);
}

// --- FUNGSI UNTUK AKSES CACHE LANGSUNG ---
export function getCaches() {
  return { userCache, groupCache };
}

/**
 * Mengarsipkan data pengguna dan grup yang sudah lama tidak aktif.
 * @returns {Promise<object>} - Statistik hasil pengarsipan.
 */
export async function archiveOldData() {
  const SIX_MONTHS_MS = 6 * 30 * 24 * 60 * 60 * 1000;
  const cutoffDate = Date.now() - SIX_MONTHS_MS;

  const activeUsers = new Map();
  const archivedUsers = new Map();
  const activeGroups = new Map();
  const archivedGroups = new Map();

  for (const [userId, userData] of userCache.entries()) {
    if ((userData.profile?.lastActive || 0) > cutoffDate) {
      activeUsers.set(userId, userData);
    } else {
      archivedUsers.set(userId, userData);
    }
  }

  if (archivedUsers.size === 0) {
    throw new Error('Tidak ada data lama yang perlu diarsipkan saat ini.');
  }

  const timestamp = new Date().toISOString().replace(/:/g, '-');
  const archiveJsonFile = `archive-data-${timestamp}.json`;
  const archiveJsonPath = path.join(ARCHIVE_PATH, archiveJsonFile);
  const archiveTarFile = `archive-${timestamp}.tar.gz`;
  const archiveTarPath = path.join(ARCHIVE_PATH, archiveTarFile);

  const archiveData = {
    archivedAt: new Date().toISOString(),
    users: Array.from(archivedUsers.entries()),
    groups: Array.from(archivedGroups.entries())
  };

  await fs.writeFile(archiveJsonPath, JSON.stringify(archiveData, null, 2));

  await tar.c(
    { gzip: true, file: archiveTarPath, cwd: ARCHIVE_PATH },
    [archiveJsonFile]
  );

  await fs.unlink(archiveJsonPath);

  userCache = activeUsers;
  await _saveData(USERS_FILE_PATH, userCache);

  const stats = await fs.stat(archiveTarPath);

  return {
    archivePath: archiveTarPath,
    usersArchived: archivedUsers.size,
    groupsArchived: archivedGroups.size,
    archiveSize: stats.size
  };
}