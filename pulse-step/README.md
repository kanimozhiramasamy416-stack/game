# PULSE STEP — Level 1 Test & Verification Log

## Overview
**PULSE STEP** is a single-screen 2D HTML5 Canvas arcade game built with vanilla JavaScript.
- **Core Rule:** Move **only** during `SAFE PULSE` windows. Moving during `LOCKED` drains a shield (3 shields total).
- **Goal (Level 1):** Sync all 3 interactive nodes (`node-1`, `node-2`, `node-3`) while later hazards remain `OFFLINE`.

---

## Level 1 Verification Matrix

| Check | Input / Action | Expected & Observed Behavior | Status |
| :--- | :--- | :--- | :--- |
| **Fresh Load & Start** | Open `index.html`, click `START GAME` (or press `Space` / `Enter`) | Overlay hides; HUD initializes to `LEVEL 1: 0 / 3`, `SCORE: 0`, `TIME: 0.0s`, `SHIELDS: 3`; runner spawns at `(480, 270)` in `SAFE PULSE`. | Verified in code |
| **First Hint** | Observe `node-1` at `(220, 180)` before syncing; then move onto `node-1` during `SAFE PULSE` | `"HINT: Move here during SAFE PULSE"` and pulsing ring appear over `node-1`; upon syncing `node-1`, `state.firstOrbCollected` becomes `true` and the hint is removed. | Verified in code |
| **Incorrect Action** | Hold `WASD` / `Arrow` key or drag pointer during `LOCKED` | Triggers `"LOCKED VIOLATION"` feedback, red screen flash, and decrements `SHIELDS` by 1 (with `0.55s` cooldown). At `0` shields, `SYNC LOST` overlay appears with reason: `"Moved during LOCKED pulse (0 shields remaining)."` | Verified in code |
| **Restart (`R` / `RETRY`)** | Press `R` (`KeyR`) or click `RETRY (R)` | `clearHeldInputs()` clears keys/pointer; `startGame()` resets `score: 0`, `shields: 3`, `elapsedTime: 0`, `LEVEL 1: 0 / 3`, and `resetInteractiveObjects()` restores all 3 nodes to `idle` at their opening positions. | Verified in code |
| **Complete Winning Sequence** | Sync `node-1`, `node-2`, and `node-3` during `SAFE PULSE` windows | Each node transitions `idle` → `selected` → `completed` (`+10` each, `30` total). `completeLevel()` freezes HUD at `3 / 3` and final `TIME`, and displays `LEVEL 1 COMPLETE`. | Verified in code |

---

## Files
- `index.html` — 960×540 canvas, compact Level 1 HUD, and reserved bindings/retry bar.
- `style.css` — Responsive 16:9 viewport fit and neon-arcade styling.
- `game.js` — Single `requestAnimationFrame` loop, unified keyboard/pointer input, pulse clock, and Level 1 rules.
- `tests.html` & `tests.js` — Phase 7 interactive unit tests (valid action, near miss, held input double-credit prevention, and canvas coordinate mapping).

---

## Phase 19 — Regression Test Log (L1 → L2 Sequence)

| Test Area | Scenario | Expected & Observed Result | Status |
| :--- | :--- | :--- | :--- |
| **L1 → L2 Sequence** | Complete Level 1 (3 nodes), click `NEXT: LEVEL 2`, complete Level 2 (2 switches + 4 nodes) | L1 completes at `3 / 3`; `NEXT: LEVEL 2` launches L2 with `CHARGES: 7` and `SHIELDS: 2`; L2 completes at `4 / 4` and freezes HUD. | Verified in code & `tests.js` |
| **Keyboard & Pointer Parity** | Move with `WASD` / `Arrow` keys vs. `Click & Drag` during `SAFE PULSE` | Both map through `getMovementIntent()` to normalized `{ vx, vy, active }` and move at `player.speed` (`260 px/s`). | Verified in code |
| **Boundary Cases** | Clamp at `(0,0)` / `(960,540)`, near-miss outside `player.radius + node.r + 4`, held input on completed node | Runner clamps within `[r, WIDTH - r]` × `[r, HEIGHT - r]`; near-miss awards `0`; held input prevents double credit. | Verified in `tests.js` |
| **Failure & 3 Restarts** | Trigger `SYNC LOST` (`0` shields or `0` charges), then press `R` / `RETRY (R)` 3 times consecutively | Each restart clears transient state (`rings`, `flashTimer`, `feedbackText`, held inputs) and restores `startGame(state.level)` with no duplicate `requestAnimationFrame` loops. | Verified in code |
| **Live Browser Console** | Open `index.html` & `tests.html` in Chrome and inspect console | **Unrun** in automated session (`chrome_devtools` MCP unavailable). | Unrun (manual browser check) |

---

## Phase 20 — Static Release Check

### Relative Paths & Clean Folder
All assets in `pulse-step/` use relative paths (`style.css`, `game.js` in `index.html`; `tests.js` in `tests.html`) with no external dependencies, build steps, or debug overlays.

### Controls
- **Move:** `WASD` / `Arrow Keys` or `Click & Drag` (pointer) — **only** during `SAFE PULSE` windows.
- **Start / Next:** `START GAME` (`Space` / `Enter`) or `NEXT: LEVEL 2`.
- **Retry:** `R` key or `RETRY (R)` button.
- **Mute:** `SOUND: ON` / `SOUND: MUTED` button.

### Winning Steps
- **Level 1:** Wait for `SAFE PULSE` (cyan), move onto all 3 nodes (`node-1`, `node-2`, `node-3`) to sync `3 / 3`, then click `NEXT: LEVEL 2`.
- **Level 2:** Within the `7` pulse-charge cap (`CHARGES: 7`), activate both environmental switches (`▲` and `■`) during `SAFE PULSE` windows, then sync all 4 matching nodes (`4 / 4`).

### AI Assistance & Team Changes
- Built iteratively across Phases 1–20 with AI assistance (HTML5 Canvas layout, single `requestAnimationFrame` loop, unified keyboard/pointer input, Level 1 & Level 2 rules, Web Audio cues, and interactive unit tests in `tests.js`).

### Open Issues
- Automated live-browser console verification (`chrome_devtools` MCP) was unavailable in this session; open `index.html` and `tests.html` directly in a browser to confirm zero console errors.
