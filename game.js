const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlaySubtitle = document.getElementById("overlaySubtitle");
const startBtn = document.getElementById("startBtn");
const scoreEl = document.getElementById("score");
const pulseStatusEl = document.getElementById("pulseStatus");
const levelBadgeEl = document.getElementById("levelBadge");
const energyBarEl = document.getElementById("energyBar");
const livesDisplayEl = document.getElementById("livesDisplay");
const timerDisplayEl = document.getElementById("timerDisplay");
const muteBtn = document.getElementById("muteBtn");
const pauseBtn = document.getElementById("pauseBtn");
const restartBtn = document.getElementById("restartBtn");
const resumeBtn = document.getElementById("resumeBtn");

// Logical game dimensions (16:9)
const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 450;
const GROUND_Y = LOGICAL_HEIGHT - 70;
const MOVE_ACCEL = 0.85;
const MAX_SPEED = 6.5;
const FRICTION = 0.82;
// Level 1: Beginner-friendly slow pulse timing
const LEVEL_1_CONFIG = {
  safePulseFrames: 180,   // ~3.0s at 60fps
  unsafePulseFrames: 108, // ~1.8s at 60fps
  obstacleSpeed: 3.4,
  spawnInterval: 130,
  energyDrainPerMove: 0.2,
  levelTimeSeconds: 45,
};

// Level 2: Faster pulse, environmental switches, strict energy limit
const LEVEL_2_CONFIG = {
  safePulseFrames: 132,   // ~2.2s at 60fps
  unsafePulseFrames: 90,  // ~1.5s at 60fps
  obstacleSpeed: 4.6,
  spawnInterval: 95,
  energyDrainPerMove: 0.45,
  levelTimeSeconds: 45,
};

// Level 3: Moving obstacles, faster pulse intervals, intense patterns
const LEVEL_3_CONFIG = {
  safePulseFrames: 96,    // ~1.6s at 60fps
  unsafePulseFrames: 72,  // ~1.2s at 60fps
  obstacleSpeed: 5.6,
  spawnInterval: 72,
  energyDrainPerMove: 0.55,
  levelTimeSeconds: 50,
};

// Level 4: Multiple obstacles, difficult pulse timing, limited lives
const LEVEL_4_CONFIG = {
  safePulseFrames: 75,    // ~1.25s at 60fps
  unsafePulseFrames: 66,  // ~1.1s at 60fps
  obstacleSpeed: 6.4,
  spawnInterval: 58,
  energyDrainPerMove: 0.6,
  levelTimeSeconds: 55,
};

// Level 5 (Final): Advanced obstacles, fastest pulses, limited resources
const LEVEL_5_CONFIG = {
  safePulseFrames: 56,    // ~0.93s at 60fps
  unsafePulseFrames: 54,  // ~0.9s at 60fps
  obstacleSpeed: 7.2,
  spawnInterval: 46,
  energyDrainPerMove: 0.72,
  levelTimeSeconds: 60,
};

const LEVEL_2_SCORE_THRESHOLD = 150;
const LEVEL_3_SCORE_THRESHOLD = 320;
const LEVEL_4_SCORE_THRESHOLD = 520;
const LEVEL_5_SCORE_THRESHOLD = 720;
const FINAL_OBJECTIVE_SCORE = 900;

let isRunning = false;
let isPaused = false;
let level = 1;
let lives = 3;
let invulnTimer = 0;
let energy = 100;
let energyBoostTimer = 0;
let hasShield = false;
let timeRemainingFrames = LEVEL_1_CONFIG.levelTimeSeconds * 60;
let score = 0; // Frame counter used for animations
let totalScore = 0;
let moveScoreTimer = 0;
let gridOffset = 0;
let animationId = null;
let isSafePulse = true;
let pulseTimer = 0;
let pulseBlend = 0; // 0 = safe, 1 = unsafe (smoothly interpolated)
const pulseRings = [];
const obstacles = [];
const rewards = [];
let spawnTimer = 0;
let rewardSpawnTimer = 0;
let levelBannerText = "";
let levelBannerTimer = 0;
let envSwitch = null; // { x, y, size, active }
let laserGate = null; // { x, y, width, height, active }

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

// --- Web Audio API Synthesizer (Music & SFX) ---
let audioCtx = null;
let isMuted = false;
let bgMusicInterval = null;
let bgStep = 0;
let moveSfxCooldown = 0;

function initAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playTone(freq, duration, type = "sine", volume = 0.08, delay = 0) {
  if (isMuted || !audioCtx) return;
  const now = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function startBgMusic() {
  stopBgMusic();
  const bassNotes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
  bgMusicInterval = setInterval(() => {
    if (!isRunning || isMuted) return;
    const freq = bassNotes[bgStep % bassNotes.length];
    playTone(freq, 0.18, "triangle", 0.045);
    bgStep += 1;
  }, 240);
}

function stopBgMusic() {
  if (bgMusicInterval) {
    clearInterval(bgMusicInterval);
    bgMusicInterval = null;
  }
}

function playMoveSound() {
  if (moveSfxCooldown > 0) return;
  playTone(280, 0.05, "sine", 0.025);
  moveSfxCooldown = 10;
}

function playPulseSound(safe) {
  if (safe) {
    playTone(523.25, 0.12, "sine", 0.07);
    playTone(659.25, 0.16, "sine", 0.07, 0.07);
  } else {
    playTone(220, 0.18, "sawtooth", 0.06);
    playTone(164.81, 0.22, "sawtooth", 0.06, 0.09);
  }
}

function playRewardSound() {
  playTone(587.33, 0.08, "sine", 0.08);
  playTone(880, 0.14, "sine", 0.08, 0.06);
}

function playWinSound() {
  playTone(523.25, 0.12, "triangle", 0.09, 0);
  playTone(659.25, 0.12, "triangle", 0.09, 0.1);
  playTone(783.99, 0.15, "triangle", 0.09, 0.2);
  playTone(1046.5, 0.35, "triangle", 0.1, 0.32);
}

function playLoseSound() {
  playTone(300, 0.18, "sawtooth", 0.08, 0);
  playTone(220, 0.2, "sawtooth", 0.08, 0.15);
  playTone(140, 0.35, "sawtooth", 0.09, 0.32);
}

muteBtn.addEventListener("click", () => {
  isMuted = !isMuted;
  muteBtn.textContent = isMuted ? "🔇" : "🔊";
});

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

function getLevelConfig() {
  if (level === 1) return LEVEL_1_CONFIG;
  if (level === 2) return LEVEL_2_CONFIG;
  if (level === 3) return LEVEL_3_CONFIG;
  if (level === 4) return LEVEL_4_CONFIG;
  return LEVEL_5_CONFIG;
}

function updateLivesUI() {
  const count = Math.max(0, lives);
  livesDisplayEl.textContent = `${"♥".repeat(count)} (${count})`;
}

function updateTimerUI() {
  const seconds = Math.max(0, Math.ceil(timeRemainingFrames / 60));
  timerDisplayEl.textContent = `TIME: ${seconds}s`;
  if (seconds <= 10) {
    timerDisplayEl.classList.add("low");
  } else {
    timerDisplayEl.classList.remove("low");
  }
}

function updateEnergyUI() {
  const clamped = Math.max(0, Math.min(100, energy));
  energyBarEl.style.width = `${clamped}%`;
  energyBarEl.style.background =
    clamped > 30
      ? "linear-gradient(90deg, #00f0ff, #4dff88)"
      : "linear-gradient(90deg, #ff2a6d, #ff9e00)";
}

function addScore(points) {
  totalScore += points;
  scoreEl.textContent = totalScore;
}

function showLevelBanner(text) {
  levelBannerText = text;
  levelBannerTimer = 120; // ~2s display
}

function resetGame() {
  level = 1;
  lives = 3;
  invulnTimer = 0;
  energy = 100;
  energyBoostTimer = 0;
  hasShield = false;
  timeRemainingFrames = LEVEL_1_CONFIG.levelTimeSeconds * 60;
  score = 0;
  totalScore = 0;
  moveScoreTimer = 0;
  scoreEl.textContent = "0";
  levelBadgeEl.textContent = "LVL 1";
  isSafePulse = true;
  pulseTimer = 0;
  pulseBlend = 0;
  pulseRings.length = 0;
  obstacles.length = 0;
  rewards.length = 0;
  spawnTimer = 0;
  rewardSpawnTimer = 0;
  levelBannerTimer = 0;
  levelBannerText = "";
  envSwitch = null;
  laserGate = null;
  updatePulseUI();
  updateEnergyUI();
  updateLivesUI();
  updateTimerUI();
  player.x = 100;
  player.y = GROUND_Y - player.height;
  player.vx = 0;
  player.vy = 0;
  player.isGrounded = true;
}

function spawnObstacle() {
  const cfg = getLevelConfig();
  if (level === 1) {
    // Level 1: Simple, low-profile ground obstacles
    const height = 32 + Math.floor(Math.random() * 18);
    const width = 26 + Math.floor(Math.random() * 10);
    obstacles.push({
      x: LOGICAL_WIDTH + 20,
      y: GROUND_Y - height,
      width,
      height,
      speed: cfg.obstacleSpeed,
    });
    return;
  }

  // Level 2 & 3: Mix of ground, aerial, and (in Level 3) oscillating moving obstacles
  const height = 36 + Math.floor(Math.random() * 38);
  const width = 28 + Math.floor(Math.random() * 14);
  const isAerial = level === 3 || Math.random() > 0.5;
  const baseY = isAerial
    ? 70 + Math.floor(Math.random() * (GROUND_Y - height - 110))
    : GROUND_Y - height;

  obstacles.push({
    x: LOGICAL_WIDTH + 20,
    y: baseY,
    baseY,
    width,
    height,
    speed: cfg.obstacleSpeed,
    oscillateAmp: level >= 3 ? 35 + Math.random() * 35 : 0,
    oscillateFreq: level >= 3 ? 0.05 + Math.random() * 0.04 : 0,
    age: 0,
  });

  // Level 4 & 5: Spawn multiple obstacles (paired/staggered hazard)
  if (level >= 4) {
    const secondHeight = 34 + Math.floor(Math.random() * 30);
    const secondBaseY =
      baseY > GROUND_Y / 2
        ? 45 + Math.floor(Math.random() * 80)
        : GROUND_Y - secondHeight;

    obstacles.push({
      x: LOGICAL_WIDTH + 85,
      y: secondBaseY,
      baseY: secondBaseY,
      width: 28,
      height: secondHeight,
      speed: cfg.obstacleSpeed,
      oscillateAmp: 25,
      oscillateFreq: 0.06,
      age: 15,
    });
  }
}

function spawnReward() {
  const size = 22;
  const y = 60 + Math.floor(Math.random() * (GROUND_Y - size - 80));
  const roll = Math.random();
  let type = "orb";
  if (roll > 0.78) type = "shield";
  else if (roll > 0.52) type = "energyBoost";

  rewards.push({
    x: LOGICAL_WIDTH + 20,
    y,
    width: size,
    height: size,
    speed: 3.2,
    type,
    points: type === "orb" ? 25 : 40,
  });
}

function spawnLevel2SwitchAndGate() {
  if (envSwitch || laserGate) return;
  envSwitch = {
    x: 240 + Math.floor(Math.random() * 220),
    y: 120 + Math.floor(Math.random() * (GROUND_Y - 190)),
    width: 26,
    height: 26,
    active: false,
  };
  laserGate = {
    x: LOGICAL_WIDTH + 40,
    y: 0,
    width: 18,
    height: GROUND_Y,
    active: true,
    speed: 2.2,
  };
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

function handlePlayerHit(reason) {
  if (invulnTimer > 0) return;
  if (hasShield) {
    hasShield = false;
    invulnTimer = 45;
    return;
  }
  lives -= 1;
  updateLivesUI();
  if (lives <= 0) {
    triggerGameOver(reason);
  } else {
    invulnTimer = 60; // ~1s brief invulnerability after losing a life
  }
}

function triggerGameOver(reason = "You hit a hazard!") {
  isRunning = false;
  isPaused = false;
  stopBgMusic();
  playLoseSound();
  overlayTitle.textContent = "GAME OVER";
  overlaySubtitle.textContent = `${reason} Total Score: ${totalScore}`;
  resumeBtn.classList.add("hidden");
  startBtn.textContent = "PLAY AGAIN";
  overlay.classList.remove("hidden");
}

function triggerVictory() {
  isRunning = false;
  isPaused = false;
  stopBgMusic();
  playWinSound();
  addScore(200); // Final level completion bonus
  overlayTitle.textContent = "MISSION COMPLETE!";
  overlaySubtitle.textContent = `You conquered all 5 levels of Pulse Runner! Total Score: ${totalScore}`;
  resumeBtn.classList.add("hidden");
  startBtn.textContent = "PLAY AGAIN";
  overlay.classList.remove("hidden");
}

function pauseGame() {
  if (!isRunning || isPaused) return;
  isPaused = true;
  isRunning = false;
  stopBgMusic();
  overlayTitle.textContent = "PAUSED";
  overlaySubtitle.textContent = "Take a breather. Click Resume to continue.";
  resumeBtn.classList.remove("hidden");
  startBtn.textContent = "RESTART";
  overlay.classList.remove("hidden");
}

function resumeGame() {
  if (!isPaused) return;
  isPaused = false;
  isRunning = true;
  initAudio();
  startBgMusic();
  overlay.classList.add("hidden");
}

function startGame() {
  initAudio();
  resetGame();
  isPaused = false;
  isRunning = true;
  resumeBtn.classList.add("hidden");
  startBgMusic();
  overlay.classList.add("hidden");
  if (!animationId) {
    loop();
  }
}

function update() {
  if (!isRunning) return;

  score += 1;
  if (score % 12 === 0) {
    addScore(1); // Base survival score
  }

  // Countdown timer for current level
  timeRemainingFrames -= 1;
  if (timeRemainingFrames % 15 === 0 || timeRemainingFrames <= 0) {
    updateTimerUI();
  }
  if (timeRemainingFrames <= 0) {
    triggerGameOver("Time's Up! You ran out of time.");
    return;
  }

  // Advance through levels when reaching score thresholds
  if (level === 1 && totalScore >= LEVEL_2_SCORE_THRESHOLD) {
    level = 2;
    levelBadgeEl.textContent = "LVL 2";
    energy = 100;
    timeRemainingFrames = LEVEL_2_CONFIG.levelTimeSeconds * 60;
    addScore(100); // Level 1 completion bonus
    showLevelBanner("LEVEL 1 COMPLETE! +100 BONUS — WELCOME TO LEVEL 2");
    updateEnergyUI();
    updateTimerUI();
    spawnLevel2SwitchAndGate();
  } else if (level === 2 && totalScore >= LEVEL_3_SCORE_THRESHOLD) {
    level = 3;
    levelBadgeEl.textContent = "LVL 3";
    energy = 100;
    timeRemainingFrames = LEVEL_3_CONFIG.levelTimeSeconds * 60;
    addScore(100); // Level 2 completion bonus
    showLevelBanner("LEVEL 2 COMPLETE! +100 BONUS — WELCOME TO LEVEL 3");
    updateEnergyUI();
    updateTimerUI();
  } else if (level === 3 && totalScore >= LEVEL_4_SCORE_THRESHOLD) {
    level = 4;
    levelBadgeEl.textContent = "LVL 4";
    energy = 100;
    timeRemainingFrames = LEVEL_4_CONFIG.levelTimeSeconds * 60;
    addScore(100); // Level 3 completion bonus
    showLevelBanner("LEVEL 3 COMPLETE! +100 BONUS — WELCOME TO LEVEL 4");
    updateEnergyUI();
    updateTimerUI();
  } else if (level === 4 && totalScore >= LEVEL_5_SCORE_THRESHOLD) {
    level = 5;
    levelBadgeEl.textContent = "LVL 5 (FINAL)";
    energy = 100;
    timeRemainingFrames = LEVEL_5_CONFIG.levelTimeSeconds * 60;
    addScore(100); // Level 4 completion bonus
    showLevelBanner("LEVEL 4 COMPLETE! +100 BONUS — FINAL LEVEL 5");
    updateEnergyUI();
    updateTimerUI();
  } else if (level === 5 && totalScore >= FINAL_OBJECTIVE_SCORE) {
    triggerVictory();
    return;
  }

  if (invulnTimer > 0) invulnTimer -= 1;
  if (energyBoostTimer > 0) energyBoostTimer -= 1;
  if (moveSfxCooldown > 0) moveSfxCooldown -= 1;
  if (levelBannerTimer > 0) levelBannerTimer -= 1;

  gridOffset = (gridOffset + 5) % 40;

  // Cycle between safe and unsafe pulse windows
  const cfg = getLevelConfig();
  pulseTimer += 1;
  const currentLimit = isSafePulse ? cfg.safePulseFrames : cfg.unsafePulseFrames;
  if (pulseTimer >= currentLimit) {
    isSafePulse = !isSafePulse;
    pulseTimer = 0;
    updatePulseUI();
    playPulseSound(isSafePulse);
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

  // Spawn and collect rewards
  rewardSpawnTimer += 1;
  if (rewardSpawnTimer >= 140) {
    spawnReward();
    rewardSpawnTimer = 0;
  }

  for (let i = rewards.length - 1; i >= 0; i--) {
    const rew = rewards[i];
    rew.x -= rew.speed;

    if (checkCollision(player, rew)) {
      playRewardSound();
      addScore(rew.points);
      if (rew.type === "energyBoost") {
        energyBoostTimer = 300; // ~5s of zero energy drain
        energy = Math.min(100, energy + 35);
        updateEnergyUI();
      } else if (rew.type === "shield") {
        hasShield = true;
      } else {
        energy = Math.min(100, energy + 10);
        updateEnergyUI();
      }
      rewards.splice(i, 1);
      continue;
    }

    if (rew.x + rew.width < -20) {
      rewards.splice(i, 1);
    }
  }

  // Spawn and move obstacles
  spawnTimer += 1;
  if (spawnTimer >= cfg.spawnInterval) {
    spawnObstacle();
    spawnTimer = 0;
  }

  // Level 2: Environmental switch & laser gate logic
  if (level === 2) {
    if (!envSwitch && !laserGate && Math.random() < 0.015) {
      spawnLevel2SwitchAndGate();
    }
    if (envSwitch && !envSwitch.active && checkCollision(player, envSwitch)) {
      envSwitch.active = true;
      if (laserGate) laserGate.active = false;
      energy = Math.min(100, energy + 25);
      updateEnergyUI();
    }
    if (laserGate) {
      laserGate.x -= laserGate.speed;
      if (laserGate.active && checkCollision(player, laserGate)) {
        triggerGameOver("Blocked by Laser Gate! Hit the cyan switch first.");
        return;
      }
      if (laserGate.x + laserGate.width < -20) {
        laserGate = null;
        envSwitch = null;
      }
    }
  }

  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];
    obs.x -= obs.speed;
    if (obs.oscillateAmp) {
      obs.age += 1;
      obs.y = obs.baseY + Math.sin(obs.age * obs.oscillateFreq) * obs.oscillateAmp;
      obs.y = Math.max(20, Math.min(GROUND_Y - obs.height, obs.y));
    }

    if (checkCollision(player, obs)) {
      handlePlayerHit("You hit a hazard!");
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

    // Award points & sound for successful movement during safe pulse windows
    if (Math.abs(player.vx) > 0.2 || Math.abs(player.vy) > 0.2) {
      playMoveSound();
      moveScoreTimer += 1;
      if (moveScoreTimer >= 10) {
        addScore(2);
        moveScoreTimer = 0;
      }
    }

    // Energy system: drains when moving (unless Energy Boost is active), regenerates slowly when still
    if (Math.abs(player.vx) > 0.2 || Math.abs(player.vy) > 0.2) {
      if (energyBoostTimer <= 0) {
        energy -= cfg.energyDrainPerMove;
        updateEnergyUI();
        if (energy <= 0) {
          triggerGameOver("Out of Energy! Use safe pulses carefully.");
          return;
        }
      }
    } else if (energy < 100) {
      energy = Math.min(100, energy + 0.12);
      updateEnergyUI();
    }
  } else {
    // Unsafe window: player must remain still (energy recovers slightly)
    player.vx = 0;
    player.vy = 0;
    if (energy < 100) {
      energy = Math.min(100, energy + 0.12);
      updateEnergyUI();
    }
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
  // Active Shield ring around player
  if (hasShield) {
    ctx.strokeStyle = "#00f0ff";
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, Math.max(width, height) * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawPlayer() {
  if (invulnTimer > 0 && Math.floor(invulnTimer / 5) % 2 === 0) {
    return; // Flash player during brief invulnerability
  }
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

  // Active Shield ring around player
  if (hasShield) {
    ctx.strokeStyle = "#00f0ff";
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, Math.max(width, height) * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawLevel2Elements() {
  if (level !== 2) return;

  // Environmental Switch
  if (envSwitch) {
    ctx.save();
    ctx.shadowColor = envSwitch.active ? "#4dff88" : "#00f0ff";
    ctx.shadowBlur = 14;
    ctx.fillStyle = envSwitch.active ? "#4dff88" : "#00f0ff";
    ctx.beginPath();
    ctx.roundRect(envSwitch.x, envSwitch.y, envSwitch.width, envSwitch.height, 6);
    ctx.fill();

    ctx.fillStyle = "#070913";
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(
      envSwitch.active ? "ON" : "SW",
      envSwitch.x + envSwitch.width / 2,
      envSwitch.y + envSwitch.height / 2 + 4
    );
    ctx.restore();
  }

  // Laser Gate
  if (laserGate && laserGate.active) {
    ctx.save();
    ctx.shadowColor = "#ff2a6d";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "rgba(255, 42, 109, 0.85)";
    ctx.fillRect(laserGate.x, laserGate.y, laserGate.width, laserGate.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(laserGate.x + 6, laserGate.y, 4, laserGate.height);
    ctx.restore();
  }
}

function drawPulseBorder() {
  if (!isRunning) return;
  const cfg = getLevelConfig();
  const currentLimit = isSafePulse ? cfg.safePulseFrames : cfg.unsafePulseFrames;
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
  // Active Shield ring around player
  if (hasShield) {
    ctx.strokeStyle = "#00f0ff";
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, Math.max(width, height) * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRewards() {
  for (const rew of rewards) {
    const cx = rew.x + rew.width / 2;
    const cy = rew.y + rew.height / 2;
    ctx.save();

    if (rew.type === "energyBoost") {
      ctx.shadowColor = "#4dff88";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#4dff88";
      ctx.beginPath();
      ctx.arc(cx, cy, rew.width / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#070913";
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("E", cx, cy + 4);
    } else if (rew.type === "shield") {
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#00f0ff";
      ctx.beginPath();
      ctx.arc(cx, cy, rew.width / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#070913";
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("S", cx, cy + 4);
    } else {
      ctx.shadowColor = "#ffd166";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(cx, cy, rew.width / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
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

  const tip =
    level === 1
      ? isSafePulse
        ? "LEVEL 1 TIP: SAFE PULSE — Move with Arrow Keys / WASD to dodge obstacles!"
        : "LEVEL 1 TIP: UNSAFE PULSE — Hold still until the cyan pulse returns!"
      : level === 2
        ? isSafePulse
          ? "LEVEL 2: Conserve ENERGY! Hit cyan SW switches to disable Laser Gates (+25 Energy)."
          : "LEVEL 2: UNSAFE PULSE — Hold still! Energy is precious."
        : level === 3
          ? isSafePulse
            ? "LEVEL 3: FAST PULSE & MOVING HAZARDS — Thread the needle!"
            : "LEVEL 3: UNSAFE PULSE — Freeze! Watch the oscillating hazards."
          : level === 4
            ? isSafePulse
              ? "LEVEL 4: MULTIPLE HAZARDS & LIMITED LIVES — Move fast & smart!"
              : "LEVEL 4: UNSAFE PULSE — Hold still! Every life counts."
            : isSafePulse
              ? `FINAL LEVEL 5: Reach ${FINAL_OBJECTIVE_SCORE} pts to win! (${totalScore}/${FINAL_OBJECTIVE_SCORE})`
              : "FINAL LEVEL 5: UNSAFE PULSE — Hold still! Rapid pulse active.";

  ctx.fillStyle = "rgba(7, 9, 19, 0.65)";
  ctx.beginPath();
  ctx.roundRect(LOGICAL_WIDTH / 2 - 260, LOGICAL_HEIGHT - 44, 520, 28, 14);
  ctx.fill();

  ctx.fillStyle = isSafePulse ? "#00f0ff" : "#ff9eb5";
  ctx.fillText(tip, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 25);
  // Active Shield ring around player
  if (hasShield) {
    ctx.strokeStyle = "#00f0ff";
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, Math.max(width, height) * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawLevelBanner() {
  if (levelBannerTimer <= 0 || !levelBannerText) return;
  const alpha = Math.min(1, levelBannerTimer / 25);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(7, 9, 19, 0.85)";
  ctx.strokeStyle = "#4dff88";
  ctx.shadowColor = "#4dff88";
  ctx.shadowBlur = 16;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(LOGICAL_WIDTH / 2 - 250, 44, 500, 40, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#4dff88";
  ctx.font = '700 15px "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(levelBannerText, LOGICAL_WIDTH / 2, 69);
  ctx.restore();
}

function render() {
  drawBackground();
  drawLevel2Elements();
  drawRewards();
  drawObstacles();
  drawPlayer();
  drawPulseBorder();
  drawGuidedInstructions();
  drawLevelBanner();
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
resumeBtn.addEventListener("click", resumeGame);
pauseBtn.addEventListener("click", () => {
  if (isPaused) resumeGame();
  else pauseGame();
});
restartBtn.addEventListener("click", startGame);

canvas.addEventListener("mousedown", () => {
  if (!isRunning && !isPaused) startGame();
});

window.addEventListener("keydown", (e) => {
  if (e.code === "KeyP" || e.code === "Escape") {
    e.preventDefault();
    if (isPaused) resumeGame();
    else if (isRunning) pauseGame();
    return;
  }
  const handled = setKeyState(e.code, true);
  if (handled) {
    e.preventDefault();
    if (!isRunning && !isPaused && (e.code === "Space" || e.code === "ArrowUp")) {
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
