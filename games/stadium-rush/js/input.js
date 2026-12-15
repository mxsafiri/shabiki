// Keyboard and touch to game actions: L R J S K (left, right, jump, slide, skill), plus pause.
// Swipes fire as soon as the finger has moved far enough, not on release, so the game feels instant.
export function createInput(target, { onAction, onPause }) {
  const keys = {
    ArrowLeft: "L", KeyA: "L", ArrowRight: "R", KeyD: "R",
    ArrowUp: "J", KeyW: "J", Space: "J",
    ArrowDown: "S", KeyS: "S", ShiftLeft: "S", ShiftRight: "S",
    KeyE: "K", KeyK: "K", Enter: "K",
  };
  let enabled = false;
  const onKey = (e) => {
    if (e.code === "Escape" || e.code === "KeyP") { onPause && onPause(); e.preventDefault(); return; }
    if (!enabled || e.repeat) return;
    const a = keys[e.code];
    if (a) { e.preventDefault(); onAction(a); }
  };
  addEventListener("keydown", onKey);

  const MIN = 22;
  let sx = 0, sy = 0, fired = false, id = null;
  const start = (e) => {
    if (!enabled) return;
    const t = e.changedTouches ? e.changedTouches[0] : e;
    id = t.identifier ?? "m"; sx = t.clientX; sy = t.clientY; fired = false;
  };
  const move = (e) => {
    if (!enabled || id === null || fired) return;
    const t = e.changedTouches ? [...e.changedTouches].find(t => t.identifier === id) : e;
    if (!t) return;
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < MIN) return;
    fired = true;
    if (Math.abs(dx) > Math.abs(dy)) onAction(dx < 0 ? "L" : "R"); else onAction(dy < 0 ? "J" : "S");
    if (e.cancelable) e.preventDefault();
  };
  const end = () => { id = null; };
  target.addEventListener("touchstart", start, { passive: true });
  target.addEventListener("touchmove", move, { passive: false });
  target.addEventListener("touchend", end); target.addEventListener("touchcancel", end);
  // Mouse drag works as a swipe too (handy for testing on desktop)
  target.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") start(e); });
  target.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && e.buttons) move(e); });
  target.addEventListener("pointerup", (e) => { if (e.pointerType === "mouse") end(); });
  return { set enabled(v) { enabled = v; }, get enabled() { return enabled; } };
}
