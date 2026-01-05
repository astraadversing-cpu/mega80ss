/* ARQUIVO: script-crash.js
   OBJETIVO: Lógica do jogo Crash integrada à Carteira do Usuário (Pushin Pay Balance)
*/

document.addEventListener('DOMContentLoaded', () => {

    /* --- 1. CONEXÃO COM O BANCO DE DADOS (Igual ao script.js) --- */
    const DB = {
        getUsers: () => JSON.parse(localStorage.getItem('mega80_users')) || {},
        saveUsers: (users) => localStorage.setItem('mega80_users', JSON.stringify(users)),
        findUser: (email) => DB.getUsers()[email],
        updateBalance: (email, newBalance) => {
            const users = DB.getUsers();
            if (users[email]) {
                users[email].balance = newBalance;
                DB.saveUsers(users);
                return users[email].balance;
            }
            return 0;
        }
    };

    /* --- 2. ELEMENTOS E ESTADO DO JOGO --- */
    const els = {
        balance: document.getElementById('game-balance'),
        betInput: document.getElementById('bet-amount'),
        btnAction: document.getElementById('btn-action'),
        multiplier: document.getElementById('multiplier-display'),
        canvas: document.getElementById('crash-canvas'),
        history: document.getElementById('history-bar'),
        toast: document.getElementById('game-toast'),
        toastMsg: document.getElementById('toast-msg')
    };

    let currentUserEmail = localStorage.getItem('mega80_current_session');
    let currentUser = null;
    
    // Variáveis do Jogo
    let gameRunning = false;
    let currentMultiplier = 1.00;
    let crashPoint = 0;
    let betAmount = 0;
    let intervalId = null;
    
    // Canvas Context
    const ctx = els.canvas.getContext('2d');
    let canvasWidth, canvasHeight;

    /* --- 3. INICIALIZAÇÃO E VERIFICAÇÃO --- */
    function init() {
        if (!currentUserEmail) {
            alert("Faça login para jogar.");
            window.location.href = 'index.html';
            return;
        }

        currentUser = DB.findUser(currentUserEmail);
        if (!currentUser) {
            window.location.href = 'index.html';
            return;
        }

        updateBalanceUI();
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
        
        // Atualiza botão com valor inicial
        updateButtonText();
        els.betInput.addEventListener('input', updateButtonText);
    }

    function updateBalanceUI() {
        // Recarrega do storage para garantir sincronia
        currentUser = DB.findUser(currentUserEmail);
        els.balance.innerText = currentUser.balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }

    function updateButtonText() {
        const val = parseFloat(els.betInput.value) || 0;
        if (!gameRunning) {
            els.btnAction.innerText = `APOSTAR (R$ ${val.toFixed(2)})`;
        }
    }

    window.adjustBet = (factor) => {
        let val = parseFloat(els.betInput.value) || 0;
        val = val * factor;
        if (val < 1) val = 1;
        els.betInput.value = val.toFixed(2);
        updateButtonText();
    };

    /* --- 4. LÓGICA DO JOGO (GAME LOOP) --- */
    
    els.btnAction.addEventListener('click', () => {
        if (gameRunning) {
            cashOut(); // Se estiver rodando, botão serve para sacar
        } else {
            startGame(); // Se estiver parado, botão serve para apostar
        }
    });

    function startGame() {
        const bet = parseFloat(els.betInput.value);
        
        // Validações Financeiras
        if (isNaN(bet) || bet <= 0) return showToast("Valor inválido.");
        if (bet > currentUser.balance) return showToast("Saldo insuficiente. Deposite!");

        // DEDUZ O SALDO IMEDIATAMENTE (Como uma casa real)
        const newBalance = currentUser.balance - bet;
        DB.updateBalance(currentUserEmail, newBalance);
        updateBalanceUI(); // Atualiza visual

        // Configura Jogo
        betAmount = bet;
        gameRunning = true;
        currentMultiplier = 1.00;
        els.multiplier.classList.remove('crashed');
        els.multiplier.style.color = "#fff";
        
        // Define ponto de Crash (Algoritmo simples)
        // Chance de 30% de crashar instantaneamente (House Edge)
        // Caso contrário, gera randomicamente
        crashPoint = (Math.random() * 0.3) < 0.1 ? 1.00 : (Math.random() * 5) + 1.1; 
        if(Math.random() > 0.95) crashPoint = 10 + Math.random() * 20; // Raros momentos de alta

        // Muda botão para Cashout
        els.btnAction.className = "btn-action btn-cashout";
        els.btnAction.innerText = "SACAR AGORA";
        els.btnAction.style.display = "block"; // Garante display
        els.betInput.disabled = true;

        // Inicia Loop
        drawGraph(0); // Reseta gráfico
        let progress = 0;
        
        intervalId = setInterval(() => {
            currentMultiplier += 0.01 + (currentMultiplier * 0.008); // Crescimento exponencial suave
            progress += 2;

            els.multiplier.innerText = currentMultiplier.toFixed(2) + "x";
            drawGraph(progress);

            // Verifica Colisão (Crash)
            if (currentMultiplier >= crashPoint) {
                crashGame();
            }
        }, 50); // 20 FPS aprox para o loop
    }

    function cashOut() {
        if (!gameRunning) return;

        // PARAR E PAGAR
        clearInterval(intervalId);
        gameRunning = false;

        const winAmount = betAmount * currentMultiplier;
        const profit = winAmount - betAmount;

        // ATUALIZA SALDO REAL (PUSHIN PAY / CARTEIRA)
        const newBalance = currentUser.balance + winAmount;
        DB.updateBalance(currentUserEmail, newBalance);
        updateBalanceUI();

        // Feedback Visual
        els.multiplier.style.color = "#00ff41";
        els.btnAction.className = "btn-action btn-bet";
        els.btnAction.innerText = "GANHOU R$ " + winAmount.toFixed(2);
        showToast(`VOCÊ GANHOU R$ ${winAmount.toFixed(2)}!`);
        
        addToHistory(currentMultiplier.toFixed(2), 'win');
        
        setTimeout(() => {
            resetGameUI();
        }, 3000);
    }

    function crashGame() {
        clearInterval(intervalId);
        gameRunning = false;

        // Feedback Visual de Perda
        els.multiplier.innerText = crashPoint.toFixed(2) + "x";
        els.multiplier.classList.add('crashed');
        
        els.btnAction.className = "btn-action btn-bet";
        els.btnAction.innerText = "CRASHED!";
        
        // Como já descontamos na entrada, não precisa fazer nada no DB. O dinheiro ficou pra casa.
        
        addToHistory(crashPoint.toFixed(2), 'loss');

        setTimeout(() => {
            resetGameUI();
        }, 3000);
    }

    function resetGameUI() {
        els.betInput.disabled = false;
        updateButtonText();
        drawGraph(0); // Limpa tela
        els.multiplier.innerText = "1.00x";
        els.multiplier.classList.remove('crashed');
        els.multiplier.style.color = "#fff";
    }

    /* --- 5. GRÁFICOS E UI --- */
    function resizeCanvas() {
        canvasWidth = els.canvas.parentElement.offsetWidth;
        canvasHeight = els.canvas.parentElement.offsetHeight;
        els.canvas.width = canvasWidth;
        els.canvas.height = canvasHeight;
    }

    function drawGraph(progress) {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        
        // Linha simples simulando o foguete subindo
        ctx.beginPath();
        ctx.moveTo(0, canvasHeight);
        
        // Curva Bezier simples para simular subida
        const x = Math.min(progress, canvasWidth);
        const y = canvasHeight - (Math.pow(progress, 1.2) / 5); // Curva exponencial

        ctx.lineTo(x, y);
        ctx.strokeStyle = "#00ff41";
        ctx.lineWidth = 4;
        ctx.stroke();

        // Foguete na ponta
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
    }

    function addToHistory(value, type) {
        const item = document.createElement('div');
        item.innerText = value + "x";
        item.style.padding = "5px 10px";
        item.style.borderRadius = "4px";
        item.style.fontSize = "0.8rem";
        item.style.fontWeight = "bold";
        item.style.color = "#fff";
        item.style.background = type === 'win' ? '#00ff41' : '#333';
        
        els.history.prepend(item);
        if (els.history.children.length > 8) els.history.lastChild.remove();
    }

    function showToast(msg) {
        els.toastMsg.innerText = msg;
        els.toast.classList.add('show');
        setTimeout(() => els.toast.classList.remove('show'), 3000);
    }

    // Start
    init();
});