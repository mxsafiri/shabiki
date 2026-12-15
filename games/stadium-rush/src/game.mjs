// The running game: Three.js scene, fixed-step simulation, camera, effects and input recording.
// The simulation (shared/sim.mjs) is the same code the server replays, so the score shown here is
// the score the server will confirm. Rendering interpolates between 60 Hz simulation steps.
import * as THREE from "three";
import { createSim, DT, comboMult } from "./shared/sim.mjs";
import { buildCourse, buildTutorial, TUTORIAL_STEPS, LANE_W, KIND } from "./shared/course.mjs";
import { createStadium } from "./render/stadium.mjs";
import { blobShadow } from "./render/footballer.mjs";
import { makeFootballer } from "./render/characters.mjs";
import { buzz, keepAwake } from "./device.mjs";
import { createBall } from "./render/ball.mjs";
import { createItems } from "./render/items.mjs";
import { createFx } from "./render/fx.mjs";
import { createPost } from "./render/post.mjs";
import { stadiumEnvironment } from "./render/envmap.mjs";

const NAVY = 0x0b1530;

export function createGame(canvas, { quality, audio, hud }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality.shadows; renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NAVY);
  scene.fog = new THREE.Fog(0x101b3a, 60, 175);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  scene.environment = stadiumEnvironment(renderer);      // floodlight reflections and soft fill
  scene.environmentIntensity = 0.7;
  const post = createPost(renderer, scene, camera, quality);

  // Lights: cool sky fill, warm floodlight key that follows the runner for crisp shadows
  scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1d3a1a, 0.45));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.1);
  key.castShadow = quality.shadows;
  key.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 14, bottom: -14, near: 1, far: 60 });
  key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x8fb6ff, 0.9); scene.add(rim, rim.target);

  const stadium = createStadium(renderer, quality); scene.add(stadium.group);
  const items = createItems(scene, stadium);
  const fx = createFx(quality.particles); scene.add(fx.points);
  const ball = createBall(); scene.add(ball.mesh);

  let player = null, playerShadow = blobShadow(1.2);
  scene.add(playerShadow);
  const ghosts = new Map();           // opponent id → { f, x, d, y, label }

  // ---------- State ----------
  let sim = null, inputs = [], queue = [], opts = {}, running = false, paused = false, ended = false;
  let frame0Time = 0, pausedAt = 0, renderT = 0, lastNow = 0, celebrateT = 0;
  let prev = { d: 0, x: 0, y: 0 }, phase = 0, lastTouch = 0, shake = 0, fovKick = 0;
  let tut = null;                     // tutorial progress
  let raf = 0, slowFrames = 0, fpsAvg = 60;
  let script = null;                  // frame → actions, for recording the trailer (?promo)

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    if (post) post.setSize(w, h);
    // Narrow (portrait) screens: wider view so all three lanes stay visible
    camera.fov = w / h < 0.8 ? 74 : 62; camera.updateProjectionMatrix();
    fx.setScale(h);
  }
  window.addEventListener("resize", resize); resize();

  function makePlayer(kit) {
    if (player) scene.remove(player.root);
    player = makeFootballer("player", kit);
    player.root.rotation.y = Math.PI;              // face down the pitch (-Z)
    scene.add(player.root);
  }

  /** prepare({ seed, kit, tutorial, opponents }) – build the course and line up in the tunnel */
  function prepare(o) {
    keepAwake(false);
    opts = o; ended = false; running = false; paused = false; celebrateT = 0;
    const course = o.tutorial ? buildTutorial() : buildCourse(o.seed);
    sim = createSim(course);
    inputs = []; queue = []; prev = { d: 0, x: 0, y: 0 }; phase = 0; shake = 0; fovKick = 0;
    tut = o.tutorial ? { i: 0, waiting: false } : null;
    makePlayer(o.kit);
    items.reset(); items.setDefenderKit(o.defenderKit || null); ball.reset();
    for (const g of ghosts.values()) scene.remove(g.f.root);
    ghosts.clear();
    stadium.setCrowdColors(o.crowd ? o.crowd[0] : o.kit.colors, o.crowd ? o.crowd[1] : o.kit.colors, o.crowdNations);
    if (!raf) loop();
  }

  /** go(startAtMs) – begin the run; battles pass the shared server start time */
  function go(startAt = performance.now()) {
    keepAwake(true);
    frame0Time = startAt; running = true; lastNow = performance.now();
    audio.whistle(); audio.crowdLevel(0.32);
  }

  function action(a) {
    if (!running || paused || ended) return;
    if (tut && tut.waiting) {
      const step = TUTORIAL_STEPS[tut.i];
      if (a !== step.need) { hud.nudge(); return; }
      tut.waiting = false; tut.i++; hud.prompt(null);
      frame0Time = performance.now() - sim.state.frame * DT * 1000;   // resume the clock
    }
    queue.push(a);
  }

  function setPaused(p) {
    if (!running || ended || paused === p) return;
    paused = p;
    if (opts.live) return;                         // battles: the match clock never stops
    if (p) { pausedAt = performance.now(); audio.suspend(); }
    else { frame0Time += performance.now() - pausedAt; audio.resume(); lastNow = performance.now(); }
  }

  // ---------- Simulation ----------
  function stepSim() {
    const s = sim.state;
    let acts = null;
    if (script && script.has(s.frame)) queue.push(...script.get(s.frame));   // promo recording only
    if (queue.length && !(opts.live && paused)) { acts = queue.splice(0, 3); for (const a of acts) inputs.push([s.frame, a]); }
    prev = { d: s.d, x: s.x, y: s.y };
    const evs = sim.step(acts);
    for (const e of evs) onSimEvent(e);
  }

  function onSimEvent(e) {
    const s = sim.state, px = s.x, pz = -s.d;
    items.onEvent(e, renderT);
    switch (e.type) {
      case "token": {
        const it = sim.course.items.find((i) => i.id === e.id);
        fx.spawn(it.lane * LANE_W, it.h + 0.2, -it.d, { n: 8, color: [0xffe066, 0xffd400, 0xffffff], speed: 2.2, up: 2, life: 0.45, size: 0.09 });
        audio.coin(s.combo);
        const m = comboMult(s.combo - 1) * (s.mult > 0 ? 2 : 1);
        hud.float(`+${10 * m}`, "gold", 0.35);
        if ([5, 12, 20].includes(s.combo)) { audio.combo(); hud.comboUp(comboMult(s.combo)); }
        break;
      }
      case "pickup":
        fx.spawn(px, 1, pz - 0.5, { n: 26, color: e.kind === "mult" ? 0x19c25a : e.kind === "boost" ? 0xffd400 : 0x12c6ef, speed: 3, up: 3, life: 0.7, size: 0.12 });
        audio.pickup(); buzz(18); hud.flash(e.kind); hud.float(e.kind === "mult" ? "DOUBLE POINTS" : e.kind === "boost" ? "SPEED BOOST" : "SHIELD", e.kind, 0.5);
        if (e.kind === "boost") fovKick = 1;
        break;
      case "hit":
        shake = 0.45; audio.hit(); buzz([45, 30, 25]); hud.hit();
        fx.spawn(px, 0.2, pz - 0.6, { n: 22, color: [0x3d8a3a, 0x6dbb4a, 0xe8e0c8], speed: 3, up: 3, life: 0.6, size: 0.1, gravity: -12 });
        stadium.cheer(0.4);
        break;
      case "block": audio.block(); buzz(30); hud.float("SHIELD SAVED YOU", "shield", 0.5); fx.spawn(px, 1, pz, { n: 30, color: 0x12c6ef, speed: 4, up: 2, life: 0.5, size: 0.14 }); break;
      case "clean": hud.float(e.kind === "bar" ? "+15 SLIDE" : "+15 CLEAN", "white", 0.55); break;
      case "dodge": hud.float("+10 DODGE", "white", 0.55); break;
      case "skillBeat": hud.float("+40 NUTMEG!", "gold", 0.55); audio.combo(); stadium.cheer(1.2); fx.spawn(px, 0.6, pz - 1, { n: 24, color: [0xffd400, 0xffffff], speed: 3, up: 3, life: 0.6 }); break;
      case "jump": audio.jump(); break;
      case "slide": audio.slide(); fx.spawn(px, 0.05, pz - 0.4, { n: 14, color: [0x3d8a3a, 0xc6e8a6], speed: 2, up: 1.6, life: 0.5, size: 0.08, gravity: -10 }); break;
      case "lane": audio.lane(); break;
      case "skill": audio.skill(); break;
      case "zone": hud.zone(true); audio.whistle(); break;
      case "zoneMissed": hud.zone(false); break;
      case "goal": case "save": {
        hud.zone(false);
        const gp = items.goalPos(e.id);
        const tx = (e.type === "goal" ? e.lane : e.keeper) * LANE_W * 1.1;
        if (gp) ball.shoot({ x: px, z: pz - 0.5 }, { x: tx, y: e.type === "goal" ? 1.6 : 1.1, z: gp.z + (e.type === "goal" ? -0.6 : 1.2) }, 0.55);
        if (e.type === "goal") {
          audio.goal(); buzz([25, 40, 25, 40, 60]); stadium.cheer(3); hud.goal();
          setTimeout(() => gp && fx.spawn(tx, 2, gp.z, { n: 80, color: opts.kit.colors.map((c) => new THREE.Color(c).getHex()), speed: 6, up: 6, life: 1.6, size: 0.16, gravity: -5 }), 550);
        } else { audio.save(); hud.float("SAVED!", "red", 0.5); }
        break;
      }
      case "end": finish(); break;
      default: break;
    }
    if (opts.onEvent) opts.onEvent(e, sim);
  }

  function finish() {
    if (ended) return;
    ended = true; celebrateT = 0; keepAwake(false);
    audio.whistle(true); audio.crowd("roar"); stadium.cheer(4);
    const summary = sim.summary();
    setTimeout(() => opts.onEnd && opts.onEnd({ summary, inputs: inputs.slice(), seed: opts.seed, tutorial: !!opts.tutorial }), 1600);
  }

  // Tutorial: freeze before each challenge until the right control is used
  const TUT_AHEAD = { jump: 3.6, slide: 3, left: 6, skill: 4.5, shoot: -8 };
  function tutorialCheck() {
    if (!tut || tut.waiting || tut.i >= TUTORIAL_STEPS.length) {
      if (tut && tut.i >= TUTORIAL_STEPS.length && sim.state.d > 255 && !ended) { ended = true; audio.whistle(true); setTimeout(() => opts.onEnd && opts.onEnd({ summary: sim.summary(), inputs: [], tutorial: true }), 900); }
      return false;
    }
    const step = TUTORIAL_STEPS[tut.i];
    if (sim.state.d >= step.d - TUT_AHEAD[step.prompt]) { tut.waiting = true; hud.prompt(step.prompt); return true; }
    return false;
  }

  // ---------- Opponents (battles) ----------
  function updateGhosts(list, dt) {
    if (!list) return;
    const seen = new Set();
    for (const o of list) {
      seen.add(o.id);
      let g = ghosts.get(o.id);
      if (!g) {
        g = { f: makeFootballer("ghost", { ...o.kit, ghost: true }), x: o.x, d: o.d, y: 0, phase: Math.random() * 6 };
        scene.add(g.f.root); g.f.root.rotation.y = Math.PI; ghosts.set(o.id, g);
      }
      const k = Math.min(1, dt * 8);
      g.x += (o.x - g.x) * k; g.d += (o.d - g.d) * k; g.y += ((o.y || 0) - g.y) * k;
      g.phase += (o.speed || 14) * dt * 2.6;
      g.f.root.position.set(g.x, g.y, -g.d);
      const gap = g.d - sim.state.d; g.f.root.visible = gap > -3 && gap < 70;   // hide anyone right behind (they would fill the camera)
      g.f.pose({ mode: o.mode || "run", phase: g.phase, t: renderT, dt, speed: o.speed || 14 });
    }
    for (const [id, g] of ghosts) if (!seen.has(id)) { scene.remove(g.f.root); ghosts.delete(id); }
  }

  // ---------- Frame ----------
  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000); lastNow = now;
    renderT += dt;
    if (dt > 0) { fpsAvg += (1 / dt - fpsAvg) * 0.05; }

    if (sim && running && !ended && !(paused && !opts.live)) {
      const frozen = tut && (tut.waiting || tutorialCheck());
      if (!frozen) {
        const target = Math.min(sim.durationFrames, Math.floor((now - frame0Time) / (DT * 1000)));
        let n = 0;
        while (sim.state.frame < target && !sim.state.done && n < 900) {
          stepSim(); n++;
          if (tut && tutorialCheck()) break;
          if (ended) break;
        }
      }
    }
    if (sim) render(dt, now);
    autoQuality(dt);
  }

  function render(dt, now) {
    const s = sim.state;
    // Interpolate between the last two simulation steps
    let a = 1;
    if (running && !ended && !paused && !(tut && tut.waiting)) a = Math.max(0, Math.min(1, ((now - frame0Time) / (DT * 1000)) - s.frame + 1));
    const d = prev.d + (s.d - prev.d) * a, x = prev.x + (s.x - prev.x) * a, y = prev.y + (s.y - prev.y) * a;

    // Character
    const moving = running && !ended && !(tut && tut.waiting);
    const stride = 2.5;
    const dPhase = moving ? (s.d - (prev.dRender || s.d)) : 0; prev.dRender = s.d;
    phase += (dPhase / stride) * Math.PI;
    let touch = false;
    if (Math.floor(phase / (2 * Math.PI)) !== lastTouch) { lastTouch = Math.floor(phase / (2 * Math.PI)); touch = true; if (s.y <= 0 && s.slide <= 0 && moving) audio.touch(); }
    let mode = "idle";
    if (ended) { mode = "celebrate"; celebrateT += dt; }
    else if (!running) mode = "idle";
    else if (s.stumble > 0) mode = "stumble";
    else if (s.slide > 0) mode = "slide";
    else if (s.y > 0) mode = "jump";
    else if (s.skill > 0) mode = "skill";
    else if (tut && tut.waiting) mode = "run";
    else mode = "run";
    const lean = (s.lane * LANE_W - x) / LANE_W;
    player.root.position.set(x, y, -d);
    player.pose({ mode, phase, t: mode === "skill" ? sim.tuning.skillSec - s.skill : mode === "celebrate" ? celebrateT : renderT, lean, dt, air: Math.min(1, y / 1.2), speed: s.v, boost: s.boost > 0 });
    playerShadow.position.set(x, 0.02, -d); playerShadow.scale.setScalar(1 - Math.min(0.5, y * 0.3));
    ball.update({ px: x, pz: -d, py: y, mode: ended ? "idle" : mode, speed: s.v, dt, touch: touch && moving, skillT: sim.tuning.skillSec - s.skill });

    // Boost streaks
    if (moving && s.boost > 0 && Math.random() < 0.6) fx.spawn(x + (Math.random() - 0.5) * 2, 0.4 + Math.random() * 1.5, -d + 1, { n: 1, color: 0xffd400, speed: 0.2, up: 0, life: 0.3, size: 0.07, gravity: 0 });

    // World
    stadium.update(d, dt, renderT);
    items.update(sim, d, dt, renderT);
    fx.update(dt);
    updateGhosts(opts.opponents ? opts.opponents() : null, dt);

    // Lights follow
    key.position.set(x + 6, 18, -d + 8); key.target.position.set(x, 0, -d - 6);
    rim.position.set(x - 8, 10, -d - 30); rim.target.position.set(x, 0, -d);

    // Camera: chase cam that leans into lane changes, lifts on jumps, kicks FOV on boosts
    shake = Math.max(0, shake - dt * 1.4); fovKick = Math.max(0, fovKick - dt * 0.35);
    const sh = shake * shake;
    const boostF = s.boost > 0 ? 1 : 0;
    const baseFov = camera.aspect < 0.8 ? 74 : 62;
    camera.fov += ((baseFov + boostF * 7 + (s.v - 12) * 0.35 + fovKick * 4) - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
    let cx = x * 0.55, cy = 3.25 + y * 0.35, cz = -d + 6.4, lx = x * 0.75, ly = 1.1 + y * 0.25, lz = -d - 7;
    if (!running) { const k = Math.max(0, 1 - renderT * 0.5); cy += k * 1.5; cz += k * 4; }
    if (ended) { const a2 = celebrateT * 0.5; cx = x + Math.sin(a2) * 5.5; cz = -d - Math.cos(a2) * 5.5 + 0.5; cy = 2.2; lx = x; ly = 1.2; lz = -d; }
    camera.position.set(cx + (Math.random() - 0.5) * sh, cy + (Math.random() - 0.5) * sh, cz);
    camera.lookAt(lx, ly, lz);

    if (post) post.render(dt, { speed: running && !ended ? Math.max(0, (s.v - 13) / 9) + (s.boost > 0 ? 0.6 : 0) : 0, hit: Math.min(1, shake * 2) });
    else renderer.render(scene, camera);

    // HUD
    if (sim && running) hud.update({
      score: sim.score(), combo: s.combo, mult: comboMult(s.combo), double: s.mult > 0, boost: s.boost, shield: s.shield,
      tokens: s.tokens, timeLeft: Math.max(0, sim.tuning.duration - s.t), d: s.d, v: s.v, tutorial: !!tut,
      skillReady: s.skillCd <= 0, inZone: !!s.zone && !s.shotIn.has(s.zone.id),
    });
  }

  // Drop a quality step if the frame rate stays under ~40 for ~3 seconds
  function autoQuality(dt) {
    if (!running || paused || quality.tier === 0) return;
    if (fpsAvg < 40 && dt > 0) slowFrames++; else slowFrames = Math.max(0, slowFrames - 2);
    if (slowFrames > 180) {
      slowFrames = 0;
      renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - 0.5));
      if (renderer.getPixelRatio() <= 1 && renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; key.castShadow = false; }
      resize();
      localStorage.setItem("rush_quality", String(Math.max(0, quality.tier - 1)));
    }
  }

  function destroy() { cancelAnimationFrame(raf); raf = 0; window.removeEventListener("resize", resize); renderer.dispose(); }

  return {
    prepare, go, action, setPaused, destroy, resize,
    setScript: (pairs) => { script = new Map(); for (const [f, a] of pairs) script.set(f, [...(script.get(f) || []), a]); },
    get state() { return sim ? sim.state : null; },
    get running() { return running && !ended; },
    get paused() { return paused; },
    get inputs() { return inputs; },
    score: () => (sim ? sim.score() : 0),
    snapshot: () => { const s = sim.state; return { d: Math.round(s.d * 10) / 10, x: Math.round(s.x * 100) / 100, y: Math.round(s.y * 100) / 100, score: sim.score(), mode: s.stumble > 0 ? "stumble" : s.slide > 0 ? "slide" : s.y > 0 ? "jump" : "run", speed: s.v, frame: s.frame }; },
  };
}
