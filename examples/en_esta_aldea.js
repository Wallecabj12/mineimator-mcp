// Example: "En esta aldea..." — a short in the style of the viral "En este pueblo" videos.
// Built through the MCP server, like an agent would. Usage: node examples/en_esta_aldea.js
//
// Guion (24 fps, ~23 s, 1080x1920). The narration ("En esta aldea, si Steve estornuda...")
// is meant to be added as voice-over/captions in the video editor:
//   0  - 71   Plano aéreo de la aldea.
//   72 - 167  Primer plano: Steve estornuda.
//   168- 263  Contrapicado: los aldeanos salen volando.
//   264- 359  El golem corre hacia cámara y los atrapa.
//   360- 455  Llegan las gallinas y Steve les paga una esmeralda.
//   456- 551  Steve mira a cámara: nadie sabe por qué.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const client = new Client({ name: "example", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(here, "..", "src", "index.js")] }));

async function call(name, args) {
  const r = await client.callTool({ name, arguments: args });
  const text = r.content?.[0]?.text ?? "";
  if (r.isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text);
}

const P = "En esta aldea";
const info = await call("mineimator_info", {});
const dir = path.join(info.projects_dir, P);
if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true });
await call("create_project", { name: P, author: "Mine-imator MCP", width: 1080, height: 1920, tempo: 24, description: "En esta aldea, si Steve estornuda..." });

const B = 16; // one block
const deg = Math.PI / 180;
const yawTo = (from, to) => Math.atan2(to[0] - from[0], to[2] - from[2]) / deg;
const kf = [];
const K = (timeline, frame, o = {}) => kf.push({ timeline, frame, ...o });

// ------------------------------------------------------------ escenario
await call("set_background", { project: P, settings: { sky_time: -35, sky_clouds_show: true } });
// The default Mine-imator ground is already grass, so no floor block is needed.
await call("add_folder", { project: P, name: "Aldea" });

const houses = [
  { name: "Casa 1", at: [-9, 0, -9], wall: "oak", roof: "dark_oak" },
  { name: "Casa 2", at: [4, 0, -11], wall: "birch", roof: "spruce" },
  { name: "Casa 3", at: [-11, 0, 3], wall: "spruce", roof: "dark_oak" },
];
const blk = (name, block, state, repeat, at, extra = {}) =>
  call("add_block", { project: P, parent: "Aldea", name, block, state, ...(repeat ? { repeat } : {}), corner: [at[0] * B, at[1] * B, at[2] * B], ...extra });
// Corner posts share faces with the walls; a tiny scale-up avoids flickering (z-fighting).
const post = { scale: [1.02, 1, 1.02] };
for (const h of houses) {
  const [x, , z] = h.at;
  await blk(`${h.name} base`, "cobblestone", {}, [5, 1, 5], [x, 0, z]);
  await blk(`${h.name} paredes`, "planks", { variant: h.wall }, [5, 3, 5], [x, 1, z]);
  await blk(`${h.name} esquinas`, "log", { variant: "oak" }, [1, 4, 1], [x, 0, z], post);
  await blk(`${h.name} esquinas 2`, "log", { variant: "oak" }, [1, 4, 1], [x + 4, 0, z], post);
  await blk(`${h.name} esquinas 3`, "log", { variant: "oak" }, [1, 4, 1], [x, 0, z + 4], post);
  await blk(`${h.name} esquinas 4`, "log", { variant: "oak" }, [1, 4, 1], [x + 4, 0, z + 4], post);
  // Stepped roof
  await blk(`${h.name} techo`, "planks", { variant: h.roof }, [7, 1, 7], [x - 1, 4, z - 1]);
  await blk(`${h.name} techo 2`, "planks", { variant: h.roof }, [5, 1, 5], [x, 5, z]);
  await blk(`${h.name} techo 3`, "planks", { variant: h.roof }, [3, 1, 3], [x + 1, 6, z + 1]);
  // Door in front of the house (+z side), two halves
  await blk(`${h.name} puerta`, "door", { variant: h.wall, facing: "west", half: "lower", hinge: "left" }, null, [x + 2, 0, z + 5]);
  await blk(`${h.name} puerta 2`, "door", { variant: h.wall, facing: "west", half: "upper", hinge: "left" }, null, [x + 2, 1, z + 5]);
}
const trees = [[9, 0, 6], [-4, 0, 9], [11, 0, -4]];
for (const [i, [x, , z]] of trees.entries()) {
  await blk(`Arbol ${i + 1} tronco`, "log", { variant: "oak" }, [1, 5, 1], [x, 0, z]);
  await blk(`Arbol ${i + 1} hojas`, "leaves", { variant: "oak" }, [5, 2, 5], [x - 2, 3, z - 2]);
  await blk(`Arbol ${i + 1} copa`, "leaves", { variant: "oak" }, [3, 2, 3], [x - 1, 5, z - 1]);
}
// Dirt paths (1/16 above the default ground to avoid flicker)
for (const [name, repeat, at] of [["Camino 1", [24, 1, 2], [-12, 0, -1]], ["Camino 2", [2, 1, 22], [-1, 0, -12]]]) {
  await call("add_block", { project: P, parent: "Aldea", name, block: "dirt_path", repeat, corner: [at[0] * B, -14, at[2] * B] });
}
await blk("Paja", "hay_block", {}, [2, 1, 1], [-3, 0, -6]);
await blk("Paja 2", "hay_block", {}, [1, 1, 1], [-2, 1, -6]);
await blk("Farol", "lantern", {}, null, [6, 0, 3]);
for (const [i, f] of [[-3, 4, "poppy"], [3, 5, "dandelion"], [-6, -2, "cornflower"], [6, 2, "poppy"]].entries()) {
  await call("add_block", { project: P, parent: "Aldea", name: `Flor ${i + 1}`, block: "flower", state: { type: f[2] }, corner: [f[0] * B, 0, f[1] * B] });
}

