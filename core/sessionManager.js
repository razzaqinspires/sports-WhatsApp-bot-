// File: core/sessionManager.js (Versi Final dengan Arsitektur yang Benar)

export class SessionManager {
  constructor(logger) {
    this.logger = logger;
    // Kunci adalah userId, nilainya adalah sesi aktif pengguna
    this.sessions = new Map();
  }

  /**
   * Membuat sesi baru berdasarkan konteks untuk seorang pengguna.
   * @param {string} userId - JID pengguna (contoh: 628123@s.whatsapp.net).
   * @param {string} context - Nama unik untuk konteks sesi (misal: 'profile_setup').
   * @param {Function} handler - Fungsi yang akan mengeksekusi logika sesi.
   * @param {number} timeoutMs - Waktu sesi aktif dalam milidetik (default 5 menit).
   */
  createSession(userId, context, handler, timeoutMs = 300000) {
    // Hapus sesi lama jika ada untuk pengguna ini
    if (this.sessions.has(userId)) {
      clearTimeout(this.sessions.get(userId).timeout);
    }

    const timeout = setTimeout(() => {
      this.sessions.delete(userId);
      this.logger.info(`Sesi [${context}] untuk user ${userId} telah berakhir (timeout).`);
    }, timeoutMs);

    this.sessions.set(userId, { context, handler, timeout });
    this.logger.info(`Sesi [${context}] untuk user ${userId} berhasil dibuat.`);
  }

  /**
   * Mencari dan mengeksekusi sesi aktif untuk sebuah pesan masuk.
   * @param {object} msg - Objek pesan yang sudah diserialisasi.
   * @param {object} eventHandler - Instance EventHandler untuk diteruskan ke handler.
   * @returns {boolean} - True jika ada sesi aktif dan berhasil ditangani.
   */
  async findAndExecuteSession(msg, eventHandler) {
    const session = this.sessions.get(msg.sender);

    if (session) {
      this.logger.info(`Menangani pesan dalam konteks [${session.context}] dari user ${msg.sender}`);
      try {
        // --- PERUBAHAN UTAMA: Teruskan eventHandler ke dalam fungsi handler ---
        // Ini memberikan setiap sesi akses ke sock untuk mengirim pesan, dll.
        await session.handler(msg, eventHandler);
      } catch (error) {
        this.logger.error({ err: error }, `Error saat menangani sesi [${session.context}]`);
      } finally {
        // Hapus sesi setelah satu kali interaksi,
        // kecuali jika handler membuat sesi baru untuk pengguna yang sama.
        if (this.sessions.get(msg.sender) === session) {
          clearTimeout(session.timeout);
          this.sessions.delete(msg.sender);
        }
      }
      return true; // Sinyal bahwa pesan ini sudah ditangani oleh sesi
    }

    return false; // Tidak ada sesi aktif untuk pengguna ini
  }
}