// File: utils/configManager.js

import fs from 'fs/promises';
import path from 'path';

const CONFIG_FILE_PATH = path.resolve('./database/config.json');

const defaultConfig = {
  prefixes: ['!', '.', '#', '/']
};

let configCache = null;

/**
 * Memuat file konfigurasi ke dalam memori.
 */
export async function loadConfig() {
  try {
    const data = await fs.readFile(CONFIG_FILE_PATH, 'utf-8');
    configCache = JSON.parse(data);
    console.log('✅ Konfigurasi berhasil dimuat ke dalam cache.');
  } catch {
    console.warn(`File 'config.json' tidak ditemukan. Menggunakan dan menyimpan konfigurasi default.`);
    configCache = defaultConfig;
    await saveConfig();
  }
}

/**
 * Mengambil konfigurasi yang sedang aktif dari cache.
 * @returns {object}
 */
export function getConfig() {
  return configCache || defaultConfig;
}

/**
 * Menyimpan seluruh objek konfigurasi ke file.
 */
async function saveConfig() {
  try {
    await fs.writeFile(CONFIG_FILE_PATH, JSON.stringify(configCache, null, 2));
  } catch (error) {
    console.error('Gagal menyimpan konfigurasi:', error);
  }
}

/**
 * Memperbarui satu atau lebih kunci di dalam konfigurasi.
 * @param {object} newSettings - Objek berisi kunci dan nilai baru.
 */
export async function updateConfig(newSettings) {
  if (!configCache) await loadConfig();
  
  // Gabungkan pengaturan lama dengan yang baru
  configCache = { ...configCache, ...newSettings };
  await saveConfig();
  return configCache;
}