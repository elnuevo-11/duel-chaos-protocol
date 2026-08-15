const AudioContext = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioContext();

function playSound(type) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'click') {
        osc.frequency.setValueAtTime(400, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.05);
        osc.start(); osc.stop(audioCtx.currentTime + 0.05);
    } else if (type === 'win') {
        osc.frequency.setValueAtTime(600, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1200, audioCtx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.start(); osc.stop(audioCtx.currentTime + 0.3);
    }
}

let socket;
let myIndex = null;
let roomCode = null;

function connect() {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    socket = new WebSocket(`${protocol}//${location.host}`);

    socket.onopen = () => {
        document.getElementById('connection').className = 'online';
        document.getElementById('connection').textContent = '● ONLINE';
    };

    socket.onclose = () => {
        document.getElementById('connection').className = 'offline';
        document.getElementById('connection').textContent = '● OFFLINE';
        setTimeout(connect, 2000);
    };

    socket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        handleMessage(msg);
    };
}

connect();

function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}

const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const roomInput = document.getElementById('roomInput');
let mode = 'CREATE';

document.getElementById('createButton').onclick = () => {
    mode = 'CREATE';
    modalTitle.textContent = 'CREAR DUEL';
    roomInput.style.display = 'none';
    modal.classList.remove('hidden');
};

document.getElementById('joinButton').onclick = () => {
    mode = 'JOIN';
    modalTitle.textContent = 'UNIRSE A DUEL';
    roomInput.style.display = 'block';
    modal.classList.remove('hidden');
};

document.getElementById('closeModal').onclick = () => modal.classList.add('hidden');

document.getElementById('confirmButton').onclick = () => {
    playSound('click');
    const name = document.getElementById('playerName').value || 'PLAYER';
    if (mode === 'CREATE') {
        socket.send(JSON.stringify({ type: 'CREATE', name }));
    } else {
        const code = roomInput.value.trim();
        socket.send(JSON.stringify({ type: 'JOIN', name, code }));
    }
    modal.classList.add('hidden');
};

function handleMessage(msg) {
    switch (msg.type) {
        case 'ROOM_CREATED':
        case 'ROOM_JOINED':
            myIndex = msg.playerIndex;
            roomCode = msg.code;
            document.getElementById('roomCode').textContent = roomCode;
            showScreen('lobby');
            break;

        case 'PLAYERS_READY':
            document.getElementById('playerTwo').textContent = msg.players[1].name;
            document.getElementById('playerTwoStatus').textContent = 'READY';
            break;

        case 'ROUND_START':
            showScreen('game');
            document.getElementById('roundNumber').textContent = `0${msg.round}`;
            document.getElementById('challengeName').textContent = msg.challenge;
            document.getElementById('score1').textContent = msg.scores[0];
            document.getElementById('score2').textContent = msg.scores[1];
            renderChallenge(msg.challenge, msg.seed);
            break;

        case 'ROUND_RESULT':
            playSound('win');
            document.getElementById('gameStatus').textContent = msg.winner === myIndex ? '¡GANASTE LA RONDA!' : 'PERDISTE LA RONDA';
            break;

        case 'MATCH_END':
            showScreen('end');
            document.getElementById('winnerTitle').textContent = msg.winner === myIndex ? '¡VICTORIA ABSOLUTA!' : 'DERROTA';
            document.getElementById('finalOne').textContent = msg.scores[0];
            document.getElementById('finalTwo').textContent = msg.scores[1];
            break;

        case 'ERROR':
            alert(msg.message);
            break;
    }
}

function buildFake() {
    const arena = document.getElementById('challenge');
    arena.innerHTML = '<h2>UNO ES REAL</h2><p>ENCUÉNTRALO</p>';
    
    for (let i = 0; i < 8; i++) {
        const target = document.createElement('button');
        target.className = 'target';
        target.style.width = '60px';
        target.style.height = '60px';
        target.style.left = `${Math.random() * 80 + 10}%`;
        target.style.top = `${Math.random() * 70 + 15}%`;
        
        target.onclick = () => {
            if (navigator.vibrate) navigator.vibrate(50);
            playSound('click');
            socket.send(JSON.stringify({ type: 'ACTION', action: 'FAKE' }));
        };
        arena.appendChild(target);
    }
}

function renderChallenge(type, seed) {
    const arena = document.getElementById('challenge');
    arena.innerHTML = '';
    document.getElementById('gameStatus').textContent = '¡PRESIONA RÁPIDO!';

    if (type === 'FAKE') {
        buildFake();
        return;
    }

    const btn = document.createElement('button');
    btn.className = 'primary-button';
    btn.textContent = '¡PRESIONA AHORA!';
    btn.style.fontSize = '20px';
    btn.onclick = () => {
        if (navigator.vibrate) navigator.vibrate(50);
        playSound('click');
        socket.send(JSON.stringify({ type: 'ACTION', action: type }));
        btn.disabled = true;
    };
    arena.appendChild(btn);
}