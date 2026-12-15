// Original procedural footballer: a jointed rig built from rounded primitives, with procedural
// run, jump, slide, stumble, skill-move, celebration, goalkeeper and tackle animations.
import * as THREE from "three";

const G = {};           // shared geometries (created once)
function geos() {
  if (G.torso) return G;
  G.torso = new THREE.CapsuleGeometry(0.2, 0.3, 6, 14);
  G.shorts = new THREE.CylinderGeometry(0.2, 0.22, 0.24, 14);
  G.thighShort = new THREE.CylinderGeometry(0.1, 0.09, 0.2, 10);
  G.thigh = new THREE.CapsuleGeometry(0.078, 0.3, 4, 10);
  G.shin = new THREE.CapsuleGeometry(0.066, 0.32, 4, 10);
  G.boot = new THREE.CapsuleGeometry(0.06, 0.16, 4, 10);
  G.sole = new THREE.BoxGeometry(0.11, 0.025, 0.26);
  G.sleeve = new THREE.CylinderGeometry(0.075, 0.068, 0.18, 10);
  G.arm = new THREE.CapsuleGeometry(0.052, 0.22, 4, 8);
  G.hand = new THREE.SphereGeometry(0.055, 10, 8);
  G.neck = new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10);
  G.head = new THREE.SphereGeometry(0.125, 18, 14);
  G.hair = new THREE.SphereGeometry(0.133, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  G.ear = new THREE.SphereGeometry(0.03, 8, 6);
  G.numberPlane = new THREE.PlaneGeometry(0.22, 0.22);
  G.gloves = new THREE.SphereGeometry(0.075, 10, 8);
  return G;
}

const matCache = new Map();
function mat(color, { rough = 0.62, metal = 0, transparent = false, opacity = 1, emissive = null } = {}) {
  const key = [color, rough, metal, transparent, opacity, emissive].join("|");
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, transparent, opacity, depthWrite: !transparent, emissive: emissive || 0x000000, emissiveIntensity: emissive ? 0.35 : 0 }));
  }
  return matCache.get(key);
}

const numberTex = new Map();
function numberTexture(num, fg, bg) {
  const key = `${num}|${fg}|${bg}`;
  if (numberTex.has(key)) return numberTex.get(key);
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = bg; x.fillRect(0, 0, 128, 128);
  x.fillStyle = fg; x.font = "900 92px Unbounded, Archivo, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(String(num), 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  numberTex.set(key, t); return t;
}

const SKINS = ["#5a3a26", "#6b4430", "#7a4d33", "#4a2f20", "#8a5a3c", "#3e2719"];
const HAIRS = ["#14100d", "#1c1410", "#0e0b09"];

/**
 * kit: { shirt, shorts, socks, trim, number, skin?, ghost?, keeper? }
 */
