document.addEventListener("DOMContentLoaded", () => {
  const activeState = { current: "snake" };
  const setActiveGame = (name) => {
    activeState.current = name;
  };

  const snakeGame = createSnakeGame({
    canvas: document.getElementById("snake-canvas"),
    scoreValue: document.getElementById("snake-score"),
    bestValue: document.getElementById("snake-best"),
    stateValue: document.getElementById("snake-state"),
    overlay: document.getElementById("snake-overlay"),
    startBtn: document.getElementById("snake-start"),
    pauseBtn: document.getElementById("snake-pause"),
    restartBtn: document.getElementById("snake-restart"),
    dpadButtons: document.querySelectorAll("[data-snake-direction]"),
    onActivate: () => setActiveGame("snake"),
  });

  const dinoGame = createDinoGame({
    canvas: document.getElementById("dino-canvas"),
    scoreValue: document.getElementById("dino-score"),
    bestValue: document.getElementById("dino-best"),
    stateValue: document.getElementById("dino-state"),
    overlay: document.getElementById("dino-overlay"),
    startBtn: document.getElementById("dino-start"),
    jumpBtn: document.getElementById("dino-jump"),
    restartBtn: document.getElementById("dino-restart"),
    onActivate: () => setActiveGame("dino"),
  });

  if (!snakeGame.ready || !dinoGame.ready) return;

  const keyMap = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    w: "up",
    W: "up",
    a: "left",
    A: "left",
    s: "down",
    S: "down",
    d: "right",
    D: "right",
  };

  document.addEventListener("keydown", (event) => {
    const snakeDirection = keyMap[event.key];
    const isSpace = event.key === " " || event.code === "Space";
    const isJump = isSpace || event.key === "ArrowUp";

    if (activeState.current === "snake") {
      if (snakeDirection) {
        event.preventDefault();
        snakeGame.startIfNeeded();
        snakeGame.turn(snakeDirection);
      } else if (isSpace) {
        event.preventDefault();
        snakeGame.togglePause();
      }
      return;
    }

    if (activeState.current === "dino" && isJump) {
      event.preventDefault();
      dinoGame.jump();
    }
  });

  window.addEventListener("resize", () => {
    snakeGame.resize();
    dinoGame.resize();
  });

  snakeGame.resize();
  dinoGame.resize();
});

