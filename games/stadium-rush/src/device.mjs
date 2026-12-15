// Phone niceties: short vibrations on big moments (Android; iPhones ignore it) and keeping the
// screen awake during a run, so it doesn't dim halfway through a 90-second battle.
const canBuzz = typeof navigator !== "undefined" && "vibrate" in navigator;
let hapticsOn = localStorage.getItem("rush_haptics") !== "0";

export function buzz(pattern) { if (canBuzz && hapticsOn) { try { navigator.vibrate(pattern); } catch {} } }
export function setHaptics(on) { hapticsOn = on; localStorage.setItem("rush_haptics", on ? "1" : "0"); }

let lock = null, want = false;
async function acquire() {
  if (!want || lock || !("wakeLock" in navigator) || document.hidden) return;
  try { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); } catch { lock = null; }
}
export function keepAwake(on) {
  want = on;
  if (on) acquire(); else if (lock) { lock.release().catch(() => {}); lock = null; }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) acquire(); });
