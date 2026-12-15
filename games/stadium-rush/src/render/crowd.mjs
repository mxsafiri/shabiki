// Stadium crowd: thousands of instanced fans in four poses (arms down, clapping, one arm up with a
// phone, scarf held overhead), on real plastic seats, dressed in a realistic mix of team colours and
// everyday clothes, shaded darker towards the back rows. Animation runs in the vertex shader:
// gentle sway at rest, scattered bouncing, waving arms, and a full stand bounce on a cheer.
// Big nation flags hang over the front rail and smaller ones wave in the stands.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { flagSvg } from "../flags.mjs";

// Parts (vertex attribute "part"): which colour a vertex takes
const P = { shirt: 0, skin: 1, legs: 2, hair: 3, scarf: 4, phone: 5 };

function piece(geo, part, { arm = 0, clap = 0 } = {}) {
  const g = geo;                                     // kept indexed: far fewer vertices per fan
  g.deleteAttribute("uv");
  const n = g.attributes.position.count;
  g.setAttribute("part", new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
  // arm: how much a vertex swings when waving (grows towards the hand); clap: hands meet in front
  const a = new Float32Array(n), c = new Float32Array(n);
  const pos = g.attributes.position;
  for (let i = 0; i < n; i++) {
    const y = pos.getY(i);
    a[i] = arm ? Math.max(0, (y - 1.18) / 0.55) * arm : 0;
    c[i] = clap;
  }
  g.setAttribute("arm", new THREE.Float32BufferAttribute(a, 1));
  g.setAttribute("clap", new THREE.Float32BufferAttribute(c, 1));
  return g;
}

// A limb from a to b (cylinder oriented between two points)
function limb(a, b, r0, r1, seg = 5, open = true) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  g.applyQuaternion(q); const m = A.clone().add(B).multiplyScalar(0.5); g.translate(m.x, m.y, m.z);
  return g;
}
function ball(r, x, y, z, sx = 1, sy = 1, sz = 1, ws = 7, hs = 5) {
  const g = new THREE.SphereGeometry(r, ws, hs); g.scale(sx, sy, sz); g.translate(x, y, z); return g;
}

// The fan faces +Z (towards the pitch once placed). Ground at y = 0, standing height about 1.7 m.
function body() {
  const torso = new THREE.CylinderGeometry(0.19, 0.155, 0.56, 7, 1, true); torso.scale(1, 1, 0.62); torso.translate(0, 1.13, 0);
  const shoulders = ball(0.19, 0, 1.38, 0, 1.1, 0.42, 0.6, 6, 3);
  const neck = limb([0, 1.42, 0], [0, 1.52, 0.01], 0.05, 0.045, 5);
  const head = ball(0.105, 0, 1.62, 0.02, 0.92, 1.08, 1, 7, 5);
  const hair = ball(0.112, 0, 1.66, -0.01, 0.95, 0.85, 1.02, 6, 3);
  const hips = new THREE.CylinderGeometry(0.155, 0.16, 0.2, 6, 1, true); hips.scale(1, 1, 0.66); hips.translate(0, 0.76, 0);
  const legL = limb([-0.08, 0.7, 0], [-0.09, 0.25, 0.03], 0.07, 0.055), legR = limb([0.08, 0.7, 0], [0.09, 0.25, 0.03], 0.07, 0.055);
  return [piece(torso, P.shirt), piece(shoulders, P.shirt), piece(neck, P.skin), piece(head, P.skin), piece(hair, P.hair), piece(hips, P.legs), piece(legL, P.legs), piece(legR, P.legs)];
}
const sleeve = (a, b, opts) => piece(limb(a, b, 0.055, 0.05), P.shirt, opts);
const fore = (a, b, opts) => piece(limb(a, b, 0.045, 0.038), P.skin, opts);
const hand = (x, y, z, opts) => piece(ball(0.04, x, y, z, 1, 1, 1, 4, 3), P.skin, opts);

