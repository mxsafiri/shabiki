// Converts the Mixamo FBX files in assets/rush/source/ into what Stadium Rush loads:
//   assets/rush/anims.glb          every move, on one shared mixamorig skeleton (no mesh)
//   assets/rush/<character>.glb    player / defender / keeper skinned meshes, when present
// Root motion: the hips' sideways (X) and forward (Z) movement is flattened to the first frame,
// height (Y) is kept, so jumps and slides still rise and drop while the game moves the runner.
// Run: node scripts/convert-rush-assets.mjs   (needs the devDependencies; output is committed)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt, prune, dedup, resample, textureCompress } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const SRC = path.join(root, "assets", "rush", "source"), OUT = path.join(root, "assets", "rush");
const FBX2GLTF = path.join(path.dirname(require.resolve("fbx2gltf/package.json")), "bin", os.type(), os.type() === "Windows_NT" ? "FBX2glTF.exe" : "FBX2glTF");

// Clip name in the game ← file names accepted (our list, or Mixamo's own titles)
const CLIPS = {
  run: ["run", "Running"], sprint: ["sprint", "Sprint"], dribble: ["dribble", "Dribble"],
  jump: ["jump", "Standing Jump Running", "Running Jump"], slide: ["slide", "Running Slide"],
  stumble: ["stumble", "Jogging Stumble"], skill: ["skill", "Soccer Spin"], kick: ["kick", "Soccer Penalty Kick"],
  celebrate: ["celebrate", "Victory"], idle: ["idle", "Offensive Idle"],
  keeper_idle: ["keeper_idle", "Goalkeeper Idle"], keeper_dive: ["keeper_dive", "Goalkeeper Diving Save"],
  tackle: ["tackle", "Soccer Tackle"], defend: ["defend", "Standing Block Idle"],
  defend_left: ["defend_left", "Jog Strafe Left"], defend_right: ["defend_right", "Jog Strafe Right"],
};
const CHARACTERS = ["player", "defender"];   // Shannon (defender.glb) also plays the keeper

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rush-"));
const files = fs.readdirSync(SRC).filter((f) => f.toLowerCase().endsWith(".fbx"));
const find = (names) => files.find((f) => names.some((n) => f.toLowerCase() === `${n.toLowerCase()}.fbx`));
// Mixamo numbers the bone prefix per character (mixamorig:, mixamorig10:, …): normalise to mixamorig:
const bone = (name) => name.replace(/^mixamorig\d*:/, "mixamorig:");
async function toDoc(file) {
  const out = path.join(tmp, path.basename(file, path.extname(file)).replace(/\W+/g, "_"));
  execFileSync(FBX2GLTF, ["--binary", "--input", path.join(SRC, file), "--output", out], { stdio: "pipe" });
  const doc = await io.read(out + ".glb");
  for (const n of doc.getRoot().listNodes()) n.setName(bone(n.getName()));
  return doc;
}

await MeshoptEncoder.ready;
const report = [];
let base = null, baseNodes = null;
for (const [clip, names] of Object.entries(CLIPS)) {
  const file = find(names);
  if (!file) { report.push(`${clip.padEnd(13)} missing`); continue; }
  const doc = await toDoc(file);
  const anim = doc.getRoot().listAnimations()[0];
  // Flatten hips X/Z
  for (const ch of anim.listChannels()) {
    if (ch.getTargetPath() !== "translation" || !/Hips$/.test(ch.getTargetNode().getName())) continue;
    const out = ch.getSampler().getOutput(), a = out.getArray().slice();
    const n = a.length / 3, before = a[(n - 1) * 3 + 2] - a[2];
    for (let i = 1; i < n; i++) { a[i * 3] = a[0]; a[i * 3 + 2] = a[2]; }
    out.setArray(a);
    report.push(`${clip.padEnd(13)} ${file.padEnd(28)} ${anim.listSamplers()[0].getInput().getMax([])[0].toFixed(2)}s  forward drift ${before.toFixed(2)} m → 0`);
  }
  if (!base) { base = doc; baseNodes = new Map(base.getRoot().listNodes().map((n) => [n.getName(), n])); anim.setName(clip); continue; }
  // Copy this clip onto the shared skeleton in the base document
  const dst = base.createAnimation(clip), buf = base.getRoot().listBuffers()[0];
  for (const ch of anim.listChannels()) {
    const node = baseNodes.get(ch.getTargetNode().getName()); if (!node) continue;
    const s = ch.getSampler();
    const input = base.createAccessor().setType("SCALAR").setArray(s.getInput().getArray().slice()).setBuffer(buf);
    const output = base.createAccessor().setType(s.getOutput().getType()).setArray(s.getOutput().getArray().slice()).setBuffer(buf);
    const sampler = base.createAnimationSampler().setInput(input).setOutput(output).setInterpolation(s.getInterpolation());
    dst.addSampler(sampler).addChannel(base.createAnimationChannel().setTargetNode(node).setTargetPath(ch.getTargetPath()).setSampler(sampler));
  }
}
if (!base) throw new Error("No animation files found in assets/rush/source");
await base.transform(resample(), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(path.join(OUT, "anims.glb"), base);

for (const c of CHARACTERS) {
  const file = find([c]);
  if (!file) { report.push(`${c.padEnd(13)} character missing`); continue; }
  const doc = await toDoc(file);
  for (const a of doc.getRoot().listAnimations()) a.dispose();
  let sharp = null; try { sharp = (await import("sharp")).default; } catch { /* textures stay as they are */ }
  await doc.transform(dedup(), prune(), ...(sharp ? [textureCompress({ encoder: sharp, targetFormat: "webp", resize: [1024, 1024] })] : []), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(path.join(OUT, `${c}.glb`), doc);
  report.push(`${c.padEnd(13)} ${file} → ${c}.glb`);
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(report.join("\n"));
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith(".glb"))) console.log(`${f}: ${Math.round(fs.statSync(path.join(OUT, f)).size / 1024)} KB`);
