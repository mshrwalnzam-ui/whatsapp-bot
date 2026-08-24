const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const pino = require('pino');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/', (req, res) => {
    res.send('🚀 WhatsApp Bot Server is Running Online!');
});

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');

    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: Browsers.macOS('Desktop')
    });

    sock.ev.on('creds.update', saveCreds);

    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                const phoneNumber = "967733008847";
                console.log('⏳ Requesting pairing code...');
                const code = await sock.requestPairingCode(phoneNumber);
                console.log(`\n========================================`);
                console.log(`🔑 PAIRING CODE: [ ${code} ]`);
                console.log(`========================================\n`);
            } catch (err) {
                console.error('Error fetching code:', err.message);
            }
        }, 10000);
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;

        if (connection === 'open') {
            console.log('✅ WhatsApp Bot connected successfully!');
        } else if (connection === 'close') {
            const statusCode = (lastDisconnect?.error instanceof Boom)
                ? lastDisconnect.error.output?.statusCode
                : null;

            if (statusCode !== DisconnectReason.loggedOut) {
                console.log('⚠️ Connection lost, retrying in 5 seconds...');
                setTimeout(startBot, 5000);
            }
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        try {
            const msg = m.messages[0];
            if (!msg.message || msg.key.fromMe) return;

            const from = msg.key.remoteJid;
            const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();

            console.log(`[Message from ${from}]: ${text}`);

            if (text.toLowerCase() === 'مرحبا' || text.toLowerCase() === 'هلا') {
                await sock.sendMessage(from, { text: 'أهلاً بك! أنا بوت الرد التلقائي.' }, { quoted: msg });
            }
        } catch (error) {
            console.error('Message processing error:', error);
        }
    });
}

app.listen(PORT, () => {
    console.log(`🚀 Server is listening on port ${PORT}`);
    startBot();
});
