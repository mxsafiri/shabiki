// Match scene: Stadium Rush's floodlit stadium with a boarded small-sided pitch, two goals,
// eight real players (Mixamo) and a rolling ball. Draws whatever the engine says; owns no rules.
import * as THREE from "three";
import { createStadium } from "../../stadium-rush/src/render/stadium.mjs";
import { makeFootballer } from "../../stadium-rush/src/render/characters.mjs";
import { blobShadow } from "../../stadium-rush/src/render/footballer.mjs";
import { createBall } from "../../stadium-rush/src/render/ball.mjs";
import { createPost } from "../../stadium-rush/src/render/post.mjs";
import { stadiumEnvironment } from "../../stadium-rush/src/render/envmap.mjs";

const BALL_R = 0.12;

function chalkLines(F) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xf4f7f2, transparent: true, opacity: 0.9 });
  const W = 0.1, y = 0.013;
  const line = (x, z, w, l) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); g.add(m); };
  const { hw, hl } = F;
  line(-hw, 0, W, hl * 2 + W); line(hw, 0, W, hl * 2 + W);              // touchlines
  line(0, -hl, hw * 2, W); line(0, hl, hw * 2, W);                        // goal lines
  line(0, 0, hw * 2, W);                                                   // halfway
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.95, 3.05, 64), mat); ring.rotation.x = -Math.PI / 2; ring.position.y = y; g.add(ring);
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), mat); spot.rotation.x = -Math.PI / 2; spot.position.y = y; g.add(spot);
  for (const s of [-1, 1]) {                                               // keeper boxes
    const bw = F.goalHw + 3, bd = 5;
    line(-bw, s * (hl - bd / 2), W, bd); line(bw, s * (hl - bd / 2), W, bd); line(0, s * (hl - bd), bw * 2, W);
    const ps = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), mat); ps.rotation.x = -Math.PI / 2; ps.position.set(0, y, s * (hl - 6)); g.add(ps);
  }
  return g;
}

function netTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.strokeStyle = "rgba(255,255,255,0.95)"; x.lineWidth = 5;
  for (let i = 0; i <= 128; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// A goal facing +Z at the origin (rotate for the other end)
function buildGoal(W, H) {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, emissive: 0x222222 });
  const r = 0.06, D = 1.2;
  const postGeo = new THREE.CylinderGeometry(r, r, H + r, 14);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(postGeo, postMat); p.position.set(s * (W / 2 + r), (H + r) / 2, 0); p.castShadow = true; g.add(p); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, W + 4 * r, 14), postMat); bar.rotation.z = Math.PI / 2; bar.position.y = H + r; bar.castShadow = true; g.add(bar);
  const tex = netTexture();
  const netMat = (rx, ry) => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, depthWrite: false, color: 0xe8edf5 }); };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), netMat(W / 0.14, H / 0.14)); back.position.set(0, H / 2, -D); g.add(back);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, D), netMat(W / 0.14, D / 0.14)); roof.rotation.x = -Math.PI / 2; roof.position.set(0, H, -D / 2); g.add(roof);
  for (const s of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(D, H), netMat(D / 0.14, H / 0.14)); side.rotation.y = Math.PI / 2; side.position.set(s * W / 2, H / 2, -D / 2); g.add(side); }
  return { group: g, back };
}

// Low boards around the pitch: ball bounces off them (the engine's rule), sponsors' space on them
function boardTexture() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 64;
  const x = c.getContext("2d");
  const cols = ["#0b2418", "#006b45", "#0b1530"];
  for (let i = 0; i < 4; i++) { x.fillStyle = cols[i % 3]; x.fillRect(i * 256, 0, 256, 64); }
  x.font = "800 34px Unbounded, Arial Black, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  const words = ["MASHABIKI", "SHABIKI SUGU TU", "LIGI KUU", "MASHABIKI.APP"];
  words.forEach((w, i) => { x.fillStyle = i % 2 ? "#ffd400" : "#ffffff"; x.fillText(w, i * 256 + 128, 34); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function buildBoards(F) {
  const g = new THREE.Group();
  const tex = boardTexture();
  const mat = (len) => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(len / 16, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 }); };
  const back = new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.8 });
  const H = 0.85, T = 0.12, off = 0.55;
  const board = (len, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, H, T), [back, back, back, back, mat(len), back]);
    m.position.set(x, H / 2, z); m.rotation.y = ry; m.castShadow = false; m.receiveShadow = true; g.add(m);
  };
  const { hw, hl, goalHw } = F;
  board(hl * 2 + off * 2, -(hw + off), 0, Math.PI / 2); board(hl * 2 + off * 2, hw + off, 0, -Math.PI / 2);
  const endLen = hw - goalHw - 0.2;
  for (const s of [-1, 1]) for (const side of [-1, 1]) board(endLen + off, side * (goalHw + 0.2 + (endLen + off) / 2), s * (hl + off), s < 0 ? 0 : Math.PI);
  return g;
}

