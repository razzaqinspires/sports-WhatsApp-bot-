// File: core/connection.js (Versi Penanganan Koneksi Cerdas)

import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import readline from 'readline';
import fs from 'fs';

export class ConnectionService {
  constructor({ logger }) {
    this.logger = logger;
    this.sock = null;
    this.ev = null;
    this.rl = null;
  }

  async initialize() {
    this.logger.info('Menginisialisasi koneksi...');
    const sessionDir = process.env.SESSION_NAME || 'auth';
    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const { version } = await fetchLatestBaileysVersion();
    this.logger.info(`Menggunakan Baileys v${version.join('.')}`);

    this.sock = makeWASocket({
      version,
      auth: state,
      printQRInTerminal: false,
      logger: this.logger.logger,
      browser: Browsers.ubuntu('Chrome'),
      shouldSyncHistoryMessage: () => false,
      getMessage: async () => undefined,
    });

    this.ev = this.sock.ev;
    this.handleConnectionUpdate();
    this.ev.on('creds.update', saveCreds);

    if (!fs.existsSync(`${sessionDir}/creds.json`)) {
      await this.performAuthentication();
    }
  }
  
  async performAuthentication() {
    // Cek apakah bot berjalan di terminal interaktif (seperti Termux atau PC)
    if (process.stdout.isTTY) {
      this.logger.info('Terminal interaktif terdeteksi. Menggunakan mode readline.');
      this.initReadline();
      await this.performInteractiveAuth();
    } else {
      this.logger.info('Terminal non-interaktif terdeteksi. Menggunakan mode berbasis .env.');
      await this.performNonInteractiveAuth();
    }
  }

  initReadline() {
    if (!this.rl) {
      this.rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });
    }
  }

  // Metode untuk lingkungan interaktif (Termux, PC)
  async performInteractiveAuth() {
    return new Promise((resolve) => {
      const question = "Pilih metode autentikasi:\n1. Scan QR Code\n2. Gunakan Pairing Code\nMasukkan pilihan (1/2): ";
      this.rl.question(question, async (choice) => {
        if (choice.trim() === '2') {
          await this.requestPairingCode();
        } else {
          this.logger.info('Silakan tunggu QR Code muncul...');
        }
        resolve();
      });
    });
  }

  // Metode untuk lingkungan non-interaktif (Railway, Replit, VPS)
  async performNonInteractiveAuth() {
    if (process.env.AUTH_METHOD?.toUpperCase() === 'PAIRING_CODE') {
      await this.requestPairingCode();
    } else {
      this.logger.info('Mode QR Code aktif. Menunggu QR Code muncul di log...');
    }
  }

  async requestPairingCode() {
    const phoneNumber = process.env.PHONE_NUMBER;
    if (!phoneNumber) {
      return this.logger.error('AUTH_METHOD=PAIRING_CODE tetapi PHONE_NUMBER tidak diatur di .env!');
    }
    this.logger.info(`Meminta Pairing Code untuk nomor: ${phoneNumber}...`);
    try {
      // Tunggu socket siap sebelum meminta kode
      await new Promise(resolve => setTimeout(resolve, 1500));
      const code = await this.sock.requestPairingCode(phoneNumber.replace(/[^0-9]/g, ''));
      this.logger.info(`Pairing Code Anda: ${code.match(/.{1,4}/g).join('-')}`);
      this.logger.info('Masukkan kode ini di WhatsApp Anda: Tautkan Perangkat > Tautkan dengan nomor telepon.');
    } catch (error) {
      this.logger.error({ err: error }, 'Gagal meminta Pairing Code.');
    }
  }

  handleConnectionUpdate() {
    this.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        this.logger.info('QR Code diterima. Scan di bawah ini:');
        qrcode.generate(qr, { small: true });
      }

      if (connection === 'open') {
        this.logger.info('✅ Koneksi WhatsApp berhasil dibuka!');
        if (this.rl) {
          this.rl.close();
          this.rl = null;
        }
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect.error?.output?.statusCode;
        this.logger.warn(`Koneksi ditutup. Kode Status: ${statusCode} (${DisconnectReason[statusCode] || 'Tidak Dikenal'})`);

        let shouldReconnect = false;

        // --- LOGIKA PENANGANAN KONEKSI CERDAS ---
        switch (statusCode) {
          case DisconnectReason.connectionLost:
          case DisconnectReason.timedOut:
          case DisconnectReason.restartRequired:
          case DisconnectReason.connectionClosed: // Bisa jadi sementara, coba sambung lagi
            shouldReconnect = true;
            this.logger.info('Mencoba menyambungkan kembali...');
            break;

          case DisconnectReason.loggedOut:
          case DisconnectReason.connectionReplaced:
          case DisconnectReason.multideviceMismatch:
            this.logger.fatal('Koneksi terputus permanen. Tidak akan menyambung ulang. Silakan hapus folder sesi dan restart.');
            process.exit(1); // Hentikan bot secara paksa
            break;

          case DisconnectReason.badSession:
            this.logger.error('File sesi rusak. Hapus folder sesi (biasanya bernama "auth") dan scan ulang QR code.');
            process.exit(1);
            break;

          default:
            // Untuk error lain yang tidak dikenal, kita coba sambungkan kembali
            this.logger.info('Terjadi error yang tidak dikenal, mencoba menyambungkan kembali...');
            shouldReconnect = true;
            break;
        }

        if (shouldReconnect) {
          this.initialize();
        }
      }
    });
  }
  
  async stop() {
    this.logger.warn('Menghentikan koneksi WhatsApp...');
    if (this.sock) {
      await this.sock.end();
    }
  }
}