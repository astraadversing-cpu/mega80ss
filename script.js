document.addEventListener('DOMContentLoaded', () => {

    // Config Server
    const SERVER_URL = ''; 

    // --- LÓGICA DO MENU MOBILE ---
    const menuBtn = document.querySelector('.menu-toggle');
    const sidebar = document.querySelector('.sidebar');
    
    // Cria o fundo escuro (Overlay) se não existir
    let overlay = document.querySelector('.sidebar-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'sidebar-overlay';
        document.body.appendChild(overlay);
    }

    // Abrir Menu
    if (menuBtn) {
        menuBtn.addEventListener('click', (e) => {
            e.stopPropagation(); // Evita bugs de clique
            sidebar.classList.toggle('active');
            overlay.classList.toggle('active');
        });
    }

    // Fechar ao clicar no fundo escuro
    overlay.addEventListener('click', () => {
        sidebar.classList.remove('active');
        overlay.classList.remove('active');
    });

    // Fechar ao clicar em um link
    const navLinks = document.querySelectorAll('.nav-item');
    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            if (window.innerWidth <= 900) {
                sidebar.classList.remove('active');
                overlay.classList.remove('active');
            }
        });
    });

    // --- RESTO DO CÓDIGO (BANCO DE DADOS, PAGAMENTOS, ETC) ---
    
    const DB = {
        getUsers: () => JSON.parse(localStorage.getItem('mega80_users')) || {},
        saveUsers: (users) => localStorage.setItem('mega80_users', JSON.stringify(users)),
        findUser: (email) => DB.getUsers()[email],
        createUser: (email, pass, name) => {
            const users = DB.getUsers();
            if (users[email]) return false;
            users[email] = { name: name, pass: pass, balance: 0.00, history: [], avatar: null };
            DB.saveUsers(users);
            return users[email];
        },
        updateBalance: (email, newBalance) => {
            const users = DB.getUsers();
            if (users[email]) {
                users[email].balance = newBalance;
                DB.saveUsers(users);
            }
        },
        updateAvatar: (email, avatarBase64) => {
            const users = DB.getUsers();
            if (users[email]) {
                users[email].avatar = avatarBase64;
                DB.saveUsers(users);
            }
        }
    };

    const els = {
        gate: document.getElementById('access-gate'),
        app: document.getElementById('app-interface'),
        depositModal: document.getElementById('deposit-modal'),
        balanceDisplay: document.getElementById('user-balance'),
        toast: document.getElementById('toast'),
        toastMsg: document.getElementById('toast-msg'),
        loginEmail: document.getElementById('login-email'),
        loginPass: document.getElementById('login-pass'),
        regName: document.getElementById('reg-name'),
        regEmail: document.getElementById('reg-email'),
        regPass: document.getElementById('reg-pass')
    };

    let currentUserEmail = null;
    let pendingDepositAmount = 0;

    function checkSession() {
        const session = localStorage.getItem('mega80_current_session');
        if (session) {
            const user = DB.findUser(session);
            if (user) {
                currentUserEmail = session;
                unlockApp(user);
                return;
            }
        }
        lockApp();
    }

    function unlockApp(user) {
        els.gate.style.display = 'none'; 
        els.app.style.display = 'block'; // IMPORTANTE PARA MOBILE: BLOCK
        if(window.innerWidth > 900) els.app.style.display = 'grid'; // Grid só no PC

        updateBalanceUI(user.balance);
        updateProfileUI(user);
        startTicker();
    }

    function lockApp() {
        els.gate.style.display = 'flex'; 
        els.app.style.display = 'none'; 
        currentUserEmail = null;
    }

    function updateBalanceUI(amount) {
        const displays = document.querySelectorAll('#user-balance');
        displays.forEach(el => {
            el.innerText = amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
        });
        const wDisplay = document.getElementById('withdraw-available-balance');
        if(wDisplay) wDisplay.innerText = amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }

    function updateProfileUI(user) {
        const topAvatar = document.getElementById('topbar-avatar');
        const topIcon = document.getElementById('topbar-icon');
        const largeAvatar = document.getElementById('profile-display-large');
        const largeIcon = document.getElementById('profile-icon-large');

        if (user.avatar) {
            if(topAvatar) { topAvatar.src = user.avatar; topAvatar.style.display = 'block'; topIcon.style.display = 'none'; }
            if(largeAvatar) { largeAvatar.src = user.avatar; largeAvatar.style.display = 'block'; largeIcon.style.display = 'none'; }
        } else {
            if(topAvatar) { topAvatar.style.display = 'none'; topIcon.style.display = 'block'; }
            if(largeAvatar) { largeAvatar.style.display = 'none'; largeIcon.style.display = 'block'; }
        }

        if(document.getElementById('profile-name')) document.getElementById('profile-name').value = user.name;
        if(document.getElementById('profile-email')) document.getElementById('profile-email').value = currentUserEmail;
    }

    window.handleProfileUpload = (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onloadend = function() {
            DB.updateAvatar(currentUserEmail, reader.result);
            updateProfileUI(DB.findUser(currentUserEmail));
            showToast("Foto atualizada!");
        };
        reader.readAsDataURL(file);
    };

    /* CARTEIRA E APOSTAS */
    const depositStep1 = document.getElementById('deposit-step-1');
    const depositStep2 = document.getElementById('deposit-step-2');
    const depositInput = document.getElementById('deposit-amount');
    const qrImg = document.getElementById('pix-qr-img');
    const pixHashInput = document.getElementById('pix-hash');
    const displayPixValue = document.getElementById('display-pix-value');
    const pixTxidInput = document.getElementById('pix-txid'); 
    const btnConfirmPayment = document.getElementById('btn-confirm-payment');

    const withdrawSection = document.getElementById('wallet-withdraw-section');
    const depositSection = document.getElementById('wallet-deposit-section');
    const tabDeposit = document.getElementById('tab-deposit');
    const tabWithdraw = document.getElementById('tab-withdraw');

    document.getElementById('openDeposit').addEventListener('click', () => { backToStep1(); els.depositModal.classList.add('active'); switchWalletMode('deposit'); });
    document.getElementById('closeDeposit').addEventListener('click', () => els.depositModal.classList.remove('active'));
    document.getElementById('btn-cta-deposit').addEventListener('click', () => { backToStep1(); els.depositModal.classList.add('active'); switchWalletMode('deposit'); });

    window.setVal = (val) => depositInput.value = val;

    window.switchWalletMode = (mode) => {
        if(mode === 'deposit') {
            depositSection.style.display = 'block'; withdrawSection.style.display = 'none';
            tabDeposit.classList.add('active'); tabDeposit.style.background = 'var(--bg-card)'; tabDeposit.style.color = '#fff';
            tabWithdraw.classList.remove('active'); tabWithdraw.style.background = 'transparent'; tabWithdraw.style.color = '#888';
        } else {
            depositSection.style.display = 'none'; withdrawSection.style.display = 'block';
            tabWithdraw.classList.add('active'); tabWithdraw.style.background = 'var(--bg-card)'; tabWithdraw.style.color = '#fff';
            tabDeposit.classList.remove('active'); tabDeposit.style.background = 'transparent'; tabDeposit.style.color = '#888';
            updateBalanceUI(DB.findUser(currentUserEmail).balance);
        }
    };

    window.goToPixStep = async () => {
        const val = parseFloat(depositInput.value);
        if(!val || val <= 0) return showToast("Valor inválido.");
        pendingDepositAmount = val;
        
        const btn = document.querySelector('.btn-deposit-confirm');
        const oldTxt = btn.innerText;
        btn.disabled = true; btn.innerText = "CONECTANDO...";

        try {
            const res = await fetch(`${SERVER_URL}/generate-pix`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount: val })
            });
            if (!res.ok) throw new Error("Erro Servidor");
            const data = await res.json();

            if(data.qr_code_image) qrImg.src = data.qr_code_image;
            pixHashInput.value = data.copy_paste;
            pixTxidInput.value = data.txid; 
            displayPixValue.innerText = val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

            depositStep1.style.display = 'none'; depositStep2.style.display = 'block';
        } catch (error) { showToast("Erro conexão servidor."); } 
        finally { btn.disabled = false; btn.innerText = oldTxt; }
    };

    window.backToStep1 = () => {
        depositStep1.style.display = 'block'; depositStep2.style.display = 'none';
        btnConfirmPayment.disabled = false; btnConfirmPayment.innerHTML = '<i class="fas fa-sync-alt"></i> VERIFICAR';
        pixTxidInput.value = ""; 
    };

    window.copyPixCode = () => { pixHashInput.select(); document.execCommand('copy'); showToast("Copiado!"); };

    window.verifyPayment = async () => {
        const txid = pixTxidInput.value;
        if(!txid) return showToast("Erro: TXID ausente.");
        btnConfirmPayment.disabled = true; btnConfirmPayment.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Verificando...';

        try {
            const res = await fetch(`${SERVER_URL}/check-status`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ txid: txid })
            });
            const data = await res.json();
            if (data.paid === true) {
                const user = DB.findUser(currentUserEmail);
                user.balance += pendingDepositAmount;
                DB.updateBalance(currentUserEmail, user.balance);
                updateBalanceUI(user.balance);
                showToast(`Pagamento APROVADO! +R$ ${pendingDepositAmount}`);
                setTimeout(() => { els.depositModal.classList.remove('active'); backToStep1(); depositInput.value = "50"; }, 1500);
            } else { showToast("Pagamento pendente..."); }
        } catch (error) { showToast("Erro ao verificar."); }
        finally { setTimeout(() => { btnConfirmPayment.disabled = false; btnConfirmPayment.innerHTML = '<i class="fas fa-sync-alt"></i> VERIFICAR'; }, 2000); }
    };

    window.performWithdraw = async () => {
        const type = document.getElementById('withdraw-type').value;
        const key = document.getElementById('withdraw-key').value.trim();
        const amount = parseFloat(document.getElementById('withdraw-amount').value);
        const btn = document.getElementById('btn-request-withdraw');

        if(!key || !amount || amount < 10) return showToast("Dados inválidos (Mín R$ 10).");
        const user = DB.findUser(currentUserEmail);
        if(user.balance < amount) return showToast("Saldo insuficiente.");

        btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> PROCESSANDO...';

        try {
            const res = await fetch(`${SERVER_URL}/withdraw-pix`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount: amount, pixKey: key, pixKeyType: type, name: user.name })
            });
            const data = await res.json();
            if(res.ok && data.success) {
                user.balance -= amount;
                DB.updateBalance(currentUserEmail, user.balance);
                updateBalanceUI(user.balance);
                showToast("Saque enviado!");
                setTimeout(() => els.depositModal.classList.remove('active'), 2000);
            } else { showToast("Erro no saque."); }
        } catch (error) { showToast("Erro conexão."); }
        finally { btn.disabled = false; btn.innerHTML = 'SOLICITAR SAQUE'; }
    };

    window.switchAuth = (type) => {
        const loginForm = document.getElementById('login-form');
        const regForm = document.getElementById('register-form');
        const tabs = document.querySelectorAll('.auth-tab');
        if (type === 'login') {
            loginForm.style.display = 'block'; regForm.style.display = 'none';
            tabs[0].classList.add('active'); tabs[1].classList.remove('active');
        } else {
            loginForm.style.display = 'none'; regForm.style.display = 'block';
            tabs[0].classList.remove('active'); tabs[1].classList.add('active');
        }
    };

    window.performLogin = () => {
        const email = els.loginEmail.value.trim();
        const pass = els.loginPass.value.trim();
        if(!email || !pass) return showToast("Preencha tudo.");
        const user = DB.findUser(email);
        if (user && user.pass === pass) {
            localStorage.setItem('mega80_current_session', email);
            currentUserEmail = email;
            unlockApp(user);
        } else { showToast("Dados incorretos."); }
    };

    window.performRegister = () => {
        const name = els.regName.value.trim();
        const email = els.regEmail.value.trim();
        const pass = els.regPass.value.trim();
        if(!name || !email || !pass) return showToast("Preencha tudo.");
        const newUser = DB.createUser(email, pass, name);
        if (newUser) {
            localStorage.setItem('mega80_current_session', email);
            currentUserEmail = email;
            unlockApp(newUser);
        } else { showToast("Email já cadastrado."); }
    };

    window.logout = () => { localStorage.removeItem('mega80_current_session'); lockApp(); };

    window.navigateTo = (screen) => {
        const views = { home: 'view-home', live: 'view-live', profile: 'view-profile' };
        const navs = { home: 'nav-home', live: 'nav-live', profile: 'nav-profile' };
        
        Object.values(views).forEach(id => document.getElementById(id).style.display = 'none');
        Object.values(navs).forEach(id => { if(document.getElementById(id)) document.getElementById(id).classList.remove('active'); });

        if(views[screen]) document.getElementById(views[screen]).style.display = 'block';
        if(navs[screen] && document.getElementById(navs[screen])) document.getElementById(navs[screen]).classList.add('active');
    };

    function startTicker() {
        const ticker = document.getElementById('ticker-content');
        if(!ticker) return;
        const data = [{n:"Lucas",v:480,g:"Crash"},{n:"Ana",v:1200,g:"Slots"}];
        ticker.innerHTML = ''; 
        [...data, ...data, ...data].forEach(d => {
            const div = document.createElement('div');
            div.className = 'ticker-item';
            div.innerHTML = `<i class="fas fa-trophy"></i> ${d.n} ganhou <strong>R$ ${d.v}</strong>`;
            ticker.appendChild(div);
        });
    }

    function showToast(msg) {
        els.toastMsg.innerText = msg; els.toast.classList.add('show');
        setTimeout(() => els.toast.classList.remove('show'), 3000);
    }

    // Inicialização
    checkSession();
});