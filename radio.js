/* Mashabiki Radio: original music made live in the browser (Web Audio), no files, no licences.
   Two stations. On/off and the station are remembered between pages; browsers only allow
   sound after a tap, so a page that loads with the radio on starts it at the first tap.
   API: MashabikiRadio.toggle(), .next(), .on, .station, .duck(0..1), .onChange(fn) */
(function () {
  "use strict";
  const KEY = "mashabiki_radio";
  const STATIONS = [
    // A minor pentatonic over a four-chord loop; log-drum bass, four-on-the-floor, shakers
    { id: "matchday", name: "Matchday FM", bpm: 113, swing: 0.1,
      chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], scale: [69, 72, 74, 76, 79, 81, 84] },
    // Laid-back, brighter: D major-ish loop, half-time feel
    { id: "pwani", name: "Pwani Waves", bpm: 98, swing: 0.16,
      chords: [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 55]], scale: [74, 76, 78, 81, 83, 86, 88] },
  ];
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { /* private mode */ }
  let on = !!saved.on, si = Math.max(0, STATIONS.findIndex(s => s.id === saved.station));
  let ctx = null, out = null, duckGain = null, noiseBuf = null, timer = null;
  let step = 0, nextT = 0, duckTo = 1;
  const subs = [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ on, station: STATIONS[si].id })); } catch (e) { /* private mode */ } };
  const emit = () => subs.forEach(f => { try { f(api); } catch (e) { /* listener error */ } });
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  // Seeded random so each 8-bar phrase is a tune that repeats, then a new one comes
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    out = ctx.createGain(); out.gain.value = 0;
    duckGain = ctx.createGain(); duckGain.gain.value = duckTo;
    out.connect(duckGain).connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function voice(t, { f, type = "sine", a = 0.005, d = 0.2, peak = 0.2, glide = 0, filt = 0 }) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    let n = o.connect(g);
    if (filt) { const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = filt; n = g.connect(lp); }
    n.connect(out); o.start(t); o.stop(t + a + d + 0.05);
  }
  function hiss(t, { f = 8000, type = "highpass", d = 0.04, peak = 0.08 }) {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; fl.type = type; fl.frequency.value = f;
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(fl).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
  }
  // One 16th-note step of the current station
  function play(st, i, t) {
    const s16 = i % 16, bar = Math.floor(i / 16), chord = st.chords[bar % 4], half = st.id === "pwani";
    if (s16 === 0) seed = 7 + Math.floor(bar / 8) * 131 + (bar % 4) * 17 + si * 977;   // a 4-bar tune, played twice, then a new one
    // kick: every beat (half-time on Pwani)
    if (half ? s16 === 0 || s16 === 10 : s16 % 4 === 0) voice(t, { f: 120, glide: 0.33, d: 0.22, peak: 0.55 });
    // clap/rim on 2 and 4
    if (s16 === 4 || s16 === 12) { hiss(t, { f: 1500, type: "bandpass", d: 0.12, peak: 0.16 }); voice(t, { f: 380, type: "triangle", d: 0.03, peak: 0.05 }); }
    // shakers on every 16th, accented off-beats
    hiss(t, { d: s16 % 2 ? 0.05 : 0.025, peak: s16 % 4 === 2 ? 0.07 : 0.03 });
    // log-drum bass: syncopated, gliding down
    if ([0, 3, 6, 10, 13].includes(s16) && !(half && s16 === 13)) voice(t, { f: hz(chord[0] - 12 + (s16 === 10 ? 7 : 0)), type: "sine", a: 0.008, d: 0.32, peak: 0.42, glide: 0.82 });
    // keys: chord stabs on the off-beats, soft and filtered
    if (s16 === 2 || s16 === 7 || s16 === 11) chord.forEach(m => voice(t, { f: hz(m), type: "triangle", a: 0.012, d: 0.34, peak: 0.045, filt: 1800 }));
    // kalimba-style melody from the phrase's seeded pattern
    const r = rnd();
    if ((s16 % 2 === 0 && r < 0.42) || (s16 % 2 === 1 && r < 0.12)) {
      const note = st.scale[Math.floor(rnd() * st.scale.length)];
      voice(t, { f: hz(note), type: "sine", a: 0.002, d: 0.28, peak: 0.07 });
      voice(t, { f: hz(note) * 3, type: "sine", a: 0.001, d: 0.06, peak: 0.012 });
    } else rnd();
  }
  function tick() {
    const st = STATIONS[si], dur = 60 / st.bpm / 4;
    while (nextT < ctx.currentTime + 0.15) {
      const swing = step % 2 ? dur * st.swing : 0;
      play(st, step, nextT + swing);
      nextT += dur; step++;
    }
  }
  function start() {
    if (!init()) return;
    if (ctx.state === "suspended") ctx.resume();
    if (timer) return;
    step = 0; nextT = ctx.currentTime + 0.08;
    out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0.55, ctx.currentTime, 0.3);
    timer = setInterval(tick, 30); tick();
  }
  function stop() {
    if (!ctx || !timer) return;
    clearInterval(timer); timer = null;
    out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  }
  const api = {
    get on() { return on; },
    get station() { return STATIONS[si]; },
    stations: STATIONS,
    toggle(force) { on = typeof force === "boolean" ? force : !on; save(); on ? start() : stop(); emit(); return on; },
    next() { si = (si + 1) % STATIONS.length; save(); if (on) { stop(); start(); } emit(); },
    duck(v) { duckTo = v; if (duckGain) duckGain.gain.setTargetAtTime(v, ctx.currentTime, 0.25); },
    onChange(fn) { subs.push(fn); fn(api); },
  };
  // A ready-made control: tap to switch on/off, › for the next station
  const CSS = `.radio-chip{display:inline-flex;align-items:stretch;height:36px;border-radius:999px;border:2px solid currentColor;overflow:hidden;font:800 11px/1 var(--font-display,system-ui);letter-spacing:.06em;text-transform:uppercase;color:inherit;flex-shrink:0}
.radio-chip button{all:unset;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;gap:7px;padding:0 12px;-webkit-tap-highlight-color:transparent}
.radio-chip .rc-main:focus-visible,.radio-chip .rc-next:focus-visible{outline:2px solid #ffd400;outline-offset:-4px}
.radio-chip .rc-next{display:none;padding:0 11px 0 9px;border-left:2px solid currentColor;font-size:16px}
.radio-chip.on{background:#ffd400;color:#0f1a14;border-color:#ffd400}.radio-chip.on .rc-next{display:inline-flex;border-color:rgba(15,26,20,.35)}
.rc-eq{display:inline-flex;align-items:flex-end;gap:2px;height:13px}.rc-eq i{width:3px;height:7px;background:currentColor;border-radius:1px}.rc-eq i:nth-child(2){height:12px}.rc-eq i:nth-child(3){height:5px}
.radio-chip.on .rc-eq i{animation:rcEq .9s ease-in-out infinite}.radio-chip.on .rc-eq i:nth-child(2){animation-delay:-.3s}.radio-chip.on .rc-eq i:nth-child(3){animation-delay:-.6s}
@keyframes rcEq{0%,100%{height:3px}50%{height:13px}}@media (prefers-reduced-motion:reduce){.radio-chip.on .rc-eq i{animation:none;height:9px}}`;
  api.mount = function (host, opts) {
    if (!host) return;
    if (!document.getElementById("radio-css")) { const st = document.createElement("style"); st.id = "radio-css"; st.textContent = CSS; document.head.appendChild(st); }
    const el = document.createElement("div"); el.className = "radio-chip" + (opts && opts.cls ? " " + opts.cls : "");
    el.innerHTML = '<button type="button" class="rc-main" aria-pressed="false"><span class="rc-eq" aria-hidden="true"><i></i><i></i><i></i></span><b>Radio</b></button><button type="button" class="rc-next" aria-label="Next station">›</button>';
    host.appendChild(el);
    el.querySelector(".rc-main").addEventListener("click", e => { e.stopPropagation(); api.toggle(); });
    el.querySelector(".rc-next").addEventListener("click", e => { e.stopPropagation(); api.next(); });
    api.onChange(r => {
      el.classList.toggle("on", r.on);
      el.querySelector(".rc-main").setAttribute("aria-pressed", String(r.on));
      el.querySelector(".rc-main").setAttribute("aria-label", r.on ? "Mashabiki Radio on: " + r.station.name : "Mashabiki Radio");
      el.querySelector("b").textContent = r.on ? r.station.name : "Radio";
      el.title = r.on ? "Mashabiki Radio: " + r.station.name + " (tap to turn off)" : "Mashabiki Radio: original music while you play";
    });
    return el;
  };
  // Resume at the first tap of a page that loads with the radio on
  if (on) {
    const first = () => { removeEventListener("pointerdown", first, true); removeEventListener("keydown", first, true); if (on) start(); };
    addEventListener("pointerdown", first, true); addEventListener("keydown", first, true);
  }
  // Quiet in the background, back when the page returns
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else if (on) ctx.resume();
  });
  window.MashabikiRadio = api;
})();