function variant(kind) {
  const parts = body();
  const S = 0.215, SY = 1.36;                          // shoulder offset and height
  if (kind === "rest") {                               // arms down, hands in front
    parts.push(sleeve([-S, SY, 0], [-0.24, 1.08, 0.04]), fore([-0.24, 1.08, 0.04], [-0.16, 0.86, 0.12]), hand(-0.15, 0.82, 0.13));
    parts.push(sleeve([S, SY, 0], [0.24, 1.08, 0.04]), fore([0.24, 1.08, 0.04], [0.16, 0.86, 0.12]), hand(0.15, 0.82, 0.13));
  } else if (kind === "clap") {                        // forearms up, hands meet in front of the chest
    parts.push(sleeve([-S, SY, 0], [-0.25, 1.12, 0.1]), fore([-0.25, 1.12, 0.1], [-0.07, 1.3, 0.26], { clap: 1 }), hand(-0.05, 1.32, 0.27, { clap: 1 }));
    parts.push(sleeve([S, SY, 0], [0.25, 1.12, 0.1]), fore([0.25, 1.12, 0.1], [0.07, 1.3, 0.26], { clap: 1 }), hand(0.05, 1.32, 0.27, { clap: 1 }));
  } else if (kind === "raise") {                       // one arm up (waving, with a phone), the other down
    parts.push(sleeve([-S, SY, 0], [-0.24, 1.08, 0.04]), fore([-0.24, 1.08, 0.04], [-0.17, 0.86, 0.1]), hand(-0.16, 0.82, 0.11));
    parts.push(sleeve([S, SY, 0], [0.3, 1.6, 0.04], { arm: 0.6 }), fore([0.3, 1.6, 0.04], [0.33, 1.86, 0.08], { arm: 1 }), hand(0.33, 1.9, 0.09, { arm: 1 }));
    const ph = new THREE.BoxGeometry(0.06, 0.11, 0.015); ph.translate(0.33, 1.95, 0.12);
    parts.push(piece(ph, P.phone, { arm: 1 }));
  } else {                                             // "scarf": both arms up, scarf stretched overhead
    parts.push(sleeve([-S, SY, 0], [-0.3, 1.62, 0.04], { arm: 0.5 }), fore([-0.3, 1.62, 0.04], [-0.3, 1.9, 0.07], { arm: 0.8 }), hand(-0.3, 1.94, 0.08, { arm: 0.8 }));
    parts.push(sleeve([S, SY, 0], [0.3, 1.62, 0.04], { arm: 0.5 }), fore([0.3, 1.62, 0.04], [0.3, 1.9, 0.07], { arm: 0.8 }), hand(0.3, 1.94, 0.08, { arm: 0.8 }));
    const sc = new THREE.BoxGeometry(0.72, 0.12, 0.02); sc.translate(0, 1.98, 0.09);
    parts.push(piece(sc, P.scarf, { arm: 0.8 }));
  }
  const g = mergeGeometries(parts, false);
  g.computeBoundingSphere();
  return g;
}

const VARIANTS = [["rest", 0.46], ["clap", 0.24], ["raise", 0.17], ["scarf", 0.13]];
const NEUTRALS = [0x141518, 0x1c1f26, 0x23262d, 0x2c3140, 0x3a3f4a, 0xd9dde2, 0xb8bec6, 0x26344f, 0x3b4a66, 0x4a3b2f, 0x5b1f24];

const hash = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

/**
 * createCrowd({ moving, rows, seg, segs, x0, stepH, stepD }) → { setColors(left, right, nations) }
 * Places fans on every seat of the repeating stand block in `moving`.
 */
