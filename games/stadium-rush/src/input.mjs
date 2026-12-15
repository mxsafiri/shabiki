// Controls → sim actions. Keys: A/D or ←/→ move, Space/↑/W jump, ↓/S/Shift slide, E/K/Enter skill or shoot,
// P/Esc pause. Touch: swipe left/right/up/down anywhere on the pitch, tap the Skill button.
export function createInput(el, { onAction, onPause }) {
  const KEYS = {
    ArrowLeft: "L", KeyA: "L", ArrowRight: "R", KeyD: "R",
    Space: "J", ArrowUp: "J", KeyW: "J",
    ArrowDown: "S", KeyS: "S", ShiftLeft: "S", ShiftRight: "S",
    KeyE: "K", KeyK: "K", Enter: "K",
  };
  let enabled = false;
  const onKey = (e) => {
    if (e.code === "Escape" || e.code === "KeyP") { if (enabled || e.code === "Escape") onPause(); e.preventDefault(); return; }
    const a = KEYS[e.code];
    if (!a || !enabled) return;
    e.preventDefault();
    if (!e.repeat) onAction(a);
  };
  window.addEventListener("keydown", onKey);

  // Swipes: decide as soon as the finger has moved far enough, so it feels instant
  let sx = 0, sy = 0, st = 0, id = null, fired = false;
  const MIN = 24;
  const down = (e) => { if (!enabled || e.pointerType === "mouse") return; id = e.pointerId; sx = e.clientX; sy = e.clientY; st = performance.now(); fired = false; };
  const move = (e) => {
    if (e.pointerId !== id || fired) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < MIN) return;
    fired = true;
    if (Math.abs(dx) > Math.abs(dy)) onAction(dx < 0 ? "L" : "R"); else onAction(dy < 0 ? "J" : "S");
  };
  const up = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    // A quick tap (no swipe) on the pitch does nothing; the Skill button handles shots and skills
    void st;
  };
  el.addEventListener("pointerdown", down, { passive: true });
  el.addEventListener("pointermove", move, { passive: true });
  el.addEventListener("pointerup", up, { passive: true });
  el.addEventListener("pointercancel", up, { passive: true });
  el.addEventListener("touchmove", (e) => { if (enabled) e.preventDefault(); }, { passive: false });

  return {
    enable(v) { enabled = v; },
    get enabled() { return enabled; },
    destroy() { window.removeEventListener("keydown", onKey); },
  };
}
