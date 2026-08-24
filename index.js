const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const pino = require('pino');
const QRCode = require('qrcode');

const app = express();
const PORT = process.env.PORT || 3000;

let qrCodeImage = "";
let statusMessage = "جاري تحضير رمز الـ QR...";
let sock = null;

app.use(express.json());

app.get('/', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>ربط بوت الواتساب</title>
            <style>
                body { font-family: Tahoma, Arial, sans-serif; text-align: center; background: #f0f2f5; padding: 30px; }
                .card { background: white; padding: 30px; border-radius: 12px; max-width: 400px; margin: 0 auto; box-shadow: 0 4px 10px rgba(0,0,0,0.1); }
                h2 { color: #075e54; margin-bottom: 10px; }
                img { width: 250px; height: 250px; border: 2px solid #25d366; border-radius: 8px; margin: 15px 0; }
                .status { font-size: 16px; color: #555; }
            </style>
        </head>
        <body>
            <div class="card">
                <h2>🤖 ربط بوت الواتساب</h2>
                <p class="status">${statusMessage}</p>
                ${qrCodeImage ? `<img src="${qrCodeImage}" alt="QR Code"><p>افتح الواتساب 👈 الأجهزة المرتبطة 👈 ربط جهاز واعمسح الكود</p>` : ''}
            </div>
            <script>
                // إعادة تحميل تلقائية كل 5 ثواني في حال تغير الـ QR
                setTimeout(() => { location.reload(); }, 5000);
            </script>
        </body>
        </html>
    `);
});

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'fatal' }),
        browser: ["Ubuntu", "Chrome", "110.0.5563.64"]
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            qrCodeImage = await QRCode.toDataURL(qr);
            statusMessage = "امسح رمز الـ QR أدناه للربط:";
            console.log('📸 تم توليد رمز QR جديد!');
        }

        if (connection === 'open') {
            console.log('✅ تم الاتصال بنجاح بالواتساب!');
            qrCodeImage = "";
            statusMessage = "✅ تم الربط بنجاح! البوت يعمل الآن 24/7 🎉";
        } else if (connection === 'close') {
            const statusCode = (lastDisconnect?.error instanceof Boom)
                ? lastDisconnect.error.output?.statusCode
                : null;

            if (statusCode !== DisconnectReason.loggedOut) {
                console.log('⚠️ انقطع الاتصال، إعادة المحاولة...');
                setTimeout(startBot, 3000);
            } else {
                console.log('❌ تم تسجيل الخروج.');
                statusMessage = "تم تسجيل الخروج، يرجى إعادة التشغيل.";
            }
        }
    });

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
            console.error('خطأ في معالجة الرسالة:', error);
        }
    });
}

app.listen(PORT, () => {
    console.log(`🚀 السيرفر يعمل على المنفذ ${PORT}`);
    startBot();
});
