// Procedural footballer: an original, stylised athlete with a joint hierarchy driven by code.
// Poses: run, jump, slide, skill (rainbow flick spin), stumble, celebrate, ready (defender), dive (keeper).
import * as THREE from "three";
import { numberTexture } from "./textures.js";

const GEO = {};
function geo() {
  if (GEO.ready) return GEO;
  // Limb segments hang down from their joint: pivot at the top
  const seg = (r1, len, r2 = r1) => {
    const g = new THREE.CylinderGeometry(r1, r2, len, 10, 1);
    g.translate(0, -len / 2, 0);
    const cap = new THREE.SphereGeometry(Math.max(r1, r2), 10, 8);
    return [g, cap];
  };
  [GEO.thigh, GEO.knee] = seg(0.085, 0.44, 0.065);
  [GEO.shin, GEO.ankle] = seg(0.062, 0.42, 0.045);
  [GEO.upper, GEO.elbow] = seg(0.055, 0.29, 0.045);
  [GEO.fore, GEO.wrist] = seg(0.044, 0.26, 0.036);
  GEO.sleeve = new THREE.CylinderGeometry(0.072, 0.064, 0.16, 10, 1); GEO.sleeve.translate(0, -0.06, 0);
  GEO.shortLeg = new THREE.CylinderGeometry(0.11, 0.1, 0.22, 10, 1); GEO.shortLeg.translate(0, -0.1, 0);
  GEO.sock = new THREE.CylinderGeometry(0.066, 0.05, 0.3, 10, 1); GEO.sock.translate(0, -0.25, 0);
  GEO.hand = new THREE.SphereGeometry(0.045, 8, 6);
  // Torso: lathe profile, V-shaped chest
  const prof = [[0.001, 0], [0.15, 0.0], [0.16, 0.08], [0.15, 0.2], [0.18, 0.34], [0.2, 0.45], [0.17, 0.52], [0.07, 0.56], [0.001, 0.57]].map(([r, y]) => new THREE.Vector2(r, y));
  GEO.torso = new THREE.LatheGeometry(prof, 16); GEO.torso.scale(1, 1, 0.68);
  GEO.hips = new THREE.SphereGeometry(0.16, 14, 10); GEO.hips.scale(1.05, 0.7, 0.72);
  GEO.neck = new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8); GEO.neck.translate(0, 0.05, 0);
  GEO.head = new THREE.SphereGeometry(0.115, 18, 14); GEO.head.scale(0.92, 1.08, 1); GEO.head.translate(0, 0.16, 0.01);
  GEO.hair = new THREE.SphereGeometry(0.122, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52); GEO.hair.scale(0.94, 1.02, 1.02); GEO.hair.translate(0, 0.17, -0.005);
  GEO.ear = new THREE.SphereGeometry(0.025, 6, 6); GEO.ear.scale(0.5, 1, 0.8);
  GEO.collar = new THREE.TorusGeometry(0.075, 0.018, 6, 14); GEO.collar.rotateX(Math.PI / 2);
  // Boot: rounded wedge
  const boot = new THREE.CapsuleGeometry(0.05, 0.16, 4, 8); boot.rotateX(Math.PI / 2); boot.scale(1, 0.75, 1); boot.translate(0, -0.03, 0.06);
  GEO.boot = boot;
  GEO.sole = new THREE.BoxGeometry(0.1, 0.02, 0.27); GEO.sole.translate(0, -0.07, 0.06);
  GEO.glove = new THREE.SphereGeometry(0.07, 8, 6); GEO.glove.scale(1, 1.2, 0.7);
  GEO.ready = true;
  return GEO;
}
const SKIN = ["#5a3825", "#6b4430", "#7d5236", "#3f281b", "#8a5c3c"];
const HAIR = ["#141010", "#1d1512", "#0d0b0a"];

