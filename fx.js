/* Mashabiki feedback kit: every screen calls the same few functions, so the app feels like one game.
   MashabikiFX.tap() · .coins(n, fromEl) · .countUp(el, from, to, format) · .sound(name) · .buzz(pattern)
   .levelUp(name) · .settings {sound, buzz} · .set(key, on)
   Sounds are synthesised (no files). Motion drops to nothing under Reduce Motion. */
(function () {
  "use strict";
  const KEY = "mashabiki_fx";
  let cfg = { sound: true, buzz: true };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* private mode */ }
  const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ctx = null, out = null;

  function audio() {
    if (!cfg.sound) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function tone(f, { type = "sine", a = 0.004, d = 0.12, peak = 0.2, glide = 0, at = 0 } = {}) {
    const c = audio(); if (!c) return;
    const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t + a + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + a + d + 0.05);
  }
  function noise({ f = 2000, type = "bandpass", d = 0.15, peak = 0.2, sweep = 0, at = 0 } = {}) {
    const c = audio(); if (!c) return;
    const len = Math.ceil(c.sampleRate * (d + 0.05)), buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    s.buffer = buf; fl.type = type; fl.frequency.setValueAtTime(f, t); if (sweep) fl.frequency.exponentialRampToValueAtTime(f * sweep, t + d);
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(fl).connect(g).connect(out); s.start(t); s.stop(t + d + 0.05);
  }
  const SOUNDS = {
    click: () => tone(1700, { type: "triangle", d: 0.03, peak: 0.06 }),
    whoosh: () => noise({ f: 600, d: 0.22, peak: 0.08, sweep: 4 }),
    chime: () => { tone(1319, { d: 0.12, peak: 0.1 }); tone(1760, { d: 0.18, peak: 0.08, at: 0.07 }); },
    tear: () => { noise({ f: 3500, type: "highpass", d: 0.18, peak: 0.25, sweep: 0.4 }); tone(70, { d: 0.3, peak: 0.5, glide: 0.5, at: 0.05 }); },
    rare: () => [660, 880].forEach((f, i) => tone(f, { type: "triangle", d: 0.2, peak: 0.1, at: i * 0.09 })),
    epic: () => [660, 880, 1109].forEach((f, i) => tone(f, { type: "triangle", d: 0.24, peak: 0.11, at: i * 0.09 })),
    legendary: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { type: "square", d: 0.22, peak: 0.06, at: i * 0.08 })); noise({ f: 900, d: 1.2, peak: 0.1, at: 0.4 }); },
    stamp: () => { tone(95, { d: 0.18, peak: 0.6, glide: 0.6 }); noise({ f: 400, type: "lowpass", d: 0.12, peak: 0.3 }); },
    fanfare: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, { type: "square", d: i === 4 ? 0.5 : 0.14, peak: 0.07, at: i * 0.11 })),
    pop: () => tone(520, { d: 0.07, peak: 0.12, glide: 1.8 }),
  };
  const api = {
    get settings() { return { ...cfg }; },
    set(key, on) { cfg[key] = !!on; try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* private mode */ } },
    sound(name) { try { SOUNDS[name] && SOUNDS[name](); } catch (e) { /* audio unavailable */ } },
    buzz(p) { if (cfg.buzz && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* not allowed */ } },
    tap() { api.sound("click"); api.buzz(8); },
    // Roll a number up to its new value
    countUp(el, from, to, format = String) {
      if (!el) return;
      if (reduce() || from === to) { el.textContent = format(to); return; }
      const t0 = performance.now(), dur = Math.min(900, 300 + Math.abs(to - from) * 4);
      const step = now => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        el.textContent = format(Math.round(from + (to - from) * e));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    },
    // Coins fly from a point (or the middle of the screen) to the points counter
    coins(n, fromEl, toSel = ".pill-points") {
      api.sound("chime"); api.buzz(18);
      const to = document.querySelector(toSel); if (!to || reduce()) return;
      const tr = to.getBoundingClientRect(); if (!tr.width) return;
      const fr = fromEl && fromEl.getBoundingClientRect ? fromEl.getBoundingClientRect() : { left: innerWidth / 2 - 20, top: innerHeight * 0.55, width: 40, height: 40 };
      const count = Math.max(3, Math.min(10, Math.round(Math.sqrt(n))));
      for (let i = 0; i < count; i++) {
        const c = document.createElement("i"); c.className = "fx-coin"; c.setAttribute("aria-hidden", "true");
        const x0 = fr.left + fr.width / 2 + (Math.random() - 0.5) * 60, y0 = fr.top + fr.height / 2 + (Math.random() - 0.5) * 30;
        const dx = tr.left + tr.width / 2 - x0, dy = tr.top + tr.height / 2 - y0;
        c.style.left = x0 + "px"; c.style.top = y0 + "px";
        document.body.appendChild(c);
        const anim = c.animate([
          { transform: "translate(-50%,-50%) scale(.4)", opacity: 0 },
          { transform: `translate(calc(-50% + ${dx * 0.15}px), calc(-50% + ${dy * 0.15 - 50}px)) scale(1.1)`, opacity: 1, offset: 0.3 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.5)`, opacity: 0.9 },
        ], { duration: 650 + i * 45, easing: "cubic-bezier(.5,0,.6,1)", delay: i * 35 });
        anim.onfinish = () => c.remove();
      }
    },
    levelUp(name) {
      api.sound("fanfare"); api.buzz([40, 60, 40, 60, 120]);
      const el = document.createElement("div"); el.className = "fx-levelup"; el.setAttribute("role", "status");
      el.innerHTML = `<div class="fx-lv-ring"></div><small>Level up</small><b></b>`;
      el.querySelector("b").textContent = name;
      document.body.appendChild(el);
      setTimeout(() => el.classList.add("out"), 1900);
      setTimeout(() => el.remove(), 2400);
    },
  };
  window.MashabikiFX = api;
})();
