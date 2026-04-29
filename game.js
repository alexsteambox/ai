// === Глобальные переменные ===
const canvas = document.getElementById('tetris');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next');
const nextCtx = nextCanvas.getContext('2d');

const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;
const NEXT_BLOCK_SIZE = 25;

// Фигуры тетриса
const SHAPES = [
    [[1, 1, 1, 1]], // I
    [[1, 1], [1, 1]], // O
    [[0, 1, 0], [1, 1, 1]], // T
    [[1, 0, 0], [1, 1, 1]], // L
    [[0, 0, 1], [1, 1, 1]], // J
    [[0, 1, 1], [1, 1, 0]], // S
    [[1, 1, 0], [0, 1, 1]]  // Z
];

const COLORS = [
    '#00f0f0', // I - Cyan
    '#f0f000', // O - Yellow
    '#a000f0', // T - Purple
    '#f0a000', // L - Orange
    '#0000f0', // J - Blue
    '#00f000', // S - Green
    '#f00000'  // Z - Red
];

// Состояние игры
let board = [];
let currentPiece = null;
let nextPiece = null;
let heldPiece = null;
let canHold = true;
let score = 0;
let level = 1;
let lines = 0;
let coins = 0;
let gameLoop = null;
let isPaused = false;
let isGameOver = false;
let difficulty = 'medium';
let dropInterval = 1000;
let lastDrop = 0;

// Настройки сложности
const DIFFICULTY_SETTINGS = {
    easy: { baseSpeed: 1500, linePoints: 100 },
    medium: { baseSpeed: 1000, linePoints: 200 },
    hard: { baseSpeed: 600, linePoints: 300 }
};

// Сохранение данных
let userData = {
    coins: 0,
    ownedItems: [],
    activeTheme: null,
    stats: {
        totalGames: 0,
        totalScore: 0,
        totalLines: 0,
        totalCoins: 0,
        bestScore: 0
    },
    ratings: []
};

// Загрузка данных
function loadUserData() {
    const saved = localStorage.getItem('tetrisUserData');
    if (saved) {
        userData = JSON.parse(saved);
    }
    updateCoinsDisplay();
}

// Сохранение данных
function saveUserData() {
    localStorage.setItem('tetrisUserData', JSON.stringify(userData));
    updateCoinsDisplay();
}

// === Инициализация игры ===
function init() {
    loadUserData();
    showScreen('main-menu');
    setupKeyboardControls();
    updateStats();
}

function createBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function createPiece(type) {
    const shape = SHAPES[type].map(row => [...row]);
    return {
        type,
        shape,
        x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2),
        y: 0,
        color: COLORS[type]
    };
}

function randomPiece() {
    const type = Math.floor(Math.random() * SHAPES.length);
    return createPiece(type);
}

// === Отрисовка ===
function drawBlock(context, x, y, color, size = BLOCK_SIZE, ghost = false) {
    const padding = 1;
    if (ghost) {
        context.fillStyle = color + '40'; // Прозрачность
        context.fillRect(x * size + padding, y * size + padding, size - padding * 2, size - padding * 2);
        context.strokeStyle = color;
        context.lineWidth = 2;
        context.strokeRect(x * size + padding, y * size + padding, size - padding * 2, size - padding * 2);
    } else {
        // Градиент для объема
        const gradient = context.createLinearGradient(
            x * size, y * size,
            x * size + size, y * size + size
        );
        gradient.addColorStop(0, lightenColor(color, 30));
        gradient.addColorStop(0.5, color);
        gradient.addColorStop(1, darkenColor(color, 30));
        
        context.fillStyle = gradient;
        context.fillRect(x * size + padding, y * size + padding, size - padding * 2, size - padding * 2);
        
        // Блик
        context.fillStyle = 'rgba(255, 255, 255, 0.3)';
        context.fillRect(x * size + padding, y * size + padding, size - padding * 2, 3);
    }
}

function drawBoard() {
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Сетка
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * BLOCK_SIZE, 0);
        ctx.lineTo(x * BLOCK_SIZE, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * BLOCK_SIZE);
        ctx.lineTo(canvas.width, y * BLOCK_SIZE);
        ctx.stroke();
    }
    
    // Заполненные блоки
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            if (board[y][x]) {
                drawBlock(ctx, x, y, COLORS[board[y][x] - 1]);
            }
        }
    }
}

