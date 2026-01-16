import { Serialize } from '../utils/serializer.js';
import { getGroup, getUser, saveUser, getCaches, saveGroup } from '../utils/database.js';
import { PluginManager } from './pluginManager.js';
import { runInWorker } from '../utils/workerRunner.js';
import { LRUCache } from 'lru-cache';

// --- FUNGSI SCHEDULER ULANG TAHUN (DARI KODE ANDA) ---
function scheduleBirthdayCheck(connection, logger) {
  const now = new Date();
  const nextRun = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7, 0, 0, 0);
  if (nextRun <= now) nextRun.setDate(nextRun.getDate() + 1);
  const delay = nextRun - now;

  setTimeout(async () => {
    try {
      const { userCache } = getCaches();
      const today = new Date();
      for (const [userId, userData] of userCache.entries()) {
        const profile = userData.profile || {};
        if (profile.birthdate && profile.birthdayNotify) {
          const dob = new Date(profile.birthdate);
          if (dob.getMonth() === today.getMonth() && dob.getDate() === today.getDate()) {
            const jid = `${userId}@s.whatsapp.net`;
            await connection.sock.sendMessage(jid, {
              text: `🎉 Selamat ulang tahun, *${profile.name || 'Sahabat'}*! 🥳\nSemoga hari ini penuh kebahagiaan dan berkah.`
            });
          }
        }
      }
    } catch (err) {
      logger.error({ err }, 'Error saat cek ulang tahun');
    }
    scheduleBirthdayCheck(connection, logger);
  }, delay).unref();
}

export class EventHandler {
  constructor({ logger, connection, sessionManager }) {
    this.logger = logger;
    this.connection = connection;
    this.sessionManager = sessionManager;
    this.pluginManager = new PluginManager(logger);
    this.commandStats = new Map();
    this.processedMessages = new LRUCache({ max: 100, ttl: 1000 * 20 });
    this.metrics = { received: 0, handled: 0, duplicates: 0, errors: 0 };

    setInterval(() => {
      if (Object.values(this.metrics).some(v => v > 0)) {
        this.logger.info(`[METRICS] recv=${this.metrics.received}, handled=${this.metrics.handled}, dup=${this.metrics.duplicates}, err=${this.metrics.errors}`);
        this.metrics = { received: 0, handled: 0, duplicates: 0, errors: 0 };
      }
    }, 60000).unref();
  }

  async initialize() {
    await this.pluginManager.loadPlugins('./plugins');
    for (const cmd of this.pluginManager.getCommandList()) {
      if (!this.commandStats.has(cmd.name)) {
        this.commandStats.set(cmd.name, { hits: 0, totalTimeNs: 0n, lastTimeNs: 0n });
      }
    }
    this.connection.ev.on('messages.upsert', this.handleMessage.bind(this));
    scheduleBirthdayCheck(this.connection, this.logger);
    this.logger.info(`EventHandler siap. Prefixes: [${this.pluginManager.prefixes.join(', ')}]`);
  }

  async handleMessage(m) {
    const msgRaw = m.messages[0];
    if (!msgRaw?.message || msgRaw.key.fromMe) return;

    this.metrics.received++;
    /*const key = `${msgRaw.key.id}:${msgRaw.key.participant || ''}`;
    if (this.processedMessages.has(key)) {
      this.metrics.duplicates++;
      return;
    }
    this.processedMessages.set(key, true);*/

    const msg = await Serialize(msgRaw, this.connection.sock);

    if (msg.sender) {
      const userId = msg.sender.split('@')[0];
      const userData = getUser(userId);
      userData.profile.lastActive = Date.now();
      if (msgRaw.pushName && !userData.profile.name) userData.profile.name = msgRaw.pushName;
      saveUser(userId, userData);
    }

    try {
      const isSessionHandled = await this.sessionManager.findAndExecuteSession(msg, this);
      if (isSessionHandled) {
        this.metrics.handled++;
        return; // Ini akan menghentikan bot mengirim "Pilihan tidak valid"
      }
    } catch (err) {
      this.metrics.errors++;
      this.logger.error({ err }, 'Error session handler');
      return;
    }

    if (msg.is.group) {
      const groupData = getGroup(msg.from);

      // Inisialisasi jika belum ada
      if (!groupData.message_count) {
        groupData.message_count = { total: 0, users: {} };
      }

      groupData.message_count.total = (groupData.message_count.total || 0) + 1;
      groupData.message_count.users[msg.sender] = (groupData.message_count.users[msg.sender] || 0) + 1;
      
      saveGroup(msg.from, groupData);

      if (groupData.settings?.antilink && /https?:\/\/\S+/gi.test(msg.body)) {
        const sender = groupData.participants[msg.sender];
        if (sender?.admin !== 'admin' && sender?.admin !== 'superadmin') {
          this.logger.info(`[Anti-Link] Menghapus link dari ${msg.sender}`);
          await this.connection.sock.sendMessage(msg.from, { delete: msg.key });
          return;
        }
      }
    }

    if (!msg.body) return;
    const parsed = this.pluginManager.parseCommand(msg.body);
    if (!parsed) return;

    const { command: cmdObj, prefix, body: commandBody } = parsed;
    msg.body = commandBody;
    this.logger.debug(`Menjalankan perintah '${cmdObj.name}' dari ${msg.sender}`);

    let result;
    const start = process.hrtime.bigint();
    try {
      if (cmdObj.useWorker) {
        result = await runInWorker(cmdObj.filePath, [msg, { eventHandler: null }]);
      } else {
        result = await cmdObj.run(msg, { eventHandler: this });
      }
      this.metrics.handled++;
    } catch (err) {
      this.metrics.errors++;
      this.logger.error({ err, command: cmdObj.name }, 'Gagal mengeksekusi command');
    } finally {
      // Ini adalah blok statistik lengkap dari kode Anda.
      const end = process.hrtime.bigint();
      const stats = this.commandStats.get(cmdObj.name);
      if (stats) {
        stats.hits++;
        stats.totalTimeNs += end - start;
        stats.lastTimeNs = end - start;
        this.commandStats.set(cmdObj.name, stats);
      }
    }

    try {
      if (result && typeof result === 'string') {
        await this.connection.sock.sendMessage(msg.sender, { text: result });
      }
    } catch (err) {
      this.metrics.errors++;
      this.logger.error({ err, command: cmdObj.name }, 'Gagal mengirim balasan');
    }
  }
}
