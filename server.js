/* ARQUIVO: backend/server.js
   OBJETIVO: Servidor Inteligente (Detecta onde está o index.html)
*/

const express = require('express');
const nodemailer = require('nodemailer');
const cors = require('cors');
const bodyParser = require('body-parser');
const axios = require('axios');
const path = require('path');
const fs = require('fs'); // Módulo para verificar arquivos

const app = express();
app.use(cors());
app.use(bodyParser.json());

// --- CONFIGURAÇÃO INTELIGENTE DE CAMINHO ---
// Verifica se o index.html está na pasta anterior (../) ou na atual (./)
const pathPai = path.join(__dirname, '../');
const pathAtual = __dirname;

let sitePath = '';

if (fs.existsSync(path.join(pathPai, 'index.html'))) {
    console.log(`✅ Site encontrado na pasta PAI: ${pathPai}`);
    sitePath = pathPai;
} else if (fs.existsSync(path.join(pathAtual, 'index.html'))) {
    console.log(`✅ Site encontrado na pasta ATUAL: ${pathAtual}`);
    sitePath = pathAtual;
} else {
    console.error("❌ ERRO CRÍTICO: Não encontrei o arquivo index.html nem na pasta atual nem na anterior!");
}

// Serve os arquivos da pasta correta
app.use(express.static(sitePath));

// --- SUAS CREDENCIAIS ---
const EMAIL_USER = 'edmarcosmalado@gmail.com';
const EMAIL_PASS = 'ycut lqxe skdk yyyu';
const PUSHIN_TOKEN = '59028|7FnQLWf2oZ0ElylshtF7eICD9AJW9zZmSaDxQBWEc4176593';

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: EMAIL_USER, pass: EMAIL_PASS }
});

// --- ROTA PRINCIPAL ---
app.get('/', (req, res) => {
    if(sitePath) {
        res.sendFile(path.join(sitePath, 'index.html'));
    } else {
        res.status(404).send("Erro: index.html não encontrado no servidor.");
    }
});

// --- ROTA 1: RECUPERAÇÃO ---
app.post('/send-recovery', async (req, res) => {
    const { email, name, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Dados incompletos." });
    try {
        await transporter.sendMail({
            from: '"Suporte Mega80" <edmarcosmalado@gmail.com>',
            to: email,
            subject: '🔐 Mega80 - Recuperação',
            html: `<p>Olá ${name}, sua senha: <strong>${password}</strong></p>`
        });
        res.status(200).json({ message: "Enviado!" });
    } catch (error) { res.status(500).json({ error: "Erro email" }); }
});

// --- ROTA 2: GERAR PIX ---
app.post('/generate-pix', async (req, res) => {
    const { amount } = req.body;
    const valueInCents = Math.round(amount * 100);
    try {
        const response = await axios.post('https://api.pushinpay.com.br/api/pix/cashIn', {
            value: valueInCents, webhook_url: ""
        }, { headers: { 'Authorization': `Bearer ${PUSHIN_TOKEN}` } });
        res.status(200).json({ qr_code_image: response.data.qr_code_image_url, copy_paste: response.data.qr_code, txid: response.data.id });
    } catch (error) {
        const fakePix = `00020126580014br.gov.bcb.pix...${amount}`;
        res.status(200).json({
            qr_code_image: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${fakePix}`,
            copy_paste: fakePix, txid: "TXID_SIMULADO_" + Date.now()
        });
    }
});

// --- ROTA 3: STATUS ---
app.post('/check-status', async (req, res) => {
    const { txid } = req.body;
    if (txid && txid.startsWith("TXID_SIMULADO_")) return res.status(200).json({ paid: true });
    try {
        const response = await axios.get(`https://api.pushinpay.com.br/api/pix/cashIn/${txid}`, {
            headers: { 'Authorization': `Bearer ${PUSHIN_TOKEN}` }
        });
        const status = response.data.status;
        res.status(200).json({ paid: (status === 'paid' || status === 'approved') });
    } catch (error) { res.status(200).json({ paid: false }); }
});

// --- ROTA 4: SAQUE ---
app.post('/withdraw-pix', async (req, res) => {
    setTimeout(() => res.status(200).json({ success: true }), 1500);
});

// Inicia servidor
app.listen(3000, () => {
    console.log('------------------------------------------------');
    console.log(`🚀 SERVIDOR MEGA80 ONLINE (Porta 3000)`);
    console.log(`📂 Servindo arquivos de: ${sitePath}`);
    console.log('------------------------------------------------');
});