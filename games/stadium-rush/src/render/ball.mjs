// Match ball: panelled texture, dribbled ahead of the feet with a touch every two strides,
// rolls with true rotation for the distance covered, pops up on jumps, flies on shots.
import * as THREE from "three";

const R = 0.12;                              // ball radius in metres: a real size-5 ball is 0.11, a touch larger reads better on phones

function ballTexture() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#f6f6f2"; x.fillRect(0, 0, 512, 256);
  // panels: dark pentagons + gold accent swooshes (equirectangular-ish layout)
  const pent = (cx, cy, r, fill) => { x.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; x.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } x.closePath(); x.fillStyle = fill; x.fill(); };
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
    const cx = i * 86 + (row % 2) * 43 + 20, cy = 40 + row * 88;
    pent(cx, cy, row === 1 ? 26 : 20, "#14161c");
    x.strokeStyle = "rgba(20,22,28,0.35)"; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, 40, 0, Math.PI * 2); x.stroke();
  }
  x.strokeStyle = "#ffd400"; x.lineWidth = 7;
  for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(64 + i * 128, 128, 52, 0.2, 1.2); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function createBall() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.38, metalness: 0.05 }));
  mesh.castShadow = true;
  const state = { lead: 0.9, touchT: 0, y: R, vy: 0, flying: null, hidden: 0, x: 0 };
  const q = new THREE.Quaternion(), axis = new THREE.Vector3(1, 0, 0);

  /**
   * update({ px, pz, py, mode, speed, dt, stride }) – px/pz/py: runner position (z forward is -z)
   * stride: 0..1 progress through the run cycle; a touch happens at stride wrap.
   */
  function update(p) {
    const { dt } = p;
    if (state.flying) {                       // shot on goal
      const f = state.flying; f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      mesh.position.set(f.x0 + (f.x1 - f.x0) * k, R + f.h * 4 * k * (1 - k) + (f.y1 - R) * k, f.z0 + (f.z1 - f.z0) * k);
      mesh.rotateOnAxis(axis, -dt * 30);
      if (f.t > f.dur + 0.5) { state.flying = null; state.hidden = 0.35; }
      return;
    }
    if (state.hidden > 0) { state.hidden -= dt; mesh.visible = state.hidden <= 0; if (!mesh.visible) return; }
    mesh.visible = true;

    // Lead distance: pushed out on each touch, drifts back toward the feet as the runner catches up
    if (p.touch) state.lead = p.mode === "slide" ? 1.7 : 1.25 + Math.min(0.5, p.speed * 0.012);
    const target = p.mode === "skill" ? -0.2 : 0.42;
    state.lead += (target - state.lead) * Math.min(1, dt * 2.2);

    // Height: ground roll, small hops when touched, follows the runner up on a jump (keepy-uppy)
    if (p.mode === "jump") { state.y += (p.py + 0.55 - state.y) * Math.min(1, dt * 14); state.vy = 0; }
    else if (p.mode === "skill") { state.y = R + 1.7 * Math.sin(Math.min(1, p.skillT / 0.55) * Math.PI); }
    else {
      if (p.touch && p.mode !== "slide") state.vy = 1.4;
      state.vy -= 16 * dt; state.y += state.vy * dt;
      if (state.y < R) { state.y = R; state.vy = -state.vy * 0.25; if (Math.abs(state.vy) < 0.3) state.vy = 0; }
    }
    state.x += (p.px + (p.mode === "skill" ? 0 : 0.12) - state.x) * Math.min(1, dt * 10);
    const zPrev = mesh.position.z;
    mesh.position.set(state.x, state.y, p.pz - state.lead);
    // roll: rotate about X by distance/R
    const dz = mesh.position.z - zPrev;
    if (Math.abs(dz) < 5) { q.setFromAxisAngle(axis, dz / R); mesh.quaternion.premultiply(q); }
  }

  function shoot(from, to, dur = 0.6) {
    state.flying = { t: 0, dur, x0: from.x, z0: from.z, x1: to.x, z1: to.z, y1: to.y, h: 0.8 };
  }
  function reset() { state.flying = null; state.hidden = 0; state.lead = 0.9; mesh.visible = true; }
  return { mesh, update, shoot, reset, state };
}