export function buildFootballer({ kit, number = 10, skinIndex = 0, keeper = false, quality = "high" }) {
  const G = geo();
  const mat = (color, rough = 0.7) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
  const M = {
    shirt: mat(kit.shirt, 0.62), trim: mat(kit.trim, 0.55), shorts: mat(kit.shorts, 0.6), socks: mat(kit.socks, 0.7),
    skin: mat(SKIN[skinIndex % SKIN.length], 0.55), hair: mat(HAIR[skinIndex % HAIR.length], 0.9),
    boot: mat(kit.boot || "#111317", 0.35), sole: mat(kit.trim, 0.5), glove: mat("#e8ff3a", 0.6),
  };
  const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast && quality === "high"; return o; };
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);          // lean / slide / spin
  const pelvis = new THREE.Group(); pelvis.position.y = 0.94; body.add(pelvis);
  pelvis.add(mesh(G.hips, M.shorts));
  const spine = new THREE.Group(); spine.position.y = 0.06; pelvis.add(spine);
  const torso = mesh(G.torso, M.shirt); spine.add(torso);
  const collar = mesh(G.collar, M.trim, false); collar.position.y = 0.53; spine.add(collar);
  // Number on the back and a small trim stripe on the front
  const num = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ map: numberTexture(number, kit.trim, kit.shirt), transparent: true, roughness: 0.6 }));
  num.position.set(0, 0.34, -0.13); num.rotation.y = Math.PI; spine.add(num);
  const neck = new THREE.Group(); neck.position.y = 0.54; spine.add(neck);
  neck.add(mesh(G.neck, M.skin));
  const head = new THREE.Group(); head.position.y = 0.06; neck.add(head);
  head.add(mesh(G.head, M.skin)); head.add(mesh(G.hair, M.hair));
  for (const s of [-1, 1]) { const e = mesh(G.ear, M.skin, false); e.position.set(0.105 * s, 0.16, 0.0); head.add(e); }

  const limbs = {};
  for (const side of [-1, 1]) {
    const k = side < 0 ? "L" : "R";
    // Arm
    const shoulder = new THREE.Group(); shoulder.position.set(0.2 * side, 0.47, 0); spine.add(shoulder);
    shoulder.add(mesh(G.sleeve, M.shirt));
    const up = mesh(G.upper, M.skin); shoulder.add(up);
    const elbow = new THREE.Group(); elbow.position.y = -0.29; shoulder.add(elbow);
    elbow.add(mesh(G.elbow, M.skin, false));
    elbow.add(mesh(G.fore, M.skin));
    const hand = mesh(keeper ? G.glove : G.hand, keeper ? M.glove : M.skin); hand.position.y = -0.28; elbow.add(hand);
    // Leg
    const hip = new THREE.Group(); hip.position.set(0.09 * side, -0.02, 0); pelvis.add(hip);
    hip.add(mesh(G.shortLeg, M.shorts));
    hip.add(mesh(G.thigh, M.skin));
    const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
    knee.add(mesh(G.knee, M.socks, false));
    knee.add(mesh(G.sock, M.socks));
    knee.add(mesh(G.shin, M.socks));
    const ankle = new THREE.Group(); ankle.position.y = -0.42; knee.add(ankle);
    ankle.add(mesh(G.boot, M.boot)); ankle.add(mesh(G.sole, M.sole, false));
    limbs["shoulder" + k] = shoulder; limbs["elbow" + k] = elbow; limbs["hip" + k] = hip; limbs["knee" + k] = knee; limbs["ankle" + k] = ankle;
  }
  const rig = { root, body, pelvis, spine, neck, head, ...limbs, materials: M, phase: 0 };
  rig.setKit = (k) => { M.shirt.color.set(k.shirt); M.trim.color.set(k.trim); M.shorts.color.set(k.shorts); M.socks.color.set(k.socks); };
  return rig;
}

