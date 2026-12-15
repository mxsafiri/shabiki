// Floodlit stadium that follows the runner: pitch with mowing stripes, stands with an instanced
// crowd in both nations' colours, LED boards, floodlight towers, tunnel mouth and goal frames.
// The stand block repeats every SEG metres and snaps forward, so the stadium never ends.
import * as THREE from "three";
import { LANE_W } from "../shared/course.mjs";

const SEG = 24;            // repeat length of stands, boards and floodlights
const SEGS = 11;           // how many repeats are built (about 260 m)

function canvasTex(w, h, draw, { repeat = null, aniso = 8 } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

export function createStadium(renderer, quality) {
  const group = new THREE.Group();
  const moving = new THREE.Group();          // the repeating block
  group.add(moving);
  const uniforms = { uTime: { value: 0 }, uCheer: { value: 0 } };

  // ---------- Pitch ----------
  // Real grass detail (Poly Haven scan, recoloured) with mowing stripes and a sheen added in the shader
  const loader = new THREE.TextureLoader();
  const tile = (url, srgb) => {
    const t = loader.load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24, 192);
    t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const pitchMat = new THREE.MeshStandardMaterial({
    map: tile("/assets/rush/tex/pitch_grass.jpg", true), normalMap: tile("/assets/rush/tex/pitch_normal.jpg"),
    roughnessMap: tile("/assets/rush/tex/pitch_rough.jpg"), roughness: 1, metalness: 0, normalScale: new THREE.Vector2(0.55, 0.55),
  });
  pitchMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWorldP;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWorldP;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        float band = mod(floor(vWorldP.z / 5.5), 2.0);                       // mowing stripes, 5.5 m wide
        float edge = smoothstep(0.0, 0.25, abs(fract(vWorldP.z / 5.5) - 0.5) * 2.0);
        diffuseColor.rgb *= mix(0.84, 1.08, band) * mix(0.97, 1.0, edge);
        float wear = smoothstep(2.6, 0.0, abs(vWorldP.x)) * 0.06;           // lightly worn running channel
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.05, 0.85), wear);`);
  };
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(60, 480), pitchMat);
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true;
  const pitchGroup = new THREE.Group(); pitchGroup.add(pitch); group.add(pitchGroup);

  // Chalk: touchlines of the running area and faint lane guides
  const chalk = new THREE.MeshBasicMaterial({ color: 0xf4f7f2, transparent: true, opacity: 0.85 });
  const lineGeo = new THREE.PlaneGeometry(0.12, 480);
  for (const x of [-LANE_W * 1.62, LANE_W * 1.62]) { const l = new THREE.Mesh(lineGeo, chalk); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.012, 0); pitchGroup.add(l); }
  const guide = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13 });
  for (const x of [-LANE_W / 2, LANE_W / 2]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 480), guide); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.011, 0); pitchGroup.add(l); }

  // ---------- Stands (one SEG-long module, repeated) ----------
  const concrete = new THREE.MeshStandardMaterial({ color: 0x1d2640, roughness: 0.85 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x16203a, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0b1024, roughness: 0.5, metalness: 0.4 });
  const ROWS = quality.crowdRows, STEP_H = 0.75, STEP_D = 1.05, X0 = 12.5;
  const steps = new THREE.BoxGeometry(STEP_D, STEP_H, SEG);
  for (const side of [-1, 1]) {
    for (let r = 0; r < ROWS; r++) {
      const s = new THREE.Mesh(steps, r % 2 ? seatMat : concrete);
      s.position.set(side * (X0 + r * STEP_D), 0.6 + r * STEP_H, 0);
      s.receiveShadow = false;
      for (let k = 0; k < SEGS; k++) { const c = s.clone(); c.position.z = -k * SEG; moving.add(c); }
    }
    // back wall + roof canopy
    const wallH = 2 + ROWS * STEP_H;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, wallH + 3, SEG), concrete);
    wall.position.set(side * (X0 + ROWS * STEP_D + 0.6), (wallH + 3) / 2, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(ROWS * STEP_D + 3, 0.35, SEG), roofMat);
    roof.position.set(side * (X0 + (ROWS * STEP_D) / 2), wallH + 3.2, 0); roof.rotation.z = side * -0.09;
    for (let k = 0; k < SEGS; k++) { const w = wall.clone(); w.position.z = -k * SEG; moving.add(w); const rf = roof.clone(); rf.position.z = -k * SEG; moving.add(rf); }
  }

  // ---------- Crowd (instanced; bounces in a vertex shader) ----------
  const fanGeo = (() => {
    const b = new THREE.CapsuleGeometry(0.2, 0.42, 3, 6); b.translate(0, 0.5, 0);
    const h = new THREE.SphereGeometry(0.15, 8, 6); h.translate(0, 1.05, 0);
    const arm = new THREE.CapsuleGeometry(0.06, 0.4, 2, 4); arm.translate(0.25, 1.0, 0); arm.rotateZ(0.0);
    const merged = mergeGeos([b, h, arm]);
    return merged;
  })();
  const fanMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: false });
  fanMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime; sh.uniforms.uCheer = uniforms.uCheer;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime; uniform float uCheer;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.63;
        float speed = 5.0 + 6.0 * uCheer;
        float hop = max(0.0, sin(uTime * speed + ph)) * (0.12 + 0.28 * uCheer);
        transformed.y += hop;
        if (position.y > 0.8 && position.x > 0.15) { transformed.y += (0.35 + 0.25 * sin(uTime * 9.0 + ph)) * uCheer; }`)
      .replace("#include <color_vertex>", `#include <color_vertex>
        // Two-tone fans: skin on head and arms, shirt colour on the body; stands are lit by spill, so dimmer
        float hh = fract(sin((instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.63) * 12.9898) * 43758.5453);
        vec3 skin = mix(vec3(0.16, 0.09, 0.05), vec3(0.42, 0.26, 0.16), hh);
        if (position.y > 0.9 || position.x > 0.2) vColor.rgb = skin;
        vColor.rgb *= 0.55 + 0.25 * fract(hh * 7.13);`);
  };
  const perRow = Math.floor(SEG / 0.62);
  const count = 2 * ROWS * perRow * SEGS;
  const crowd = new THREE.InstancedMesh(fanGeo, fanMat, count);
  crowd.frustumCulled = false;
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  let i = 0;
  const crowdSlots = [];      // remember side per instance for recolouring
  for (let k = 0; k < SEGS; k++) for (const side of [-1, 1]) for (let r = 0; r < ROWS; r++) for (let s = 0; s < perRow; s++) {
    const empty = ((k * 131 + r * 17 + s * 7) % 11) === 0;
    const x = side * (X0 + r * STEP_D - 0.1), y = 0.95 + r * STEP_H, z = -k * SEG + SEG / 2 - 0.3 - s * 0.62 + (r % 2) * 0.2;
    m4.makeRotationY(side < 0 ? -Math.PI / 2 : Math.PI / 2);
    m4.setPosition(x, empty ? -50 : y, z);
    const sc = 0.88 + ((s * 37 + r * 11) % 10) / 40;
    m4.scale(new THREE.Vector3(sc, sc, sc));
    crowd.setMatrixAt(i, m4); crowd.setColorAt(i, col.set(0xffffff)); crowdSlots.push(side); i++;
  }
  moving.add(crowd);

  function setCrowdColors(left, right) {
    // left/right: arrays of hex colours. Mix in skin tones and a few neutral shirts.
    const skins = [0x5a3a26, 0x7a4d33, 0x3e2719];
    for (let n = 0; n < count; n++) {
      const pal = crowdSlots[n] < 0 ? left : right;
      const h = (n * 2654435761) >>> 0;
      const pickC = (h % 9) === 0 ? 0xdfe6ee : (h % 13) === 0 ? skins[h % 3] : pal[h % pal.length];
      crowd.setColorAt(n, col.set(pickC));
    }
    crowd.instanceColor.needsUpdate = true;
  }

  // ---------- LED boards ----------
  const boardTex = canvasTex(1024, 64, (x, w, h) => {
    x.fillStyle = "#05070f"; x.fillRect(0, 0, w, h);
    const msgs = ["SHABIKI", "RUN THE PITCH", "STADIUM RUSH", "BEAT THE FANS", "REPRESENT YOUR NATION"];
    let px = 10;
    x.font = "800 38px Unbounded, Archivo, Arial Black, sans-serif"; x.textBaseline = "middle";
    msgs.forEach((m, k) => { x.fillStyle = k % 2 ? "#ffd400" : "#ffffff"; x.fillText(m, px, h / 2 + 2); px += x.measureText(m).width + 46; x.fillStyle = "#19c25a"; x.fillRect(px - 30, h / 2 - 5, 10, 10); });
  }, { repeat: [1, 1] });
  boardTex.wrapS = THREE.RepeatWrapping;
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, color: 0xc8c8c8 });
  const boardGeo = new THREE.BoxGeometry(0.15, 0.9, SEG - 0.2);
  // UVs so the texture runs along the length on the inner face
  for (const side of [-1, 1]) for (let k = 0; k < SEGS; k++) {
    const b = new THREE.Mesh(boardGeo, [concrete, boardMat, concrete, concrete, concrete, concrete].map((m, f) => (f === (side < 0 ? 0 : 1) ? boardMat : concrete)));
    b.position.set(side * 7.6, 0.45, -k * SEG); moving.add(b);
  }

  // ---------- Floodlights ----------
  const glowTex = canvasTex(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, "rgba(255,255,240,1)"); g.addColorStop(0.25, "rgba(255,246,210,0.55)"); g.addColorStop(1, "rgba(255,240,200,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a3350, metalness: 0.6, roughness: 0.4 });
  const panelMat = new THREE.MeshBasicMaterial({ color: 0xfffbe8, toneMapped: false });
  for (let k = 0; k < SEGS; k += 2) for (const side of [-1, 1]) {
    const x = side * (X0 + ROWS * STEP_D + 2.5), z = -k * SEG;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 26, 8), poleMat); pole.position.set(x, 13, z); moving.add(pole);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.4, 4.2), panelMat); panel.position.set(x - side * 0.4, 26.5, z); panel.rotation.z = side * 0.35; moving.add(panel);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff4d6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(18, 18, 1); glow.position.set(x - side * 1.2, 26.5, z); moving.add(glow);
  }

  // Light beams (cheap additive cones) and haze for atmosphere
  if (quality.beams) {
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.016, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (let k = 0; k < SEGS; k += 4) for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(9, 30, 16, 1, true), beamMat);
      beam.position.set(side * 10, 13, -k * SEG - 6); beam.rotation.z = side * -0.55; moving.add(beam);
    }
  }

  // ---------- Sky ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {},
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 top = vec3(0.016,0.03,0.09); vec3 hor = vec3(0.09,0.12,0.26);
      vec3 c = mix(hor, top, smoothstep(-0.05, 0.55, h)); c += vec3(0.25,0.22,0.12) * pow(max(0.0, 1.0 - abs(h - 0.06) * 6.0), 3.0) * 0.35; gl_FragColor = vec4(c, 1.0); }`,
  }));
  group.add(sky);

  // ---------- Tunnel mouth behind the start line ----------
  const tunnel = new THREE.Group();
  const tunMat = new THREE.MeshStandardMaterial({ color: 0x101830, roughness: 0.6 });
  const arch = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.7, 10, 24, Math.PI), tunMat); arch.position.set(0, 0, 0); tunnel.add(arch);
  const tunInside = new THREE.Mesh(new THREE.CircleGeometry(4.0, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x03050c }));
  tunInside.position.z = -0.2; tunnel.add(tunInside);
  const signTex = canvasTex(512, 96, (x, w, h) => { x.fillStyle = "#0b1530"; x.fillRect(0, 0, w, h); x.fillStyle = "#ffd400"; x.font = "800 50px Unbounded, Archivo, Arial Black, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("STADIUM RUSH", w / 2, h / 2 + 3); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false })); sign.position.set(0, 5.9, 0.4); tunnel.add(sign);
  tunnel.position.set(0, 0, 9); tunnel.rotation.y = Math.PI;
  group.add(tunnel);

  // ---------- Goal frames for goalkeeper zones (pooled) ----------
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.1 });
  const netMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.35 });
  function makeGoal() {
    const g = new THREE.Group(); const W = 7.32, H = 2.44, r = 0.07;
    const post = new THREE.CylinderGeometry(r, r, H, 10);
    const l = new THREE.Mesh(post, postMat); l.position.set(-W / 2, H / 2, 0); g.add(l);
    const rr = l.clone(); rr.position.x = W / 2; g.add(rr);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, W, 10), postMat); bar.rotation.z = Math.PI / 2; bar.position.y = H; g.add(bar);
    const net = new THREE.Mesh(new THREE.BoxGeometry(W, H, 2, 14, 6, 4), netMat); net.position.set(0, H / 2, -1); g.add(net);
    // penalty box chalk
    const box = new THREE.Group();
    const seg = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), chalk); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.013, z); box.add(m); };
    seg(16, 0.12, 0, 16.5); seg(0.12, 16.5, -8, 8.25); seg(0.12, 16.5, 8, 8.25); seg(W + 4, 0.12, 0, 5.5); seg(0.12, 5.5, -(W + 4) / 2, 2.75); seg(0.12, 5.5, (W + 4) / 2, 2.75);
    g.add(box);
    return g;
  }
  const goals = [makeGoal(), makeGoal()];
  goals.forEach((g) => { g.visible = false; group.add(g); });

  // ---------- Update ----------
  let boardOff = 0;
  function update(dPlayer, dt, t) {
    uniforms.uTime.value = t;
    uniforms.uCheer.value += ((cheerTarget > 0 ? 1 : 0) - uniforms.uCheer.value) * Math.min(1, dt * 4);
    if (cheerTarget > 0) cheerTarget -= dt;
    const zP = -dPlayer;
    moving.position.z = Math.floor(dPlayer / SEG) * -SEG + SEG * 2;   // keep the block around the runner
    pitchGroup.position.z = Math.floor(dPlayer / 40) * -40 - 160;   // stripes repeat every 40 m
    sky.position.set(0, 0, zP);
    boardOff = (boardOff + dt * 0.08) % 1; boardTex.offset.x = boardOff;
  }
  let cheerTarget = 0;
  const cheer = (sec = 2) => { cheerTarget = Math.max(cheerTarget, sec); };

  return { group, update, setCrowdColors, cheer, goals, tunnel };
}

// Minimal geometry merge (positions, normals, uvs; all non-indexed) to avoid an addon import
function mergeGeos(list) {
  const parts = list.map((g) => g.index ? g.toNonIndexed() : g);
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return out;
}
