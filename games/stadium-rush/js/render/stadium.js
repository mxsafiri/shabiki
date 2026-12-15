// The stadium: recycled pitch tiles, stands with an instanced animated crowd, floodlight towers,
// LED boards, goals for keeper zones, the players' tunnel at kick-off, and the night sky.
import * as THREE from "three";
import { pitchTexture, centreTexture, boxTexture, ledTexture, glowTexture, flagCanvas } from "./textures.js";

const TILE = 60;           // metres per pitch tile
const SEG = 48;            // metres per stand segment
const STAND_X = 21;        // inner edge of the stands

export function buildStadium(scene, renderer, { quality, home, away }) {
  const group = new THREE.Group(); scene.add(group);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // ---------- Sky dome ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color("#030818") }, mid: { value: new THREE.Color("#0b1a44") }, glow: { value: new THREE.Color("#3a3a6a") } },
    vertexShader: "varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: "uniform vec3 top, mid, glow; varying vec3 v; void main(){ float h = clamp(v.y,0.,1.); vec3 c = mix(mid, top, pow(h,.55)); c += glow * pow(1.-h, 10.) * .8; gl_FragColor = vec4(c,1.); }",
  }));
  sky.renderOrder = -1; group.add(sky);

  // ---------- Pitch ----------
  const pitchMat = new THREE.MeshStandardMaterial({ map: pitchTexture(maxAniso), roughness: 0.92, metalness: 0 });
  const tiles = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(40, TILE), pitchMat);
    m.rotation.x = -Math.PI / 2; m.receiveShadow = quality !== "low"; group.add(m); tiles.push(m);
  }
  // Apron (grass outside the touchlines, darker) and running track under the boards
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(120, 600), new THREE.MeshStandardMaterial({ color: "#1d5a27", roughness: 1 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.02; group.add(apron);
  const centre = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshBasicMaterial({ map: centreTexture(), transparent: true, depthWrite: false }));
  centre.rotation.x = -Math.PI / 2; centre.position.y = 0.01; group.add(centre);

  // ---------- Stands + crowd ----------
  const standMat = new THREE.MeshStandardMaterial({ color: "#141c33", roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: "#0c1226", roughness: 0.6, metalness: 0.4 });
  const ROWS = quality === "low" ? 9 : 14, COLS = quality === "low" ? 38 : 64;
  const fanGeo = (() => {
    const b = new THREE.CapsuleGeometry(0.2, 0.42, 2, 6); b.translate(0, 0.42, 0);
    const h = new THREE.SphereGeometry(0.13, 6, 5); h.translate(0, 0.95, 0);
    return mergeGeos([b, h]);
  })();
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: false });
  const crowdUniforms = { uTime: { value: 0 }, uHype: { value: 0 } };
  crowdMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = crowdUniforms.uTime; sh.uniforms.uHype = crowdUniforms.uHype;
    sh.vertexShader = "uniform float uTime; uniform float uHype;\n" + sh.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      float id = float(gl_InstanceID);
      float ph = fract(sin(id * 12.9898) * 43758.5453) * 6.2831;
      float jump = max(0., sin(uTime * (5. + uHype * 4.) + ph)) * (0.06 + uHype * 0.28);
      transformed.y += jump * (position.y > 0.2 ? 1. : 0.3);
      if (position.y > 0.6 && fract(id * 0.37) < 0.25 + uHype * 0.5) { transformed.y += 0.12 * uHype; }
    `);
  };
  const segments = [];
  const flagGeo = new THREE.PlaneGeometry(3.2, 2, 12, 4); flagGeo.translate(1.6, 0, 0);
  const flagMat = (n) => { const m = new THREE.MeshStandardMaterial({ map: flagCanvas(n.code), side: THREE.DoubleSide, roughness: 0.8 });
    m.onBeforeCompile = (sh) => { sh.uniforms.uTime = crowdUniforms.uTime; sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n float w = position.x / 3.2; transformed.z += sin(position.x * 2.2 - uTime * 6. + modelMatrix[3].z) * 0.35 * w; transformed.y += sin(position.x * 1.5 - uTime * 4.) * 0.1 * w;"); };
    return m; };
  const flagMats = [flagMat(home), flagMat(away)];
  const flagCols = (n) => [n.kit.shirt, n.kit.trim, n.kit.shorts, "#e9e4da", "#2a2f3a"];
  for (const side of [-1, 1]) {
    const nation = side < 0 ? home : away;
    const palette = flagCols(nation).map(c => new THREE.Color(c));
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      // tiered stand: a stepped slab
      const tier = new THREE.Mesh(new THREE.BoxGeometry(30, 1, SEG), standMat);
      tier.position.set(side * (STAND_X + 13.5), 0.9 + 12.1 * 0.4645 - 0.6, 0); tier.rotation.z = side * Math.atan(0.4645); seg.add(tier);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.2, SEG), standMat); wall.position.set(side * (STAND_X + 0.3), 0.6, 0); seg.add(wall);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(22, 0.6, SEG), roofMat); roof.position.set(side * (STAND_X + 12), 17.5, 0); roof.rotation.z = -side * 0.12; seg.add(roof);
      // crowd
      const crowd = new THREE.InstancedMesh(fanGeo, crowdMat, ROWS * COLS);
      const m4 = new THREE.Matrix4(), col = new THREE.Color();
      let k = 0;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const x = side * (STAND_X + 1.4 + r * 1.55), y = 0.9 + r * 0.72, z = -SEG / 2 + (c + 0.5 + ((r % 2) * 0.4)) * (SEG / COLS);
        const s = 0.9 + ((k * 7919) % 13) / 60;
        m4.makeScale(s, s, s); m4.setPosition(x, y, z);
        crowd.setMatrixAt(k, m4);
        const hash = (k * 2654435761) >>> 0;
        col.copy(palette[hash % 10 < 7 ? hash % 3 : 3 + (hash % 2)]);
        col.offsetHSL(0, 0, ((hash >>> 8) % 20 - 10) / 160);
        crowd.setColorAt(k, col); k++;
      }
      crowd.frustumCulled = false;
      seg.add(crowd);
      // banner along the front of the stand in nation colours
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(SEG, 0.7), new THREE.MeshStandardMaterial({ color: nation.kit.shirt, emissive: nation.kit.shirt, emissiveIntensity: 0.25, side: THREE.DoubleSide }));
      banner.position.set(side * (STAND_X + 0.6), 0.55, 0); banner.rotation.y = side * Math.PI / 2; seg.add(banner);
      // big flags waving in the stands
      for (let f = 0; f < (quality === "low" ? 2 : 4); f++) {
        const fl = new THREE.Mesh(flagGeo, flagMats[side < 0 ? 0 : 1]);
        const r = 3 + ((f * 5 + i * 3) % 8);
        fl.position.set(side * (STAND_X + 1.4 + r * 1.55), 2.6 + r * 0.72, -SEG / 2 + (f + 0.5) * SEG / 4);
        fl.rotation.y = side * Math.PI / 2; seg.add(fl);
      }
      group.add(seg); segments.push({ seg, side });
    }
  }

  // ---------- LED boards ----------
  const ledTex = ledTexture(
    ["SHABIKI", "STADIUM RUSH", "RUN THE PITCH", "BEAT THE FANS", `${home.name.toUpperCase()} VS ${away.name.toUpperCase()}`, "REPRESENT YOUR NATION"],
    [{ bg: "#06102a", fg: "#ffd400" }, { bg: "#ffd400", fg: "#06102a" }, { bg: home.kit.shirt, fg: "#ffffff" }, { bg: "#06102a", fg: "#ffffff" }, { bg: away.kit.shirt, fg: "#ffffff" }, { bg: "#0b1f17", fg: "#19c25a" }]);
  ledTex.repeat.set(3, 1);
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
  const boards = [];
  for (const side of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(TILE * 3, 0.9), ledMat);
    b.position.set(side * 19, 0.48, 0); b.rotation.y = -side * Math.PI / 2; group.add(b); boards.push(b);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1, TILE * 3), new THREE.MeshStandardMaterial({ color: "#05070e" }));
    back.position.set(side * 19.1, 0.5, 0); group.add(back); boards.push(back);
  }

  // ---------- Floodlights ----------
  const glow = glowTexture("rgba(255,244,214,1)");
  const glowMat = new THREE.SpriteMaterial({ map: glow, color: "#fff2cf", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const towers = [];
  const towerMat = new THREE.MeshStandardMaterial({ color: "#1b2236", metalness: 0.6, roughness: 0.5 });
  const panelMat = new THREE.MeshBasicMaterial({ color: "#fffbe8", toneMapped: false });
  const beamGeo = new THREE.CylinderGeometry(1.2, 9, 38, 20, 1, true);
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: "varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float rim = pow(abs(dot(vN, vV)), 1.5); gl_FragColor = vec4(vec3(1.,.93,.78) * .07 * vY * rim, 1.); }",
  });
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
    const t = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 34, 8), towerMat); pole.position.y = 17; t.add(pole);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 0.4), towerMat); frame.position.y = 35; frame.rotation.y = side * Math.PI / 2; frame.rotation.x = 0.35; t.add(frame);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.2), panelMat);
      p.position.set(side * -0.25, 34.2 + b * 1.4, -1.6 + a * 1.6); p.rotation.y = -side * Math.PI / 2; t.add(p);
    }
    const s = new THREE.Sprite(glowMat); s.scale.set(26, 26, 1); s.position.set(side * -1, 35, 0); t.add(s);
    if (quality !== "low") { const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(side * -12, 18, 0); beam.rotation.z = side * -0.62; t.add(beam); }
    t.position.set(side * 44, 0, 0);
    group.add(t); towers.push({ t, i, side });
  }

  // ---------- Goals (for keeper zones) ----------
  const goalPool = [];
  const postMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3, emissive: "#ffffff", emissiveIntensity: 0.15 });
  const netMat = new THREE.MeshBasicMaterial({ color: "#ffffff", wireframe: true, transparent: true, opacity: 0.22 });
  const boxMat = new THREE.MeshBasicMaterial({ map: boxTexture(), transparent: true, depthWrite: false });
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const W = 7.32, H = 2.44, R = 0.06;
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 10), postMat); p.position.set(sx * W / 2, H / 2, 0); g.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(R, R, W, 10), postMat); bar.rotation.z = Math.PI / 2; bar.position.y = H; g.add(bar);
    const net = new THREE.Mesh(new THREE.BoxGeometry(W, H, 2.2, 14, 5, 5), netMat); net.position.set(0, H / 2, 1.15); g.add(net);
    const box = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), boxMat); box.rotation.x = -Math.PI / 2; box.rotation.z = Math.PI; box.position.set(0, 0.012, -22); g.add(box);
    g.visible = false; group.add(g); goalPool.push(g);
  }

  // ---------- Players' tunnel at kick-off: concrete mouth, LED lintel, side walls ----------
  const tunnel = new THREE.Group();
  const conc = new THREE.MeshStandardMaterial({ color: "#1a2135", roughness: 0.85, metalness: 0.1 });
  const W = 7, H = 3.6, D = 14;
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.8, H + 0.8, D), conc); w.position.set(sx * (W / 2 + 0.4), (H + 0.8) / 2, -D / 2 - 2); tunnel.add(w); }
  const roofT = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6, 0.8, D), conc); roofT.position.set(0, H + 0.4, -D / 2 - 2); tunnel.add(roofT);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: "#010308" })); back.position.set(0, H / 2, -D - 2); tunnel.add(back);
  const lintelTex = ledTexture(["SHABIKI", "STADIUM RUSH"], [{ bg: "#06102a", fg: "#ffd400" }, { bg: "#ffd400", fg: "#06102a" }]);
  lintelTex.repeat.set(0.5, 1);
  const lintel = new THREE.Mesh(new THREE.PlaneGeometry(W + 1.6, 0.8), new THREE.MeshBasicMaterial({ map: lintelTex, toneMapped: false }));
  lintel.position.set(0, H + 0.4, -1.99); lintel.rotation.y = Math.PI; tunnel.add(lintel);
  const lintelF = lintel.clone(); lintelF.rotation.y = 0; lintelF.position.z = -1.98; tunnel.add(lintelF);
  const strip = new THREE.MeshBasicMaterial({ color: "#ffd400", toneMapped: false });
  for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, H, 0.08), strip); st.position.set(sx * W / 2, H / 2, -1.95); tunnel.add(st); }
  // light spilling out of the tunnel onto the grass
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(W, 9), new THREE.MeshBasicMaterial({ map: glowTexture("rgba(255,230,170,.55)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  spill.rotation.x = -Math.PI / 2; spill.position.set(0, 0.02, 1.5); tunnel.add(spill);
  // fake volumetric beams under each floodlight
  group.add(tunnel);

  return {
    group, crowdUniforms,
    update(z, time, hype) {
      const base = Math.floor(z / TILE) * TILE;
      tiles.forEach((m, i) => { m.position.z = base + (i - 1) * TILE + TILE / 2; });
      apron.position.z = z + 100;
      const cz = Math.floor((z + 20) / 105) * 105 + 52;   // a halfway line every 105 m
      centre.position.z = cz;
      const sb = Math.floor(z / SEG) * SEG;
      segments.forEach(({ seg }, i) => { seg.position.z = sb + ((i % 4) - 1) * SEG + SEG / 2; });
      towers.forEach(({ t, i }) => { t.position.z = Math.floor(z / 60) * 60 + (i - 1) * 60 + 30; });
      boards.forEach(b => { b.position.z = z + TILE * 0.8; });
      ledTex.offset.x = (time * 0.05) % 1;
      sky.position.set(0, 0, z);
      crowdUniforms.uTime.value = time; crowdUniforms.uHype.value = hype;
      tunnel.visible = z < 60;
    },
    placeGoals(goalZs) {
      goalPool.forEach((g, i) => { if (i < goalZs.length) { g.visible = true; g.position.z = goalZs[i] + 0.3; } else g.visible = false; });
    },
  };
}

// Tiny BufferGeometry merge (positions, normals, uvs, indices), so the crowd is one draw call per segment
function mergeGeos(geos) {
  const pos = [], nor = [], uv = [], idx = [];
  let off = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
    const ix = g.index ? g.index.array : [...Array(p.count).keys()];
    for (const i of ix) idx.push(i + off);
    off += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}
