// Renders a run: the player and ball, obstacles and items from the course, rivals, camera and effects.
// Reads the simulation; never changes it.
import * as THREE from "three";
import { LANE_W, obstacleLane, DT } from "../sim/sim.js";
import { buildFootballer, poseRun, poseJump, poseSlide, poseSkill, poseStumble, poseCelebrate, poseReady, poseTackle, poseKeeper } from "./footballer.js";
import { buildStadium } from "./stadium.js";
import { ballTexture, shadowTexture, tokenTexture, powerTexture, stripeTexture, glowTexture } from "./textures.js";

export function pickQuality() {
  const q = new URLSearchParams(location.search).get("q");
  if (q === "low" || q === "high" || q === "medium") return q;
  const mobile = matchMedia("(pointer: coarse)").matches;
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  if (mobile && (mem <= 3 || cores <= 4)) return "low";
  return mobile ? "medium" : "high";
}

export function createWorld(canvas, { home, away, quality }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== "low", powerPreference: "high-performance" });
  const maxDpr = quality === "high" ? 2 : quality === "medium" ? 1.5 : 1;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxDpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality === "high";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog("#0a1430", 60, 190);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);

  // Lights: cool moon fill, warm floodlight key with a tight shadow that follows the player
  scene.add(new THREE.HemisphereLight("#9fb6ff", "#1a3a1a", 0.9));
  const key = new THREE.DirectionalLight("#fff1d6", 2.4);
  key.position.set(8, 22, -6); key.castShadow = quality === "high";
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 60 });
  key.shadow.bias = -0.0008;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight("#8fb0ff", 1.1); rim.position.set(-10, 8, 20); scene.add(rim);

  const stadium = buildStadium(scene, renderer, { quality, home, away });

  // ---------- Player + ball ----------
  const player = buildFootballer({ kit: home.kit, number: 10, skinIndex: 1, quality });
  scene.add(player.root);
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.45 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), ballMat);
  ball.castShadow = quality === "high"; scene.add(ball);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
  const blob = (s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), shadowMat); m.rotation.x = -Math.PI / 2; m.position.y = 0.015; scene.add(m); return m; };
  const pShadow = blob(1.1), bShadow = blob(0.35);
  // Shield bubble + boost trail
  const shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 20, 14), new THREE.MeshBasicMaterial({ color: "#7cff9b", transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
  shieldMesh.scale.set(0.8, 1.15, 0.8); scene.add(shieldMesh);

  // ---------- Obstacles (pooled) ----------
  const rivalKit = { shirt: away.kit.shirt, trim: away.kit.trim, shorts: away.kit.shorts, socks: away.kit.socks };
  const keeperKit = { shirt: "#c6ff1a", trim: "#111111", shorts: "#111111", socks: "#c6ff1a" };
  const pools = { def: [], tackle: [], keeper: [], cone: [], bar: [] };
  const coneMat = new THREE.MeshStandardMaterial({ map: stripeTexture("#ff6a00", "#ffffff", 6), roughness: 0.6 });
  const coneGeo = new THREE.ConeGeometry(0.22, 0.62, 14); coneGeo.translate(0, 0.31, 0);
  const coneBase = new THREE.BoxGeometry(0.42, 0.04, 0.42); coneBase.translate(0, 0.02, 0);
  const barMat = new THREE.MeshStandardMaterial({ map: stripeTexture("#ffd400", "#111111", 10), roughness: 0.4 });
  barMat.map.rotation = Math.PI / 2;
  const postMat = new THREE.MeshStandardMaterial({ color: "#d9dde6", metalness: 0.6, roughness: 0.3 });
  const make = {
    def: () => { const r = buildFootballer({ kit: rivalKit, number: 4 + pools.def.length, skinIndex: 2 + pools.def.length, quality }); return { obj: r.root, rig: r }; },
    tackle: () => { const r = buildFootballer({ kit: rivalKit, number: 5, skinIndex: 3, quality }); return { obj: r.root, rig: r }; },
    keeper: () => { const r = buildFootballer({ kit: keeperKit, number: 1, skinIndex: 0, keeper: true, quality }); return { obj: r.root, rig: r }; },
    cone: () => {
      const g = new THREE.Group();
      for (const dx of [-0.6, 0, 0.6]) { const c = new THREE.Mesh(coneGeo, coneMat); c.position.x = dx; c.castShadow = quality === "high"; g.add(c); const b = new THREE.Mesh(coneBase, coneMat); b.position.x = dx; g.add(b); }
      return { obj: g };
    },
    bar: () => {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.22, 0.22), barMat); bar.position.y = 1.15; g.add(bar);
      for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), postMat); p.position.set(sx * 0.98, 0.65, 0); g.add(p); const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.6), postMat); f.position.set(sx * 0.98, 0.025, 0); g.add(f); }
      return { obj: g };
    },
  };
  function acquire(type) {
    const free = pools[type].find(p => !p.used);
    if (free) { free.used = true; free.obj.visible = true; return free; }
    const p = make[type](); p.used = true; pools[type].push(p); scene.add(p.obj); return p;
  }
  const active = new Map();   // obstacle id -> pooled object

  // ---------- Items ----------
  const MAX_TOKENS = 90;
  const tokenGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.06, 22); tokenGeo.rotateX(Math.PI / 2);
  const tokenMat = new THREE.MeshStandardMaterial({ map: tokenTexture(), metalness: 0.65, roughness: 0.3, emissive: "#ffb300", emissiveIntensity: 0.35 });
  const tokens = new THREE.InstancedMesh(tokenGeo, tokenMat, MAX_TOKENS); tokens.frustumCulled = false; scene.add(tokens);
  const powerSprites = {};
  const powerPool = [];
  for (const kind of ["x2", "boost", "shield"]) powerSprites[kind] = new THREE.SpriteMaterial({ map: powerTexture(kind), transparent: true, depthWrite: false });
  const ringGeo = new THREE.TorusGeometry(0.55, 0.05, 8, 28);
  function acquirePower(kind) {
    let p = powerPool.find(p => !p.used);
    if (!p) {
      const g = new THREE.Group(); const s = new THREE.Sprite(powerSprites[kind]); s.scale.set(0.95, 0.95, 1); g.add(s);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false })); g.add(ring);
      p = { obj: g, sprite: s, ring }; powerPool.push(p); scene.add(g);
    }
    p.used = true; p.obj.visible = true; p.sprite.material = powerSprites[kind];
    p.ring.material.color.set({ x2: "#ffd400", boost: "#2fd3ff", shield: "#7cff9b" }[kind]);
    return p;
  }
  const activePowers = new Map();

  // ---------- Rivals (other live players in a match) ----------
  const rivals = new Map();
  function rival(id, nation, number) {
    if (rivals.has(id)) return rivals.get(id);
    const r = buildFootballer({ kit: nation.kit, number, skinIndex: number, quality: "low" });
    r.root.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; } });
    const b = new THREE.Mesh(ball.geometry, ballMat); scene.add(r.root, b);
    const entry = { rig: r, ball: b, phase: number }; rivals.set(id, entry); return entry;
  }

  // ---------- Particles (sparkles on pickups, turf on slides, confetti on goals) ----------
  const P = 260;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(P * 3), pCol = new Float32Array(P * 3);
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; scene.add(pts);
  const parts = Array.from({ length: P }, () => ({ life: 0, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, g: 9, c: new THREE.Color() }));
  let pNext = 0;
  function burst(x, y, z, n, color, spread = 3, up = 3, g = 9) {
    if (quality === "low") n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const p = parts[pNext]; pNext = (pNext + 1) % P;
      p.life = 0.6 + Math.random() * 0.5; p.x = x; p.y = y; p.z = z;
      p.vx = (Math.random() - 0.5) * spread; p.vy = Math.random() * up; p.vz = (Math.random() - 0.2) * spread; p.g = g;
      p.c.set(Array.isArray(color) ? color[i % color.length] : color);
    }
  }

  // ---------- Camera ----------
  const cam = { x: 0, y: 3.4, z: -6.8, shake: 0, fov: 62, intro: 1 };

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Narrow portrait screens: pull back a little so all three lanes stay in view
    cam.baseFov = w / h < 0.75 ? 74 : 62;
    camera.updateProjectionMatrix();
  }
  resize();

  let time = 0, hype = 0, celebrate = 0, lastZ = 0;
  const ballState = { x: 0, y: 0.11, z: 1, roll: 0, skillT: 0 };
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), tmpV = new THREE.Vector3();

  function onEvents(evs, s) {
    for (const e of evs) {
      const px = s.x, pz = s.z;
      if (e.e === "token") burst(px, s.y + 1.2, pz + 0.6, 8, ["#ffd400", "#fff3b0"], 2.4, 2.5, 4);
      if (e.e === "power") burst(px, s.y + 1.2, pz + 0.6, 22, { x2: "#ffd400", boost: "#2fd3ff", shield: "#7cff9b" }[e.kind], 4, 4, 3);
      if (e.e === "slide") burst(px, 0.1, pz + 0.4, 14, ["#3c8f3a", "#6b4a2a", "#9bd36a"], 2.5, 2.2, 10);
      if (e.e === "hit") { cam.shake = 0.5; hype = Math.max(hype, 0.4); }
      if (e.e === "shieldBreak") { burst(px, 1.2, pz, 30, "#7cff9b", 5, 4, 4); cam.shake = 0.25; }
      if (e.e === "clear") hype = Math.min(1, hype + 0.18);
      if (e.e === "goal") { hype = 1; celebrate = 1.1; burst(px, 2, pz + 3, 70, [home.kit.shirt, home.kit.trim, "#ffffff", "#ffd400"], 8, 7, 6); }
      if (e.e === "skill") { ballState.skillT = 0.0001; }
    }
  }

  // Draw a frame. s = the local run (may be null on menus); a = 0..1 interpolation between sim steps.
  function render(s, prev, a, frameDt, opts = {}) {
    time += frameDt;
    hype = Math.max(0, hype - frameDt * 0.25);
    const z = s ? prev.z + (s.z - prev.z) * a : opts.menuZ || 0;
    const x = s ? prev.x + (s.x - prev.x) * a : 0;
    const y = s ? prev.y + (s.y - prev.y) * a : 0;
    stadium.update(z, time, Math.max(hype, opts.hype || 0));

    // ----- Player pose -----
    player.root.position.set(x, y, z);
    const spd = s ? s.speed : 0;
    player.phase += (spd > 0 ? spd : 6) * frameDt / 2.4 * Math.PI;
    if (!s || opts.menu) {
      player.root.rotation.y = opts.menuSpin ?? Math.PI * 0.85;
      if (opts.celebrate) poseCelebrate(player, time); else poseReady(player, time);
    } else {
      player.root.rotation.y = (s.lane * LANE_W - s.x) * 0.12;
      if (opts.showcase) { player.root.rotation.y = 0; poseCelebrate(player, time); }
      else if (opts.ready) poseReady(player, time);
      else if (celebrate > 0 && s.y <= 0 && s.slide <= 0) { celebrate -= frameDt; poseCelebrate(player, time); if (s.done) celebrate = 1; }
      else if (s.done) poseCelebrate(player, time);
      else if (s.stumble > 0) poseStumble(player, 1 - s.stumble / 54, player.phase);
      else if (s.slide > 0) poseSlide(player, 1 - s.slide / 38);
      else if (s.y > 0.001) poseJump(player, Math.min(1, (s.vy < 0 ? 0.5 + (1 - y / 1.3) * 0.5 : (y / 1.3) * 0.5)));
      else if (s.skill > 0) poseSkill(player, 1 - s.skill / 32, player.phase);
      else poseRun(player, player.phase, Math.min(1, spd / 18));
    }
    pShadow.position.set(x, 0.015, z); pShadow.scale.setScalar(1 - Math.min(0.5, y * 0.3));
    shieldMesh.visible = !!(s && s.shield > 0);
    if (shieldMesh.visible) { shieldMesh.position.set(x, y + 0.95, z); shieldMesh.material.opacity = 0.12 + 0.06 * Math.sin(time * 8) + (s.shield < 120 ? 0.1 * Math.sin(time * 30) : 0); }

    // ----- Ball: kept close, touched every stride, popped up on jumps, flicked over the head on skills -----
    if (s && !opts.menu && !opts.ready && !opts.showcase) {
      const touch = (Math.sin(player.phase) + 1) / 2;        // 0..1 through a stride
      let bz = z + 0.45 + touch * 0.42, bx = x + 0.08, by = 0.11;
      if (s.y > 0.001) { by = y + 0.35; bz = z + 0.35; }
      if (s.slide > 0) { bz = z + 1.05; bx = x + 0.1; }
      if (s.stumble > 0) { const k = 1 - s.stumble / 54; bz = z + 1.2 + Math.sin(k * Math.PI) * 2.2; bx = x + Math.sin(k * Math.PI) * 0.9; }
      if (ballState.skillT > 0) {
        ballState.skillT += frameDt / (32 * DT);
        const t = Math.min(1, ballState.skillT);
        bz = z - 0.3 + t * 1.3; by = 0.11 + Math.sin(t * Math.PI) * 2.1; bx = x;
        if (t >= 1) ballState.skillT = 0;
      }
      const k = 1 - Math.pow(0.0001, frameDt);                // smooth follow
      ballState.x += (bx - ballState.x) * k; ballState.y += (by - ballState.y) * Math.min(1, k * 1.6); ballState.z += (bz - ballState.z) * k;
      if (ballState.z < z + 0.2) ballState.z = z + 0.2;
      ballState.roll += (z - lastZ) / 0.11;
    } else {
      ballState.x = x + 0.35; ballState.y = 0.11; ballState.z = z + 0.6;
    }
    lastZ = z;
    ball.position.set(ballState.x, ballState.y, ballState.z);
    ball.rotation.set(ballState.roll, 0, 0);
    bShadow.position.set(ballState.x, 0.016, ballState.z); bShadow.scale.setScalar(1 / (1 + ballState.y));

    // ----- Obstacles near the player -----
    const seen = new Set();
    const goalZs = [];
    if (s) {
      const obs = s.course.obstacles;
      for (let i = Math.max(0, s.oi - 3); i < obs.length; i++) {
        const o = obs[i];
        if (o.z < z - 8) continue;
        if (o.z > z + 150) break;
        seen.add(o.id);
        let p = active.get(o.id);
        if (!p) { p = acquire(o.type); active.set(o.id, p); }
        const dyn = s.dyn[i];
        const lane = obstacleLane(o, dyn, s.tick);
        p.obj.position.set(lane * LANE_W, 0, o.z);
        p.obj.rotation.set(0, Math.PI, 0);
        if (o.type === "def") {
          const moving = dyn.t0 >= 0 && s.tick - dyn.t0 < 22 && o.to !== o.lane;
          poseReady(p.rig, time + o.id, moving ? Math.sign(o.to - o.lane) : 0);
          if (dyn.hit) p.rig.body.rotation.z = 0.2;
        } else if (o.type === "tackle") {
          poseTackle(p.rig, time);
          p.obj.rotation.y = Math.PI + (o.to > o.lane ? -1 : 1) * 1.2;
          if (dyn.t0 >= 0 && s.tick - dyn.t0 < 40 && Math.random() < 0.5) burst(lane * LANE_W, 0.1, o.z, 2, ["#3c8f3a", "#6b4a2a"], 1.5, 1.5, 10);
        } else if (o.type === "keeper") {
          const pr = dyn.t0 < 0 ? 0 : Math.min(1, (s.tick - dyn.t0) / 16);
          poseKeeper(p.rig, time, dyn.dive, pr);
          p.obj.position.x = lane * LANE_W * 1.1;
          goalZs.push(o.z);
        }
      }
    }
    for (const [id, p] of active) if (!seen.has(id)) { p.used = false; p.obj.visible = false; active.delete(id); }
    stadium.placeGoals(goalZs);

    // ----- Items -----
    let n = 0;
    const seenP = new Set();
    if (s) {
      const its = s.course.items;
      for (let i = Math.max(0, s.ii - 4); i < its.length && n < MAX_TOKENS; i++) {
        const it = its[i];
        if (it.z < z - 4) continue;
        if (it.z > z + 120) break;
        if (s.taken[i]) continue;
        if (it.kind === "token") {
          tmpE.set(0, time * 3 + it.z * 0.3, 0); tmpQ.setFromEuler(tmpE);
          tmpV.set(it.lane * LANE_W, it.y + Math.sin(time * 3 + it.z) * 0.06, it.z);
          tmpM.compose(tmpV, tmpQ, one); tokens.setMatrixAt(n++, tmpM);
        } else {
          seenP.add(it.id);
          let p = activePowers.get(it.id);
          if (!p) { p = acquirePower(it.kind); activePowers.set(it.id, p); }
          p.obj.position.set(it.lane * LANE_W, it.y + 0.15 + Math.sin(time * 3) * 0.1, it.z);
          p.ring.rotation.y = time * 2.5;
        }
      }
    }
    tokens.count = n; tokens.instanceMatrix.needsUpdate = true;
    for (const [id, p] of activePowers) if (!seenP.has(id)) { p.used = false; p.obj.visible = false; activePowers.delete(id); }

    // ----- Rivals -----
    const live = new Set();
    for (const r of opts.rivals || []) {
      live.add(r.id);
      const e = rival(r.id, r.nation, r.number);
      e.rig.root.visible = true; e.ball.visible = true;
      e.rig.root.position.set(r.x, r.y, r.z);
      e.phase += (r.speed || 14) * frameDt / 2.4 * Math.PI;
      if (r.slide) poseSlide(e.rig, 1); else if (r.y > 0.05) poseJump(e.rig, 0.5); else poseRun(e.rig, e.phase, 1);
      e.ball.position.set(r.x + 0.08, 0.11 + (r.y || 0), r.z + 0.6);
    }
    for (const [id, e] of rivals) if (!live.has(id)) { e.rig.root.visible = false; e.ball.visible = false; }

    // ----- Particles -----
    for (let i = 0; i < P; i++) {
      const p = parts[i];
      if (p.life > 0) {
        p.life -= frameDt; p.vy -= p.g * frameDt;
        p.x += p.vx * frameDt; p.y += p.vy * frameDt; p.z += p.vz * frameDt;
        if (p.y < 0.02) { p.y = 0.02; p.vy *= -0.3; }
      } else p.y = -50;
      pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z;
      const f = Math.max(0, Math.min(1, p.life * 2));
      pCol[i * 3] = p.c.r * f; pCol[i * 3 + 1] = p.c.g * f; pCol[i * 3 + 2] = p.c.b * f;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;

    // ----- Camera: low chase cam with lag, FOV kick on boost, shake on hits -----
    const f = 1 - Math.pow(0.002, frameDt);
    if (opts.menu || opts.showcase) {
      // Orbit in front of the player. On tall phone screens frame them in the top half, above the menu.
      const t = time * 0.25, tall = camera.aspect < 0.9;
      const dist = tall ? 5.4 : 4.2;
      camera.position.set(x + Math.sin(t) * dist, tall ? 1.9 : 1.7, z + 3.6 + Math.cos(t) * 1.2 + (tall ? 1.2 : 0));
      camera.lookAt(x + (tall ? 0 : -1.4), tall ? -1.1 : 1.15, z);
      camera.fov = cam.baseFov; camera.updateProjectionMatrix();
    } else {
      cam.intro = Math.max(0, cam.intro - frameDt * 0.9);
      const ix = cam.intro * cam.intro;
      const tx = x * 0.62, ty = 2.9 + y * 0.35 + ix * 1.5, tz = z - 5.6 - ix * 4;
      cam.x += (tx - cam.x) * f; cam.y += (ty - cam.y) * f; cam.z = tz;
      cam.shake = Math.max(0, cam.shake - frameDt);
      const sh = cam.shake * cam.shake * 0.6;
      camera.position.set(cam.x + (Math.random() - 0.5) * sh, cam.y + (Math.random() - 0.5) * sh, cam.z);
      camera.lookAt(x * 0.8, 1.2 + y * 0.3, z + 8);
      const targetFov = cam.baseFov + (s && s.boost > 0 ? 10 : 0) + Math.min(6, (spd - 12) * 0.5);
      cam.fov += (targetFov - cam.fov) * f;
      camera.fov = cam.fov; camera.updateProjectionMatrix();
    }
    key.position.set(x + 6, 22, z - 4); key.target.position.set(x, 0, z + 2);
    renderer.render(scene, camera);
  }
  function resetRun() { cam.intro = 1; celebrate = 0; hype = 0; ballState.skillT = 0; lastZ = 0; cam.x = 0; cam.y = 4.8; }
  function setKits(h, a) { player.setKit(h.kit); }
  return { renderer, render, resize, onEvents, resetRun, setKits, burst, get hype() { return hype; } };
}
