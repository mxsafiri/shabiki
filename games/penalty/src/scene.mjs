// Spot Kick scene: Stadium Rush's floodlit stadium turned side-on, so a full stand sits behind the goal.
// Real players (Mixamo shooter and keeper), a proper goal and net, and a ball that flies, swerves and bulges the net.
import * as THREE from "three";
import { createStadium } from "../../stadium-rush/src/render/stadium.mjs";
import { makeFootballer } from "../../stadium-rush/src/render/characters.mjs";
import { blobShadow } from "../../stadium-rush/src/render/footballer.mjs";
import { createBall } from "../../stadium-rush/src/render/ball.mjs";
import { createPost } from "../../stadium-rush/src/render/post.mjs";
import { stadiumEnvironment } from "../../stadium-rush/src/render/envmap.mjs";
import { GOAL_W, GOAL_H, BALL_R } from "./shared/rules.mjs";

export const GOAL_Z = -6.4;                 // goal line (the stand's advertising boards are at z = -7.6)
export const SPOT_Z = GOAL_Z + 11;          // penalty spot, 11 m out
const NET_D = 1.05, NET_TOP = 0.95;
const CAM_BACK = 4.0, CAM_Y = 2.15;        // camera distance behind the spot and height         // net depth at the ground and at the crossbar

// Kick clip timing (seconds into "kick"): where the run-up starts and the boot meets the ball
export const KICK = { start: 0.0, contact: 0.8, end: 1.49 };

function netTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.strokeStyle = "rgba(255,255,255,0.95)"; x.lineWidth = 5;
  for (let i = 0; i <= 128; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

function buildGoal() {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.05, emissive: 0x222222 });
  const r = 0.06, W = GOAL_W, H = GOAL_H;
  const postGeo = new THREE.CylinderGeometry(r, r, H + r, 16);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(postGeo, postMat); p.position.set(s * (W / 2 + r), (H + r) / 2, 0); p.castShadow = true; g.add(p); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, W + 4 * r, 16), postMat);
  bar.rotation.z = Math.PI / 2; bar.position.y = H + r; bar.castShadow = true; g.add(bar);
  // Back stanchions
  const stMat = new THREE.MeshStandardMaterial({ color: 0xdfe5ee, roughness: 0.4 });
  for (const s of [-1, 1]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, Math.hypot(NET_D - NET_TOP, H), 8), stMat);
    st.position.set(s * (W / 2 + r), H / 2, -(NET_D + NET_TOP) / 2); st.rotation.x = Math.atan2(NET_D - NET_TOP, H); g.add(st);
  }

  // Net: roof, back and sides as textured planes (the back panel bulges when the ball hits it)
  const tex = netTexture();
  const netMat = (rx, ry) => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, depthWrite: false, color: 0xe8edf5 }); };
  const net = new THREE.Group(); g.add(net);
  const backGeo = new THREE.PlaneGeometry(W, Math.hypot(H, NET_D - NET_TOP), 24, 10);
  const back = new THREE.Mesh(backGeo, netMat(W / 0.14, H / 0.14));
  back.position.set(0, H / 2, -(NET_D + NET_TOP) / 2); back.rotation.x = -Math.atan2(NET_D - NET_TOP, H); net.add(back);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, NET_TOP), netMat(W / 0.14, NET_TOP / 0.14));
  roof.rotation.x = -Math.PI / 2; roof.position.set(0, H, -NET_TOP / 2); net.add(roof);
  for (const s of [-1, 1]) {
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-NET_D, 0), new THREE.Vector2(-NET_TOP, H), new THREE.Vector2(0, H)]);
    const geo = new THREE.ShapeGeometry(shape);
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, geo.attributes.position.getX(i) / 0.14, geo.attributes.position.getY(i) / 0.14);
    const side = new THREE.Mesh(geo, netMat(1, 1)); side.rotation.y = -Math.PI / 2; side.position.x = s * W / 2; net.add(side);
  }
  const base = backGeo.attributes.position.array.slice();
  let bulge = null;
  function hitNet(x, y) { bulge = { x, y, t: 0 }; }
  function update(dt) {
    if (!bulge) return;
    bulge.t += dt;
    const k = Math.max(0, 1 - bulge.t / 0.9) * Math.sin(Math.min(1, bulge.t / 0.12) * Math.PI * 0.5);
    const pos = backGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = base[i * 3], ly = base[i * 3 + 1] + H / 2;
      const d2 = (lx - bulge.x) ** 2 + (ly - bulge.y) ** 2;
      pos.setZ(i, base[i * 3 + 2] - 0.55 * k * Math.exp(-d2 / 0.6));
    }
    pos.needsUpdate = true;
    if (bulge.t > 0.9) bulge = null;
  }
  return { group: g, hitNet, update };
}

