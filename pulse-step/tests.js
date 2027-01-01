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

    resultsEl.textContent = logs.join("\n");
    resultsEl.className = "pass";
  } catch (err) {
    resultsEl.textContent = logs.join("\n") + `\nERROR: ${err.message}`;
    resultsEl.className = "fail";
  }
})();