// ------------------------------------------------------------ personajes
await call("add_character", { project: P, model: "human", name: "Steve", position: [0, 0, 0] });

const villagers = [
  { name: "Aldeano 1", prof: "farmer", pos: [-26, 0, -6], land: [-6, 0, -30] },
  { name: "Aldeano 2", prof: "librarian", pos: [26, 0, -6], land: [28, 0, -30] },
  { name: "Aldeano 3", prof: "cleric", pos: [-10, 0, -30], land: [12, 0, -22] },
];
for (const v of villagers) {
  v.yaw = yawTo(v.pos, [0, 0, 0]);
  await call("add_character", { project: P, model: "villager", name: v.name, state: { profession: v.prof, profession_level: "master" }, position: v.pos, rotation: [0, v.yaw, 0] });
}

const golemStart = [130, 0, -70];
const golemEnd = [10, 0, -48];
const golemYaw = yawTo(golemStart, golemEnd);
await call("add_character", { project: P, model: "iron_golem", name: "Golem", position: golemStart, rotation: [0, golemYaw, 0] });

const chickens = [
  { name: "Gallina 1", from: [-150, 0, 22], to: [-18, 0, 16] },
  { name: "Gallina 2", from: [-166, 0, 4], to: [-26, 0, 2] },
];
for (const c of chickens) {
  c.yaw = yawTo(c.from, c.to);
  await call("add_character", { project: P, model: "chicken", name: c.name, position: c.from, rotation: [0, c.yaw, 0] });
}

await call("add_item", { project: P, item: "emerald", name: "Esmeralda", position: [-8, 12, 6], scale: 0.6, values: { VISIBLE: false } });

// ------------------------------------------------------------ cámara (vertical 9:16)
// One camera; "instant" transitions create the cuts between shots.
// Framed for a tall 1080x1920 picture: subjects stacked vertically, motion toward/away
// from the camera or up/down instead of across the frame.
const shots = [
  // Aldea desde arriba, bajando
  { start: 0, end: 71, from: [50, 230, 120], to: [36, 150, 86], look: [-10, 0, -20], lookEnd: [-4, 10, -10] },
  // Primer plano de Steve
  { start: 72, end: 167, from: [0, 24, 46], to: [0, 24, 38], look: [0, 22, 0], lookEnd: [0, 23, 0] },
  // Contrapicado: los aldeanos suben por el cuadro
  { start: 168, end: 263, from: [0, 4, 96], to: [0, 4, 104], look: [0, 34, 0], lookEnd: [0, 170, -10] },
  // El golem corre hacia la cámara
  { start: 264, end: 359, from: [-86, 26, -30], to: [-70, 24, -32], look: [60, 26, -60], lookEnd: [10, 22, -42] },
  // Las gallinas entran y Steve paga
  { start: 360, end: 455, from: [-8, 16, 62], to: [-8, 18, 52], look: [-22, 10, 8], lookEnd: [-12, 14, 8] },
  // Steve mira a cámara
  { start: 456, end: 551, from: [0, 24, 48], to: [0, 24, 40], look: [0, 21, 0], lookEnd: [0, 22, 0] },
];
await call("add_camera", {
  project: P, name: "Camara", position: shots[0].from, look_at: shots[0].look, fov: 70,
  values: { CAM_SIZE_USE_PROJECT: true, CAM_SIZE_KEEP_ASPECT_RATIO: true, CAM_WIDTH: 1080, CAM_HEIGHT: 1920 },
});
for (const s of shots) {
  K("Camara", s.start, { position: s.from, look_at: s.look, transition: "easeinoutsine" });
  K("Camara", s.end, { position: s.to, look_at: s.lookEnd, transition: "instant" });
}

