// File: plugins/premium.js

import { getUser, saveUser } from '../utils/database.js';

export default {
  name: 'premium',
  useWorker: false,
  description: 'Mengelola status premium pengguna (khusus owner).',
  category: 'owner',
  args: ['set/free', '@user', '(opsional: 30d/90d)'],
  run: async (msg, { eventHandler }) => {
    const ownerNumber = process.env.OWNER_NUMBER;
    if (!msg.sender.startsWith(ownerNumber)) {
      return 'Perintah ini hanya untuk owner.';
    }

    const args = msg.body.split(' ');
    const subCommand = args[1]; // 'set' or 'free'
    const mentionedJid = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    const durationArg = args[3]; // '30d', '90d', etc.

    if (!subCommand || !mentionedJid) {
      return "Format salah. Gunakan `premium set @user 30d` atau `premium free @user`.";
    }

    const userId = mentionedJid.split('@')[0];
    const userData = getUser(userId);

    if (subCommand === 'set') {
      userData.profile.tier = 'premium';
      
      let expirationText = "selamanya";
      if (durationArg && durationArg.endsWith('d')) {
        const days = parseInt(durationArg.replace('d', ''));
        if (!isNaN(days)) {
          const expirationDate = new Date();
          expirationDate.setDate(expirationDate.getDate() + days);
          userData.profile.premiumExpiresAt = expirationDate.toISOString();
          expirationText = `selama ${days} hari.`;
        }
      } else {
        userData.profile.premiumExpiresAt = null; // null berarti permanen
      }

      saveUser(userId, userData);
      await eventHandler.connection.sock.sendMessage(mentionedJid, { text: 'Selamat! Akun Anda telah di-upgrade ke Premium.' });
      return `✅ Pengguna @${userId} berhasil di-upgrade ke Premium ${expirationText}`;
    } else if (subCommand === 'free') {
      userData.profile.tier = 'free';
      userData.profile.premiumExpiresAt = null;
      saveUser(userId, userData);
      await eventHandler.connection.sock.sendMessage(mentionedJid, { text: 'Status Premium akun Anda telah berakhir.' });
      return `✅ Status Premium untuk pengguna @${userId} berhasil dihapus.`;
    }

    return "Sub-perintah tidak valid. Gunakan 'set' atau 'free'.";
  }
};