function drawPiece(piece, ghost = false) {
    if (!piece) return;
    
    piece.shape.forEach((row, dy) => {
        row.forEach((value, dx) => {
            if (value) {
                drawBlock(ctx, piece.x + dx, piece.y + dy, piece.color, BLOCK_SIZE, ghost);
            }
        });
    });
}

function drawGhostPiece() {
    if (!currentPiece || !hasItem('ghost-piece')) return;
    
    const ghost = {
        ...currentPiece,
        shape: currentPiece.shape.map(row => [...row]),
        y: currentPiece.y
    };
    
    while (!collision(ghost.x, ghost.y + 1, ghost.shape)) {
        ghost.y++;
    }
    
    drawPiece(ghost, true);
}

function drawNextPiece() {
    nextCtx.fillStyle = '#0a0a0a';
    nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    
    if (!nextPiece) return;
    
    const offsetX = (nextCanvas.width / NEXT_BLOCK_SIZE - nextPiece.shape[0].length) / 2;
    const offsetY = (nextCanvas.height / NEXT_BLOCK_SIZE - nextPiece.shape.length) / 2;
    
    nextPiece.shape.forEach((row, dy) => {
        row.forEach((value, dx) => {
            if (value) {
                drawBlock(nextCtx, offsetX + dx, offsetY + dy, nextPiece.color, NEXT_BLOCK_SIZE);
            }
        });
    });
}

function draw() {
    drawBoard();
    drawGhostPiece();
    drawPiece(currentPiece);
    drawNextPiece();
}

// === Логика игры ===
function collision(x, y, shape) {
    return shape.some((row, dy) => {
        return row.some((value, dx) => {
            if (!value) return false;
            const newX = x + dx;
            const newY = y + dy;
            return newX < 0 || newX >= COLS || newY >= ROWS || (newY >= 0 && board[newY][newX]);
        });
    });
}

function merge(piece) {
    piece.shape.forEach((row, dy) => {
        row.forEach((value, dx) => {
            if (value && piece.y + dy >= 0) {
                board[piece.y + dy][piece.x + dx] = piece.type + 1;
            }
        });
    });
}

function rotate(piece) {
    const rotated = piece.shape[0].map((_, i) =>
        piece.shape.map(row => row[i]).reverse()
    );
    
    if (!collision(piece.x, piece.y, rotated)) {
        piece.shape = rotated;
    } else if (!collision(piece.x - 1, piece.y, rotated)) {
        piece.x--;
        piece.shape = rotated;
    } else if (!collision(piece.x + 1, piece.y, rotated)) {
        piece.x++;
        piece.shape = rotated;
    }
}

function move(dir) {
    if (!collision(currentPiece.x + dir, currentPiece.y, currentPiece.shape)) {
        currentPiece.x += dir;
    }
}

function drop() {
    if (!collision(currentPiece.x, currentPiece.y + 1, currentPiece.shape)) {
        currentPiece.y++;
        return true;
    }
    return false;
}

function hardDrop() {
    while (drop()) {
        score += 2;
    }
    lockPiece();
}

function holdPiece() {
    if (!canHold || !hasItem('hold-piece')) return;
    
    if (heldPiece) {
        const temp = currentPiece.type;
        currentPiece = createPiece(heldPiece);
        heldPiece = temp;
    } else {
        heldPiece = currentPiece.type;
        currentPiece = nextPiece;
        nextPiece = randomPiece();
    }
    
    currentPiece.x = Math.floor(COLS / 2) - Math.floor(currentPiece.shape[0].length / 2);
    currentPiece.y = 0;
    canHold = false;
}

function lockPiece() {
    merge(currentPiece);
    clearLines();
    
    if (isGameOver) {
        endGame();
        return;
    }
    
    currentPiece = nextPiece;
    nextPiece = randomPiece();
    canHold = true;
    
    if (collision(currentPiece.x, currentPiece.y, currentPiece.shape)) {
        isGameOver = true;
        endGame();
    }
}

function clearLines() {
    let linesCleared = 0;
    
    for (let y = ROWS - 1; y >= 0; y--) {
        if (board[y].every(cell => cell !== 0)) {
            board.splice(y, 1);
            board.unshift(Array(COLS).fill(0));
            linesCleared++;
            y++;
        }
    }
    
    if (linesCleared > 0) {
        const settings = DIFFICULTY_SETTINGS[difficulty];
        const points = [0, 100, 300, 500, 800][linesCleared] * level * (settings.linePoints / 100);
        score += Math.floor(points);
        lines += linesCleared;
        
        // Расчет монет
        let earnedCoins = linesCleared * level;
        if (hasItem('double-coins')) {
            earnedCoins *= 2;
        }
        coins += earnedCoins;
        
        // Повышение уровня
        const newLevel = Math.floor(lines / 10) + 1;
        if (newLevel > level) {
            level = newLevel;
            updateSpeed();
        }
        
        updateUI();
    }
}