function createSnakeGame({
  canvas,
  scoreValue,
  bestValue,
  stateValue,
  overlay,
  startBtn,
  pauseBtn,
  restartBtn,
  dpadButtons,
  onActivate,
}) {
  if (
    !canvas ||
    !scoreValue ||
    !bestValue ||
    !stateValue ||
    !overlay ||
    !startBtn ||
    !pauseBtn ||
    !restartBtn
  ) {
    return { ready: false };
  }

  const context = canvas.getContext("2d");
  if (!context) return { ready: false };

  const storageKey = "loop-snake-best";
  const boardSize = 24;
  const overlayCopy = overlay.querySelector("[data-overlay-copy]");
  const directions = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const opposite = {
    up: "down",
    down: "up",
    left: "right",
    right: "left",
  };

  let snake = [];
  let direction = "right";
  let queuedDirection = "right";
  let food = null;
  let enemy = null;
  let enemyDirection = "left";
  let score = 0;
  let best = Number(localStorage.getItem(storageKey) || 0);
  let running = false;
  let paused = false;
  let gameOver = false;
  let grow = 0;
  let enemyMoveTick = 0;
  let timer = null;
  let cellSize = 20;

  function setBest(nextScore) {
    if (nextScore > best) {
      best = nextScore;
      localStorage.setItem(storageKey, String(best));
    }
  }

  function updateHud(stateText = "Ready") {
    scoreValue.textContent = String(score);
    bestValue.textContent = String(best);
    stateValue.textContent = stateText;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const size = Math.max(280, Math.floor(rect.width || 720));
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size * ratio);
    canvas.height = Math.floor(size * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    cellSize = size / boardSize;
    draw();
  }

  function randomPoint(exclusions = []) {
    const blocked = exclusions.filter(Boolean);
    let point;
    do {
      point = {
        x: Math.floor(Math.random() * boardSize),
        y: Math.floor(Math.random() * boardSize),
      };
    } while (blocked.some((item) => item.x === point.x && item.y === point.y));
    return point;
  }

  function spawnFood() {
    food = randomPoint([...snake, enemy]);
  }

  function spawnEnemy() {
    enemy = randomPoint([...snake, food]);
    const options = Object.keys(directions);
    enemyDirection = options[Math.floor(Math.random() * options.length)];
  }

  function reset() {
    const center = Math.floor(boardSize / 2);
    snake = [
      { x: center, y: center },
      { x: center - 1, y: center },
      { x: center - 2, y: center },
    ];
    direction = "right";
    queuedDirection = "right";
    score = 0;
    grow = 0;
    running = false;
    paused = false;
    gameOver = false;
    clearInterval(timer);
    timer = null;
    spawnFood();
    spawnEnemy();
    enemyMoveTick = 0;
    updateHud("Ready");
    overlay.hidden = false;
    if (overlayCopy) {
      overlayCopy.textContent =
        "Arrow keys or WASD. Touch buttons are below. Start begins the game, Pause stops it, and Restart resets it.";
    }
    draw();
  }

  function endGame(reason) {
    running = false;
    paused = false;
    gameOver = true;
    clearInterval(timer);
    timer = null;
    setBest(score);
    updateHud(reason);
    overlay.hidden = false;
    if (overlayCopy) {
      overlayCopy.textContent = `${reason}. Press Restart to play again.`;
    }
    pauseBtn.textContent = "Pause";
    draw();
  }

  function startLoop() {
    clearInterval(timer);
    timer = setInterval(step, 135);
  }

  function startGame() {
    onActivate();
    reset();
    running = true;
    paused = false;
    gameOver = false;
    updateHud("Running");
    overlay.hidden = true;
    pauseBtn.textContent = "Pause";
    startLoop();
  }

  function startIfNeeded() {
    if (!running && !gameOver) {
      startGame();
    }
  }

  function togglePause() {
    if (!running || gameOver) return;
    paused = !paused;
    overlay.hidden = !paused;
    stateValue.textContent = paused ? "Paused" : "Running";
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    overlay.querySelector("p:last-child").textContent = paused
      ? "Game paused. Press Resume to continue."
      : "Arrow keys or WASD. Touch buttons are below. Start begins the game, Pause stops it, and Restart resets it.";
  }

  function restartGame() {
    startGame();
  }

  function turn(nextDirection) {
    onActivate();
    if (!directions[nextDirection]) return;
    if (nextDirection === opposite[direction] && snake.length > 1) return;
    if (!running && !gameOver) {
      startGame();
    }
    queuedDirection = nextDirection;
  }

  function moveSnake() {
    direction = queuedDirection;
    const vector = directions[direction];
    const head = {
      x: snake[0].x + vector.x,
      y: snake[0].y + vector.y,
    };

    if (
      head.x < 0 ||
      head.y < 0 ||
      head.x >= boardSize ||
      head.y >= boardSize
    ) {
      endGame("Hit the wall");
      return;
    }

    const body = grow > 0 ? snake : snake.slice(0, -1);
    if (body.some((segment) => segment.x === head.x && segment.y === head.y)) {
      endGame("Crashed into self");
      return;
    }

    snake.unshift(head);

    if (food && head.x === food.x && head.y === food.y) {
      score += 1;
      grow += 1;
      setBest(score);
      spawnFood();
      updateHud("Running");
    } else if (grow > 0) {
      grow -= 1;
    } else {
      snake.pop();
    }
  }

  function moveEnemy() {
    if (!enemy) return;

    enemyMoveTick += 1;
    if (enemyMoveTick % 3 !== 0) {
      return;
    }

    const options = Object.keys(directions).filter(
      (name) => name !== opposite[enemyDirection]
    );
    if (Math.random() < 0.18) {
      enemyDirection = options[Math.floor(Math.random() * options.length)];
    }

    const vector = directions[enemyDirection];
    const nextEnemy = {
      x: enemy.x + vector.x,
      y: enemy.y + vector.y,
    };

    if (nextEnemy.x < 0 || nextEnemy.x >= boardSize) {
      enemyDirection = enemyDirection === "left" ? "right" : "left";
    }

    if (nextEnemy.y < 0 || nextEnemy.y >= boardSize) {
      enemyDirection = enemyDirection === "up" ? "down" : "up";
    }

    const nextVector = directions[enemyDirection];
    enemy = {
      x: Math.max(0, Math.min(boardSize - 1, enemy.x + nextVector.x)),
      y: Math.max(0, Math.min(boardSize - 1, enemy.y + nextVector.y)),
    };
  }

  function detectEnemyCollision() {
    if (snake.some((segment) => segment.x === enemy.x && segment.y === enemy.y)) {
      endGame("Enemy collision");
      return true;
    }
    return false;
  }

  function step() {
    if (!running || paused || gameOver) return;
    moveSnake();
    if (gameOver) return;
    moveEnemy();
    if (detectEnemyCollision()) return;
    draw();
  }

  function drawGrid() {
    const width = canvas.width / (window.devicePixelRatio || 1);
    const height = canvas.height / (window.devicePixelRatio || 1);
    context.fillStyle = "#f8fcff";
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "rgba(59, 183, 255, 0.08)";
    context.lineWidth = 1;

    for (let i = 1; i < boardSize; i += 1) {
      const pos = i * cellSize;
      context.beginPath();
      context.moveTo(pos, 0);
      context.lineTo(pos, height);
      context.stroke();
      context.beginPath();
      context.moveTo(0, pos);
      context.lineTo(width, pos);
      context.stroke();
    }
  }

  function drawCell(x, y, color, radius = 6) {
    const size = cellSize - 4;
    const px = x * cellSize + 2;
    const py = y * cellSize + 2;
    const r = Math.min(radius, size / 2);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(px + r, py);
    context.arcTo(px + size, py, px + size, py + size, r);
    context.arcTo(px + size, py + size, px, py + size, r);
    context.arcTo(px, py + size, px, py, r);
    context.arcTo(px, py, px + size, py, r);
    context.closePath();
    context.fill();
  }

  function draw() {
    if (!context || !snake.length || !food || !enemy) return;
    drawGrid();
    drawCell(food.x, food.y, "#ffd66d", 8);
    drawCell(enemy.x, enemy.y, "#ff6363", 10);
    snake.forEach((segment, index) => {
      const color = index === 0 ? "#b5ffd0" : "#42db78";
      drawCell(segment.x, segment.y, color, index === 0 ? 9 : 7);
    });
  }

  function setActive() {
    onActivate();
  }

  canvas.addEventListener("pointerdown", setActive);
  startBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  restartBtn.addEventListener("click", restartGame);
  dpadButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setActive();
      turn(button.dataset.snakeDirection);
    });
  });

  updateHud("Ready");
  bestValue.textContent = String(best);
  reset();

  return {
    ready: true,
    resize,
    startIfNeeded,
    turn,
    togglePause,
  };
}

