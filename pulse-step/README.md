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
