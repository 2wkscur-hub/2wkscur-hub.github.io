document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("game-canvas");
  const scoreValue = document.getElementById("score-value");
  const highScoreValue = document.getElementById("high-score-value");
  const gameStateValue = document.getElementById("game-state");
  const overlay = document.getElementById("game-overlay");
  const startBtn = document.getElementById("start-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const restartBtn = document.getElementById("restart-btn");
  const dpadButtons = document.querySelectorAll(".dpad-btn");

  if (!canvas || !scoreValue || !highScoreValue || !gameStateValue) return;

  const context = canvas.getContext("2d");
  const boardSize = 24;
  const highScoreKey = "loop-snake-high-score";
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

  let snake;
  let direction;
  let queuedDirection;
  let food;
  let enemy;
  let enemyDirection;
  let score;
  let highScore = Number(localStorage.getItem(highScoreKey) || 0);
  let running = false;
  let paused = false;
  let gameOver = false;
  let growth = 0;
  let timer = null;
  let cellSize = 20;
  let drawScale = 1;

  function updateHud(stateText = "Ready") {
    scoreValue.textContent = String(score);
    highScoreValue.textContent = String(highScore);
    gameStateValue.textContent = stateText;
  }

  function syncCanvasSize() {
    const boardRect = canvas.getBoundingClientRect();
    const size = Math.max(240, Math.floor(boardRect.width || 480));
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size * ratio);
    canvas.height = Math.floor(size * ratio);
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawScale = size / boardSize;
    cellSize = drawScale;
    draw();
  }

  function randomPoint(exclusions = []) {
    let point;
    do {
      point = {
        x: Math.floor(Math.random() * boardSize),
        y: Math.floor(Math.random() * boardSize),
      };
    } while (
      exclusions.some((item) => item.x === point.x && item.y === point.y)
    );
    return point;
  }

  function spawnFood() {
    const exclusions = [...snake, enemy];
    food = randomPoint(exclusions);
  }

  function spawnEnemy() {
    const exclusions = [...snake, food];
    enemy = randomPoint(exclusions);
    const options = Object.keys(directions);
    enemyDirection = options[Math.floor(Math.random() * options.length)];
  }

  function resetState() {
    const center = Math.floor(boardSize / 2);
    snake = [
      { x: center, y: center },
      { x: center - 1, y: center },
      { x: center - 2, y: center },
    ];
    direction = "right";
    queuedDirection = "right";
    score = 0;
    growth = 0;
    running = false;
    paused = false;
    gameOver = false;
    spawnFood();
    spawnEnemy();
    updateHud("Ready");
    overlay.hidden = false;
    draw();
  }

  function setHighScore(nextScore) {
    if (nextScore > highScore) {
      highScore = nextScore;
      localStorage.setItem(highScoreKey, String(highScore));
    }
  }

  function endGame(reason = "Game over") {
    running = false;
    paused = false;
    gameOver = true;
    clearInterval(timer);
    timer = null;
    setHighScore(score);
    updateHud(reason);
    pauseBtn.textContent = "Pause";
    overlay.hidden = false;
    overlay.querySelector("p:last-child").textContent =
      `${reason}. Press Restart to play again.`;
    draw();
  }

  function startLoop() {
    if (timer) {
      clearInterval(timer);
    }
    timer = setInterval(step, 135);
  }

  function startGame() {
    resetState();
    running = true;
    paused = false;
    gameOver = false;
    pauseBtn.textContent = "Pause";
    updateHud("Running");
    overlay.hidden = true;
    startLoop();
  }

  function pauseGame() {
    if (gameOver) return;
    if (!running) {
      return;
    }
    paused = !paused;
    updateHud(paused ? "Paused" : "Running");
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    overlay.hidden = !paused;
    overlay.querySelector("p:last-child").textContent = paused
      ? "Game paused. Press Resume to continue."
      : "Arrow keys or WASD. Mobile buttons are below. Press Start to begin, Pause to stop the loop, and Restart after game over.";
  }

  function restartGame() {
    pauseBtn.textContent = "Pause";
    startGame();
  }

  function applyDirection(nextDirection) {
    if (!directions[nextDirection]) return;
    if (nextDirection === opposite[direction] && snake.length > 1) return;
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

    const body = growth > 0 ? snake : snake.slice(0, -1);
    if (body.some((segment) => segment.x === head.x && segment.y === head.y)) {
      endGame("Crashed into self");
      return;
    }

    snake.unshift(head);

    if (head.x === food.x && head.y === food.y) {
      score += 1;
      growth += 1;
      setHighScore(score);
      updateHud(running ? "Running" : "Ready");
      spawnFood();
    } else if (growth > 0) {
      growth -= 1;
    } else {
      snake.pop();
    }
  }

  function moveEnemy() {
    if (!enemy) return;
    const options = Object.keys(directions).filter(
      (name) => name !== opposite[enemyDirection]
    );
    if (Math.random() < 0.4) {
      enemyDirection = options[Math.floor(Math.random() * options.length)];
    }

    const vector = directions[enemyDirection];
    const nextEnemy = {
      x: enemy.x + vector.x,
      y: enemy.y + vector.y,
    };

    if (nextEnemy.x < 0 || nextEnemy.x >= boardSize) {
      enemyDirection = enemyDirection === "left" ? "right" : "left";
      nextEnemy.x = enemy.x + directions[enemyDirection].x;
    }

    if (nextEnemy.y < 0 || nextEnemy.y >= boardSize) {
      enemyDirection = enemyDirection === "up" ? "down" : "up";
      nextEnemy.y = enemy.y + directions[enemyDirection].y;
    }

    enemy = {
      x: Math.max(0, Math.min(boardSize - 1, nextEnemy.x)),
      y: Math.max(0, Math.min(boardSize - 1, nextEnemy.y)),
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
    context.fillStyle = "#07100a";
    context.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    context.strokeStyle = "rgba(115, 255, 145, 0.06)";
    context.lineWidth = 1;
    for (let i = 1; i < boardSize; i += 1) {
      const pos = i * cellSize;
      context.beginPath();
      context.moveTo(pos, 0);
      context.lineTo(pos, canvas.clientHeight);
      context.stroke();
      context.beginPath();
      context.moveTo(0, pos);
      context.lineTo(canvas.clientWidth, pos);
      context.stroke();
    }
  }

  function drawCell(x, y, color, radius = 6) {
    context.fillStyle = color;
    const size = cellSize - 4;
    const px = x * cellSize + 2;
    const py = y * cellSize + 2;
    const r = Math.min(radius, size / 2);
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
    if (!context) return;
    drawGrid();

    drawCell(food.x, food.y, "#ffd66d", 8);
    drawCell(enemy.x, enemy.y, "#ff6363", 10);

    snake.forEach((segment, index) => {
      const color = index === 0 ? "#b5ffd0" : "#42db78";
      drawCell(segment.x, segment.y, color, index === 0 ? 9 : 7);
    });

    context.fillStyle = "rgba(255,255,255,0.8)";
    context.font = "600 14px ui-monospace, SFMono-Regular, monospace";
    context.fillText("Matrix Snake", 14, 22);
  }

  function handleDirectionInput(value) {
    if (!running && !gameOver) {
      startGame();
    }
    applyDirection(value);
  }

  document.addEventListener("keydown", (event) => {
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

    if (event.key === " " || event.code === "Space") {
      event.preventDefault();
      pauseGame();
      return;
    }

    const nextDirection = keyMap[event.key];
    if (nextDirection) {
      event.preventDefault();
      handleDirectionInput(nextDirection);
    }
  });

  startBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", pauseGame);
  restartBtn.addEventListener("click", restartGame);

  dpadButtons.forEach((button) => {
    button.addEventListener("click", () => {
      handleDirectionInput(button.dataset.direction);
    });
  });

  window.addEventListener("resize", () => {
    syncCanvasSize();
  });

  overlay.querySelector("p:last-child").textContent =
    "Arrow keys or WASD. Mobile buttons are below. Press Start to begin, Pause to stop the loop, and Restart after game over.";

  pauseBtn.textContent = "Pause";
  highScoreValue.textContent = String(highScore);
  resetState();
  syncCanvasSize();
});
