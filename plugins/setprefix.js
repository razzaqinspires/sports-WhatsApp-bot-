// File: plugins/setprefix.js

import { updateConfig, getConfig } from '../utils/configManager.js';

export default {
  name: 'setprefix',
  useWorker: false,
  description: 'Mengatur prefix bot (khusus owner).',
  category: 'owner',
  args: ['<prefix...>', 'none', 'default'],
  run: async (msg, { eventHandler }) => {
    const ownerNumber = process.env.OWNER_NUMBER;
    if (!msg.sender.startsWith(ownerNumber)) {
      return 'Perintah ini hanya untuk owner.';
    }

    const args = msg.body.split(' ').slice(1);
    if (args.length === 0) {
      return `Prefix saat ini: \`[${getConfig().prefixes.join(', ')}]\`\nGunakan: \`setprefix .\` atau \`setprefix ! . #\` atau \`setprefix none\``;
    }

    let newPrefixes;
    const firstArg = args[0].toLowerCase();

    if (firstArg === 'none' || firstArg === 'kosong') {
      newPrefixes = [];
    } else if (firstArg === 'default') {
      newPrefixes = ['!', '.', '#', '/'];
    } else {
      newPrefixes = args;
    }

    // Perbarui konfigurasi di file
    await updateConfig({ prefixes: newPrefixes });
    
    // Perbarui prefix di instance pluginManager yang sedang berjalan
    eventHandler.pluginManager.prefixes = newPrefixes;

    if (newPrefixes.length === 0) {
      return '✅ Prefix berhasil dihapus. Bot sekarang dalam mode *no-prefix*.';
    } else {
      return `✅ Prefix berhasil diubah menjadi: \`[${newPrefixes.join(', ')}]\``;
    }
  }
};