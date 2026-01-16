// File: utils/logger.js

import pino from 'pino';

/**
 * Class LoggerService
 * Sebuah wrapper di atas library Pino untuk logging terstruktur.
 * Dibuat sebagai class agar konsisten dengan arsitektur service kita.
 */
export class LoggerService {
  constructor() {
    // Konfigurasi Pino Logger
    this.logger = pino({
      // Mengambil level log dari environment variable, defaultnya 'info'.
      // Level: 'fatal', 'error', 'warn', 'info', 'debug', 'trace'
      level: process.env.LOG_LEVEL || 'info',
      // Menambahkan timestamp ke setiap log
      timestamp: () => `,"time":"${new Date().toISOString()}"`,
    });
  }

  info(obj, msg = '') {
    this.logger.info(obj, msg);
  }

  warn(obj, msg = '') {
    this.logger.warn(obj, msg);
  }

  error(obj, msg = '') {
    this.logger.error(obj, msg);
  }

  fatal(obj, msg = '') {
    this.logger.fatal(obj, msg);
  }

  debug(obj, msg = '') {
    this.logger.debug(obj, msg);
  }
}

/**
 * Singleton Instance
 * Kita juga mengekspor instance yang sudah jadi agar mudah digunakan
 * di seluruh aplikasi tanpa perlu membuatnya berulang kali.
 */
export const logger = new LoggerService();