// Realistic footballers: Mixamo characters (Bryce runs, Shannon defends and keeps goal) driven by motion-captured clips.
// Every character shares the mixamorig skeleton, so one set of clips (anims.glb) plays on all of them.
// Kits are recoloured per nation in code. If the files fail to load, the procedural footballer is used.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { createFootballer as createProcedural } from "./footballer.mjs";

const BASE = "/assets/rush/";
const lib = { ready: false, chars: {}, clips: {}, enabled: { player: true, defender: true, keeper: true, ghost: true } };

// Which meshes take kit colours, per character (others keep their own textures: skin, hair, boots)
const KIT_PARTS = {
  player: { shirt: /_Shirt$/, shorts: /_Shorts$/, boots: /_Sneakers$/ },
  defender: { shirt: /_Shirt$/, shorts: /_Shorts$/, socks: /_Socks$/, boots: /_Shoes$/ },
};

// Clip timing windows (seconds inside each clip) mapped onto the game's own timings
const WIN = {
  jump: [0.66, 1.04],       // take-off to peak (the clip ends in the air)
  slide: [0.12, 1.34],      // drop, slide, back up
  skill: [0.05, 1.2],
  tackle: [0.05, 1.0],
  dive: [0.95, 2.1],        // dive and land of the diving save
};

function loadGLB(loader, url) { return new Promise((res, rej) => loader.load(url, res, undefined, rej)); }

// Clean up what FBX conversion leaves on materials: hair cards need alpha testing, not blending.
function fixMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;                       // skinned bounds don't follow the animation
    const m = o.material;
    if (/hair|lash/i.test(o.name) || /hair/i.test(m.name)) {
      m.transparent = false; m.opacity = 1; m.alphaTest = 0.4; m.side = THREE.DoubleSide; m.depthWrite = true;
    } else { m.transparent = false; m.opacity = 1; m.alphaTest = 0; }
    m.roughness = Math.max(0.55, m.roughness ?? 0.7); m.metalness = 0;
    if (/Eyelashes/i.test(o.name)) o.visible = false; // too fine to read at game distance
  });
}

/** Load the three characters and the shared clips. Resolves false (and keeps procedural ones) on failure. */
export async function loadCharacters(quality = {}) {
  if (lib.ready) return true;
  try {
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const [player, defender, anims] = await Promise.all(["player", "defender", "anims"].map((n) => loadGLB(loader, `${BASE}${n}.glb`)));
    for (const [k, g] of Object.entries({ player, defender })) { fixMaterials(g.scene); lib.chars[k] = g.scene; }
    for (const c of anims.animations) {
      // Keep only rotations, plus the hips' position, so clips fit every body
      c.tracks = c.tracks.filter((t) => t.name.endsWith(".quaternion") || /Hips\.position$/.test(t.name));
      if (c.name === "jump") {                       // the game lifts the body itself: cap the clip's own rise
        const t = c.tracks.find((x) => /Hips\.position$/.test(x.name));
        for (let i = 1; i < t.values.length; i += 3) t.values[i] = Math.min(t.values[i], 0.9);
      }
      lib.clips[c.name] = c;
    }
    // Budget phones: realistic runner, lighter procedural figures for everyone else
    if (quality.tier === 0) { lib.enabled.defender = false; lib.enabled.keeper = false; lib.enabled.ghost = false; }
    lib.ready = true;
    return true;
  } catch (e) {
    console.warn("Stadium Rush: realistic players unavailable, using built-in figures", e);
    return false;
  }
}

export const charactersReady = () => lib.ready;

function kitMaterial(src, color, { keepNormal = true, ghost = false } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color), roughness: 0.62, metalness: 0,
    normalMap: keepNormal ? src.normalMap : null, normalScale: src.normalScale ? src.normalScale.clone() : undefined,
    transparent: ghost, opacity: ghost ? 0.5 : 1, depthWrite: !ghost,
  });
  m.name = src.name + "_kit";
  return m;
}

