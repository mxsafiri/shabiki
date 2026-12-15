// Stadium roof: a cantilevered steel canopy over each stand, carried on triangulated trusses, with a
// deep fascia along the pitch edge holding two rows of LED floodlights (as in modern stadiums).
// The underside is corrugated sheeting, brighter near the lights where their spill catches it.
// Everything repeats per stand module and is instanced, so the cost stays flat on phones.
import * as THREE from "three";

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Unit cylinder along +Y from 0 to 1, placed between two points per instance
const UP = new THREE.Vector3(0, 1, 0);
function between(m4, a, b, r) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  return m4.compose(a, q, new THREE.Vector3(r, len, r));
}

/**
 * createRoof({ moving, seg, segs, x0, rows, stepD, stepH, quality })
 * x0: front of the stand; the canopy reaches a little past it over the front rows.
 */
export function createRoof({ moving, seg, segs, x0, rows, stepD, wallTop, quality }) {
  const lite = quality.tier === 0;
  const xBack = x0 + rows * stepD + 0.9;          // back wall
  const xFront = x0 - 2.2;                        // leading edge, just over the front rows
  const yBack = wallTop + 0.4, yFront = wallTop + 2.2;   // rises towards the pitch
  const depth = xBack - xFront;
  const slope = Math.atan2(yFront - yBack, depth);

  // ---------- Canopy sheet ----------
  // Underside: corrugated sheeting, lit warm near the floodlights, falling into shadow at the back
  const under = canvasTex(256, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);    // v = 0 at the leading edge
    g.addColorStop(0, "#c9cdd3"); g.addColorStop(0.18, "#8d95a3"); g.addColorStop(0.6, "#3c4456"); g.addColorStop(1, "#1b2131");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 8) { x.fillStyle = "rgba(0,0,0,0.22)"; x.fillRect(i, 0, 2, h); x.fillStyle = "rgba(255,255,255,0.06)"; x.fillRect(i + 3, 0, 1, h); }
    for (let j = 0; j < h; j += 64) { x.fillStyle = "rgba(0,0,0,0.25)"; x.fillRect(0, j, w, 3); }   // purlin lines
  });
  under.wrapS = THREE.RepeatWrapping; under.repeat.set(seg / 6, 1);
  const underMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: under, roughness: 0.75, metalness: 0.2, emissive: 0xffffff, emissiveMap: under, emissiveIntensity: 0.38 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0x1a2030, roughness: 0.6, metalness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.45, metalness: 0.75 });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x3a4252, roughness: 0.5, metalness: 0.7 });

  // The sheet: one plane per side and module. u runs along the stand (ribs), v from the back (0) to
  // the leading edge (1), which is the bright end of the texture; the right side mirrors v.
  const sheetGeo = (flip) => {
    const g = new THREE.PlaneGeometry(depth, seg);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), w = uv.getY(i); uv.setXY(i, w * (seg / 6), flip ? 1 - u : u); }
    return g;
  };
  const sheet = { "-1": sheetGeo(false), "1": sheetGeo(true) };
  const fasciaGeo = new THREE.BoxGeometry(0.7, 1.7, seg);
  const lipGeo = new THREE.BoxGeometry(0.3, 0.25, seg);

  // Fascia face: brushed panels with a darker band where the lights sit
  const fasciaTex = canvasTex(512, 64, (x, w, h) => {
    x.fillStyle = "#b7bec9"; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 64) { x.fillStyle = "rgba(0,0,0,0.25)"; x.fillRect(i, 0, 2, h); }
    x.fillStyle = "rgba(255,255,255,0.18)"; x.fillRect(0, 4, w, 3);
  });
  fasciaTex.wrapS = THREE.RepeatWrapping; fasciaTex.repeat.set(seg / 8, 1);
  const fasciaMat = new THREE.MeshStandardMaterial({ map: fasciaTex, roughness: 0.4, metalness: 0.6 });

  for (const side of [-1, 1]) {
    const cx = side * (xFront + depth / 2), cy = (yBack + yFront) / 2;
    for (let k = 0; k < segs; k++) {
      const z = -k * seg;
      const tilt = side < 0 ? slope : -slope;                             // the leading edge is higher
      const bottom = new THREE.Mesh(sheet[side], underMat);              // faces down at the pitch
      bottom.rotation.order = "ZXY"; bottom.rotation.set(Math.PI / 2, 0, tilt);
      bottom.position.set(cx, cy - 0.02, z);
      const top = new THREE.Mesh(sheet[side], topMat);
      top.rotation.order = "ZXY"; top.rotation.set(-Math.PI / 2, 0, tilt);
      top.position.set(cx, cy + 0.12, z);
      const fascia = new THREE.Mesh(fasciaGeo, fasciaMat); fascia.position.set(side * xFront, yFront - 0.55, z);
      const lip = new THREE.Mesh(lipGeo, steelDark); lip.position.set(side * (xFront + 0.45), yFront - 1.35, z);
      moving.add(bottom, top, fascia, lip);
    }
  }

  // ---------- Trusses (instanced steel members) ----------
  const tube = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); tube.translate(0, 0.5, 0);
  const members = [];
  const RAFTER = 6;                                  // a truss every 6 m
  const P = (side, x, y, z) => new THREE.Vector3(side * x, y, z);
  for (const side of [-1, 1]) for (let k = 0; k < segs; k++) for (let j = 0; j < seg / RAFTER; j++) {
    const z = -k * seg + seg / 2 - RAFTER / 2 - j * RAFTER;
    // top chord follows the sheet, bottom chord hangs below it (deepest at the back wall)
    const n = 5;
    const top = [], bot = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = xBack + (xFront - xBack) * t, yT = yBack + (yFront - yBack) * t - 0.08;
      const yB = yT - (2.4 - 1.7 * t);
      top.push(P(side, x, yT, z)); bot.push(P(side, x, yB, z));
    }
    for (let i = 0; i < n; i++) {
      members.push([top[i], top[i + 1], 0.09], [bot[i], bot[i + 1], 0.08]);
      members.push([bot[i], top[i + 1], 0.05]);                    // diagonals
      members.push([top[i], bot[i], 0.05]);                        // verticals
    }
    members.push([top[n], bot[n], 0.05]);
    // a back-stay down to the wall
    members.push([P(side, xBack, yBack - 2.4, z), P(side, xBack + 0.6, yBack - 5.5, z), 0.1]);
  }
  // purlins along the stand, under the sheet
  for (const side of [-1, 1]) for (let k = 0; k < segs; k++) for (const t of [0.15, 0.45, 0.75]) {
    const x = xBack + (xFront - xBack) * t, y = yBack + (yFront - yBack) * t - 0.12;
    members.push([P(side, x, y, -k * seg + seg / 2), P(side, x, y, -k * seg - seg / 2), 0.05]);
  }
  const truss = new THREE.InstancedMesh(tube, steel, members.length);
  const m4 = new THREE.Matrix4();
  members.forEach(([a, b, r], i) => truss.setMatrixAt(i, between(m4, a, b, r)));
  truss.frustumCulled = false; moving.add(truss);

  // ---------- LED floodlights in the fascia ----------
  // Each head: a dark housing with a bright face, aimed down at the pitch. Two staggered rows.
  const SP = lite ? 1.6 : 1.0;
  const perRow = Math.floor(seg / SP);
  const housingGeo = new THREE.BoxGeometry(0.55, 0.42, 0.62);
  const faceGeo = new THREE.PlaneGeometry(0.5, 0.36);
  const housing = new THREE.InstancedMesh(housingGeo, steelDark, perRow * 2 * 2 * segs);
  const faceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.97, 0.9).multiplyScalar(2.1), toneMapped: false, side: THREE.DoubleSide });
  const faces = new THREE.InstancedMesh(faceGeo, faceMat, perRow * 2 * 2 * segs);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let hi = 0;
  for (const side of [-1, 1]) for (let k = 0; k < segs; k++) for (let row = 0; row < 2; row++) for (let i = 0; i < perRow; i++) {
    const z = -k * seg + seg / 2 - SP / 2 - i * SP + (row ? SP / 2 : 0);
    const y = yFront - 1.0 - row * 0.5, x = side * (xFront - 0.2 - row * 0.1);
    // aim: towards the pitch centre and down (about 40°)
    e.set(0, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0, "YXZ"); e.x = 0.72; q.setFromEuler(e);
    m4.compose(v.set(x, y, z), q, one); housing.setMatrixAt(hi, m4);
    // the face sits on the front of the housing
    const off = new THREE.Vector3(0, 0, 0.32).applyQuaternion(q);
    m4.compose(v.set(x + off.x, y + off.y, z + off.z), q, one); faces.setMatrixAt(hi, m4);
    hi++;
  }
  housing.count = faces.count = hi;
  housing.frustumCulled = faces.frustumCulled = false;
  moving.add(housing, faces);

  // Soft halo where each bank of lights is, so they bloom like real floodlights seen from the pitch
  const halo = canvasTex(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 1, 64, 64, 63);
    g.addColorStop(0, "rgba(255,250,235,0.9)"); g.addColorStop(0.12, "rgba(255,244,215,0.45)"); g.addColorStop(0.45, "rgba(255,236,200,0.08)"); g.addColorStop(1, "rgba(255,236,200,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  });
  const haloMat = new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, opacity: lite ? 0.4 : 0.5 });
  const BANK = lite ? 12 : 6;
  for (const side of [-1, 1]) for (let k = 0; k < segs; k++) for (let i = 0; i < seg / BANK; i++) {
    const s = new THREE.Sprite(haloMat);
    s.position.set(side * (xFront - 0.6), yFront - 1.25, -k * seg + seg / 2 - BANK / 2 - i * BANK);
    s.scale.set(6.5, 4.2, 1); moving.add(s);
  }

  // Back wall cladding above the top row, so the roof meets a finished wall
  return { xFront, yFront };
}
