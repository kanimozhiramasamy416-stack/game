const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const startBtn = document.getElementById("startBtn");
const scoreEl = document.getElementById("score");

// Logical game dimensions (16:9)
const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 450;
const GROUND_Y = LOGICAL_HEIGHT - 70;
const GRAVITY = 0.65;
const JUMP_FORCE = -13;

let isRunning = false;
let score = 0;
let gridOffset = 0;
let animationId = null;

function resizeCanvas() {
  const container = canvas.parentElement;
  const displayWidth = container.clientWidth || LOGICAL_WIDTH;
  const displayHeight = Math.round((displayWidth * LOGICAL_HEIGHT) / LOGICAL_WIDTH);
  const dpr = window.devicePixelRatio || 1;

  canvas.style.width = `${displayWidth}px`;
  canvas.style.height = `${displayHeight}px`;
  canvas.width = Math.round(displayWidth * dpr);
  canvas.height = Math.round(displayHeight * dpr);

  // Map logical 800x450 coordinates to the physical canvas size
  const scaleX = canvas.width / LOGICAL_WIDTH;
  const scaleY = canvas.height / LOGICAL_HEIGHT;
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
}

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
  // Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  skyGrad.addColorStop(0, "#070913");
  skyGrad.addColorStop(0.65, "#111936");
  skyGrad.addColorStop(1, "#1e1640");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, GROUND_Y);

  // Subtle stars
  ctx.fillStyle = "rgba(232, 241, 255, 0.35)";
  for (let i = 0; i < 28; i++) {
    const sx = (i * 97 + 23) % LOGICAL_WIDTH;
    const sy = (i * 53 + 17) % (GROUND_Y - 60);
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Horizon pulse glow
  const sunGrad = ctx.createRadialGradient(
    LOGICAL_WIDTH / 2,
    GROUND_Y,
    10,
    LOGICAL_WIDTH / 2,
    GROUND_Y,
    140
  );
  sunGrad.addColorStop(0, "rgba(255, 79, 216, 0.35)");
  sunGrad.addColorStop(1, "rgba(255, 79, 216, 0)");
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, GROUND_Y - 140, LOGICAL_WIDTH, 140);

  // Subtle scrolling neon grid in sky
  ctx.strokeStyle = "rgba(0, 240, 255, 0.08)";
  ctx.lineWidth = 1;
  for (let x = -gridOffset; x < LOGICAL_WIDTH; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GROUND_Y);
    ctx.stroke();
  }
  for (let y = 0; y < GROUND_Y; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(LOGICAL_WIDTH, y);
    ctx.stroke();
  }

  // Ground fill
  ctx.fillStyle = "#0b1124";
  ctx.fillRect(0, GROUND_Y, LOGICAL_WIDTH, LOGICAL_HEIGHT - GROUND_Y);

  // Ground neon line
  ctx.strokeStyle = "#00f0ff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(LOGICAL_WIDTH, GROUND_Y);
  ctx.stroke();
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

window.addEventListener("resize", () => {
  resizeCanvas();
  if (!isRunning) {
    render();
  }
});

// Initial setup and render of the game screen
resizeCanvas();
render();