function buildChalk() {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: 0xf4f7f2, transparent: true, opacity: 0.9 });
  const seg = (w, d, x, z) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); s.rotation.x = -Math.PI / 2; s.position.set(x, 0.014, z); g.add(s); };
  seg(60, 0.12, 0, GOAL_Z);                                   // goal line
  const bw = GOAL_W + 11, bd = 5.5;                           // six-yard box
  seg(bw, 0.12, 0, GOAL_Z + bd); seg(0.12, bd, -bw / 2, GOAL_Z + bd / 2); seg(0.12, bd, bw / 2, GOAL_Z + bd / 2);
  const BW = 40.3;                                            // penalty area sides, up to the near boards
  for (const s of [-1, 1]) seg(0.12, 14, s * BW / 2, GOAL_Z + 7);
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), m); spot.rotation.x = -Math.PI / 2; spot.position.set(0, 0.015, SPOT_Z); g.add(spot);
  return g;
}

export function createScene(canvas, { quality, maxDt = 0.05 }) {   // maxDt: longest frame step (raised only for slow test machines)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality.shadows; renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1530);
  scene.fog = new THREE.Fog(0x101b3a, 70, 190);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
  scene.environment = stadiumEnvironment(renderer); scene.environmentIntensity = 0.7;
  const post = createPost(renderer, scene, camera, quality);

  scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1d3a1a, 0.5));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.1);
  key.position.set(-9, 22, 14); key.target.position.set(0, 0, 0);
  key.castShadow = quality.shadows;
  key.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 14, bottom: -14, near: 1, far: 60 });
  key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x8fb6ff, 0.9); rim.position.set(10, 12, -20); scene.add(rim);

  // Stadium turned 90°: the endless stands now run left-right, one of them right behind the goal
  const stadium = createStadium(renderer, quality, { lanes: false });
  stadium.group.rotation.y = Math.PI / 2;
  stadium.tunnel.visible = false;
  scene.add(stadium.group);

  const goal = buildGoal(); goal.group.position.z = GOAL_Z; scene.add(goal.group);
  scene.add(buildChalk());

  const ball = createBall(); scene.add(ball.mesh);
  const ballShadow = blobShadow(0.5); scene.add(ballShadow);

  // Aim marker shown while dragging a shot
  const aim = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 32), new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false }));
  aim.renderOrder = 5; aim.visible = false; scene.add(aim);

  let shooter = null, keeper = null;
  const shShadow = blobShadow(1.1), kpShadow = blobShadow(1.1); scene.add(shShadow, kpShadow);

  function setTeams({ shooterKit, keeperKit, crowd }) {
    if (shooter) scene.remove(shooter.root);
    if (keeper) scene.remove(keeper.root);
    shooter = makeFootballer("player", shooterKit); shooter.root.rotation.y = Math.PI;   // faces the goal (-Z)
    keeper = makeFootballer("keeper", keeperKit);                                       // faces out (+Z)
    scene.add(shooter.root, keeper.root);
    if (crowd) stadium.setCrowdColors(crowd[0], crowd[1], crowd[2]);
    resetKick();
  }

  // ---------- Kick state ----------
  // mode: idle | runup | flight | done
  const st = { mode: "idle", t: 0, shot: null, outcome: null, keeperSide: 0, diveT: -1, celebrate: 0, keeperDone: 0, camT: 0 };
  function resetKick() {
    st.mode = "idle"; st.t = 0; st.shot = null; st.outcome = null; st.keeperSide = 0; st.diveT = -1; st.celebrate = 0;
    ball.reset(); ball.mesh.position.set(0, BALL_R, SPOT_Z); ball.mesh.visible = true;
    if (shooter) { shooter.root.position.set(-0.55, 0, SPOT_Z + 0.95); shooter.root.rotation.y = Math.PI - 0.32; }
    if (keeper) { keeper.root.position.set(0, 0, GOAL_Z + 0.35); keeper.root.rotation.y = 0; }
  }

  /** shoot({ tx, ty, power, curve }, outcome, keeperSide): play the run-up, strike, flight and result */
  // outcome may be a function of the keeper's side, for when the human keeper decides late
  function shoot(shot, outcome, keeperSide, { onContact, onArrive, react = 0.04 } = {}) {
    st.mode = "runup"; st.t = 0; st.shot = shot; st.outcome = outcome; st.keeperSide = keeperSide;
    st.onContact = onContact; st.onArrive = onArrive; st.diveT = -1; st.react = react;
  }
  /** The human keeper picks a side late: allowed until the ball is close */
  function setKeeperSide(side) { if (st.mode === "runup" || (st.mode === "flight" && st.diveT < 0)) st.keeperSide = side; }

  // Ball flight: a slightly rising, swerving arc from the spot to the goal line, then on into the net,
  // into the keeper's gloves, off the post, or away into the stand
  const flight = { dur: 0.6, t: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), after: null, spin: 0 };
  function startFlight() {
    const s = st.shot;
    flight.t = 0; flight.dur = 0.78 - 0.36 * s.power;
    flight.from.set(0, BALL_R, SPOT_Z);
    flight.to.set(s.tx, Math.max(BALL_R, s.ty), GOAL_Z);
    flight.curve = s.curve || 0; flight.after = null; flight.spin = 18 + s.power * 20;
  }

  const tmp = new THREE.Vector3();
  function ballAt(k, out) {                             // position along the strike, k 0..1
    const f = flight;
    out.lerpVectors(f.from, f.to, k);
    out.y += Math.sin(k * Math.PI) * (0.25 + 0.35 * (1 - st.shot.power)) * (f.to.y < 1 ? 0.6 : 1);
    out.x += Math.sin(k * Math.PI) * f.curve;
    return out;
  }

  function update(dt, t) {
    stadium.update(-72, dt, t);
    goal.update(dt);
    if (!shooter) return;

    st.t += dt;
    if (st.mode === "pose") { shooter.pose({ mode: "kick", t: st.poseT, dt: 0.05 }); return; }   // debug: hold a frame
    // Shooter
    if (st.mode === "idle") shooter.pose({ mode: "idle", dt });
    else if (st.mode === "runup" || st.mode === "flight" || st.mode === "done") {
      const clipT = Math.min(KICK.end, KICK.start + (st.mode === "runup" ? st.t : KICK.contact - KICK.start + st.t));
      if (st.mode === "done" && st.celebrate > 0.6) shooter.pose({ mode: st.outcome === "goal" ? "celebrate" : "idle", dt });
      else shooter.pose({ mode: "kick", t: clipT, dt });
    }
    // Run-up: the clip carries the body forward; contact when the boot reaches the ball
    if (st.mode === "runup" && st.t >= KICK.contact - KICK.start) {
      st.mode = "flight"; st.t = 0; startFlight(); st.onContact && st.onContact();
    }

    // Keeper: sets on the line, then dives as the ball is struck (a beat later when it's the human's late call)
    const kp = keeper.root.position;
    if (st.mode === "flight" && st.diveT < 0 && st.t > st.react) st.diveT = 0;
    if (st.diveT >= 0) {
      st.diveT += dt;
      const side = st.keeperSide;
      if (side === 0) { keeper.pose({ mode: "keeper", dt }); kp.y = Math.max(0, Math.sin(Math.min(1, st.diveT / 0.45) * Math.PI) * 0.35); }
      else {
        keeper.pose({ mode: "dive", t: Math.min(0.89, st.diveT), dir: side, dt });
        kp.x += (side * 1.55 - kp.x) * Math.min(1, dt * 5);
      }
    } else keeper.pose({ mode: "keeper", dt });

    // Ball
    if (st.mode === "flight") {
      flight.t += dt;
      if (!flight.after) {
        const k = Math.min(1, flight.t / flight.dur);
        ballAt(k, ball.mesh.position);
        ball.mesh.rotateX(-dt * flight.spin);
        if (k >= 1) arrive();
      } else afterFlight(dt);
    }
    if (st.mode === "done") { st.celebrate += dt; if (flight.after) afterFlight(dt); }

    for (const [who, sh] of [[shooter, shShadow], [keeper, kpShadow]]) sh.position.set(who.root.position.x, 0.02, who.root.position.z);
    ballShadow.position.set(ball.mesh.position.x, 0.015, ball.mesh.position.z);
    ballShadow.scale.setScalar(Math.max(0.3, 1 - ball.mesh.position.y * 0.25));
  }

  function arrive() {
    if (typeof st.outcome === "function") st.outcome = st.outcome(st.keeperSide);
    const p = ball.mesh.position, o = st.outcome;
    const v = tmp.subVectors(flight.to, flight.from).normalize().multiplyScalar(14 + st.shot.power * 10);
    if (o === "goal") { flight.after = { kind: "net", v: v.clone(), t: 0 }; goal.hitNet(p.x, p.y); stadium.cheer(3); }
    else if (o === "save") flight.after = { kind: "parry", v: new THREE.Vector3((Math.sign(p.x) || 1) * 4, 3.5, 6), t: 0 };
    else if (o === "post") flight.after = { kind: "bounce", v: new THREE.Vector3(-Math.sign(p.x) * 2, 2.5, 9), t: 0 };
    else flight.after = { kind: "away", v: v.clone(), t: 0 };
    st.mode = "done"; st.celebrate = 0;
    st.onArrive && st.onArrive(o);
  }
  function afterFlight(dt) {
    const a = flight.after, p = ball.mesh.position; a.t += dt;
    if (a.kind === "net") {                    // slows hard in the net and drops
      a.v.multiplyScalar(Math.max(0, 1 - dt * 7)); a.v.y -= 9.8 * dt;
      p.addScaledVector(a.v, dt);
      if (p.z < GOAL_Z - NET_D + 0.15) p.z = GOAL_Z - NET_D + 0.15;
    } else { a.v.y -= 9.8 * dt; p.addScaledVector(a.v, dt); }
    if (p.y < BALL_R) { p.y = BALL_R; a.v.y = -a.v.y * 0.45; a.v.x *= 0.8; a.v.z *= 0.8; }
    ball.mesh.rotateX(-dt * 8);
  }

  // ---------- Camera ----------
  // Behind the spot, a little above, framing the whole goal on any screen shape
  const look = new THREE.Vector3(0, 0.85, GOAL_Z);
  function frame(w, h) {
    const aspect = w / h, dist = SPOT_Z + CAM_BACK - GOAL_Z;
    const needH = 2 * Math.atan(5.4 / dist);                    // goal plus a post's width of room either side
    const vfov = 2 * Math.atan(Math.tan(needH / 2) / aspect);
    camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vfov), 54, 82);   // 54°+ keeps the ball in view on wide screens
    camera.aspect = aspect; camera.updateProjectionMatrix();
  }
  let camShake = 0;
  function cameraUpdate(dt) {
    const push = st.mode === "flight" ? Math.min(1, st.t / 0.5) * 0.6 : st.mode === "done" ? 0.6 : 0;
    camera.position.set(0.45, CAM_Y - push * 0.15, SPOT_Z + CAM_BACK - push);   // a touch right, so the shooter doesn't hide the keeper
    camera.lookAt(look);
    if (camShake > 0) { camShake -= dt; camera.position.x += (Math.random() - 0.5) * camShake * 0.2; camera.position.y += (Math.random() - 0.5) * camShake * 0.2; }
  }
  const shake = (s = 0.4) => { camShake = s; };

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false); if (post) post.setSize(w, h); frame(w, h);
  }
  addEventListener("resize", resize); resize();

  // Screen point → point on the goal plane (for aiming shots and choosing a dive)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -GOAL_Z), hit = new THREE.Vector3();
  function toGoal(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, y: hit.y } : null;
  }
  function showAim(p) {
    if (!p) { aim.visible = false; return; }
    aim.visible = true; aim.position.set(p.x, Math.max(0.15, p.y), GOAL_Z + 0.05);
  }

  let last = performance.now(), raf = 0, paused = false;
  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now(), dt = paused ? 0 : Math.min(maxDt, (now - last) / 1000); last = now;
    update(dt, now / 1000); cameraUpdate(dt);
    if (post) post.render(dt, { speed: 0, hit: 0 }); else renderer.render(scene, camera);
  }
  loop();

  function poseKick(t) { st.mode = "pose"; st.poseT = t; }
  return { setPaused: (v) => { paused = v; }, poseKick, setTeams, resetKick, shoot, setKeeperSide, toGoal, showAim, shake, state: st, cheer: (s) => stadium.cheer(s) };
}
