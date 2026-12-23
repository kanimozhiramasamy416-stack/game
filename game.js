const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlaySubtitle = document.getElementById("overlaySubtitle");
const startBtn = document.getElementById("startBtn");
const scoreEl = document.getElementById("score");

const GROUND_Y = canvas.height - 70;
const GRAVITY = 0.65;
const JUMP_FORCE = -13;

let isRunning = false;
let score = 0;
let gridOffset = 0;
let animationId = null;

const player = {
  x: 100,
  y: GROUND_Y - 44,
  width: 36,
  height: 44,
  vy: 0,
  isGrounded: true,
};

function resetGame() {
  score = 0;
  scoreEl.textContent = "0";
  player.y = GROUND_Y - player.height;
  player.vy = 0;
  player.isGrounded = true;
}

function startGame() {
  resetGame();
  isRunning = true;
  overlay.classList.add("hidden");
  if (!animationId) {
    loop();
  }
}

function jump() {
  if (!isRunning) {
    startGame();
    return;
  }
  if (player.isGrounded) {
    player.vy = JUMP_FORCE;
    player.isGrounded = false;
  }
}

function update() {
  if (!isRunning) return;

  score += 1;
  scoreEl.textContent = Math.floor(score / 6);

  gridOffset = (gridOffset + 5) % 40;

  player.vy += GRAVITY;
  player.y += player.vy;

  if (player.y >= GROUND_Y - player.height) {
    player.y = GROUND_Y - player.height;
    player.vy = 0;
    player.isGrounded = true;
  }
}

function drawBackground() {
  ctx.fillStyle = "#090d1c";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle scrolling neon grid
  ctx.strokeStyle = "rgba(0, 240, 255, 0.1)";
  ctx.lineWidth = 1;
  for (let x = -gridOffset; x < canvas.width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GROUND_Y);
    ctx.stroke();
  }
  for (let y = 0; y < GROUND_Y; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Ground line
  ctx.strokeStyle = "#00f0ff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(canvas.width, GROUND_Y);
  ctx.stroke();

  // Ground fill
  ctx.fillStyle = "#0f1730";
  ctx.fillRect(0, GROUND_Y + 1, canvas.width, canvas.height - GROUND_Y);
}

function drawPlayer() {
  ctx.save();
  ctx.shadowColor = "#ff4fd8";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#ff4fd8";
  ctx.fillRect(player.x, player.y, player.width, player.height);
  ctx.restore();

  // Visor detail
  ctx.fillStyle = "#00f0ff";
  ctx.fillRect(player.x + 20, player.y + 10, 12, 8);
}

function render() {
  drawBackground();
  drawPlayer();
}

function loop() {
  update();
  render();
  animationId = requestAnimationFrame(loop);
}

startBtn.addEventListener("click", startGame);
canvas.addEventListener("mousedown", jump);
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    jump();
  }
});

// Initial render of the game screen
render();
