// File: utils/worker.js

import { parentPort, workerData } from 'worker_threads';
import { pathToFileURL } from 'url';

async function run() {
  const { filePath, args } = workerData;

  try {
    // Import modul/plugin yang diminta oleh main thread
    const mod = await import(pathToFileURL(filePath).href);
    const command = mod.default;

    // Eksekusi fungsi 'run' dari plugin dengan argumen yang diberikan
    const result = await command.run(...args);
    parentPort.postMessage({ success: true, result });
  } catch (error) {
    // Kirim error kembali ke main thread jika terjadi
    parentPort.postMessage({ success: false, error: error.stack });
  } finally {
    process.exit(); // Pastikan worker berhenti setelah selesai
  }
}

run();