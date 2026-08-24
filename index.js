const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const pino = require('pino');

const app = express();
const PORT = process.env.PORT || 3000;

let currentPairingCode = "جاري الانتظار...";
let botSocket = null;

app.use(express.json());

app.get('/', (req, res) => {
    res.send(`
        <div style="font-family: Arial; text-align: center; margin-top: 50px;">
            <h2>🚀 حالة بوت الواتساب</h2>
            <p style="font-size: 24px;">رمز الاقتران الحالي: <b style="color: green;">${currentPairingCode}</b></p>
            <p>قم بتحديث الصفحة للحصول على أحدث رمز.</p>
        </div>
    `);
});

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    const { version } = await fetchLatestBaileysVersion();

    botSocket = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: ["Ubuntu", "Chrome", "20.0.04"]
    });

    botSocket.ev.on('creds.update', saveCreds);

    botSocket.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;

        if (connection === 'open') {
            console.log('✅ تم الاتصال بنجاح!');
            currentPairingCode = "تم الربط بنجاح! البوت يعمل الآن.";
        } else if (connection === 'close') {
            const statusCode = (lastDisconnect?.error instanceof Boom)
                ? lastDisconnect.error.output?.statusCode
                : null;

            if (statusCode !== DisconnectReason.loggedOut) {
                console.log('⚠️ الاتصال انقطع، إعادة محاولة بعد 3 ثواني...');
                setTimeout(startBot, 3000);
            }
        }
    });

    if (!botSocket.authState.creds.registered) {
        setTimeout(async () => {
            try {
                const phoneNumber = "967771498472";
                const code = await botSocket.requestPairingCode(phoneNumber);
                currentPairingCode = code;
                console.log(`\n🔑 PAIRING CODE: [ ${code} ]\n`);
            } catch (err) {
                console.error('خطأ في طلب الرمز:', err.message);
            }
        }, 6000);
    }

    botSocket.ev.on('messages.upsert', async (m) => {
        try {
            const msg = m.messages[0];
            if (!msg.message || msg.key.fromMe) return;

            const from = msg.key.remoteJid;
            const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();

            if (text.toLowerCase() === 'مرحبا' || text.toLowerCase() === 'هلا') {
                await botSocket.sendMessage(from, { text: 'أهلاً بك! أنا بوت الرد التلقائي.' }, { quoted: msg });
            }
        } catch (error) {
            console.error('خطأ معالجة الرسالة:', error);
        }
    });
}

app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    startBot();
});
