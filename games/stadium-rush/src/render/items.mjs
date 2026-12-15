// Draws the course near the runner: tokens (instanced), pickups, cones, training arches,
// sliding tacklers, defenders and goalkeepers with goals. Objects are pooled and recycled.
import * as THREE from "three";
import { LANE_W, KIND, KEEPER_LEN } from "../shared/course.mjs";
import { blobShadow } from "./footballer.mjs";
import { makeFootballer } from "./characters.mjs";

const AHEAD = 140, BEHIND = 10;
const DEF_KIT = { shirt: "#141c38", shorts: "#0b1024", socks: "#141c38", trim: "#ffd400", boots: "#0a0a0a" };
const KEEPER_KIT = { shirt: "#7a2bd6", shorts: "#2a1050", socks: "#7a2bd6", trim: "#c6ff3d", keeper: true, number: 1 };

function iconTexture(draw) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"); draw(x);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createItems(scene, stadium) {
  const group = new THREE.Group(); scene.add(group);

  // ---------- Tokens ----------
  const coinGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.07, 24); coinGeo.rotateX(Math.PI / 2);
  const coinFace = iconTexture((x) => {
    const g = x.createRadialGradient(64, 54, 10, 64, 64, 64); g.addColorStop(0, "#fff6b0"); g.addColorStop(0.6, "#ffcf1a"); g.addColorStop(1, "#c98a00");
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
    x.strokeStyle = "#a86f00"; x.lineWidth = 6; x.beginPath(); x.arc(64, 64, 50, 0, Math.PI * 2); x.stroke();
    x.fillStyle = "#8a5a00"; x.font = "900 64px Unbounded, Archivo, Arial Black, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("S", 64, 70);
  });
  const coinMat = new THREE.MeshStandardMaterial({ map: coinFace, metalness: 0.65, roughness: 0.28, emissive: 0x7a5200, emissiveIntensity: 0.55 });
  const MAX_COINS = 160;
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, MAX_COINS); coins.frustumCulled = false; group.add(coins);
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), yAxis = new THREE.Vector3(0, 1, 0);

  // ---------- Pickups ----------
  const icons = {
    mult: iconTexture((x) => { x.fillStyle = "#19c25a"; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.fillStyle = "#fff"; x.font = "900 58px Unbounded, Arial Black, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("x2", 64, 68); }),
    boost: iconTexture((x) => { x.fillStyle = "#ffd400"; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.fillStyle = "#0b1530"; x.beginPath(); x.moveTo(72, 12); x.lineTo(34, 70); x.lineTo(60, 70); x.lineTo(52, 116); x.lineTo(94, 54); x.lineTo(68, 54); x.closePath(); x.fill(); }),
    shield: iconTexture((x) => { x.fillStyle = "#12c6ef"; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(64, 22); x.lineTo(98, 36); x.quadraticCurveTo(96, 86, 64, 108); x.quadraticCurveTo(32, 86, 30, 36); x.closePath(); x.fill(); }),
  };
  const ringGeo = new THREE.TorusGeometry(0.55, 0.05, 8, 32);
  function makePickup(kind) {
    const g = new THREE.Group();
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: icons[kind], depthWrite: false })); sp.scale.set(0.9, 0.9, 1); g.add(sp);
    const color = kind === "mult" ? 0x19c25a : kind === "boost" ? 0xffd400 : 0x12c6ef;
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, toneMapped: false })); g.add(ring);
    g.userData = { sp, ring }; return g;
  }

  // ---------- Cones ----------
  const coneGeo = new THREE.ConeGeometry(0.2, 0.55, 14); coneGeo.translate(0, 0.275, 0);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.5 });
  const coneBand = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const bandGeo = new THREE.CylinderGeometry(0.115, 0.15, 0.08, 14); bandGeo.translate(0, 0.27, 0);
  function makeCones(lanes) {
    const g = new THREE.Group();
    for (const l of lanes) for (const dx of [-0.6, 0, 0.6]) {
      const c = new THREE.Mesh(coneGeo, coneMat); c.position.set(l * LANE_W + dx, 0, 0); c.castShadow = true; g.add(c);
      const b = new THREE.Mesh(bandGeo, coneBand); b.position.copy(c.position); g.add(b);
    }
    return g;
  }

  // ---------- Training arch (high bar) ----------
  const stripe = iconTexture((x) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? "#0b1530" : "#ffd400"; x.fillRect(i * 16, 0, 16, 128); } });
  stripe.wrapS = THREE.RepeatWrapping;
  const barMat = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.4, emissive: 0x332a00, emissiveIntensity: 0.4 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.3, metalness: 0.4 });
  function makeBar(lanes) {
    const g = new THREE.Group();
    const minL = Math.min(...lanes), maxL = Math.max(...lanes);
    const x0 = minL * LANE_W - LANE_W / 2 + 0.1, x1 = maxL * LANE_W + LANE_W / 2 - 0.1, w = x1 - x0;
    const tex = stripe.clone(); tex.repeat.set(w / 1.2, 1); tex.needsUpdate = true;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, w, 12), barMat.clone()); bar.material.map = tex;
    bar.rotation.z = Math.PI / 2; bar.position.set((x0 + x1) / 2, 1.15, 0); bar.castShadow = true; g.add(bar);
    for (const x of [x0, x1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.2, 10), postMat); p.position.set(x, 0.6, 0); g.add(p); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.32), new THREE.MeshBasicMaterial({ map: iconTexture((x) => { x.fillStyle = "#0b1530"; x.fillRect(0, 0, 128, 128); x.fillStyle = "#ffd400"; x.font = "900 40px Unbounded, Arial Black"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("SLIDE", 64, 66); }), toneMapped: false }));
    sign.position.set((x0 + x1) / 2, 1.5, 0.01); sign.scale.y = 1; g.add(sign);
    return g;
  }

  // ---------- People (pooled footballers) ----------
  const people = [];
  function takePerson(kind) {
    let p = people.find((o) => !o.busy && o.kind === kind);
    if (!p) {
      const kit = kind === "keeper" ? KEEPER_KIT : { ...defKit, number: 2 + people.length * 3 };
      const f = makeFootballer(kind === "keeper" ? "keeper" : "defender", kit); const sh = blobShadow(1.3); f.root.add(sh);
      p = { kind, f, busy: false }; group.add(f.root); people.push(p);
    }
    p.busy = true; p.f.root.visible = true; return p;
  }

  const goalPool = stadium.goals;
  const active = new Map();         // item id → render record
  const collected = new Set();      // tokens/pickups taken
  const knocked = new Map();        // obstacle id → time knocked
  let lo = 0;

  function acquire(it) {
    const rec = { it, obj: null, person: null, goal: null };
    if (it.kind === KIND.mult || it.kind === KIND.boost || it.kind === KIND.shield) { rec.obj = makePickup(it.kind); group.add(rec.obj); }
    else if (it.kind === KIND.cones) { rec.obj = makeCones(it.lanes); group.add(rec.obj); }
    else if (it.kind === KIND.bar) { rec.obj = makeBar(it.lanes); group.add(rec.obj); }
    else if (it.kind === KIND.defender) { rec.person = takePerson("def"); rec.x = it.lane * LANE_W; }
    else if (it.kind === KIND.tackle) { rec.person = takePerson("def"); }
    else if (it.kind === KIND.keeper) { rec.person = takePerson("keeper"); rec.goal = goalPool.find((g) => !g.userData.busy); if (rec.goal) { rec.goal.userData.busy = true; rec.goal.visible = true; } rec.x = 0; }
    active.set(it.id, rec);
    return rec;
  }
  function release(rec) {
    if (rec.obj) { group.remove(rec.obj); rec.obj.traverse((o) => { if (o.geometry && o.geometry !== coneGeo && o.geometry !== bandGeo && o.geometry !== ringGeo) o.geometry.dispose(); }); }
    if (rec.person) { rec.person.busy = false; rec.person.f.root.visible = false; }
    if (rec.goal) { rec.goal.userData.busy = false; rec.goal.visible = false; }
    active.delete(rec.it.id);
  }

  // Defenders wear the rival nation's colours in battles, Mashabiki navy and gold otherwise
  let defKit = DEF_KIT;
  function setDefenderKit(kit) {
    const k = kit || DEF_KIT;
    if (k === defKit) return;
    defKit = k;
    for (const p of people.filter((o) => o.kind === "def")) { group.remove(p.f.root); people.splice(people.indexOf(p), 1); }
  }
  function reset() { for (const rec of [...active.values()]) release(rec); collected.clear(); knocked.clear(); lo = 0; }

  /** sim: the running sim; t: seconds since start (render clock) */
  function update(sim, dPlayer, dt, t) {
    const items = sim.course.items, s = sim.state;
    while (lo < items.length && items[lo].d < dPlayer - BEHIND) lo++;
    // release behind
    for (const rec of active.values()) if (rec.it.d + (rec.it.kind === KIND.keeper ? KEEPER_LEN + 4 : 0) < dPlayer - BEHIND) release(rec);
    let nCoins = 0;
    for (let i = lo; i < items.length && items[i].d < dPlayer + AHEAD; i++) {
      const it = items[i];
      if (it.kind === KIND.token) {
        if (collected.has(it.id) || nCoins >= MAX_COINS) continue;
        const bob = Math.sin(t * 3 + it.id) * 0.06;
        qt.setFromAxisAngle(yAxis, t * 3 + it.id * 0.4);
        m4.compose(v3.set(it.lane * LANE_W, it.h + 0.15 + bob, -it.d), qt, one);
        coins.setMatrixAt(nCoins++, m4);
        continue;
      }
      if ((it.kind === KIND.mult || it.kind === KIND.boost || it.kind === KIND.shield) && collected.has(it.id)) { const r = active.get(it.id); if (r) release(r); continue; }
      const rec = active.get(it.id) || acquire(it);
      const z = -it.d, ahead = it.d - dPlayer;
      switch (it.kind) {
        case KIND.mult: case KIND.boost: case KIND.shield:
          rec.obj.position.set(it.lane * LANE_W, 1.0 + Math.sin(t * 2.5) * 0.12, z);
          rec.obj.userData.ring.rotation.y = t * 2; rec.obj.userData.ring.rotation.x = Math.sin(t) * 0.4;
          break;
        case KIND.cones: case KIND.bar: {
          rec.obj.position.set(0, 0, z);
          const k = knocked.get(it.id);
          if (k !== undefined) { const a = Math.min(1, (t - k) * 3); rec.obj.rotation.x = -a * (it.kind === KIND.bar ? 0.5 : 1.2); rec.obj.position.y = it.kind === KIND.bar ? -a * 0.3 : 0; }
          break;
        }
        case KIND.defender: {
          const tl = s.defenderLane.has(it.id) ? s.defenderLane.get(it.id) : it.lane;
          const tx = tl * LANE_W; rec.x += (tx - rec.x) * Math.min(1, dt * 5);
          const f = rec.person.f; f.root.position.set(rec.x, 0, z); f.root.rotation.y = 0;
          const k = knocked.get(it.id);
          const moving = tx - rec.x;
          f.pose({ mode: k !== undefined ? "stumble" : Math.abs(moving) > 0.15 ? "strafe" : "standDefend", t: t + it.id, dt, dir: Math.sign(moving) });
          break;
        }
        case KIND.tackle: {
          const p = Math.min(1, Math.max(0, (16 - ahead) / 14));
          const cx = (it.lanes[0] + it.lanes[1]) / 2 * LANE_W;
          const x = it.from * LANE_W * 2.6 + (cx - it.from * LANE_W * 2.6) * p;
          const f = rec.person.f; f.root.position.set(x, 0, z); f.root.rotation.y = it.from < 0 ? Math.PI / 2 : -Math.PI / 2;
          f.pose({ mode: p > 0.05 ? "tackle" : "standDefend", t, dt, dir: it.from });
          break;
        }
        case KIND.keeper: {
          const goalZ = -(it.d + KEEPER_LEN);
          if (rec.goal) rec.goal.position.set(0, 0, goalZ);
          const dive = rec.dive;
          const kl = dive ? dive.lane : sim.keeperLane(it, s.frame);
          rec.x += (kl * LANE_W * 1.15 - rec.x) * Math.min(1, dt * (dive ? 9 : 6));
          const f = rec.person.f; f.root.position.set(rec.x, 0, goalZ + 0.9); f.root.rotation.y = 0;
          f.pose(dive ? { mode: "dive", t: t - dive.t0, dt, dir: dive.dir } : { mode: "keeper", t, dt });
          break;
        }
        default: break;
      }
    }
    coins.count = nCoins; coins.instanceMatrix.needsUpdate = true;
  }

  function onEvent(e, t) {
    if (e.type === "token" || e.type === "pickup") collected.add(e.id);
    if (e.type === "hit") knocked.set(e.id, t);
    if (e.type === "goal" || e.type === "save") {
      const rec = active.get(e.id);
      if (rec) rec.dive = { t0: t, lane: e.type === "save" ? e.lane : e.keeper, dir: (e.type === "save" ? e.lane : e.keeper) >= 0 ? -1 : 1 };
      if (rec && e.type === "goal") rec.dive.lane = e.keeper;   // keeper stays wrong-footed
    }
  }

  const goalPos = (id) => { const rec = active.get(id); return rec && rec.goal ? rec.goal.position : null; };
  return { update, onEvent, reset, setDefenderKit, goalPos, group };
}