// ------------------------------------------------------------ 1. estornudo
K("Steve/head", 72, { rotation: [0, 0, 0] });
K("Steve/head", 98, { rotation: [-28, 0, 0], transition: "easeinquad" });
K("Steve/head", 120, { rotation: [-32, 0, 0], transition: "easeinexpo" });
K("Steve/head", 126, { rotation: [30, 0, 0], transition: "easeoutquad" });
K("Steve/head", 150, { rotation: [0, 0, 0] });
K("Steve/body", 120, { rotation: [-6, 0, 0], transition: "easeinexpo" });
K("Steve/body", 126, { rotation: [14, 0, 0], transition: "easeoutquad" });
K("Steve/body", 150, { rotation: [0, 0, 0] });
K("Steve/right_arm", 118, { rotation: [0, 0, 0] });
K("Steve/right_arm", 126, { rotation: [-70, 0, 20] });
K("Steve/right_arm", 150, { rotation: [0, 0, 0] });

// ------------------------------------------------------------ 2. los aldeanos salen volando
for (const [i, v] of villagers.entries()) {
  K(v.name, 0, { position: v.pos, rotation: [0, v.yaw, 0] });
  K(v.name, 126 + i * 2, { position: v.pos, rotation: [0, v.yaw, 0], transition: "easeoutback" });
  K(v.name, 140 + i * 2, { position: [v.pos[0], 4, v.pos[2]], rotation: [0, v.yaw + 15, 0], transition: "easeinquad" });
  K(v.name, 176 + i * 4, { position: v.pos, rotation: [0, v.yaw, 0], transition: "easeoutquad" });
  K(v.name, 250, { position: [v.pos[0] * 1.6, 260, v.pos[2] * 1.6], rotation: [360, v.yaw + 720, 180] });
  // Off screen: move above the golem's landing spot, then fall into its arms.
  K(v.name, 263, { position: [v.land[0], 260, v.land[2]], rotation: [0, yawTo(v.land, golemEnd) + 180, 0], transition: "instant" });
  K(v.name, 300 + i * 6, { position: [v.land[0], 260, v.land[2]], transition: "easeinquad" });
  K(v.name, 336 + i * 6, { position: v.land, rotation: [0, yawTo(v.land, [0, 0, 0]), 0], transition: "easeoutbounce" });
  K(v.name, 350 + i * 6, { position: v.land });
  K(`${v.name}/head`, 176, { rotation: [0, 0, 0] });
  K(`${v.name}/head`, 190, { rotation: [-40, 0, 0] });
  K(`${v.name}/head`, 336 + i * 6, { rotation: [-40, 0, 0] });
  K(`${v.name}/head`, 344 + i * 6, { rotation: [0, 0, 0] });
}
K("Steve/head", 176, { rotation: [0, 0, 0] });
K("Steve/head", 200, { rotation: [-45, 0, 0], transition: "easeoutquad" });
K("Steve/head", 250, { rotation: [-55, 0, 0] });
K("Steve/head", 263, { rotation: [0, 0, 0], transition: "instant" });

// ------------------------------------------------------------ 3. el golem corre a atraparlos
K("Golem", 0, { position: golemStart, rotation: [0, golemYaw, 0] });
K("Golem", 264, { position: golemStart, rotation: [0, golemYaw, 0], transition: "easeinoutquad" });
K("Golem", 326, { position: golemEnd, rotation: [0, golemYaw, 0], transition: "easeoutquad" });
K("Golem", 340, { position: golemEnd, rotation: [0, yawTo(golemEnd, [0, 0, 0]), 0] });
for (let t = 264, s = 1; t <= 326; t += 6, s = -s) {
  K("Golem/right_leg", t, { rotation: [s * 32, 0, 0], transition: "easeinoutsine" });
  K("Golem/left_leg", t, { rotation: [-s * 32, 0, 0], transition: "easeinoutsine" });
}
K("Golem/right_leg", 332, { rotation: [0, 0, 0] });
K("Golem/left_leg", 332, { rotation: [0, 0, 0] });
K("Golem/right_arm", 264, { rotation: [0, 0, 0], transition: "easeoutback" });
K("Golem/left_arm", 264, { rotation: [0, 0, 0], transition: "easeoutback" });
K("Golem/right_arm", 280, { rotation: [-150, 0, 0] });
K("Golem/left_arm", 280, { rotation: [-150, 0, 0] });
K("Golem/right_arm", 338, { rotation: [-150, 0, 0], transition: "easeoutquad" });
K("Golem/left_arm", 338, { rotation: [-150, 0, 0], transition: "easeoutquad" });
K("Golem/right_arm", 350, { rotation: [-60, 0, 0] });
K("Golem/left_arm", 350, { rotation: [-60, 0, 0] });