function createDinoGame({
  canvas,
  scoreValue,
  bestValue,
  stateValue,
  overlay,
  startBtn,
  jumpBtn,
  restartBtn,
  onActivate,
}) {
  if (
    !canvas ||
    !scoreValue ||
    !bestValue ||
    !stateValue ||
    !overlay ||
    !startBtn ||
    !jumpBtn ||
    !restartBtn
  ) {
    return { ready: false };
  }

  const context = canvas.getContext("2d");
  if (!context) return { ready: false };

  const storageKey = "loop-dino-best";
  const groundPadding = 36;
  const jumpStrength = 1040;
  const gravity = 2400;
  const overlayCopy = overlay.querySelector("[data-overlay-copy]");

  let score = 0;
  let best = Number(localStorage.getItem(storageKey) || 0);
  let running = false;
  let gameOver = false;
  let paused = false;
  let rafId = null;
  let lastTime = 0;
  let width = 960;
  let height = 320;
  let groundY = 0;
  let dino = null;
  let obstacles = [];
  let speed = 320;
  let obstacleTimer = 0;

  function updateHud(stateText = "Ready") {
    scoreValue.textContent = String(Math.floor(score));
    bestValue.textContent = String(Math.floor(best));
    stateValue.textContent = stateText;
  }

  function setBest(nextScore) {
    if (nextScore > best) {
      best = nextScore;
      localStorage.setItem(storageKey, String(best));
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(480, Math.floor(rect.width || 960));
    height = Math.max(180, Math.floor(width / 3));
    canvas.width = Math.floor(width * (window.devicePixelRatio || 1));
    canvas.height = Math.floor(height * (window.devicePixelRatio || 1));
    context.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
    groundY = height - groundPadding;
    if (dino && !running) {
      dino.y = groundY;
      dino.onGround = true;
    }
    draw();
  }

  function reset() {
    score = 0;
    running = false;
    gameOver = false;
    paused = false;
    lastTime = 0;
    obstacleTimer = 0;
    speed = 320;
    dino = {
      x: 80,
      y: groundY,
      width: 42,
      height: 54,
      vy: 0,
      onGround: true,
    };
    obstacles = [
      { x: width + 280, width: 22, height: 42 },
      { x: width + 560, width: 28, height: 34 },
    ];
    clearAnimation();
    updateHud("Ready");
    overlay.hidden = false;
    if (overlayCopy) {
      overlayCopy.textContent =
        "Space or ArrowUp jumps. Touch Jump starts the run. Restart resets the track.";
    }
    draw();
  }

  function clearAnimation() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startGame() {
    onActivate();
    reset();
    running = true;
    gameOver = false;
    overlay.hidden = true;
    updateHud("Running");
    rafId = requestAnimationFrame(loop);
  }

  function jump() {
    onActivate();
    if (!running || gameOver) {
      startGame();
    }
    if (dino.onGround) {
      dino.vy = -jumpStrength;
      dino.onGround = false;
    }
  }

  function restartGame() {
    startGame();
  }

  function endGame(reason) {
    running = false;
    gameOver = true;
    paused = false;
    setBest(Math.floor(score));
    updateHud(reason);
    overlay.hidden = false;
    overlay.querySelector("p:last-child").textContent =
      `${reason}. Press Restart to try again.`;
    draw();
    clearAnimation();
  }

  function update(deltaMs) {
    if (!dino) return;
    const delta = deltaMs / 1000;
    speed += delta * 8;
    score += delta * 15;
    setBest(Math.floor(score));

    dino.vy += gravity * delta;
    dino.y += dino.vy * delta;

    if (dino.y >= groundY) {
      dino.y = groundY;
      dino.vy = 0;
      dino.onGround = true;
    }

    obstacleTimer += deltaMs;
    if (obstacleTimer > 1450) {
      obstacleTimer = 0;
      const widthSeed = 20 + Math.random() * 18;
      const heightSeed = 24 + Math.random() * 24;
      const lastObstacle = obstacles[obstacles.length - 1];
      obstacles.push({
        x: Math.max(width + 120, lastObstacle.x + 260 + Math.random() * 180),
        width: widthSeed,
        height: heightSeed,
      });
    }

    obstacles = obstacles.filter((obstacle) => obstacle.x + obstacle.width > -20);
    obstacles.forEach((obstacle) => {
      obstacle.x -= speed * delta;
    });

    if (obstacles[0] && obstacles[0].x + obstacles[0].width < 0) {
      obstacles.shift();
    }

    if (checkCollision()) {
      endGame("Hit obstacle");
      return;
    }

    updateHud("Running");
  }

  function checkCollision() {
    const playerLeft = dino.x;
    const playerRight = dino.x + dino.width;
    const playerTop = dino.y - dino.height;
    const playerBottom = dino.y;

    return obstacles.some((obstacle) => {
      const obstacleLeft = obstacle.x;
      const obstacleRight = obstacle.x + obstacle.width;
      const obstacleTop = groundY - obstacle.height;
      const obstacleBottom = groundY;
      return !(
        playerRight < obstacleLeft ||
        playerLeft > obstacleRight ||
        playerBottom < obstacleTop ||
        playerTop > obstacleBottom
      );
    });
  }

  function drawCloud(x, y, scale) {
    context.fillStyle = "rgba(59, 183, 255, 0.14)";
    context.beginPath();
    context.ellipse(x, y, 16 * scale, 10 * scale, 0, 0, Math.PI * 2);
    context.ellipse(x + 18 * scale, y - 4 * scale, 20 * scale, 13 * scale, 0, 0, Math.PI * 2);
    context.ellipse(x + 40 * scale, y, 15 * scale, 10 * scale, 0, 0, Math.PI * 2);
    context.fill();
  }

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const renderWidth = canvas.width / dpr;
    const renderHeight = canvas.height / dpr;

    context.fillStyle = "#f8fcff";
    context.fillRect(0, 0, renderWidth, renderHeight);

    context.strokeStyle = "rgba(83, 101, 120, 0.18)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, groundY + 1);
    context.lineTo(width, groundY + 1);
    context.stroke();

    drawCloud(120, 70, 1);
    drawCloud(390, 95, 0.8);
    drawCloud(width - 160, 75, 1.1);

    context.fillStyle = "#102033";
    context.fillRect(18, 18, 92, 2);
    context.fillText("Chrome Dino", 18, 14);

    context.fillStyle = "#3bb7ff";
    context.fillRect(12, 20, 56, 6);

    obstacles.forEach((obstacle) => {
      const top = groundY - obstacle.height;
      context.fillStyle = "#5b6d82";
      context.fillRect(obstacle.x, top, obstacle.width, obstacle.height);
      context.fillStyle = "#7f93a8";
      context.fillRect(obstacle.x + 3, top + 4, Math.max(4, obstacle.width - 6), 4);
    });

    context.fillStyle = "#102033";
    context.fillRect(dino.x, dino.y - dino.height, dino.width, dino.height);
    context.fillStyle = "#f8fcff";
    context.fillRect(dino.x + 8, dino.y - dino.height + 8, 6, 6);
    context.fillRect(dino.x + 25, dino.y - dino.height + 12, 5, 5);
    context.fillStyle = "#6cf0d1";
    context.fillRect(dino.x + 12, dino.y - 8, 20, 8);

    context.fillStyle = "rgba(16, 32, 51, 0.9)";
    context.font = "600 16px ui-monospace, SFMono-Regular, monospace";
    context.fillText(`Score ${Math.floor(score)}`, width - 140, 26);
  }

  function loop(timestamp) {
    if (!running) return;
    if (!lastTime) {
      lastTime = timestamp;
    }
    const delta = Math.min(32, timestamp - lastTime);
    lastTime = timestamp;
    if (!paused && !gameOver) {
      update(delta);
    }
    draw();
    rafId = requestAnimationFrame(loop);
  }

  function setActive() {
    onActivate();
  }

  canvas.addEventListener("pointerdown", setActive);
  startBtn.addEventListener("click", startGame);
  jumpBtn.addEventListener("click", jump);
  restartBtn.addEventListener("click", restartGame);

  updateHud("Ready");
  bestValue.textContent = String(Math.floor(best));
  reset();

  return {
    ready: true,
    resize,
    jump,
  };
}
