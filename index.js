const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const pino = require('pino');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

let pairingCode = "جاري التوليد...";

app.get('/', (req, res) => {
    res.send(`<h1>🚀 بوت الواتساب يعمل!</h1><p>رمز الاقتران الحالي: <b>${pairingCode}</b></p>`);
});

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: ["Ubuntu", "Chrome", "20.0.04"],
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 0,
        keepAliveIntervalMs: 10000,
        emitOwnEvents: true,
        fireInitQueries: true
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;

        if (connection === 'open') {
            console.log('✅ تم الاتصال بنجاح!');
            pairingCode = "تم الربط بنجاح! البوت يعمل الآن.";
        } else if (connection === 'close') {
            const statusCode = (lastDisconnect?.error instanceof Boom)
                ? lastDisconnect.error.output?.statusCode
                : null;

            if (statusCode !== DisconnectReason.loggedOut) {
                console.log('⚠️ إعادة الاتصال...');
                setTimeout(startBot, 3000);
            }
        }
    });

    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                const phoneNumber = "967733008847";
                console.log('⏳ جاري طلب الرمز عبر خوادم إضافية...');
                const code = await sock.requestPairingCode(phoneNumber);
                pairingCode = code;
                console.log(`\n========================================`);
                console.log(`🔑 PAIRING CODE: [ ${code} ]`);
                console.log(`========================================\n`);
            } catch (err) {
                console.error('خطأ الرمز:', err.message);
            }
        }, 5000);
    }

    sock.ev.on('messages.upsert', async (m) => {
        try {
            const msg = m.messages[0];
            if (!msg.message || msg.key.fromMe) return;
            const from = msg.key.remoteJid;
            const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();

            if (text.toLowerCase() === 'مرحبا' || text.toLowerCase() === 'هلا') {
                await sock.sendMessage(from, { text: 'أهلاً بك! أنا بوت الرد التلقائي.' }, { quoted: msg });
            }
        } catch (error) {
            console.error('خطأ في الرسالة:', error);
        }
    });
}

app.listen(PORT, () => {
    console.log(`🚀 Server is listening on port ${PORT}`);
    startBot();
});
