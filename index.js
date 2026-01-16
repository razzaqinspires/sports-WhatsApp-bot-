// File: index.js

import 'dotenv/config';
import cluster from 'cluster';
import os from 'os';
import { initializeContainer } from './core/container.js';
import { logger } from './utils/logger.js';
import { initializeDatabase } from './utils/database.js';
import { loadConfig } from './utils/configManager.js';

const numCPUs = Math.max(1, os.cpus().length);

function primaryProcess() {
  logger.info(`Primary process ${process.pid} sedang berjalan.`);
  logger.info(`Melahirkan ${numCPUs} worker...`);

  for (let i = 0; i < numCPUs; i++) {
    cluster.fork();
  }

  cluster.on('exit', (worker, code, signal) => {
    logger.warn(`Worker ${worker.process.pid} mati. Sinyal: ${signal}, Kode: ${code}.`);
    if (code !== 0) {
      logger.info('Melahirkan worker baru...');
      cluster.fork();
    }
  });
}

async function workerProcess() {
  logger.info(`Worker ${process.pid} dimulai.`);
  try {
    await initializeDatabase();
    await loadConfig();
    
    const container = initializeContainer();
    const app = container.resolve('app');
    await app.start();

    const shutdown = async (signal) => {
      logger.warn(`Menerima sinyal ${signal}. Memulai graceful shutdown...`);
      try {
        await app.stop();
        logger.info('Shutdown berhasil. Worker berhenti.');
        process.exit(0);
      } catch (err) {
        logger.error({ err }, 'Error saat shutdown.');
        process.exit(1);
      }
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

  } catch (error) {
    logger.fatal({ err: error }, 'Kesalahan fatal di dalam worker process.');
    process.exit(1);
  }
}

if (cluster.isPrimary) {
  primaryProcess();
} else {
  workerProcess();
}