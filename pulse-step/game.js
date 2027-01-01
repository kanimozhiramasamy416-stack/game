(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const startBtn = document.getElementById("startBtn");
  const nextBtn = document.getElementById("nextBtn");
  const muteBtn = document.getElementById("muteBtn");
  const retryBtn = document.getElementById("retryBtn");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayDesc = document.getElementById("overlayDesc");
  const scoreValue = document.getElementById("scoreValue");
  const progressValue = document.getElementById("progressValue");
  const timeValue = document.getElementById("timeValue");
  const shieldsValue = document.getElementById("shieldsValue");
  const bestValue = document.getElementById("bestValue");

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const keys = new Set();
  const MOVE_KEYS = new Set([
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
  ]);

  const LEVELS = {
    1: {
      safeDuration: 2.0,
      lockedDuration: 1.3,
      shields: 3,
      moveCap: Infinity,
      nodes: [
        { id: "node-1", x: 220, y: 180, shape: "circle", r: 14 },
        { id: "node-2", x: 740, y: 180, shape: "diamond", r: 15 },
        { id: "node-3", x: 480, y: 410, shape: "circle", r: 14 },
      ],
      switches: [],
    },
    2: {
      safeDuration: 1.75,
      lockedDuration: 1.2,
      shields: 2,
      moveCap: 7,
      nodes: [
        { id: "l2-node-1", x: 140, y: 130, shape: "diamond", r: 15, symbol: "▲" },
        { id: "l2-node-2", x: 820, y: 130, shape: "diamond", r: 15, symbol: "■" },
        { id: "l2-node-3", x: 140, y: 420, shape: "circle", r: 14, symbol: "▲" },
        { id: "l2-node-4", x: 820, y: 420, shape: "circle", r: 14, symbol: "■" },
      ],
      switches: [
        { id: "sw-1", x: 340, y: 270, r: 16, active: false, symbol: "▲" },
        { id: "sw-2", x: 620, y: 270, r: 16, active: false, symbol: "■" },
      ],
    },
  };

  const state = {
    level: 1,
    running: false,
    completed: false,
    score: 0,
    elapsedTime: 0,
    best: Number(localStorage.getItem("pulse_step_best") || 0),
    muted: false,
    audioCtx: null,
    shields: 3,
    movesLeft: Infinity,
    usedCurrentPulse: false,
    pulseSafe: true,
    pulseTimer: 0,
    safeDuration: 2.0,
    lockedDuration: 1.3,
    activeCue: {
      x: WIDTH / 2,
      y: 56,
      duration: 2.0,
      safe: true,
    },
    wasMoving: false,
    feedbackText: "",
    feedbackTimer: 0,
    firstOrbCollected: false,
    violationCooldown: 0,
    flashTimer: 0,
    lastTime: 0,
    player: {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      radius: 14,
      speed: 260,
    },
    orb: {
      x: 220,
      y: 180,
      radius: 11,
      pulse: 0,
    },
    interactiveNodes: [
      {
        id: "node-1",
        x: 220,
        y: 180,
        shape: "circle",
        r: 14,
        state: "idle",
        resetValue: { x: 220, y: 180, shape: "circle", r: 14, state: "idle" },
      },
      {
        id: "node-2",
        x: 740,
        y: 180,
        shape: "diamond",
        r: 15,
        state: "idle",
        resetValue: { x: 740, y: 180, shape: "diamond", r: 15, state: "idle" },
      },
      {
        id: "node-3",
        x: 480,
        y: 410,
        shape: "circle",
        r: 14,
        state: "idle",
        resetValue: { x: 480, y: 410, shape: "circle", r: 14, state: "idle" },
      },
    ],
    pointer: {
      active: false,
      x: WIDTH / 2,
      y: HEIGHT / 2,
    },
    inactiveHazards: [
      { x: 160, y: 120, r: 16 },
      { x: 800, y: 120, r: 16 },
      { x: 800, y: 420, r: 16 },
    ],
    switches: [],
    rings: [],
  };

  bestValue.textContent = String(state.best);

  function mapPointerToCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? WIDTH / rect.width : 1;
    const scaleY = rect.height > 0 ? HEIGHT / rect.height : 1;
    const x = Math.max(0, Math.min(WIDTH, (clientX - rect.left) * scaleX));
    const y = Math.max(0, Math.min(HEIGHT, (clientY - rect.top) * scaleY));
    return { x, y };
  }

  function ensureAudioContext() {
    if (!state.audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      state.audioCtx = new Ctx();
    }
    if (state.audioCtx && state.audioCtx.state === "suspended") {
      state.audioCtx.resume();
    }
  }

  function playSound(type) {
    if (state.muted || !state.audioCtx) return;
    const now = state.audioCtx.currentTime;
    const osc = state.audioCtx.createOscillator();
    const gain = state.audioCtx.createGain();
    osc.connect(gain);
    gain.connect(state.audioCtx.destination);

    if (type === "valid") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.11);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === "warning") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(130, now + 0.16);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (type === "complete") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(783.99, now + 0.1);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  function toggleMute() {
    state.muted = !state.muted;
    muteBtn.textContent = state.muted ? "SOUND: MUTED" : "SOUND: ON";
  }

  function getMovementIntent() {
    let vx = 0;
    let vy = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) vx -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) vx += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) vy -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) vy += 1;

    if (vx === 0 && vy === 0 && state.pointer.active) {
      const dx = state.pointer.x - state.player.x;
      const dy = state.pointer.y - state.player.y;
      if (Math.hypot(dx, dy) > 8) {
        vx = dx;
        vy = dy;
      }
    }

    const len = Math.hypot(vx, vy);
    if (len === 0) return { vx: 0, vy: 0, active: false };
    return { vx: vx / len, vy: vy / len, active: true };
  }

  function clearHeldInputs() {
    keys.clear();
    state.pointer.active = false;
  }
    const margin = 48;
    let nx = margin + Math.random() * (WIDTH - margin * 2);
    let ny = margin + Math.random() * (HEIGHT - margin * 2);
    const dx = nx - state.player.x;
    const dy = ny - state.player.y;
    if (Math.hypot(dx, dy) < 90) {
      nx = state.player.x < WIDTH / 2 ? WIDTH - margin : margin;
      ny = state.player.y < HEIGHT / 2 ? HEIGHT - margin : margin;
    }
    state.orb.x = nx;
    state.orb.y = ny;
  }

  function updateHud() {
    if (state.completed) return;
    const completedCount = state.interactiveNodes.filter((n) => n.state === "completed").length;
    progressValue.textContent = `${completedCount} / ${state.interactiveNodes.length}`;
    scoreValue.textContent = String(state.score);
    timeValue.textContent = `${state.elapsedTime.toFixed(1)}s`;
    shieldsValue.textContent = String(state.shields);
    bestValue.textContent = String(state.best);
  }

  function resetInteractiveObjects() {
    const cfg = LEVELS[state.level];
    state.interactiveNodes = cfg.nodes.map((n) => ({
      id: n.id,
      x: n.x,
      y: n.y,
      shape: n.shape,
      r: n.r,
      symbol: n.symbol || "",
      state: "idle",
      resetValue: { x: n.x, y: n.y, shape: n.shape, r: n.r, symbol: n.symbol || "", state: "idle" },
    }));
    state.switches = cfg.switches.map((s) => ({
      id: s.id,
      x: s.x,
      y: s.y,
      r: s.r,
      symbol: s.symbol || "",
      active: false,
      resetValue: { x: s.x, y: s.y, r: s.r, symbol: s.symbol || "", active: false },
    }));
    state.orb.x = state.interactiveNodes[0].x;
    state.orb.y = state.interactiveNodes[0].y;
  }

  function startGame(levelNum = state.level) {
    state.level = levelNum;
    const cfg = LEVELS[state.level];
    ensureAudioContext();
    clearHeldInputs();
    state.running = true;
    state.completed = false;
    state.score = 0;
    state.elapsedTime = 0;
    state.shields = cfg.shields;
    state.movesLeft = cfg.moveCap;
    state.usedCurrentPulse = false;
    state.pulseSafe = true;
    state.pulseTimer = 0;
    state.safeDuration = cfg.safeDuration;
    state.lockedDuration = cfg.lockedDuration;
    state.activeCue = {
      x: WIDTH / 2,
      y: 56,
      duration: state.safeDuration,
      safe: true,
    };
    state.wasMoving = false;
    state.feedbackText = "";
    state.feedbackTimer = 0;
    state.firstOrbCollected = state.level > 1;
    state.violationCooldown = 0;
    state.flashTimer = 0;
    state.player.x = WIDTH / 2;
    state.player.y = HEIGHT / 2;
    state.rings = [{ x: WIDTH / 2, y: HEIGHT / 2, r: 10, alpha: 0.9 }];
    resetInteractiveObjects();
    nextBtn.classList.add("hidden");
    updateHud();
    overlay.classList.add("hidden");
  }

  function endGame(reason = "Moved during LOCKED pulse (0 shields remaining).") {
    if (!state.running || state.completed) return;
    state.running = false;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem("pulse_step_best", String(state.best));
    }
    updateHud();
    overlayTitle.textContent = "SYNC LOST";
    overlayDesc.innerHTML = `${reason}<br/>Score: <strong>${state.score}</strong> &middot; Best: <strong>${state.best}</strong><br/>Press <strong>R</strong> or <strong>PLAY AGAIN</strong> to retry.`;
    startBtn.textContent = "PLAY AGAIN";
    overlay.classList.remove("hidden");
  }

  function completeLevel() {
    if (!state.running || state.completed) return;
    playSound("complete");
    updateHud();
    state.completed = true;
    state.running = false;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem("pulse_step_best", String(state.best));
      bestValue.textContent = String(state.best);
    }
    overlayTitle.textContent = `LEVEL ${state.level} COMPLETE`;
    const total = state.interactiveNodes.length;
    overlayDesc.innerHTML = `Synced: <strong>${total} / ${total}</strong> &middot; Score: <strong>${state.score}</strong> &middot; Time: <strong>${state.elapsedTime.toFixed(1)}s</strong><br/>Press <strong>PLAY AGAIN</strong>${state.level === 1 ? " or advance to <strong>LEVEL 2</strong>" : ""}.`;
    startBtn.textContent = "PLAY AGAIN";
    if (state.level === 1) {
      nextBtn.classList.remove("hidden");
    } else {
      nextBtn.classList.add("hidden");
    }
    overlay.classList.remove("hidden");
  }

  function update(dt) {
    if (!state.running || state.completed) return;

    state.elapsedTime += dt;

    const intent = getMovementIntent();
    const prevSafe = state.pulseSafe;

    // Single clock drives pulse state and active cue
    state.pulseTimer += dt;
    const currentLimit = state.pulseSafe ? state.safeDuration : state.lockedDuration;
    if (state.pulseTimer >= currentLimit) {
      state.pulseTimer = 0;
      state.pulseSafe = !state.pulseSafe;
      state.activeCue.x = state.player.x;
      state.activeCue.y = Math.max(64, state.player.y - 34);
      state.activeCue.duration = state.pulseSafe ? state.safeDuration : state.lockedDuration;
      state.activeCue.safe = state.pulseSafe;

      if (state.pulseSafe) {
        state.usedCurrentPulse = false;
        state.rings.push({
          x: state.player.x,
          y: state.player.y,
          r: 12,
          alpha: 0.85,
        });
      }
    }

    if (state.violationCooldown > 0) {
      state.violationCooldown = Math.max(0, state.violationCooldown - dt);
    }
    if (state.flashTimer > 0) {
      state.flashTimer = Math.max(0, state.flashTimer - dt);
    }
    if (state.feedbackTimer > 0) {
      state.feedbackTimer = Math.max(0, state.feedbackTimer - dt);
    }

    // Compare input just before and after cue change
    const cueJustChanged = state.pulseSafe !== prevSafe;
    if (cueJustChanged && !state.pulseSafe && state.wasMoving && !intent.active) {
      state.feedbackText = "CLEAN STOP";
      state.feedbackTimer = 0.6;
    }

    if (intent.active) {
      if (state.pulseSafe) {
        if (state.movesLeft !== Infinity && !state.usedCurrentPulse) {
          if (state.movesLeft <= 0) {
            endGame("Out of Pulse Charges!");
            return;
          }
          state.movesLeft -= 1;
          state.usedCurrentPulse = true;
        }
        state.player.x += intent.vx * state.player.speed * dt;
        state.player.y += intent.vy * state.player.speed * dt;

        const r = state.player.radius + 6;
        state.player.x = Math.max(r, Math.min(WIDTH - r, state.player.x));
        state.player.y = Math.max(r, Math.min(HEIGHT - r, state.player.y));
      } else if (state.violationCooldown <= 0) {
        playSound("warning");
        state.shields -= 1;
        state.violationCooldown = 0.55;
        state.flashTimer = 0.3;
        state.feedbackText = "LOCKED VIOLATION";
        state.feedbackTimer = 0.7;
        updateHud();
        if (state.shields <= 0) {
          endGame();
          return;
        }
      }
    }

    state.wasMoving = intent.active;

    // Secondary environmental switches (Level 2)
    for (const sw of state.switches) {
      if (sw.active) continue;
      const dSw = Math.hypot(state.player.x - sw.x, state.player.y - sw.y);
      if (dSw < state.player.radius + sw.r + 4 && state.pulseSafe) {
        playSound("valid");
        sw.active = true;
        state.feedbackText = "SWITCH ON";
        state.feedbackTimer = 0.7;
        state.rings.push({ x: sw.x, y: sw.y, r: sw.r, alpha: 0.9 });
      }
    }

    const switchesReady = state.switches.length === 0 || state.switches.every((s) => s.active);

    // Update interactive nodes (idle -> selected -> completed)
    for (const node of state.interactiveNodes) {
      if (node.state === "completed") continue;

      const dPlayer = Math.hypot(state.player.x - node.x, state.player.y - node.y);
      const dPointer = state.pointer.active
        ? Math.hypot(state.pointer.x - node.x, state.pointer.y - node.y)
        : Infinity;

      if (dPlayer < state.player.radius + node.r + 4 && state.pulseSafe && switchesReady) {
        playSound("valid");
        node.state = "completed";
        state.firstOrbCollected = true;
        state.score += 10;
        state.feedbackText = "+10 SYNCED";
        state.feedbackTimer = 0.75;
        state.rings.push({ x: node.x, y: node.y, r: node.r, alpha: 0.9 });
        if (state.score > state.best) {
          state.best = state.score;
          localStorage.setItem("pulse_step_best", String(state.best));
        }
        state.safeDuration = Math.max(0.95, state.safeDuration - 0.03);
        state.lockedDuration = Math.max(0.85, state.lockedDuration - 0.015);
        updateHud();
      } else if (dPlayer < 75 || dPointer < node.r + 18) {
        node.state = "selected";
      } else {
        node.state = "idle";
      }
    }

    // Freeze HUD and complete Level 1 when all nodes are synced
    if (state.interactiveNodes.every((n) => n.state === "completed")) {
      completeLevel();
      return;
    }

    updateHud();

    state.orb.pulse += dt * 4;
    for (let i = state.rings.length - 1; i >= 0; i--) {
      const ring = state.rings[i];
      ring.r += dt * 240;
      ring.alpha -= dt * 0.9;
      if (ring.alpha <= 0) {
        state.rings.splice(i, 1);
      }
    }
  }

  function drawSceneBackground() {
    // Low-contrast deep cyber-horizon backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    bgGrad.addColorStop(0, "#050914");
    bgGrad.addColorStop(1, "#0a1224");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Distant Pulse Runner tower silhouettes (low contrast)
    ctx.fillStyle = "rgba(18, 30, 56, 0.55)";
    const towers = [
      { x: 60, w: 48, h: 150 },
      { x: 140, w: 34, h: 110 },
      { x: 260, w: 56, h: 185 },
      { x: 430, w: 42, h: 130 },
      { x: 610, w: 62, h: 195 },
      { x: 760, w: 44, h: 140 },
      { x: 850, w: 52, h: 165 },
    ];
    for (const t of towers) {
      ctx.fillRect(t.x, HEIGHT - t.h, t.w, t.h);
    }

    // Subtle circuit grid
    ctx.strokeStyle = "rgba(30, 45, 74, 0.28)";
    ctx.lineWidth = 1;
    for (let x = 48; x < WIDTH; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 48; y < HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }
  }

  function draw() {
    drawSceneBackground();

    // Inactive later hazards (muted, dormant)
    for (const h of state.inactiveHazards) {
      ctx.strokeStyle = "rgba(110, 128, 160, 0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(110, 128, 160, 0.16)";
      ctx.beginPath();
      ctx.arc(h.x, h.y, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(142, 162, 200, 0.35)";
      ctx.font = "600 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("OFFLINE", h.x, h.y + h.r + 12);
    }

    // Pulse rings (respect reduced motion)
    if (!prefersReducedMotion) {
      for (const ring of state.rings) {
        ctx.strokeStyle = `rgba(34, 243, 196, ${ring.alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Arena border & pulse status bar
    const activeColor = state.pulseSafe ? "#22f3c4" : "#ff3b7f";
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, WIDTH - 4, HEIGHT - 4);

    // Pulse countdown bar at top
    const limit = state.pulseSafe ? state.safeDuration : state.lockedDuration;
    const progress = Math.max(0, 1 - state.pulseTimer / limit);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(24, 16, WIDTH - 48, 8);
    ctx.fillStyle = activeColor;
    ctx.fillRect(24, 16, (WIDTH - 48) * progress, 8);

    ctx.fillStyle = activeColor;
    ctx.font = "700 13px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    const capText = state.movesLeft !== Infinity ? `  |  CHARGES: ${state.movesLeft}` : "";
    ctx.fillText((state.pulseSafe ? "SAFE PULSE — MOVE" : "LOCKED — HOLD STILL") + capText, 24, 42);

    // Positioned cue indicator & legal move feedback
    if (state.running) {
      ctx.fillStyle = activeColor;
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        state.activeCue.safe ? "CUE: SAFE" : "CUE: LOCKED",
        state.activeCue.x,
        state.activeCue.y
      );
    }

    if (state.feedbackTimer > 0 && state.feedbackText) {
      ctx.fillStyle = state.pulseSafe ? "#22f3c4" : "#ff3b7f";
      ctx.font = "700 14px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(state.feedbackText, state.player.x, state.player.y - 26);
    }

    // Secondary environmental switches (Level 2)
    for (const sw of state.switches) {
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.strokeStyle = sw.active ? "#22f3c4" : "#ff9f1c";
      ctx.fillStyle = sw.active ? "rgba(34, 243, 196, 0.25)" : "rgba(255, 159, 28, 0.2)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.rect(-sw.r, -sw.r, sw.r * 2, sw.r * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sw.active ? "#22f3c4" : "#ff9f1c";
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(sw.symbol || (sw.active ? "ON" : "SW"), 0, 4);
      ctx.restore();
    }

    // Interactive nodes (distinct idle, selected, completed states)
    const orbGlow = 3 + Math.sin(state.orb.pulse) * 2;
    for (const node of state.interactiveNodes) {
      ctx.save();
      ctx.translate(node.x, node.y);

      const drawShape = (radius) => {
        ctx.beginPath();
        if (node.shape === "diamond") {
          ctx.moveTo(0, -radius);
          ctx.lineTo(radius, 0);
          ctx.lineTo(0, radius);
          ctx.lineTo(-radius, 0);
          ctx.closePath();
        } else {
          ctx.arc(0, 0, radius, 0, Math.PI * 2);
        }
      };

      if (node.state === "idle") {
        ctx.fillStyle = "#ffd166";
        ctx.shadowColor = "#ffd166";
        ctx.shadowBlur = 14;
        drawShape(node.r + orbGlow * 0.25);
        ctx.fill();
      } else if (node.state === "selected") {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#22f3c4";
        ctx.lineWidth = 3;
        ctx.shadowColor = "#22f3c4";
        ctx.shadowBlur = 18;
        drawShape(node.r + 3);
        ctx.fill();
        ctx.stroke();
      } else if (node.state === "completed") {
        ctx.fillStyle = "rgba(34, 243, 196, 0.22)";
        ctx.strokeStyle = "rgba(34, 243, 196, 0.65)";
        ctx.lineWidth = 2;
        drawShape(node.r);
        ctx.fill();
        ctx.stroke();
      }
      if (node.symbol) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = node.state === "completed" ? "rgba(34, 243, 196, 0.85)" : "#050811";
        ctx.font = "700 11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(node.symbol, 0, 4);
      }
      ctx.restore();
    }

    // Guided starter hint for first interaction (removed after first node completed)
    if (state.running && !state.firstOrbCollected) {
      const first = state.interactiveNodes[0];
      ctx.strokeStyle = "rgba(255, 209, 102, 0.7)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(first.x, first.y, first.r + 10 + orbGlow, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#ffd166";
      ctx.font = "700 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("HINT: Move here during SAFE PULSE", first.x, first.y - 26);
    }

    // Runner (collision shape aligned at player.x, player.y, player.radius)
    const intent = getMovementIntent();
    if (state.running && intent.active && state.pulseSafe && !prefersReducedMotion) {
      ctx.fillStyle = "rgba(34, 243, 196, 0.22)";
      ctx.beginPath();
      ctx.arc(
        state.player.x - intent.vx * 10,
        state.player.y - intent.vy * 10,
        state.player.radius * 0.85,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.fillStyle = state.pulseSafe ? "#22f3c4" : "#ff3b7f";
    ctx.shadowColor = activeColor;
    ctx.shadowBlur = prefersReducedMotion ? 0 : 16;
    ctx.beginPath();
    ctx.arc(state.player.x, state.player.y, state.player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Distinct invalid-action cue
    if (state.flashTimer > 0) {
      ctx.strokeStyle = "#ff3b7f";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(state.player.x, state.player.y, state.player.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
      if (!prefersReducedMotion) {
        ctx.fillStyle = `rgba(255, 59, 127, ${state.flashTimer * 0.7})`;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }
    }

    // Pointer reticle
    if (state.pointer.active && state.running) {
      ctx.strokeStyle = "rgba(230, 238, 252, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(state.pointer.x, state.pointer.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Violation flash
    if (state.flashTimer > 0) {
      ctx.fillStyle = `rgba(255, 59, 127, ${state.flashTimer * 0.9})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  function loop(timestamp) {
    if (!state.lastTime) state.lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - state.lastTime) / 1000);
    state.lastTime = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyR") {
      e.preventDefault();
      ensureAudioContext();
    clearHeldInputs();
      startGame();
      return;
    }
    if ((e.code === "Space" || e.code === "Enter") && !state.running) {
      e.preventDefault();
      startGame();
      return;
    }
    if (MOVE_KEYS.has(e.code)) {
      e.preventDefault();
      keys.add(e.code);
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  window.addEventListener("blur", clearHeldInputs);
  canvas.addEventListener("pointercancel", clearHeldInputs);

  canvas.addEventListener("pointerdown", (e) => {
    const pt = mapPointerToCanvas(e.clientX, e.clientY);
    state.pointer.active = true;
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!state.pointer.active) return;
    const pt = mapPointerToCanvas(e.clientX, e.clientY);
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
  });

  window.addEventListener("pointerup", () => {
    state.pointer.active = false;
  });

  muteBtn.addEventListener("click", toggleMute);
  startBtn.addEventListener("click", () => {
    const targetLevel = state.completed && state.level === 2 ? 1 : state.level;
    startGame(targetLevel);
  });
  nextBtn.addEventListener("click", () => startGame(2));
  retryBtn.addEventListener("click", () => startGame(state.level));

  // Single requestAnimationFrame loop
  requestAnimationFrame(loop);
})();