export function createFootballer(kit) {
  const g = geos();
  const opacity = kit.ghost ? 0.45 : 1, transparent = !!kit.ghost;
  const shirtM = mat(kit.shirt, { rough: 0.55, transparent, opacity });
  const trimM = mat(kit.trim || "#ffffff", { rough: 0.5, transparent, opacity });
  const shortsM = mat(kit.shorts, { rough: 0.6, transparent, opacity });
  const sockM = mat(kit.socks || kit.shirt, { rough: 0.7, transparent, opacity });
  const skinM = mat(kit.skin || SKINS[(kit.number || 7) % SKINS.length], { rough: 0.5, transparent, opacity });
  const hairM = mat(HAIRS[(kit.number || 3) % HAIRS.length], { rough: 0.9, transparent, opacity });
  const bootM = mat(kit.boots || "#101318", { rough: 0.35, metal: 0.2, transparent, opacity });
  const soleM = mat(kit.trim || "#ffd400", { rough: 0.4, transparent, opacity });

  const mesh = (geo, m, parent, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = !kit.ghost; parent.add(o); return o; };
  const joint = (parent, x = 0, y = 0, z = 0) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };

  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);            // whole-body offsets (slide, dive)
  const pelvis = joint(body, 0, 0.98, 0);
  mesh(g.shorts, shortsM, pelvis, 0, -0.02, 0).scale.set(1, 1, 0.78);
  const spine = joint(pelvis, 0, 0.08, 0);
  const torso = mesh(g.torso, shirtM, spine, 0, 0.26, 0); torso.scale.set(1.12, 1, 0.72);
  // collar and side trim
  const collar = mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 16), trimM, spine, 0, 0.54, 0.01); collar.rotation.x = Math.PI / 2;
  const num = new THREE.Mesh(g.numberPlane, new THREE.MeshBasicMaterial({ map: numberTexture(kit.number || 10, kit.trim || "#ffffff", kit.shirt), transparent, opacity }));
  num.position.set(0, 0.3, -0.148); num.rotation.y = Math.PI; spine.add(num);
  const numF = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), num.material); numF.position.set(0.09, 0.38, 0.146); spine.add(numF);
  const neck = joint(spine, 0, 0.55, 0);
  mesh(g.neck, skinM, neck, 0, 0.03, 0);
  const head = joint(neck, 0, 0.17, 0.01);
  mesh(g.head, skinM, head, 0, 0, 0).scale.set(0.92, 1.05, 0.98);
  mesh(g.hair, hairM, head, 0, 0.012, -0.008).scale.set(0.95, 1, 1);
  mesh(g.ear, skinM, head, -0.115, 0, 0); mesh(g.ear, skinM, head, 0.115, 0, 0);

  const arms = [-1, 1].map((side) => {
    const sh = joint(spine, 0.25 * side, 0.46, 0);
    mesh(g.sleeve, shirtM, sh, 0.01 * side, -0.07, 0);
    const up = mesh(g.arm, kit.keeper ? shirtM : skinM, sh, 0, -0.17, 0);
    const el = joint(sh, 0, -0.31, 0);
    mesh(g.arm, kit.keeper ? shirtM : skinM, el, 0, -0.13, 0);
    mesh(kit.keeper ? g.gloves : g.hand, kit.keeper ? trimM : skinM, el, 0, -0.29, 0);
    void up;
    return { sh, el };
  });
  const legs = [-1, 1].map((side) => {
    const hip = joint(pelvis, 0.105 * side, -0.06, 0);
    mesh(g.thighShort, shortsM, hip, 0, -0.08, 0);
    mesh(g.thigh, skinM, hip, 0, -0.22, 0);
    const knee = joint(hip, 0, -0.43, 0);
    mesh(g.shin, sockM, knee, 0, -0.2, 0);
    const ankle = joint(knee, 0, -0.42, 0);
    const boot = mesh(g.boot, bootM, ankle, 0, -0.02, 0.06); boot.rotation.x = Math.PI / 2;
    mesh(g.sole, soleM, ankle, 0, -0.075, 0.06);
    return { hip, knee, ankle };
  });

  // ---------- Animation ----------
  const J = { pelvis, spine, neck, head, body, armL: arms[0], armR: arms[1], legL: legs[0], legR: legs[1] };
  const cur = new Map();   // smoothed joint rotations
  const set = (obj, ax, val, k) => {
    const key = obj.uuid + ax;
    const prev = cur.has(key) ? cur.get(key) : val;
    const v = prev + (val - prev) * k;
    cur.set(key, v); obj.rotation[ax] = v;
  };
  const sin = Math.sin, cos = Math.cos;

  /**
   * pose({ mode, phase, t, lean, dt })
   * mode: run | jump | slide | stumble | skill | celebrate | idle | keeper | dive | tackle | standDefend
   */
  function pose({ mode = "run", phase = 0, t = 0, lean = 0, dt = 1 / 60, air = 0, dir = 0 }) {
    const k = 1 - Math.pow(0.0005, dt);          // smoothing toward target pose
    let pelY = 0.98, bodyRX = 0, bodyY = 0, bodyRZ = 0;
    const L = { hipX: 0, kneeX: 0, ankX: 0 }, R = { hipX: 0, kneeX: 0, ankX: 0 };
    const AL = { shX: 0, shZ: -0.12, elX: 0 }, AR = { shX: 0, shZ: 0.12, elX: 0 };
    let spX = 0.08, spY = 0, spZ = 0, headX = 0;

    if (mode === "run" || mode === "idle") {
      const amp = mode === "idle" ? 0.12 : 1;
      const s = sin(phase), c = cos(phase);
      L.hipX = -0.95 * s * amp; R.hipX = 0.95 * s * amp;
      L.kneeX = (0.25 + 1.15 * Math.max(0, -c)) * amp + (mode === "idle" ? 0.05 : 0);
      R.kneeX = (0.25 + 1.15 * Math.max(0, c)) * amp + (mode === "idle" ? 0.05 : 0);
      L.ankX = 0.25 * s * amp; R.ankX = -0.25 * s * amp;
      AL.shX = 0.85 * s * amp; AR.shX = -0.85 * s * amp;
      AL.elX = -(1.0 + 0.3 * s) * amp - 0.15; AR.elX = -(1.0 - 0.3 * s) * amp - 0.15;
      pelY = 0.98 - 0.045 * Math.abs(cos(phase)) * amp;
      spX = 0.22 * amp + 0.05; spY = 0.18 * s * amp; headX = -0.12 * amp;
      bodyRZ = -lean * 0.25;
    } else if (mode === "jump") {
      const tuck = Math.min(1, air * 3);
      L.hipX = -1.2 * tuck; L.kneeX = 1.9 * tuck; R.hipX = -0.4 * tuck; R.kneeX = 1.2 * tuck;
      AL.shX = -2.4 * tuck; AR.shX = -2.0 * tuck; AL.shZ = -0.6; AR.shZ = 0.6; AL.elX = -0.4; AR.elX = -0.4;
      spX = 0.18; headX = -0.15;
    } else if (mode === "slide") {
      bodyRX = -1.05; bodyY = -0.55;
      L.hipX = -1.35; L.kneeX = 0.1; R.hipX = -0.6; R.kneeX = 1.4;
      AL.shX = -0.6; AL.shZ = -1.2; AR.shX = 0.4; AR.shZ = 1.3; AL.elX = -0.4; AR.elX = -0.3;
      spX = 0.35; headX = 0.5;
    } else if (mode === "stumble") {
      const w = sin(t * 18) * 0.3;
      spX = 0.55 + w * 0.3; spZ = w; headX = -0.3;
      L.hipX = -0.7; L.kneeX = 0.9; R.hipX = 0.5; R.kneeX = 0.6;
      AL.shX = -1.4; AL.shZ = -1.0; AR.shX = -1.1; AR.shZ = 1.1;
      bodyRZ = w * 0.4; pelY = 0.9;
    } else if (mode === "skill") {
      // rainbow flick: back leg whips up behind, body leans forward
      const p = Math.min(1, t / 0.5);
      const kick = sin(p * Math.PI);
      R.hipX = 0.9 * kick; R.kneeX = 1.9 * kick; R.ankX = 0.9 * kick; L.hipX = -0.25; L.kneeX = 0.35;
      AL.shX = -0.4; AL.shZ = -1.0 * kick - 0.2; AR.shZ = 1.0 * kick + 0.2; spX = 0.32 + 0.2 * kick; spY = 0.3 * kick;
    } else if (mode === "celebrate") {
      const b = Math.abs(sin(t * 6));
      AL.shX = -2.9; AR.shX = -2.9; AL.shZ = -0.35; AR.shZ = 0.35; AL.elX = -0.2 - 0.3 * b; AR.elX = -0.2 - 0.3 * b;
      L.kneeX = 0.25 * b; R.kneeX = 0.25 * b; spX = -0.25; headX = -0.4; pelY = 0.98 + 0.1 * b;
    } else if (mode === "keeper") {
      // ready crouch, shuffling, arms wide
      const s = sin(t * 9);
      L.hipX = -0.6; L.kneeX = 1.0 + 0.1 * s; R.hipX = -0.6; R.kneeX = 1.0 - 0.1 * s;
      AL.shX = -0.9; AR.shX = -0.9; AL.shZ = -0.9; AR.shZ = 0.9; AL.elX = -0.6; AR.elX = -0.6;
      spX = 0.45; pelY = 0.82; headX = -0.35;
    } else if (mode === "dive") {
      const p = Math.min(1, t / 0.45);
      bodyRZ = (dir || 1) * -1.25 * p; bodyY = -0.1 * p;
      AL.shX = -2.8; AR.shX = -2.8; AL.shZ = -0.3; AR.shZ = 0.3; L.hipX = -0.3; R.hipX = 0.2; L.kneeX = 0.4; R.kneeX = 0.2;
    } else if (mode === "tackle") {
      bodyRX = -1.2; bodyY = -0.6; bodyRZ = (dir || 1) * 0.3;
      L.hipX = -1.5; L.kneeX = 0.05; R.hipX = -0.4; R.kneeX = 1.5;
      AL.shZ = -1.3; AR.shZ = 1.3; spX = 0.4;
    } else if (mode === "standDefend") {
      const s = sin(t * 7);
      L.hipX = -0.35; L.kneeX = 0.7; R.hipX = -0.2 + 0.1 * s; R.kneeX = 0.6;
      AL.shX = -0.3; AR.shX = -0.3; AL.shZ = -0.55; AR.shZ = 0.55; AL.elX = -0.5; AR.elX = -0.5;
      spX = 0.35; pelY = 0.88; headX = -0.25;
    }

    pelvis.position.y += (pelY - pelvis.position.y) * k;
    body.position.y += (bodyY - body.position.y) * k;
    set(body, "x", bodyRX, k); set(body, "z", bodyRZ, k);
    set(spine, "x", spX, k); set(spine, "y", spY, k); set(spine, "z", spZ, k); set(head, "x", headX, k);
    const leg = (lg, v) => { set(lg.hip, "x", v.hipX, k); set(lg.knee, "x", v.kneeX, k); set(lg.ankle, "x", v.ankX, k); };
    leg(J.legL, L); leg(J.legR, R);
    const arm = (a, v) => { set(a.sh, "x", v.shX, k); set(a.sh, "z", v.shZ, k); set(a.el, "x", v.elX, k); };
    arm(J.armL, AL); arm(J.armR, AR);
  }

  // Foot world position helper (for ball touches)
  const tmp = new THREE.Vector3();
  const footPos = (side) => { (side < 0 ? J.legL : J.legR).ankle.getWorldPosition(tmp); return tmp; };

  return { root, pose, joints: J, footPos };
}

// Soft round shadow under characters and the ball (cheaper than real shadows on phones)
let blobTex = null;
export function blobShadow(size = 1) {
  if (!blobTex) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.renderOrder = 1;
  return m;
}