function updateSpeed() {
    const settings = DIFFICULTY_SETTINGS[difficulty];
    let speedMultiplier = 1;
    
    if (hasItem('slow-motion')) {
        speedMultiplier = 0.7;
    }
    
    dropInterval = Math.max(100, settings.baseSpeed * Math.pow(0.9, level - 1) * speedMultiplier);
}

// === Управление игрой ===
function startGame(selectedDifficulty) {
    difficulty = selectedDifficulty;
    board = createBoard();
    currentPiece = randomPiece();
    nextPiece = randomPiece();
    heldPiece = null;
    canHold = true;
    score = 0;
    level = 1;
    lines = 0;
    isPaused = false;
    isGameOver = false;
    
    updateSpeed();
    updateUI();
    
    showScreen('game-screen');
    
    if (gameLoop) cancelAnimationFrame(gameLoop);
    lastDrop = performance.now();
    gameLoop = requestAnimationFrame(update);
}

function update(timestamp) {
    if (isPaused || isGameOver) return;
    
    if (timestamp - lastDrop > dropInterval) {
        if (!drop()) {
            lockPiece();
        }
        lastDrop = timestamp;
    }
    
    draw();
    gameLoop = requestAnimationFrame(update);
}

function pauseGame() {
    if (isGameOver) return;
    isPaused = !isPaused;
    
    if (isPaused) {
        showScreen('pause-screen');
    } else {
        document.getElementById('pause-screen').classList.remove('active');
        document.getElementById('game-screen').classList.add('active');
        lastDrop = performance.now();
        gameLoop = requestAnimationFrame(update);
    }
}

function resumeGame() {
    isPaused = false;
    document.getElementById('pause-screen').classList.remove('active');
    document.getElementById('game-screen').classList.add('active');
    lastDrop = performance.now();
    gameLoop = requestAnimationFrame(update);
}

function endGame() {
    isGameOver = true;
    if (gameLoop) cancelAnimationFrame(gameLoop);
    
    // Обновление статистики
    userData.stats.totalGames++;
    userData.stats.totalScore += score;
    userData.stats.totalLines += lines;
    userData.stats.totalCoins += coins;
    if (score > userData.stats.bestScore) {
        userData.stats.bestScore = score;
    }
    
    userData.coins += coins;
    saveUserData();
    
    // Показ результатов
    document.getElementById('final-score').textContent = score;
    document.getElementById('final-level').textContent = level;
    document.getElementById('earned-coins').textContent = coins;
    document.getElementById('new-rating').textContent = calculateRating();
    
    showScreen('game-over');
}

function calculateRating() {
    const settings = DIFFICULTY_SETTINGS[difficulty];
    const difficultyMultiplier = { easy: 1, medium: 1.5, hard: 2 }[difficulty];
    return Math.floor((score * difficultyMultiplier) / 1000);
}

// === Интерфейс ===
function showScreen(screenId) {
    document.querySelectorAll('.menu').forEach(menu => {
        menu.classList.remove('active');
        if (menu.id === 'game-screen') {
            menu.style.display = '';
        }
    });
    
    const screen = document.getElementById(screenId);
    screen.classList.add('active');
    
    if (screenId === 'shop') {
        updateShop();
    } else if (screenId === 'ratings') {
        updateRatings();
    } else if (screenId === 'stats') {
        updateStats();
    }
    
    if (screenId === 'game-screen') {
        screen.style.display = 'flex';
    }
}

function updateUI() {
    document.getElementById('score').textContent = score.toLocaleString();
    document.getElementById('level').textContent = level;
    document.getElementById('high-score').textContent = userData.stats.bestScore.toLocaleString();
    document.getElementById('coins').textContent = coins;
}

function updateCoinsDisplay() {
    document.getElementById('shop-coins').textContent = userData.coins;
    document.getElementById('coins').textContent = coins;
}

// === Магазин ===
function hasItem(itemId) {
    return userData.ownedItems.includes(itemId);
}

