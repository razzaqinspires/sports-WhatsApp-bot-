// File: core/container.js

// Impor "cetak biru" untuk setiap service yang akan kita buat nanti.
// Perhatikan path-nya, ini menentukan struktur folder kita.
import { AppService } from '../app.js';
import { ConnectionService } from './connection.js';
import { EventHandler } from './eventHandler.js';
import { LoggerService } from '../utils/logger.js';
import { SessionManager } from './sessionManager.js'; // <-- IMPORT BARU

export function initializeContainer() {
  const container = new Container();

  const logger = new LoggerService();
  container.register('logger', logger);

  // --- TAMBAHKAN REGISTRASI SESSION MANAGER ---
  const sessionManager = new SessionManager(logger);
  container.register('sessionManager', sessionManager);
  // ------------------------------------------

  const connection = new ConnectionService({ logger });
  container.register('connection', connection);

  // Suntikkan sessionManager ke dalam EventHandler
  const eventHandler = new EventHandler({
    logger,
    connection,
    pluginFolder: 'plugins',
    sessionManager
  });

  // TAMBAHKAN LOG INI UNTUK MEMASTIKAN VARIABEL DIBUAT
  console.log('[DEBUG] EventHandler dibuat di container. pluginFolder:', eventHandler.pluginFolder);

  container.register('eventHandler', eventHandler);

  const app = new AppService({ logger, connection, eventHandler });
  container.register('app', app);

  logger.info('✅ DI Container berhasil diinisialisasi. Semua service telah dirakit.');
  return container;
}

/**
 * Class Container Dependency Injection (DI) sederhana.
 * Bertanggung jawab untuk membuat, mengelola, dan menyediakan service.
 */
class Container {
  constructor() {
    this._services = new Map();
  }

  /**
   * Mendaftarkan sebuah instance service ke dalam container.
   * @param {string} name - Nama unik untuk service.
   * @param {any} instance - Instance dari service yang sudah dibuat.
   */
  register(name, instance) {
    this._services.set(name, instance);
    return this; // Memungkinkan method chaining
  }

  /**
   * Mengambil (resolve) sebuah service dari container berdasarkan namanya.
   * @param {string} name - Nama service yang ingin diambil.
   * @returns {any} Instance service yang diminta.
   */
  resolve(name) {
    const instance = this._services.get(name);
    if (!instance) {
      // Error ini krusial untuk debugging jika kita lupa mendaftarkan service.
      throw new Error(`DI Error: Service '${name}' tidak terdaftar.`);
    }
    return instance;
  }
}
