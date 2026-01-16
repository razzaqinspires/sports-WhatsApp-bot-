// File: core/pluginManager.js

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { getConfig } from '../utils/configManager.js'; // <-- IMPORT BARU

export class PluginManager {
  constructor(logger) {
    this.logger = logger;
    this.commands = new Map();
    
    this.prefixes = getConfig().prefixes;
  }

  /**
   * Memuat semua plugin dari direktori yang ditentukan.
   * @param {string} folderPath - Path relatif ke folder plugin.
   */
  async loadPlugins(folderPath) {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const pluginDir = path.resolve(__dirname, '..', folderPath);

    if (!fs.existsSync(pluginDir)) {
      this.logger.error(`Direktori plugin tidak ditemukan di: ${pluginDir}`);
      return;
    }

    const files = fs.readdirSync(pluginDir).filter(f => f.endsWith('.js'));
    this.logger.info(`Mendeteksi ${files.length} file plugin...`);

    for (const file of files) {
      const fullPath = path.join(pluginDir, file);
      const filePath = pathToFileURL(fullPath).href;
      try {
        const mod = await import(filePath);
        const cmd = mod.default;

        if (!cmd?.name || typeof cmd.run !== 'function') {
          this.logger.warn(`Plugin '${file}' tidak valid (properti 'name' atau 'run' hilang).`);
          continue;
        }
        
        // Simpan path file untuk mendukung 'useWorker'
        cmd.filePath = fullPath;

        this.commands.set(cmd.name.toLowerCase(), cmd);
        if (cmd.aliases && Array.isArray(cmd.aliases)) {
          for (const alias of cmd.aliases) {
            this.commands.set(alias.toLowerCase(), cmd);
          }
        }
      } catch (e) {
        this.logger.error({ err: e }, `Gagal memuat plugin: ${file}`);
      }
    }
    this.logger.info(`${this.getCommandList().length} perintah unik berhasil dimuat.`);
  }

  /**
   * Mem-parsing teks pesan untuk menemukan perintah yang valid.
   * Mendukung mode multi-prefix, single-prefix, dan no-prefix secara hybrid.
   * @param {string} text - Isi pesan dari pengguna.
   * @returns {{ command: object, prefix: string, body: string }|null}
   */
  parseCommand(text) {
    text = text.trim();
    const isNoPrefixMode = this.prefixes.length === 0;

    // 1. Cek dengan prefix terlebih dahulu
    for (const prefix of this.prefixes) {
      if (text.startsWith(prefix)) {
        const bodyWithoutPrefix = text.slice(prefix.length);
        const commandName = bodyWithoutPrefix.split(' ')[0].toLowerCase();
        const command = this.commands.get(commandName);
        if (command) {
          return { command, prefix, body: bodyWithoutPrefix };
        }
      }
    }

    // 2. Jika tidak ada prefix yang cocok, atau dalam mode no-prefix, coba tanpa prefix
    const commandName = text.split(' ')[0].toLowerCase();
    const command = this.commands.get(commandName);
    if (command) {
        // Validasi tambahan: jika ada prefix yang didefinisikan, pastikan perintah ini bukan nama alias yang sama dengan prefix
        // Ini mencegah '!' dianggap sebagai perintah jika ada plugin bernama '!'
        const isPotentialPrefixConflict = this.prefixes.some(p => p === commandName);
        if (!isPotentialPrefixConflict) {
            return { command, prefix: '', body: text };
        }
    }

    return null;
  }

  /**
   * Mengambil daftar perintah unik (tanpa alias).
   * @returns {Array<object>}
   */
  getCommandList() {
    const seen = new Set();
    return Array.from(this.commands.values()).filter(cmd => {
      if (seen.has(cmd.name)) return false;
      seen.add(cmd.name);
      return true;
    });
  }
}