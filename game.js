const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlaySubtitle = document.getElementById("overlaySubtitle");
const startBtn = document.getElementById("startBtn");
const scoreEl = document.getElementById("score");
const pulseStatusEl = document.getElementById("pulseStatus");

// Logical game dimensions (16:9)
const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 450;
const GROUND_Y = LOGICAL_HEIGHT - 70;
const MOVE_ACCEL = 0.85;
const MAX_SPEED = 6.5;
const FRICTION = 0.82;
// Level 1: Beginner-friendly slow pulse timing
const SAFE_PULSE_FRAMES = 180;   // ~3.0s at 60fps
const UNSAFE_PULSE_FRAMES = 108; // ~1.8s at 60fps
const LEVEL_1_OBSTACLE_SPEED = 3.4;
const LEVEL_1_SPAWN_INTERVAL = 130;

let isRunning = false;
let score = 0;
let gridOffset = 0;
let animationId = null;
let isSafePulse = true;
let pulseTimer = 0;
let pulseBlend = 0; // 0 = safe, 1 = unsafe (smoothly interpolated)
const pulseRings = [];
const obstacles = [];
let spawnTimer = 0;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpColor(c1, c2, t) {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r}, ${g}, ${b})`;
}

const keys = {
  left: false,
  right: false,
  up: false,
  down: false,
};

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
  y: GROUND_Y - 48,
  width: 40,
  height: 48,
  vx: 0,
  vy: 0,
  isGrounded: true,
};

function updatePulseUI() {
  if (isSafePulse) {
    pulseStatusEl.textContent = "PULSE: SAFE (MOVE)";
    pulseStatusEl.className = "pulse-status safe";
  } else {
    pulseStatusEl.textContent = "PULSE: UNSAFE (HOLD STILL)";
    pulseStatusEl.className = "pulse-status unsafe";
  }
}

function resetGame() {
  score = 0;
  scoreEl.textContent = "0";
  isSafePulse = true;
  pulseTimer = 0;
  pulseBlend = 0;
  pulseRings.length = 0;
  obstacles.length = 0;
  spawnTimer = 0;
  updatePulseUI();
  player.x = 100;
  player.y = GROUND_Y - player.height;
  player.vx = 0;
  player.vy = 0;
  player.isGrounded = true;
}

function spawnObstacle() {
  // Level 1: Simple, low-profile ground obstacles
  const height = 32 + Math.floor(Math.random() * 18);
  const width = 26 + Math.floor(Math.random() * 10);
  const y = GROUND_Y - height;

  obstacles.push({
    x: LOGICAL_WIDTH + 20,
    y,
    width,
    height,
    speed: LEVEL_1_OBSTACLE_SPEED,
  });
}

function checkCollision(a, b) {
  const pad = 4; // Slightly forgiving hitbox
  return (
    a.x + pad < b.x + b.width - pad &&
    a.x + a.width - pad > b.x + pad &&
    a.y + pad < b.y + b.height - pad &&
    a.y + a.height - pad > b.y + pad
  );
}

function triggerGameOver() {
  isRunning = false;
  const finalScore = Math.floor(score / 6);
  overlayTitle.textContent = "GAME OVER";
  overlaySubtitle.textContent = `You hit a hazard! Final Score: ${finalScore}`;
  startBtn.textContent = "PLAY AGAIN";
  overlay.classList.remove("hidden");
}

function startGame() {
  resetGame();
  isRunning = true;
  overlay.classList.add("hidden");
  if (!animationId) {
    loop();
  }
}

function update() {
  if (!isRunning) return;

  score += 1;
  scoreEl.textContent = Math.floor(score / 6);

  gridOffset = (gridOffset + 5) % 40;

  // Cycle between safe and unsafe pulse windows
  pulseTimer += 1;
  const currentLimit = isSafePulse ? SAFE_PULSE_FRAMES : UNSAFE_PULSE_FRAMES;
  if (pulseTimer >= currentLimit) {
    isSafePulse = !isSafePulse;
    pulseTimer = 0;
    updatePulseUI();
    pulseRings.push({
      radius: 16,
      alpha: 0.9,
      safe: isSafePulse,
    });
  }

  // Smoothly transition visual blend between safe (0) and unsafe (1)
  const targetBlend = isSafePulse ? 0 : 1;
  pulseBlend += (targetBlend - pulseBlend) * 0.08;

  // Update expanding glowing pulse rings
  for (let i = pulseRings.length - 1; i >= 0; i--) {
    pulseRings[i].radius += 6;
    pulseRings[i].alpha *= 0.95;
    if (pulseRings[i].alpha < 0.02) {
      pulseRings.splice(i, 1);
    }
  }

  // Spawn and move obstacles
  spawnTimer += 1;
  if (spawnTimer >= LEVEL_1_SPAWN_INTERVAL) {
    spawnObstacle();
    spawnTimer = 0;
  }

  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];
    obs.x -= obs.speed;

    if (checkCollision(player, obs)) {
      triggerGameOver();
      return;
    }

    if (obs.x + obs.width < -20) {
      obstacles.splice(i, 1);
    }
  }

  if (isSafePulse) {
    // Horizontal movement
    if (keys.left) player.vx -= MOVE_ACCEL;
    if (keys.right) player.vx += MOVE_ACCEL;
    if (!keys.left && !keys.right) player.vx *= FRICTION;

    // Vertical movement
    if (keys.up) player.vy -= MOVE_ACCEL;
    if (keys.down) player.vy += MOVE_ACCEL;
    if (!keys.up && !keys.down) player.vy *= FRICTION;

    // Clamp speed
    player.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, player.vx));
    player.vy = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, player.vy));

    // Snap tiny velocities to 0
    if (Math.abs(player.vx) < 0.05) player.vx = 0;
    if (Math.abs(player.vy) < 0.05) player.vy = 0;

    player.x += player.vx;
    player.y += player.vy;

    // Keep player within playfield bounds
    player.x = Math.max(0, Math.min(LOGICAL_WIDTH - player.width, player.x));
    player.y = Math.max(0, Math.min(GROUND_Y - player.height, player.y));
    player.isGrounded = player.y >= GROUND_Y - player.height - 1;
  } else {
    // Unsafe window: player must remain still
    player.vx = 0;
    player.vy = 0;
  }
}

function drawBackground() {
  // Smoothly interpolated sky gradient (safe: deep blue/cyan -> unsafe: deep crimson/violet)
  const skyTop = lerpColor([7, 9, 19], [24, 6, 18], pulseBlend);
  const skyMid = lerpColor([17, 25, 54], [48, 12, 34], pulseBlend);
  const skyBot = lerpColor([30, 22, 64], [74, 14, 42], pulseBlend);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  skyGrad.addColorStop(0, skyTop);
  skyGrad.addColorStop(0.65, skyMid);
  skyGrad.addColorStop(1, skyBot);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, GROUND_Y);

  // Subtle stars
  ctx.fillStyle = "rgba(232, 241, 255, 0.35)";
  for (let i = 0; i < 28; i++) {
    const sx = (i * 97 + 23) % LOGICAL_WIDTH;
    const sy = (i * 53 + 17) % (GROUND_Y - 60);
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Horizon pulse glow (transitions from cyan/magenta to crimson)
  const glowColor = isSafePulse
    ? `rgba(0, 240, 255, ${0.28 * (1 - pulseBlend) + 0.12})`
    : `rgba(255, 42, 109, ${0.42 * pulseBlend + 0.12})`;
  const sunGrad = ctx.createRadialGradient(
    LOGICAL_WIDTH / 2,
    GROUND_Y,
    10,
    LOGICAL_WIDTH / 2,
    GROUND_Y,
    160
  );
  sunGrad.addColorStop(0, glowColor);
  sunGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, GROUND_Y - 160, LOGICAL_WIDTH, 160);

  // Expanding glowing pulse rings
  for (const ring of pulseRings) {
    ctx.save();
    ctx.strokeStyle = ring.safe
      ? `rgba(0, 240, 255, ${ring.alpha})`
      : `rgba(255, 42, 109, ${ring.alpha})`;
    ctx.shadowColor = ring.safe ? "#00f0ff" : "#ff2a6d";
    ctx.shadowBlur = 16;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(LOGICAL_WIDTH / 2, GROUND_Y, ring.radius, Math.PI, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle scrolling neon grid in sky
  const gridColor = lerpColor([0, 240, 255], [255, 42, 109], pulseBlend);
  ctx.strokeStyle = gridColor.replace("rgb(", "rgba(").replace(")", ", 0.1)");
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
  ctx.fillStyle = lerpColor([11, 17, 36], [26, 8, 22], pulseBlend);
  ctx.fillRect(0, GROUND_Y, LOGICAL_WIDTH, LOGICAL_HEIGHT - GROUND_Y);

  // Ground neon line
  ctx.save();
  ctx.strokeStyle = lerpColor([0, 240, 255], [255, 42, 109], pulseBlend);
  ctx.shadowColor = isSafePulse ? "#00f0ff" : "#ff2a6d";
  ctx.shadowBlur = 12;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(LOGICAL_WIDTH, GROUND_Y);
  ctx.stroke();
  ctx.restore();
}

function drawPlayer() {
  const { x, y, width, height, isGrounded } = player;
  const runCycle = isRunning ? Math.sin(score * 0.35) : 0;

  ctx.save();

  // Energy trail behind the runner
  if (isRunning) {
    const trailGrad = ctx.createLinearGradient(x - 28, y, x, y);
    trailGrad.addColorStop(0, "rgba(0, 240, 255, 0)");
    trailGrad.addColorStop(1, "rgba(0, 240, 255, 0.45)");
    ctx.fillStyle = trailGrad;
    ctx.fillRect(x - 28, y + 14, 28, 18);
  }

  // Outer neon glow
  ctx.shadowColor = "#ff4fd8";
  ctx.shadowBlur = 14;

  // Cyber-armor torso
  const bodyGrad = ctx.createLinearGradient(x, y + 14, x, y + height - 10);
  bodyGrad.addColorStop(0, "#ff4fd8");
  bodyGrad.addColorStop(1, "#7b2cbf");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 14, width - 12, height - 24, 6);
  ctx.fill();

  // Pulse core on chest
  ctx.fillStyle = "#00f0ff";
  ctx.beginPath();
  ctx.arc(x + width / 2 + 2, y + 25, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Sleek helmet / head
  ctx.fillStyle = "#1b264f";
  ctx.beginPath();
  ctx.roundRect(x + 8, y, width - 14, 16, 6);
  ctx.fill();

  // Glowing cyan visor
  ctx.shadowColor = "#00f0ff";
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#00f0ff";
  ctx.beginPath();
  ctx.roundRect(x + 18, y + 4, 15, 6, 3);
  ctx.fill();

  // Animated legs or jump thrusters
  ctx.shadowBlur = 8;
  ctx.fillStyle = "#ff4fd8";
  if (isGrounded) {
    const leftLegY = y + height - 12 + runCycle * 4;
    const rightLegY = y + height - 12 - runCycle * 4;
    ctx.fillRect(x + 10, leftLegY, 7, 12);
    ctx.fillRect(x + width - 17, rightLegY, 7, 12);
  } else {
    // Tucked legs + hover thruster glow while jumping
    ctx.fillRect(x + 10, y + height - 14, 7, 10);
    ctx.fillRect(x + width - 17, y + height - 14, 7, 10);
    ctx.fillStyle = "#00f0ff";
    ctx.fillRect(x + 11, y + height - 4, 5, 6);
    ctx.fillRect(x + width - 16, y + height - 4, 5, 6);
  }

  ctx.restore();
}

function drawPulseBorder() {
  if (!isRunning) return;
  const currentLimit = isSafePulse ? SAFE_PULSE_FRAMES : UNSAFE_PULSE_FRAMES;
  const progress = Math.max(0, 1 - pulseTimer / currentLimit);
  const pulseGlow = 0.5 + 0.5 * Math.sin(score * 0.15);

  ctx.save();
  // Smoothly glowing outer border
  ctx.strokeStyle = lerpColor([0, 240, 255], [255, 42, 109], pulseBlend);
  ctx.shadowColor = isSafePulse ? "#00f0ff" : "#ff2a6d";
  ctx.shadowBlur = 12 + pulseGlow * 10;
  ctx.lineWidth = lerp(4, 8, pulseBlend);
  ctx.strokeRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Pulse window progress bar at top of canvas
  const barWidth = 220;
  const barHeight = 6;
  const barX = (LOGICAL_WIDTH - barWidth) / 2;
  const barY = 14;

  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.fillRect(barX, barY, barWidth, barHeight);

  ctx.fillStyle = isSafePulse ? "#00f0ff" : "#ff2a6d";
  ctx.shadowColor = isSafePulse ? "#00f0ff" : "#ff2a6d";
  ctx.shadowBlur = 10;
  ctx.fillRect(barX, barY, barWidth * progress, barHeight);
  ctx.restore();
}

function drawObstacles() {
  for (const obs of obstacles) {
    ctx.save();
    ctx.shadowColor = "#ff9e00";
    ctx.shadowBlur = 14;
    const obsGrad = ctx.createLinearGradient(obs.x, obs.y, obs.x, obs.y + obs.height);
    obsGrad.addColorStop(0, "#ff9e00");
    obsGrad.addColorStop(1, "#ff2a6d");
    ctx.fillStyle = obsGrad;
    ctx.beginPath();
    ctx.roundRect(obs.x, obs.y, obs.width, obs.height, 6);
    ctx.fill();

    // Inner hazard core
    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.fillRect(obs.x + 5, obs.y + 6, obs.width - 10, 4);
    ctx.restore();
  }
}

function drawGuidedInstructions() {
  if (!isRunning) return;
  ctx.save();
  ctx.font = '600 14px "Segoe UI", sans-serif';
  ctx.textAlign = "center";

  const tip = isSafePulse
    ? "LEVEL 1 TIP: SAFE PULSE — Move with Arrow Keys / WASD to dodge obstacles!"
    : "LEVEL 1 TIP: UNSAFE PULSE — Hold still until the cyan pulse returns!";

  ctx.fillStyle = "rgba(7, 9, 19, 0.65)";
  ctx.beginPath();
  ctx.roundRect(LOGICAL_WIDTH / 2 - 260, LOGICAL_HEIGHT - 44, 520, 28, 14);
  ctx.fill();

  ctx.fillStyle = isSafePulse ? "#00f0ff" : "#ff9eb5";
  ctx.fillText(tip, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 25);
  ctx.restore();
}

function render() {
  drawBackground();
  drawObstacles();
  drawPlayer();
  drawPulseBorder();
  drawGuidedInstructions();
}

function loop() {
  update();
  render();
  animationId = requestAnimationFrame(loop);
}

function setKeyState(code, pressed) {
  switch (code) {
    case "ArrowLeft":
    case "KeyA":
      keys.left = pressed;
      return true;
    case "ArrowRight":
    case "KeyD":
      keys.right = pressed;
      return true;
    case "ArrowUp":
    case "KeyW":
    case "Space":
      keys.up = pressed;
      return true;
    case "ArrowDown":
    case "KeyS":
      keys.down = pressed;
      return true;
    default:
      return false;
  }
}

startBtn.addEventListener("click", startGame);
canvas.addEventListener("mousedown", () => {
  if (!isRunning) startGame();
});

window.addEventListener("keydown", (e) => {
  const handled = setKeyState(e.code, true);
  if (handled) {
    e.preventDefault();
    if (!isRunning && (e.code === "Space" || e.code === "ArrowUp")) {
      startGame();
    }
  }
});

window.addEventListener("keyup", (e) => {
  setKeyState(e.code, false);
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
