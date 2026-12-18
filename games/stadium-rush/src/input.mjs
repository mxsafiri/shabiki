// Controls → sim actions. Keys: A/D or ←/→ move, Space/↑/W jump, ↓/S/Shift slide, E/K/Enter skill or shoot,
// P/Esc pause. Touch: swipe left/right/up/down anywhere on the pitch, or use the joystick; tap the Skill button.
export function createInput(el, { onAction, onPause, joy }) {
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

  // Joystick: push past the edge zone to act once, like a swipe. Bring it back to the middle
  // (or change direction) to act again.
  if (joy) {
    const knob = joy.querySelector(".joy-knob");
    const R = 44, EDGE = 0.55, BACK = 0.3;
    let jid = null, cx = 0, cy = 0, dir = null;
    const setKnob = (x, y) => { knob.style.transform = `translate(${x}px, ${y}px)`; };
    const fire = (d) => { dir = d; if (d && enabled) onAction(d); };
    const jdown = (e) => {
      e.preventDefault(); e.stopPropagation();
      jid = e.pointerId; joy.setPointerCapture?.(e.pointerId);
      const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      joy.classList.add("on"); jmove(e);
    };
    const jmove = (e) => {
      if (e.pointerId !== jid) return;
      e.preventDefault();
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx *= R / len; dy *= R / len; }
      setKnob(dx, dy);
      const m = Math.min(len, R) / R;
      if (m < BACK) { if (dir) fire(null); return; }
      if (m < EDGE) return;
      const d = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "L" : "R") : (dy < 0 ? "J" : "S");
      if (d !== dir) fire(d);
    };
    const jup = (e) => {
      if (e.pointerId !== jid) return;
      jid = null; fire(null); setKnob(0, 0); joy.classList.remove("on");
    };
    joy.addEventListener("pointerdown", jdown);
    joy.addEventListener("pointermove", jmove);
    joy.addEventListener("pointerup", jup);
    joy.addEventListener("pointercancel", jup);
  }

  return {
    enable(v) { enabled = v; },
    get enabled() { return enabled; },
    destroy() { window.removeEventListener("keydown", onKey); },
  };
}