// ------------------------------------------------------------ 4. las gallinas cobran
for (const [i, c] of chickens.entries()) {
  K(c.name, 0, { position: c.from, rotation: [0, c.yaw, 0] });
  K(c.name, 360 + i * 4, { position: c.from, rotation: [0, c.yaw, 0] });
  K(c.name, 412 + i * 4, { position: c.to, rotation: [0, c.yaw, 0] });
  K(c.name, 420 + i * 4, { position: c.to, rotation: [0, yawTo(c.to, [0, 0, 0]), 0] });
  for (let t = 360 + i * 4, s = 1; t <= 412 + i * 4; t += 4, s = -s) {
    K(`${c.name}/right_leg`, t, { rotation: [s * 35, 0, 0] });
    K(`${c.name}/left_leg`, t, { rotation: [-s * 35, 0, 0] });
    K(`${c.name}/right_wing`, t, { rotation: [0, 0, s > 0 ? 40 : 0] });
    K(`${c.name}/left_wing`, t, { rotation: [0, 0, s > 0 ? -40 : 0] });
  }
  K(`${c.name}/right_leg`, 416 + i * 4, { rotation: [0, 0, 0] });
  K(`${c.name}/left_leg`, 416 + i * 4, { rotation: [0, 0, 0] });
  K(`${c.name}/right_wing`, 416 + i * 4, { rotation: [0, 0, 0] });
  K(`${c.name}/left_wing`, 416 + i * 4, { rotation: [0, 0, 0] });
  K(`${c.name}/head`, 420 + i * 4, { rotation: [0, 0, 0] });
  K(`${c.name}/head`, 428 + i * 4, { rotation: [25, 0, 0] });
  K(`${c.name}/head`, 436 + i * 4, { rotation: [0, 0, 0] });
}
K("Steve/head", 360, { rotation: [0, 0, 0] });
K("Steve/head", 380, { rotation: [10, -50, 0], transition: "easeinoutsine" });
K("Steve/head", 440, { rotation: [10, -50, 0] });
K("Steve/right_arm", 400, { rotation: [0, 0, 0] });
K("Steve/right_arm", 416, { rotation: [-60, 30, 0] });
K("Steve/right_arm", 446, { rotation: [-60, 30, 0] });
K("Steve/right_arm", 452, { rotation: [0, 0, 0] });
K("Esmeralda", 0, { position: [-8, 12, 6], values: { VISIBLE: false } });
K("Esmeralda", 416, { position: [-10, 18, 12], values: { VISIBLE: true } });
K("Esmeralda", 430, { position: [-14, 28, 14], transition: "easeinquad" });
K("Esmeralda", 444, { position: [-18, 10, 16] });
K("Esmeralda", 455, { position: [-18, 10, 16], values: { VISIBLE: false } });

// ------------------------------------------------------------ 5. nadie sabe por qué
K("Steve/head", 456, { rotation: [0, 0, 0], transition: "instant" });
K("Steve/head", 470, { rotation: [0, 0, 0], transition: "easeinoutsine" });
K("Steve/head", 490, { rotation: [0, 0, 14] });
K("Steve/head", 540, { rotation: [0, 0, 14] });
K("Steve/right_arm", 470, { rotation: [0, 0, 0], transition: "easeoutback" });
K("Steve/left_arm", 470, { rotation: [0, 0, 0], transition: "easeoutback" });
K("Steve/right_arm", 486, { rotation: [-20, 0, -35] });
K("Steve/left_arm", 486, { rotation: [-20, 0, 35] });
K("Steve/right_arm", 540, { rotation: [-20, 0, -35] });
K("Steve/left_arm", 540, { rotation: [-20, 0, 35] });
K("Camara", 551, { position: shots[5].to, look_at: shots[5].lookEnd });

await call("set_keyframes", { project: P, keyframes: kf });
for (const [f, name] of [[0, "En esta aldea"], [72, "Estornudo"], [168, "Vuelan"], [264, "Golem"], [360, "Gallinas"], [456, "Final"]]) {
  await call("add_marker", { project: P, frame: f, name });
}

const summary = await call("get_project", { project: P });
console.log(JSON.stringify({ file: summary.file, length: summary.length, counts: summary.counts, keyframes: kf.length }, null, 1));
await client.close();
