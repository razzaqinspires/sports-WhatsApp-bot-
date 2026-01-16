// File: plugins/deposit.js

import midtransClient from 'midtrans-client';

export default {
  name: 'deposit',
  aliases: ['topup'],
  useWorker: false, // Perlu akses API, jalankan di main thread
  description: 'Membuat link pembayaran untuk upgrade ke Premium.',
  category: 'general',
  run: async (msg) => {
    // 1. Inisialisasi Midtrans Snap API
    const snap = new midtransClient.Snap({
        isProduction: false, // Gunakan false untuk sandbox
        serverKey: process.env.MIDTRANS_SERVER_KEY
    });

    const userId = msg.sender.split('@')[0];
    const orderId = `TOPUP-${userId}-${Date.now()}`;
    const amount = 50000; // Contoh harga Rp 50.000

    // 2. Definisikan parameter transaksi
    const parameter = {
        transaction_details: {
            order_id: orderId,
            gross_amount: amount
        },
        item_details: [{
            id: 'PREMIUM-UPGRADE',
            price: amount,
            quantity: 1,
            name: 'Upgrade Akun Premium'
        }],
        customer_details: {
            // Kita tidak punya nama depan/belakang, bisa gunakan nomor
            first_name: `User`,
            last_name: userId,
            phone: userId
        }
    };

    try {
      // 3. Buat transaksi dan dapatkan link pembayaran
      const transaction = await snap.createTransaction(parameter);
      const paymentUrl = transaction.redirect_url;

      let text = '💳 *Link Pembayaran Anda*\n\n';
      text += 'Silakan selesaikan pembayaran Anda melalui link di bawah ini untuk upgrade ke akun Premium.\n\n';
      text += `*Link:* ${paymentUrl}\n\n`;
      text += '_Link ini akan kedaluwarsa dalam beberapa saat._';
      
      return text;

    } catch (error) {
      console.error("Midtrans Error:", error);
      return 'Maaf, terjadi kesalahan saat membuat link pembayaran. Coba lagi nanti.';
    }
  }
};