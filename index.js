const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

let pairingCode = "جاري جلب الرمز...";

app.get('/', (req, res) => {
    res.send(`
        <div style="font-family: Arial, sans-serif; text-align: center; margin-top: 50px;">
            <h2>🚀 حالة اقتران الواتساب</h2>
            <hr style="width: 40%; margin: 20px auto;">
            <p style="font-size: 18px;">الرمز الخاص بالرقم <b style="color: #075e54;">967771498472</b>:</p>
            <h1 style="font-size: 40px; color: #128c7e; letter-spacing: 4px; background: #e0f2f1; display: inline-block; padding: 12px 24px; border-radius: 10px; border: 2px dashed #00897b;">
                ${pairingCode}
            </h1>
            <p style="color: #666; margin-top: 15px;">أدخل الرمز فوراً في الواتساب قبل انتهائه.</p>
        </div>
    `);
});

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: ["Mac OS", "Chrome", "121.0.0.0"],
        connectTimeoutMs: 60000,
        keepAliveIntervalMs: 15000
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;

        if (connection === 'open') {
            pairingCode = "تم الربط بنجاح! البوت يعمل الآن 🎉";
            console.log('✅ تم الاتصال بنجاح!');
        } else if (connection === 'close') {
            console.log('⚠️ انقطع الاتصال، جاري إعادة المحاولة...');
            setTimeout(startBot, 3000);
        }
    });

    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                // إزالة الصفر الأول أو الرموز عند الطلب
                const code = await sock.requestPairingCode("967771498472");
                pairingCode = code;
                console.log(`🔑 PAIRING CODE: ${code}`);
            } catch (err) {
                console.error("خطأ جلب الرمز:", err.message);
                pairingCode = "إعاده تنشيط... أعد تحديث الصفحة";
            }
        }, 4000);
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
    console.log(`🚀 Server running on port ${PORT}`);
    startBot();
});
