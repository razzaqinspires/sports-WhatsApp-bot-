// File: app.js

import { initializeGroupUpdateListeners } from './core/listeners/groupUpdates.js';
import { initializeWorkoutScheduler } from './core/listeners/workoutScheduler.js';
import { initializeLearningScheduler } from './core/listeners/learningScheduler.js';
import { startWebhookServer } from './core/webhookServer.js';

export class AppService {
  constructor({ logger, connection, eventHandler }) {
    this.logger = logger;
    this.connection = connection;
    this.eventHandler = eventHandler;
    this.isRunning = false;
  }

  async start() {
    if (this.isRunning) {
      this.logger.warn('Aplikasi sudah berjalan.');
      return;
    }
    this.logger.info('Memulai AppService...');
    try {
      await this.connection.initialize();
      await this.eventHandler.initialize();
      
      initializeGroupUpdateListeners(this.connection.sock);
      initializeWorkoutScheduler(this.connection.sock);
      initializeLearningScheduler(this.connection.sock, this.logger);
      startWebhookServer(this.logger, this.connection.sock);

      this.isRunning = true;
      this.logger.info('✅ AppService & semua listener berhasil dimulai.');
    } catch (error) {
      this.logger.fatal({ err: error }, 'Gagal memulai AppService.');
      process.exit(1);
    }
  }

  async stop() {
    this.logger.warn('Menghentikan AppService...');
    if (this.connection) {
        await this.connection.stop();
    }
    this.isRunning = false;
  }
}