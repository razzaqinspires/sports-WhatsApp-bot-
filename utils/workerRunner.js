// File: utils/workerRunner.js

import { Worker } from 'worker_threads';
import path from 'path';
import { fileURLToPath } from 'url';

// Menentukan path ke file worker.js secara dinamis
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workerPath = path.resolve(__dirname, 'worker.js');

export function runInWorker(filePath, args) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerPath, {
      workerData: { filePath, args }
    });

    worker.on('message', (message) => {
      if (message.success) {
        resolve(message.result);
      } else {
        reject(new Error(message.error));
      }
    });

    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Worker berhenti dengan exit code ${code}`));
      }
    });
  });
}