const lerp = (a, b, t) => a + (b - a) * t;
const S = Math.sin, C = Math.cos;
function reset(r) {
  r.body.position.set(0, 0, 0); r.body.rotation.set(0, 0, 0);
  r.pelvis.position.y = 0.94; r.pelvis.rotation.set(0, 0, 0);
  r.spine.rotation.set(0, 0, 0); r.neck.rotation.set(0, 0, 0); r.head.rotation.set(0, 0, 0);
  for (const k of ["L", "R"]) for (const j of ["shoulder", "elbow", "hip", "knee", "ankle"]) r[j + k].rotation.set(0, 0, 0);
}

// Run cycle. phase in radians; intensity 0..1 (sprint amount)
export function poseRun(r, phase, intensity = 1, lean = 0.22) {
  reset(r);
  const s = S(phase), c = C(phase);
  const amp = 0.55 + 0.45 * intensity;
  r.hipL.rotation.x = -s * 0.95 * amp; r.hipR.rotation.x = s * 0.95 * amp;
  // knee bends most when the leg swings forward-up
  r.kneeL.rotation.x = 0.25 + Math.max(0, -C(phase + 0.6)) * 1.5 * amp + Math.max(0, s) * 0.5;
  r.kneeR.rotation.x = 0.25 + Math.max(0, C(phase + 0.6)) * 1.5 * amp + Math.max(0, -s) * 0.5;
  r.ankleL.rotation.x = -0.25 + s * 0.3; r.ankleR.rotation.x = -0.25 - s * 0.3;
  r.shoulderL.rotation.x = s * 0.9 * amp; r.shoulderR.rotation.x = -s * 0.9 * amp;
  r.shoulderL.rotation.z = -0.12; r.shoulderR.rotation.z = 0.12;
  r.elbowL.rotation.x = -1.25; r.elbowR.rotation.x = -1.25;
  r.pelvis.position.y = 0.92 + Math.abs(c) * 0.07 * amp;
  r.pelvis.rotation.y = s * 0.14;
  r.spine.rotation.y = -s * 0.22; r.spine.rotation.x = lean;
  r.head.rotation.x = -lean * 0.7;
}
export function poseJump(r, t /* 0..1 through the jump */) {
  reset(r);
  const tuck = S(Math.PI * Math.min(1, t * 1.1));
  r.hipL.rotation.x = -1.1 * tuck; r.kneeL.rotation.x = 1.9 * tuck;
  r.hipR.rotation.x = 0.35 - 0.6 * tuck; r.kneeR.rotation.x = 0.6 + 0.9 * tuck;
  r.shoulderL.rotation.x = -1.2 * tuck; r.shoulderR.rotation.x = -0.6 * tuck;
  r.shoulderL.rotation.z = -0.6; r.shoulderR.rotation.z = 0.7;
  r.elbowL.rotation.x = -0.6; r.elbowR.rotation.x = -0.8;
  r.spine.rotation.x = 0.25 + 0.15 * tuck;
}
export function poseSlide(r, t) {
  reset(r);
  const k = Math.min(1, t * 5);
  r.body.rotation.x = -1.05 * k;                         // lean back onto the turf
  r.body.position.y = -0.55 * k; r.body.position.z = -0.1 * k;
  r.hipL.rotation.x = -1.35 * k; r.kneeL.rotation.x = 0.15;
  r.hipR.rotation.x = -0.5 * k; r.kneeR.rotation.x = 1.6 * k;
  r.shoulderL.rotation.z = -1.1 * k; r.shoulderR.rotation.z = 1.2 * k;
  r.shoulderL.rotation.x = -0.5; r.elbowL.rotation.x = -0.4; r.elbowR.rotation.x = -0.4;
  r.spine.rotation.x = 0.45 * k; r.head.rotation.x = 0.5 * k;
}
export function poseSkill(r, t, phase) {
  poseRun(r, phase, 0.6, 0.1);
  r.body.rotation.y = -t * Math.PI * 2;                   // full spin (Cruyff-style turn)
  r.shoulderL.rotation.z = -0.9; r.shoulderR.rotation.z = 0.9;
  r.hipR.rotation.x = -0.9 * S(t * Math.PI); r.kneeR.rotation.x = 1.4 * S(t * Math.PI);
}
export function poseStumble(r, t, phase) {
  poseRun(r, phase * 0.5, 0.3, 0.5 + 0.4 * S(t * Math.PI));
  r.body.rotation.z = 0.35 * S(t * Math.PI * 3) * (1 - t);
  r.shoulderL.rotation.z = -1.3; r.shoulderR.rotation.z = 1.3; r.shoulderL.rotation.x = -0.6;
  r.head.rotation.x = 0.4;
}
export function poseCelebrate(r, time) {
  reset(r);
  const b = Math.abs(S(time * 7));
  r.shoulderL.rotation.z = -2.6 - 0.2 * b; r.shoulderR.rotation.z = 2.6 + 0.2 * b;
  r.elbowL.rotation.x = -0.3; r.elbowR.rotation.x = -0.3;
  r.pelvis.position.y = 0.94 + b * 0.18;
  r.hipL.rotation.x = -0.4 * b; r.kneeL.rotation.x = 0.8 * b;
  r.spine.rotation.x = -0.25; r.head.rotation.x = -0.5;
}
export function poseReady(r, time, side = 0) {
  reset(r);
  const b = S(time * 6) * 0.03;
  r.pelvis.position.y = 0.82 + b;
  r.hipL.rotation.x = -0.5; r.hipR.rotation.x = -0.5; r.hipL.rotation.z = 0.25; r.hipR.rotation.z = -0.25;
  r.kneeL.rotation.x = 0.95; r.kneeR.rotation.x = 0.95;
  r.ankleL.rotation.x = -0.45; r.ankleR.rotation.x = -0.45;
  r.spine.rotation.x = 0.4; r.head.rotation.x = -0.35;
  r.shoulderL.rotation.z = -0.7; r.shoulderR.rotation.z = 0.7; r.elbowL.rotation.x = -0.8; r.elbowR.rotation.x = -0.8;
  if (side) { r.body.rotation.z = -0.12 * side; r.hipL.rotation.z += 0.25 * side; r.hipR.rotation.z += 0.25 * side; }
}
export function poseTackle(r, time) {
  reset(r);
  r.body.rotation.z = Math.PI / 2 * 0.9; r.body.position.y = -0.62;
  r.hipL.rotation.x = -0.2; r.hipL.rotation.z = 0.5; r.hipR.rotation.x = -0.9; r.kneeR.rotation.x = 1.2;
  r.shoulderL.rotation.z = -2.2; r.shoulderR.rotation.z = 0.6;
  r.spine.rotation.z = -0.3 + S(time * 20) * 0.03;
}
export function poseKeeper(r, time, dive /* -1..1 */, p /* 0..1 */) {
  if (p <= 0) {
    poseReady(r, time);
    r.shoulderL.rotation.z = -1.0; r.shoulderR.rotation.z = 1.0; r.elbowL.rotation.x = -1.2; r.elbowR.rotation.x = -1.2;
    return;
  }
  reset(r);
  const d = dive === 0 ? 0 : Math.sign(dive);
  if (d === 0) {                                          // big star jump in the middle
    r.pelvis.position.y = 0.94 + 0.5 * S(p * Math.PI);
    r.shoulderL.rotation.z = -2.4; r.shoulderR.rotation.z = 2.4; r.hipL.rotation.z = 0.5; r.hipR.rotation.z = -0.5;
    return;
  }
  r.body.rotation.z = -d * 1.25 * Math.min(1, p * 1.4);
  r.body.position.y = 0.35 * S(p * Math.PI);
  r.shoulderL.rotation.z = -2.8; r.shoulderR.rotation.z = 2.8;
  r.hipL.rotation.z = 0.25; r.hipR.rotation.z = -0.25; r.kneeL.rotation.x = 0.6;
}
export { lerp };
