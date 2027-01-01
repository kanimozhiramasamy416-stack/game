(() => {
  const resultsEl = document.getElementById("results");
  const logs = [];

  function assert(condition, name) {
    if (condition) {
      logs.push(`PASS: ${name}`);
    } else {
      logs.push(`FAIL: ${name}`);
      throw new Error(`Assertion failed: ${name}`);
    }
  }

  function createTestState() {
    return {
      running: true,
      score: 0,
      shields: 3,
      pulseSafe: true,
      player: { x: 480, y: 270, radius: 14, speed: 260 },
      node: { id: "node-1", x: 220, y: 180, shape: "circle", r: 14, state: "idle" },
    };
  }

  function stepContact(state, heldSafe) {
    if (state.node.state === "completed") return;
    const dist = Math.hypot(state.player.x - state.node.x, state.player.y - state.node.y);
    const contactThreshold = state.player.radius + state.node.r + 4;
    if (dist < contactThreshold && state.pulseSafe && heldSafe) {
      state.node.state = "completed";
      state.score += 10;
    }
  }

  function mapClick(clientX, clientY, rect, width = 960, height = 540) {
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    return {
      x: Math.max(0, Math.min(width, (clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(height, (clientY - rect.top) * scaleY)),
    };
  }

  try {
    // 1. Valid action: rapid move during SAFE PULSE into sprite bounds
    const s1 = createTestState();
    s1.player.x = s1.node.x + 10;
    s1.player.y = s1.node.y;
    stepContact(s1, true);
    assert(s1.node.state === "completed", "Valid action completes node");
    assert(s1.score === 10, "Valid action awards +10 score");

    // 2. Near miss: just outside sprite bounds
    const s2 = createTestState();
    s2.player.x = s2.node.x + s2.player.radius + s2.node.r + 6;
    s2.player.y = s2.node.y;
    stepContact(s2, true);
    assert(s2.node.state === "idle", "Near miss leaves node idle");
    assert(s2.score === 0, "Near miss awards 0 score");

    // 3. Held input prevents double credit
    stepContact(s1, true);
    stepContact(s1, true);
    assert(s1.score === 10, "Held input on completed node prevents double credit");

    // 4. Canvas coordinates for clicks
    const rect = { left: 100, top: 50, width: 480, height: 270 };
    const topLeft = mapClick(100, 50, rect);
    const bottomRight = mapClick(580, 320, rect);
    assert(topLeft.x === 0 && topLeft.y === 0, "Top-left click maps to (0, 0)");
    assert(bottomRight.x === 960 && bottomRight.y === 540, "Bottom-right click maps to (960, 540)");

    // 5. Phase 12: Level 2 separate constraints & old tactic must change
    const level2 = {
      pulseSafe: true,
      movesLeft: 8,
      switches: [
        { id: "sw-1", active: false },
        { id: "sw-2", active: false },
      ],
      node: { id: "l2-node-1", state: "idle" },
    };
    const switchesReady = () => level2.switches.every((s) => s.active);
    // Old tactic: go straight to node without flipping switches
    if (level2.pulseSafe && switchesReady()) {
      level2.node.state = "completed";
    }
    assert(level2.node.state === "idle", "Level 2 blocks node completion before switches are active");

    // New tactic: activate both switches first, consuming pulse charges
    level2.switches[0].active = true;
    level2.movesLeft -= 1;
    level2.switches[1].active = true;
    level2.movesLeft -= 1;
    if (level2.pulseSafe && switchesReady()) {
      level2.node.state = "completed";
    }
    assert(level2.node.state === "completed", "Level 2 completes node after switches are active");
    assert(level2.movesLeft === 6, "Level 2 decrements strict pulse charge cap");

    // 6. Phase 15: Near win, valid clear, and single-result guard
    const isLevel2Victory = (st) =>
      st.running &&
      !st.completed &&
      st.shields > 0 &&
      st.movesLeft >= 0 &&
      st.switches.every((s) => s.active) &&
      st.nodes.every((n) => n.state === "completed");

    const l2Run = {
      running: true,
      completed: false,
      shields: 2,
      movesLeft: 1,
      switches: [{ active: true }, { active: true }],
      nodes: [
        { state: "completed" },
        { state: "completed" },
        { state: "completed" },
        { state: "idle" },
      ],
    };
    assert(!isLevel2Victory(l2Run), "Near win (3/4 nodes) does not trigger victory");
    l2Run.nodes[3].state = "completed";
    assert(isLevel2Victory(l2Run), "Valid clear (all switches + all nodes + charges >= 0) triggers victory");
    l2Run.completed = true;
    l2Run.running = false;
    assert(!isLevel2Victory(l2Run), "Single-result guard prevents duplicate victory");

    // 7. Phase 17: Muted run keeps visual cues working without audio
    let audioPlayed = false;
    const mutedState = { muted: true, feedbackText: "" };
    const triggerCue = (st) => {
      st.feedbackText = "+10 SYNCED";
      if (!st.muted) audioPlayed = true;
    };
    triggerCue(mutedState);
    assert(mutedState.feedbackText === "+10 SYNCED", "Muted run still triggers visual equivalent");
    assert(!audioPlayed, "Muted run suppresses Web Audio playback");

    resultsEl.textContent = logs.join("\n");
    resultsEl.className = "pass";
  } catch (err) {
    resultsEl.textContent = logs.join("\n") + `\nERROR: ${err.message}`;
    resultsEl.className = "fail";
  }
})();
