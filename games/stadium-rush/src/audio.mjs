// Procedural sound with the Web Audio API: no audio files to download.
// Crowd bed (filtered noise with a swell), whistle, ball touches, coins, pickups, hits, whooshes, goal roar.
export function createAudio() {
  let ctx = null, master = null, crowdGain = null, crowdFilter = null, noiseBuf = null, ambGain = null, amb = 1;
  let muted = localStorage.getItem("rush_muted") === "1";

  function init() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    // 2 s of pink-ish noise reused by every noisy sound
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    // Crowd bed
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    crowdFilter = ctx.createBiquadFilter(); crowdFilter.type = "bandpass"; crowdFilter.frequency.value = 650; crowdFilter.Q.value = 0.6;
    crowdGain = ctx.createGain(); crowdGain.gain.value = 0;
    ambGain = ctx.createGain(); ambGain.gain.value = amb;   // the crowd steps back while Mashabiki Radio plays
    src.connect(crowdFilter).connect(crowdGain).connect(ambGain).connect(master); src.start();
    // Slow chant wobble
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 0.35; lfoG.gain.value = 120;
    lfo.connect(lfoG).connect(crowdFilter.frequency); lfo.start();
  }
  const now = () => ctx.currentTime;
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(freq, { type = "sine", a = 0.005, d = 0.15, peak = 0.3, slide = 0, delay = 0 } = {}) {
    if (!ctx) return;
    const t = now() + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + a + d);
    env(g, t, a, peak, d); o.connect(g).connect(master); o.start(t); o.stop(t + a + d + 0.05);
  }
  function noise({ freq = 1000, q = 1, type = "bandpass", a = 0.005, d = 0.2, peak = 0.3, sweep = 0, delay = 0 } = {}) {
    if (!ctx) return;
    const t = now() + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + a + d);
    env(g, t, a, peak, d); s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
  }

  const S = {
    whistle(long = false) { const d = long ? 0.7 : 0.28; tone(2900, { type: "square", d, peak: 0.07 }); tone(3050, { type: "sine", d, peak: 0.1 }); if (long) { tone(2900, { type: "square", d: 0.25, peak: 0.07, delay: 0.85 }); } },
    touch() { tone(140, { d: 0.06, peak: 0.25, slide: 0.6 }); noise({ freq: 2000, d: 0.03, peak: 0.05 }); },
    kick() { tone(110, { d: 0.12, peak: 0.5, slide: 0.4 }); noise({ freq: 1500, d: 0.08, peak: 0.15 }); },
    coin(combo = 0) { const f = 1320 * Math.pow(1.03, Math.min(combo, 24)); tone(f, { type: "triangle", d: 0.08, peak: 0.12 }); tone(f * 1.5, { type: "triangle", d: 0.12, peak: 0.08, delay: 0.05 }); },
    pickup() { [660, 880, 1320].forEach((f, i) => tone(f, { type: "triangle", d: 0.12, peak: 0.14, delay: i * 0.06 })); },
    jump() { noise({ freq: 600, sweep: 3, d: 0.18, peak: 0.12 }); },
    slide() { noise({ freq: 400, type: "lowpass", d: 0.35, peak: 0.2 }); },
    lane() { noise({ freq: 1800, sweep: 0.6, d: 0.09, peak: 0.05 }); },
    hit() { tone(90, { d: 0.25, peak: 0.6, slide: 0.5 }); noise({ freq: 300, type: "lowpass", d: 0.3, peak: 0.35 }); S.crowd("groan"); },
    block() { tone(500, { type: "sawtooth", d: 0.2, peak: 0.1, slide: 1.8 }); noise({ freq: 4000, d: 0.15, peak: 0.1 }); },
    skill() { noise({ freq: 900, sweep: 4, d: 0.25, peak: 0.12 }); tone(520, { type: "triangle", d: 0.2, peak: 0.08, slide: 1.6 }); },
    goal() { S.kick(); S.crowd("roar"); [523, 659, 784, 1047].forEach((f, i) => tone(f, { type: "square", d: 0.18, peak: 0.05, delay: 0.25 + i * 0.09 })); },
    save() { S.kick(); S.crowd("groan"); },
    combo() { tone(880, { type: "square", d: 0.08, peak: 0.05 }); tone(1175, { type: "square", d: 0.12, peak: 0.05, delay: 0.07 }); },
    tick() { tone(1000, { type: "square", d: 0.05, peak: 0.05 }); },
    go() { tone(1500, { type: "square", d: 0.3, peak: 0.07 }); },
    crowd(kind) {
      if (!ctx) return;
      const t = now();
      if (kind === "roar") { crowdGain.gain.cancelScheduledValues(t); crowdGain.gain.setTargetAtTime(0.9, t, 0.08); crowdGain.gain.setTargetAtTime(0.32, t + 1.4, 0.6); noise({ freq: 900, q: 0.4, a: 0.1, d: 1.8, peak: 0.25 }); }
      else if (kind === "groan") { noise({ freq: 380, q: 1.2, a: 0.08, d: 0.7, peak: 0.12, sweep: 0.7 }); }
    },
    crowdLevel(v) { if (ctx) crowdGain.gain.setTargetAtTime(v, now(), 0.4); },
  };

  return {
    init, ...S,
    get muted() { return muted; },
    setMuted(m) { muted = m; localStorage.setItem("rush_muted", m ? "1" : "0"); if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, now(), 0.05); },
    suspend() { if (ctx) ctx.suspend(); },
    resume() { if (ctx) ctx.resume(); },
    setAmbience(v) { amb = v; if (ambGain) ambGain.gain.setTargetAtTime(v, now(), 0.3); },
  };
}