export function createCrowd({ moving, rows, seg, segs, x0, stepH, stepD, uniforms }) {
  const SPACING = 0.62, perRow = Math.floor(seg / SPACING);

  // ---------- Seats (every slot, so empty seats show as real seats) ----------
  const seatGeo = (() => {
    const back = new THREE.BoxGeometry(0.44, 0.36, 0.05); back.translate(0, 0.42, -0.2);
    const pan = new THREE.BoxGeometry(0.44, 0.05, 0.36); pan.translate(0, 0.22, -0.02);
    return mergeGeometries([back, pan]);
  })();
  const seatMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const seatCount = 2 * rows * perRow * segs;
  const seats = new THREE.InstancedMesh(seatGeo, seatMat, seatCount);
  seats.frustumCulled = false; moving.add(seats);

  // ---------- Fans ----------
  const geos = VARIANTS.map(([k]) => variant(k));
  const fanMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  fanMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime; sh.uniforms.uCheer = uniforms.uCheer;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        uniform float uTime; uniform float uCheer;
        attribute float part; attribute float arm; attribute float clap; attribute vec3 iAccent;
        varying float vGlow;
        float h11(float n) { return fract(sin(n * 12.9898) * 43758.5453); }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 ip = instanceMatrix[3].xyz;
        float h1 = h11(ip.x * 1.7 + ip.z * 0.63), h2 = h11(h1 * 91.7 + 3.1);
        float ph = h1 * 6.2831 + ip.z * 0.22;                   // phase travels along the stand
        // Rest: a slow weight shift. Some fans bounce all the time; on a cheer the whole stand goes.
        transformed.x += sin(uTime * (0.9 + h2) + ph) * 0.035 * smoothstep(0.6, 1.7, position.y);
        float keen = step(0.72, h2);
        float hop = max(0.0, sin(uTime * (4.6 + 2.4 * uCheer) + ph));
        transformed.y += hop * (0.06 * keen + 0.2 * uCheer);
        // Raised arms wave; clapping hands meet in front of the chest
        float wave = sin(uTime * (5.0 + 3.0 * h2) + ph * 1.7);
        transformed.x += wave * 0.11 * arm * (0.6 + 0.8 * uCheer);
        transformed.z += cos(uTime * 4.0 + ph) * 0.03 * arm;
        float clapK = clap * (0.5 + 0.5 * sin(uTime * (11.0 + 5.0 * h2) + ph));
        transformed.x *= 1.0 - 0.55 * clapK;
        // Phones: a soft glow, now and then a camera flash
        vGlow = 0.0;
        if (part > 4.5) vGlow = 0.35 + 6.0 * step(0.985, h11(floor(uTime * 3.0) + h1 * 733.0));`)
      .replace("#include <color_vertex>", `#include <color_vertex>
        vec3 ipc = instanceMatrix[3].xyz;
        float c1 = h11(ipc.x * 1.7 + ipc.z * 0.63), c2 = h11(c1 * 91.7 + 3.1), c3 = h11(c1 * 17.3 + 7.7);
        vec3 skin = mix(vec3(0.13, 0.075, 0.045), vec3(0.42, 0.27, 0.17), c2 * c2);
        vec3 legs = mix(vec3(0.035, 0.038, 0.05), vec3(0.11, 0.14, 0.22), step(0.55, c3));
        vec3 hair = vec3(0.025, 0.02, 0.018);
        vec3 col = vColor.rgb;                                   // shirt (per instance)
        if (part > 0.5 && part < 1.5) col = skin;
        else if (part > 1.5 && part < 2.5) col = legs;
        else if (part > 2.5 && part < 3.5) col = (c3 > 0.82 ? iAccent : hair);   // some wear caps in the accent colour
        else if (part > 3.5 && part < 4.5) col = iAccent;
        else if (part > 4.5) col = vec3(0.05);
        // Lighting: front rows catch the floodlights, the back sits under the roof; lower body in shadow
        float row = clamp((abs(ipc.x) - 12.0) / 15.0, 0.0, 1.0);
        float shade = mix(1.0, 0.5, row) * (0.78 + 0.32 * c3) * mix(0.55, 1.0, smoothstep(0.5, 1.5, position.y));
        vColor.rgb = col * shade;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.85, 0.9, 1.0) * vGlow;");
  };
  fanMat.customProgramCacheKey = () => "crowd-fan-v2";

  // Decide every slot once: who sits where, in which pose
  const slots = [];       // { mesh, idx, side, seatIdx }
  const meshes = geos.map((g, vi) => {
    // count per variant decided below; allocate generously then trim with .count
    return { g, vi, list: [] };
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  let seatI = 0;
  const seatSide = [];
  for (let k = 0; k < segs; k++) for (const side of [-1, 1]) for (let r = 0; r < rows; r++) for (let n = 0; n < perRow; n++) {
    const z = -k * seg + seg / 2 - 0.3 - n * SPACING + (r % 2) * 0.18;
    const x = side * (x0 + r * stepD - 0.05), y = 0.6 + r * stepH + stepH / 2;   // top of the step
    const face = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    // seat, set back from the step edge
    e.set(0, face, 0); q.setFromEuler(e);
    m4.compose(v.set(x - side * 0.12, y, z), q, s.set(1, 1, 1));
    seats.setMatrixAt(seatI, m4); seatSide.push(side); seatI++;
    // Empty seats come in patches, more of them high up
    const h = hash(k * 977 + r * 131 + n * 7.3 + (side > 0 ? 0.5 : 0));
    const patch = hash(Math.floor(n / 5) * 31 + r * 7 + k * 101 + side);
    if (h < 0.05 + 0.12 * (r / rows) * (patch > 0.6 ? 1 : 0.2)) continue;
    // pick a pose
    let p = hash(h * 51.7), vi = 0;
    for (let i = 0, acc = 0; i < VARIANTS.length; i++) { acc += VARIANTS[i][1]; if (p <= acc) { vi = i; break; } }
    const yaw = face + (hash(h * 13.1) - 0.5) * 0.6;          // turned a little this way or that
    const lean = (hash(h * 7.7) - 0.5) * 0.08;
    const sc = 0.92 + hash(h * 3.3) * 0.16;
    e.set(lean, yaw, 0); q.setFromEuler(e);
    m4.compose(v.set(x + (hash(h * 5.1) - 0.5) * 0.1, y, z + (hash(h * 9.9) - 0.5) * 0.14), q, s.set(sc, sc * (0.95 + hash(h * 2.2) * 0.1), sc));
    meshes[vi].list.push({ m: m4.clone(), side, h });
  }
  const fans = meshes.map(({ g, list }) => {
    const im = new THREE.InstancedMesh(g, fanMat, Math.max(1, list.length));
    im.count = list.length; im.frustumCulled = false;
    list.forEach((o, i) => im.setMatrixAt(i, o.m));
    im.setColorAt(0, new THREE.Color(1, 1, 1));
    const acc = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, list.length) * 3), 3);
    g.setAttribute("iAccent", acc);
    moving.add(im);
    return { im, list, acc };
  });

  // ---------- Flags: banners over the front rail, and a few waving in the stands ----------
  const flagMats = [0, 1].map(() => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, visible: false }));
  const waveMat = (base) => {
    const m = base.clone();
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uniforms.uTime;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          float k = position.x / 1.35;      // pole side stays still
          transformed.z += sin(uTime * 4.2 + uv.x * 5.0 + instanceMatrix[3].z * 0.4) * 0.16 * k;
          transformed.y += sin(uTime * 3.1 + uv.x * 4.0) * 0.04 * k;`);
    };
    m.customProgramCacheKey = () => "crowd-flag-wave";
    return m;
  };
  const flagGeo = new THREE.PlaneGeometry(1.35, 0.9, 8, 2); flagGeo.translate(0.675, 0, 0);
  const banners = [], waving = [];
  for (const [si, side] of [[0, -1], [1, 1]]) {
    // big banners draped on the front wall of the stand
    const bGeo = new THREE.PlaneGeometry(3.6, 1.0);
    const bm = new THREE.InstancedMesh(bGeo, flagMats[si], segs * 2);
    // waving hand-held flags
    const wm = new THREE.InstancedMesh(flagGeo, waveMat(flagMats[si]), segs * 4);
    let bi = 0, wi = 0;
    for (let k = 0; k < segs; k++) {
      for (let j = 0; j < 2; j++) {
        const z = -k * seg - 4 - j * 11 - hash(k * 3 + j + si) * 4;
        e.set(0, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0); q.setFromEuler(e);
        m4.compose(v.set(side * (x0 - 0.56), 0.62, z), q, s.set(1, 1, 1));
        bm.setMatrixAt(bi++, m4);
      }
      for (let j = 0; j < 4; j++) {
        const r = 2 + Math.floor(hash(k * 7 + j * 3 + si) * (rows - 3));
        const z = -k * seg - 2 - j * 5.5 - hash(k + j * 9 + si) * 3;
        e.set(0, (side < 0 ? Math.PI / 2 : -Math.PI / 2) + (hash(k * 5 + j) - 0.5) * 0.8, 0); q.setFromEuler(e);
        m4.compose(v.set(side * (x0 + r * stepD), 0.6 + r * stepH + stepH / 2 + 2.05, z), q, s.set(1, 1, 1));
        wm.setMatrixAt(wi++, m4);
      }
    }
    bm.frustumCulled = wm.frustumCulled = false;
    moving.add(bm, wm); banners.push(bm); waving.push(wm);
  }

  function flagTexture(code, mat) {
    const svg = code && flagSvg(code, { w: 600, h: 400 });
    for (const w of waving) if (w.material.userData.src === mat) w.material.visible = !!svg;
    mat.visible = !!svg;
    if (!svg) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = 240; c.height = 160;
      c.getContext("2d").drawImage(img, 0, 0, 240, 160);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      if (mat.map) mat.map.dispose();
      mat.map = t; mat.color.setRGB(0.8, 0.8, 0.8); mat.needsUpdate = true;
      for (const w of waving) if (w.material.userData.src === mat) { w.material.map = t; w.material.needsUpdate = true; }
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace(/class="[^"]*"/, 'xmlns="http://www.w3.org/2000/svg"'));
  }
  waving.forEach((w, i) => { w.material.userData.src = flagMats[i]; });

  const col = new THREE.Color(), gray = new THREE.Color();
  /** left/right: arrays of hex team colours; nations: optional [leftCode, rightCode] for the flags */
  function setColors(left, right, nations) {
    for (const { im, list, acc } of fans) {
      list.forEach((o, i) => {
        const pal = o.side < 0 ? left : right;
        const h = o.h, n = Math.floor(hash(h * 71.3) * 1e6);
        // About six in ten wear team colours; the rest are in everyday clothes
        if (hash(h * 29.1) < 0.6) { col.set(pal[n % pal.length]); gray.setScalar(col.r * 0.3 + col.g * 0.59 + col.b * 0.11); col.lerp(gray, 0.12 + hash(h * 4.4) * 0.15); }
        else col.set(NEUTRALS[n % NEUTRALS.length]);
        im.setColorAt(i, col);
        col.set(pal[(n + 1) % pal.length]);
        acc.setXYZ(i, col.r, col.g, col.b);
      });
      im.instanceColor.needsUpdate = true; acc.needsUpdate = true;
    }
    // Seats in a darkened team colour per stand, like a real stadium
    const navy = new THREE.Color(0x141a2c);
    const lc = new THREE.Color(left[0]).lerp(navy, 0.55).multiplyScalar(0.6), rc = new THREE.Color(right[0]).lerp(navy, 0.55).multiplyScalar(0.6);
    for (let i = 0; i < seatSide.length; i++) seats.setColorAt(i, seatSide[i] < 0 ? lc : rc);
    seats.instanceColor.needsUpdate = true;
    if (nations) { flagTexture(nations[0], flagMats[0]); flagTexture(nations[1], flagMats[1]); }
  }

  return { setColors };
}
