// File: core/webhookServer.js

import express from 'express';
import crypto from 'crypto';
import { getUser, saveUser } from '../utils/database.js';

/**
 * Memulai server web untuk menangani notifikasi webhook dari Midtrans.
 * @param {object} logger - Instance logger.
 * @param {object} sock - Instance socket Baileys.
 */
export function startWebhookServer(logger, sock) {
  const app = express();
  app.use(express.json()); // Middleware untuk parsing body JSON

  const PORT = process.env.PORT || 3000;

  // Endpoint yang akan menerima notifikasi dari Midtrans
  app.post('/webhook/midtrans', async (req, res) => {
    const notification = req.body;
    const orderId = notification.order_id;
    const transactionStatus = notification.transaction_status;
    const fraudStatus = notification.fraud_status;
    const signatureKey = notification.signature_key;

    logger.info(`Webhook diterima untuk Order ID: ${orderId}, Status: ${transactionStatus}`);

    // --- Verifikasi Keamanan (Sangat Penting) ---
    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    const hash = crypto.createHash('sha512').update(`${orderId}${notification.status_code}${notification.gross_amount}${serverKey}`).digest('hex');

    if (hash !== signatureKey) {
      logger.warn(`Signature tidak valid untuk Order ID: ${orderId}`);
      return res.status(403).send('Forbidden');
    }
    // ------------------------------------------

    // Ekstrak userId dari orderId (contoh format: TOPUP-628123-1678886400000)
    const userId = orderId.split('-')[1];
    
    // Logika bisnis setelah pembayaran berhasil
    if (transactionStatus == 'capture' || transactionStatus == 'settlement') {
      if (fraudStatus == 'accept') {
        const userData = getUser(userId);
        
        // Cek jika pengguna sudah premium untuk menghindari duplikasi
        if (userData.profile.tier !== 'premium') {
          userData.profile.tier = 'premium';
          userData.profile.premiumExpiresAt = null; // Set premium selamanya (atau tambahkan logika durasi)
          saveUser(userId, userData);

          logger.info(`Pengguna ${userId} berhasil di-upgrade ke Premium via webhook.`);
          
          // Kirim notifikasi ke pengguna bahwa akunnya sudah premium
          const userJid = `${userId}@s.whatsapp.net`;
          await sock.sendMessage(userJid, { text: '🎉 Selamat! Pembayaran Anda berhasil dikonfirmasi. Akun Anda telah di-upgrade ke Premium.' });
        }
      }
    }
    
    res.status(200).send('OK');
  });

  app.listen(PORT, () => {
    logger.info(`Server webhook berjalan di port ${PORT}`);
  });
}