// Shirt number on the upper back: a small decal riding on the upper-spine bone
const numTex = new Map();
function numberTexture(num, fg, edge) {
  const key = `${num}|${fg}|${edge}`;
  if (numTex.has(key)) return numTex.get(key);
  const c = document.createElement("canvas"); c.width = 128; c.height = 128;
  const x = c.getContext("2d");
  x.font = "900 96px Unbounded, Archivo, Arial Black, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.lineJoin = "round"; x.lineWidth = 10; x.strokeStyle = edge; x.strokeText(String(num), 64, 70);
  x.fillStyle = fg; x.fillText(String(num), 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  numTex.set(key, t); return t;
}
const numGeo = new THREE.PlaneGeometry(0.24, 0.24);
function contrast(hex) { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.55 ? "#111111" : "#ffffff"; }
function addNumber(model, kit, ghost, charKey) {
  let spine = null; model.traverse((o) => { if (o.isBone && /Spine2$/.test(o.name)) spine = o; });
  if (!spine) return;
  const fg = kit.trim && kit.trim.toLowerCase() !== kit.shirt.toLowerCase() ? kit.trim : contrast(kit.shirt);
  const m = new THREE.MeshStandardMaterial({ map: numberTexture(kit.number, fg, contrast(fg) === "#111111" ? "rgba(0,0,0,0.35)" : "rgba(255,255,255,0.25)"), transparent: true, opacity: ghost ? 0.5 : 1, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const n = new THREE.Mesh(numGeo, m);
  const at = NUM_POS[charKey]; n.position.set(0, at.y, at.z); n.rotation.y = Math.PI;   // the character faces +Z, so the back is -Z
  n.renderOrder = 2;
  spine.add(n);
}
// Multiplied over the light scanned skin texture: deep to warm brown
const SKIN_TINTS = ["#6e4d3a", "#5e4130", "#7d5842", "#53392b", "#8a6449", "#634634"];
const NUM_POS = { player: { y: -0.05, z: -0.15 }, defender: { y: 0.02, z: -0.14 } };   // centre of the upper back, per body

function createReal(kind, kit) {
  // Shannon plays defenders and the keeper (in the keeper's own kit); Bryce is the runner and opponents
  const charKey = kind === "ghost" || kind === "player" ? "player" : "defender";
  const root = new THREE.Group();
  const model = cloneSkinned(lib.chars[charKey]);
  root.add(model);
  const ghost = !!kit.ghost;

  // Kit colours: flat nation colours replace the textured shirt and shorts (no logos, no denim)
  const parts = KIT_PARTS[charKey];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !ghost;
    let col = null;
    if (parts.shirt.test(o.name)) col = kit.shirt;
    else if (parts.shorts.test(o.name)) col = kit.shorts;
    else if (parts.socks && parts.socks.test(o.name)) col = kit.socks || kit.shirt;
    else if (parts.boots && parts.boots.test(o.name)) col = kit.boots || "#111214";
    if (col) o.material = kitMaterial(o.material, col, { ghost });
    else if (/_Body/i.test(o.name)) {                // African skin tones: tint the scanned skin, varied by shirt number
      o.material = o.material.clone(); o.material.color.set(SKIN_TINTS[(kit.number ?? 7) % SKIN_TINTS.length]);
      if (ghost) { o.material.transparent = true; o.material.opacity = 0.5; o.material.depthWrite = false; }
    } else if (/hair/i.test(o.name)) {               // black hair
      o.material = o.material.clone(); o.material.color.set("#2a211c");
      if (ghost) { o.material.transparent = true; o.material.opacity = 0.5; o.material.depthWrite = false; }
    } else if (ghost) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.5; o.material.depthWrite = false; }
  });

  if (kit.number != null) addNumber(model, kit, ghost, charKey);

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  const act = (name) => {
    if (!actions[name]) { const c = lib.clips[name]; if (!c) return null; actions[name] = mixer.clipAction(c); }
    return actions[name];
  };
  let cur = null, curName = "", modeT = 0, lastMode = "";
  function play(name, { fade = 0.15, once = false, timeScale = 1 } = {}) {
    const a = act(name); if (!a) return null;
    a.timeScale = timeScale;
    if (curName === name) return a;
    a.reset(); a.enabled = true; a.setEffectiveWeight(1);
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once;
    a.play();
    if (cur) cur.crossFadeTo(a, fade, false);
    cur = a; curName = name;
    return a;
  }
  // Drive a clip by time instead of letting it run (keeps it in step with the game's own timing)
  function scrub(name, clipT, fade = 0.08) {
    const a = play(name, { fade, once: true, timeScale: 0 });
    if (a) a.time = Math.max(0, Math.min(a.getClip().duration - 0.001, clipT));
  }
  const win = (w, k) => w[0] + (w[1] - w[0]) * Math.max(0, Math.min(1, k));

  /** Same contract as the procedural footballer: pose({ mode, t, dt, dir, speed, boost }) */
  function pose({ mode = "run", t = 0, dt = 1 / 60, dir = 0, speed = 14, boost = false } = {}) {
    if (mode !== lastMode) { modeT = 0; lastMode = mode; } else modeT += dt;
    model.scale.x = 1;
    switch (mode) {
      case "run": {
        const clip = boost ? "sprint" : "run";
        play(clip, { timeScale: Math.max(0.8, Math.min(1.45, speed / (boost ? 20 : 15))) });
        break;
      }
      case "jump": scrub("jump", win(WIN.jump, modeT / 0.34)); break;
      case "slide": scrub("slide", win(WIN.slide, modeT / 0.75), 0.06); break;
      case "skill": scrub("skill", win(WIN.skill, t / 0.55), 0.06); break;
      case "stumble": play("stumble", { once: true, timeScale: 1.3, fade: 0.08 }); break;
      case "kick": scrub("kick", Math.min(1.49, t), 0.1); break;                 // t: seconds into the clip
      case "celebrate": play("celebrate", { fade: 0.3 }); break;
      case "idle": play(kind === "keeper" ? "keeper_idle" : "idle", { fade: 0.3 }); break;
      case "standDefend": play(kind === "keeper" ? "keeper_idle" : "defend", { fade: 0.2 }); break;
      case "strafe": play(dir < 0 ? "defend_left" : "defend_right", { fade: 0.15 }); break;
      case "tackle": scrub("tackle", win(WIN.tackle, modeT / 0.7), 0.1); break;
      case "keeper": play("keeper_idle", { fade: 0.2 }); break;
      case "dive": {
        model.scale.x = dir < 0 ? -1 : 1;              // the clip dives one way: mirror it for the other
        scrub("keeper_dive", win(WIN.dive, t / 0.9), 0.06);
        break;
      }
      default: play("run");
    }
    mixer.update(dt);
  }

  return { root, pose, real: true };
}

/** kind: "player" | "defender" | "keeper" | "ghost" */
export function makeFootballer(kind, kit) {
  if (lib.ready && lib.enabled[kind]) return createReal(kind, kit);
  return createProcedural(kit);
}