export function createScene(canvas, { quality, format }) {
  const F = format;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality.shadows; renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1530);
  scene.fog = new THREE.Fog(0x101b3a, 80, 220);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  scene.environment = stadiumEnvironment(renderer); scene.environmentIntensity = 0.7;
  const post = createPost(renderer, scene, camera, quality);

  scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1d3a1a, 0.55));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.0);
  key.position.set(-14, 30, 10); key.castShadow = quality.shadows;
  key.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 24, bottom: -24, near: 1, far: 80 });
  key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x8fb6ff, 0.8); rim.position.set(14, 14, -20); scene.add(rim);

  const stadium = createStadium(renderer, quality, { lanes: false, boardX: F.hw + 1.6 });
  stadium.tunnel.visible = false;
  scene.add(stadium.group);
  // The near (+x) stand sits between the TV camera and the pitch: hide its roof, walls and steps in the
  // landscape view (the camera is "in" that stand). Crowd heads stay below the camera's sight line.
  const nearStand = [];
  { const box = new THREE.Box3(), c = new THREE.Vector3();
    stadium.group.updateMatrixWorld(true);
    stadium.group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) { box.setFromObject(o).getCenter(c); if (c.x > 9.5 && box.min.x > 9) nearStand.push(o); } }); }
  scene.add(chalkLines(F), buildBoards(F));

  const goals = [-1, 1].map((s) => { const g = buildGoal(F.goalHw * 2, F.goalH); g.group.position.z = s * F.hl; g.group.rotation.y = s < 0 ? 0 : Math.PI; scene.add(g.group); return g; });
  // Goal at z = -hl faces +z (rotation 0): its net is behind, at more negative z. Good.

  const ball = createBall(); scene.add(ball.mesh);
  const ballShadow = blobShadow(0.55); scene.add(ballShadow);

  // Ring under the player you control
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 40), new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 3; scene.add(ring);
  const ring2 = ring.clone(); ring2.material = ring.material.clone(); ring2.material.color.set(0x19e3ff); ring2.visible = false; scene.add(ring2);
  // Arrow showing where the controlled player's pass or shot would go
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 3), new THREE.MeshBasicMaterial({ color: 0xffd400, toneMapped: false, transparent: true, opacity: 0.9 }));
  arrow.rotation.x = -Math.PI / 2; scene.add(arrow);

  let bodies = [];
  function setTeams(kits, crowd) {
    for (const b of bodies) { scene.remove(b.fb.root); scene.remove(b.shadow); }
    bodies = kits.map((k) => {
      const fb = makeFootballer(k.keeper ? "keeper" : "player", k.kit);
      const shadow = blobShadow(1.1);
      scene.add(fb.root, shadow);
      return { fb, shadow, mode: "idle", t: 0 };
    });
    if (crowd) stadium.setCrowdColors(crowd[0], crowd[1], crowd[2]);
  }

  // ---------- Camera ----------
  // Landscape: TV view from the side (pitch runs left-right). Portrait: high behind your team's attack.
  const cam = { x: 0, z: 0, portrait: false, shake: 0, promo: /[?&]promo\b/.test(location.search) };
  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (post) post.setSize(w, h);
    cam.portrait = h > w;
    camera.fov = cam.portrait ? 60 : 26; camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize); resize();

  const qTmp = new THREE.Quaternion();
  let last = performance.now() / 1000, rollAngle = 0;
  /** draw(match, alpha): place everything from the engine state */
  function draw(m, dt, t) {
    stadium.update(-72, dt, t);
    const B = m.ball;
    // Ball, rolling for the distance it moves
    const prev = ball.mesh.position.clone();
    ball.mesh.position.set(B.x, B.y, B.z);
    const dx = B.x - prev.x, dz = B.z - prev.z, dist = Math.hypot(dx, dz);
    if (dist > 0.0001 && dist < 3) {
      const axis = new THREE.Vector3(dz, 0, -dx).normalize();
      qTmp.setFromAxisAngle(axis, dist / BALL_R); ball.mesh.quaternion.premultiply(qTmp);
    }
    ballShadow.position.set(B.x, 0.012, B.z); ballShadow.scale.setScalar(Math.max(0.4, 1 - B.y * 0.25));

    m.players.forEach((p, i) => {
      const b = bodies[i]; if (!b) return;
      const r = b.fb.root;
      r.position.set(p.x, 0, p.z);
      const sp = Math.hypot(p.vx, p.vz);
      const face = Math.atan2(p.fx, p.fz);
      // Smooth turn
      let dr = face - r.rotation.y; while (dr > Math.PI) dr -= Math.PI * 2; while (dr < -Math.PI) dr += Math.PI * 2;
      r.rotation.y += dr * Math.min(1, dt * 12);
      b.shadow.position.set(p.x, 0.011, p.z);
      let mode = "idle", opt = {};
      if (m.phase === "goal" && m.lastGoal && m.lastGoal.team === p.team && p.role !== "GK") mode = "celebrate";
      else if (p.act === "dive") { mode = "dive"; opt = { t: p.actT, dir: p.diveSide * (p.team === 0 ? 1 : -1) }; }
      else if (p.act === "tackle") mode = "tackle";
      else if (p.act === "stumble") mode = "stumble";
      else if (p.act === "kick") { mode = "kick"; opt = { t: 0.55 + p.actT }; }
      else if (p.role === "GK") mode = sp > 0.6 ? "strafe" : "keeper", opt = { dir: Math.sign(p.vx) || 1 };
      else if (sp > 0.5) { mode = "run"; opt = { speed: sp * 2.3, boost: sp > 6.2 }; }
      else mode = m.ball.owner >= 0 && m.players[m.ball.owner].team !== p.team ? "standDefend" : "idle";
      b.fb.pose({ mode, dt, ...opt });
    });

    // Control ring and aim arrow
    const ci = m.controlled[0];
    if (ci >= 0) {
      const p = m.players[ci];
      ring.visible = true; ring.position.set(p.x, 0.02, p.z);
      ring.material.opacity = 0.75 + Math.sin(t * 6) * 0.2;
      arrow.visible = m.ball.owner === ci;
      arrow.position.set(p.x + p.fx * 1.4, 0.03, p.z + p.fz * 1.4);
      arrow.rotation.set(-Math.PI / 2, 0, -Math.atan2(p.fx, p.fz) + Math.PI);
    } else { ring.visible = false; arrow.visible = false; }
    const c2 = m.controlled[1];
    if (c2 >= 0) { ring2.visible = true; ring2.position.set(m.players[c2].x, 0.02, m.players[c2].z); }

    // Camera follows the ball, a little ahead of play
    const tx = THREE.MathUtils.clamp(B.x, -F.hw + 3, F.hw - 3), tz = THREE.MathUtils.clamp(B.z, -F.hl + 4, F.hl - 4);
    const k = Math.min(1, dt * 3.2);
    cam.x += (tx - cam.x) * k; cam.z += (tz - cam.z) * k;
    cam.shake = Math.max(0, cam.shake - dt * 2);
    const sh = cam.shake * 0.25;
    for (const o of nearStand) o.visible = cam.portrait;
    // Anything within ~21 m of the TV camera is the near stand (beams, front rows): clip it away
    const near = cam.portrait ? 0.1 : 21;
    if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
    if (cam.promo && cam.portrait) {
      // Promo (social video) camera: low and close behind play, slowly orbiting, near-stand visible
      const a = 0.35 * Math.sin(t * 0.18);
      camera.position.set(B.x * 0.5 + Math.sin(a) * 11, 5.2, B.z + Math.cos(a) * 11);
      camera.lookAt(B.x * 0.8, 0.9, B.z - 1.5);
      if (camera.near !== 0.1) { camera.near = 0.1; camera.updateProjectionMatrix(); }
      for (const o of nearStand) o.visible = true;
    } else if (cam.portrait) {
      camera.position.set(cam.x * 0.6 + Math.sin(t * 50) * sh, 15.5, cam.z + 13.5);   // behind team 0's attack (toward -z)
      camera.lookAt(cam.x * 0.75, 0, cam.z - 2.5);
    } else {
      // Broadcast camera: high in the main stand, long lens, pans along the touchline with play
      const dist = F.hw + 20, hgt = 20 + F.hw * 0.3;
      camera.position.set(cam.x * 0.35 + dist, hgt + Math.sin(t * 50) * sh, cam.z * 0.92);
      camera.lookAt(cam.x * 0.6, 0, cam.z);
    }
    goals.forEach((g) => { g.back.position.z = -1.2; });
    if (post) post.render(dt); else renderer.render(scene, camera);
  }

  const shake = (s = 1) => { cam.shake = Math.max(cam.shake, s); };
  return { draw, setTeams, resize, renderer, stadium, shake, cam };
}