function buyItem(itemId, price) {
    if (hasItem(itemId)) return;
    
    if (userData.coins >= price) {
        userData.coins -= price;
        userData.ownedItems.push(itemId);
        
        // Активация тем
        if (itemId.startsWith('theme-')) {
            if (userData.activeTheme) {
                document.body.classList.remove(userData.activeTheme);
            }
            userData.activeTheme = itemId;
            document.body.classList.add(itemId);
        }
        
        saveUserData();
        updateShop();
        alert('✅ Товар куплен!');
    } else {
        alert('❌ Недостаточно монет!');
    }
}

function updateShop() {
    document.querySelectorAll('.shop-item').forEach(item => {
        const itemId = item.dataset.item;
        const buyBtn = item.querySelector('.buy-btn');
        
        if (hasItem(itemId)) {
            item.classList.add('owned');
            buyBtn.textContent = 'Куплено ✓';
            buyBtn.disabled = true;
        } else {
            item.classList.remove('owned');
            const price = parseInt(buyBtn.textContent.match(/\d+/)[0]);
            buyBtn.textContent = `Купить (${price})`;
            buyBtn.disabled = userData.coins < price;
        }
    });
    
    // Применение активной темы
    if (userData.activeTheme) {
        document.body.classList.add(userData.activeTheme);
    }
}

// === Рейтинг ===
function saveRating() {
    const name = document.getElementById('player-name').value.trim() || 'Аноним';
    const rating = calculateRating();
    
    userData.ratings.push({
        name,
        score,
        level,
        rating,
        difficulty,
        date: new Date().toLocaleDateString('ru-RU')
    });
    
    userData.ratings.sort((a, b) => b.rating - a.rating);
    userData.ratings = userData.ratings.slice(0, 10); // Топ 10
    
    saveUserData();
    showScreen('ratings');
}

function updateRatings() {
    const tbody = document.getElementById('rating-body');
    tbody.innerHTML = '';
    
    userData.ratings.forEach((entry, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${index + 1}</td>
            <td>${entry.name}</td>
            <td>${entry.score.toLocaleString()}</td>
            <td>${entry.level}</td>
            <td>${entry.date}</td>
        `;
        tbody.appendChild(tr);
    });
    
    if (userData.ratings.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5">Пока нет записей</td></tr>';
    }
}

// === Статистика ===
function updateStats() {
    document.getElementById('total-games').textContent = userData.stats.totalGames;
    document.getElementById('total-score').textContent = userData.stats.totalScore.toLocaleString();
    document.getElementById('total-lines').textContent = userData.stats.totalLines;
    document.getElementById('total-coins').textContent = userData.stats.totalCoins;
    document.getElementById('best-score').textContent = userData.stats.bestScore.toLocaleString();
    document.getElementById('items-owned').textContent = userData.ownedItems.length;
}

function resetStats() {
    if (confirm('Вы уверены? Вся статистика будет сброшена!')) {
        userData.stats = {
            totalGames: 0,
            totalScore: 0,
            totalLines: 0,
            totalCoins: 0,
            bestScore: 0
        };
        userData.coins = 0;
        userData.ownedItems = [];
        userData.ratings = [];
        userData.activeTheme = null;
        document.body.className = '';
        saveUserData();
        updateStats();
        updateCoinsDisplay();
        alert('Статистика сброшена');
    }
}

// === Управление ===
function setupKeyboardControls() {
    document.addEventListener('keydown', event => {
        if (isPaused || isGameOver) return;
        
        switch(event.key) {
            case 'ArrowLeft':
                move(-1);
                break;
            case 'ArrowRight':
                move(1);
                break;
            case 'ArrowDown':
                if (drop()) score += 1;
                updateUI();
                break;
            case 'ArrowUp':
                rotate(currentPiece);
                break;
            case ' ':
                hardDrop();
                updateUI();
                break;
            case 'c':
            case 'C':
                holdPiece();
                break;
            case 'Escape':
                pauseGame();
                break;
        }
        
        if (!isPaused && !isGameOver) {
            draw();
        }
    });
}

// === Утилиты ===
function lightenColor(color, percent) {
    const num = parseInt(color.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = Math.min(255, (num >> 16) + amt);
    const G = Math.min(255, ((num >> 8) & 0x00FF) + amt);
    const B = Math.min(255, (num & 0x0000FF) + amt);
    return '#' + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
}

function darkenColor(color, percent) {
    const num = parseInt(color.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = Math.max(0, (num >> 16) - amt);
    const G = Math.max(0, ((num >> 8) & 0x00FF) - amt);
    const B = Math.max(0, (num & 0x0000FF) - amt);
    return '#' + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
}

// Запуск игры
init();
