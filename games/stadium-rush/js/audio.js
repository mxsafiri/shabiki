// Web Audio: a synthesised stadium (crowd bed, swells, whistle, touches, pickups, hits, goal roar).
// No audio files, so nothing licensed and nothing extra to download.
export function createAudio() {
  let ctx = null, master, crowd, crowdGain, crowdFilter, noiseBuf, muted = localStorage.getItem("sr_muted") === "1";
  function init() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2) * 0.9; }
    // Crowd bed: pinkish noise through a band-pass that breathes
    crowd = ctx.createBufferSource(); crowd.buffer = noiseBuf; crowd.loop = true;
    crowdFilter = ctx.createBiquadFilter(); crowdFilter.type = "bandpass"; crowdFilter.frequency.value = 700; crowdFilter.Q.value = 0.6;
    crowdGain = ctx.createGain(); crowdGain.gain.value = 0.0;
    crowd.connect(crowdFilter).connect(crowdGain).connect(master); crowd.start();
  }
  const now = () => ctx.currentTime;
  function tone(freq, dur, { type = "sine", gain = 0.2, slide = 0, delay = 0 } = {}) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = now() + delay;
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, { freq = 1000, q = 1, gain = 0.3, attack = 0.01, type = "bandpass" } = {}) {
    if (!ctx) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = now();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  const api = {
    init,
    get muted() { return muted; },
    toggleMute() { muted = !muted; localStorage.setItem("sr_muted", muted ? "1" : "0"); if (master) master.gain.value = muted ? 0 : 0.8; return muted; },
    crowd(level, hype = 0) {
      if (!ctx) return;
      const t = now();
      crowdGain.gain.setTargetAtTime(0.05 + level * 0.12 + hype * 0.25, t, 0.4);
      crowdFilter.frequency.setTargetAtTime(600 + hype * 900, t, 0.5);
    },
    whistle(long = false) {
      const n = long ? 3 : 1;
      for (let i = 0; i < n; i++) {
        tone(2900, long && i === 2 ? 0.8 : 0.22, { type: "sine", gain: 0.13, delay: i * 0.32 });
        tone(3050, long && i === 2 ? 0.8 : 0.22, { type: "sine", gain: 0.08, delay: i * 0.32 });
      }
    },
    touch() { tone(140, 0.07, { type: "sine", gain: 0.12, slide: -60 }); },
    token(combo = 0) { const f = 880 * Math.pow(2, Math.min(combo, 12) / 24); tone(f, 0.12, { type: "triangle", gain: 0.1 }); tone(f * 1.5, 0.16, { type: "sine", gain: 0.06, delay: 0.04 }); },
    power() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { type: "triangle", gain: 0.09, delay: i * 0.05 })); },
    jump() { tone(300, 0.14, { type: "sine", gain: 0.06, slide: 240 }); },
    slide() { noise(0.35, { freq: 1800, q: 0.5, gain: 0.14, type: "highpass" }); },
    skill() { tone(500, 0.2, { type: "triangle", gain: 0.07, slide: 500 }); noise(0.2, { freq: 3000, gain: 0.05 }); },
    clear(combo) { tone(660 + combo * 20, 0.1, { type: "square", gain: 0.035 }); noise(0.6, { freq: 900, q: 0.7, gain: 0.12, attack: 0.08 }); },
    hit() { tone(90, 0.3, { type: "sine", gain: 0.3, slide: -40 }); noise(0.2, { freq: 400, gain: 0.25 }); noise(1.1, { freq: 450, q: 1.2, gain: 0.18, attack: 0.15 }); },
    goal() { noise(2.6, { freq: 1100, q: 0.4, gain: 0.45, attack: 0.15 }); [392, 523, 659, 784].forEach((f, i) => tone(f, 0.35, { type: "sawtooth", gain: 0.03, delay: 0.08 * i })); },
    countdown(final) { tone(final ? 1046 : 660, final ? 0.4 : 0.15, { type: "square", gain: 0.05 }); },
  };
  return api;
}
