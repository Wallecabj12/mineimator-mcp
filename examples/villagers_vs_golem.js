// Example: builds "Aldeanos vs Golem" through the MCP server (stdio), like an agent would.
// Usage: node examples/villagers_vs_golem.js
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

const P = "Aldeanos vs Golem";
const info = await call("mineimator_info", {});
const dir = path.join(info.projects_dir, P);
if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true });
await call("create_project", { name: P, author: "Mine-imator MCP", width: 1920, height: 1080, tempo: 24, description: "Aldeanos golpeando a un golem de hierro" });

// Scene
await call("add_block", { project: P, block: "grass_block", name: "Suelo", repeat: [12, 1, 12], position: [-96, -16, -96] });
await call("set_background", { project: P, settings: { sky_time: -70 } });

const golemCenter = [0, 22, 0];
await call("add_character", { project: P, model: "iron_golem", name: "Golem", position: [0, 0, 0] });

const R = 30;
const villagers = [
  { name: "Herrero", angle: 0, profession: "weaponsmith", item: "iron_sword" },
  { name: "Granjero", angle: 90, profession: "farmer", item: "iron_hoe" },
  { name: "Carnicero", angle: 180, profession: "butcher", item: "iron_axe" },
  { name: "Albañil", angle: 270, profession: "mason", item: "iron_shovel" },
];

const deg = Math.PI / 180;
const kfs = [];
const HIT_PERIOD = 16;
const END_FIGHT = 112; // golem falls after this
const LENGTH = 168;

villagers.forEach((v, i) => {
  v.pos = [Math.sin(v.angle * deg) * R, 0, Math.cos(v.angle * deg) * R];
  v.yaw = Math.atan2(-v.pos[0], -v.pos[2]) / deg; // face the golem
  v.dir = [-Math.sin(v.angle * deg), 0, -Math.cos(v.angle * deg)];
});

for (const v of villagers) {
  await call("add_character", {
    project: P, model: "villager", name: v.name,
    state: { profession: v.profession, profession_level: "expert", biome: "plains" },
    position: v.pos, rotation: [0, v.yaw, 0],
  });
}

// Villagers: lunge + swing, each one offset in time
villagers.forEach((v, i) => {
  const offset = i * 4;
  const lunge = (d) => [v.pos[0] + v.dir[0] * d, 0, v.pos[2] + v.dir[2] * d];
  for (let t = offset; t < END_FIGHT; t += HIT_PERIOD) {
    kfs.push({ timeline: v.name, frame: t, position: lunge(0), rotation: [0, v.yaw, 0], transition: "easeinquad" });
    kfs.push({ timeline: v.name, frame: t + 4, position: lunge(7), rotation: [12, v.yaw, 0], transition: "easeoutquad" });
    kfs.push({ timeline: `${v.name}/arms`, frame: t, rotation: [0, 0, 0], transition: "easeinquad" });
    kfs.push({ timeline: `${v.name}/arms`, frame: t + 2, rotation: [-70, 0, 0], transition: "easeinquad" });
    kfs.push({ timeline: `${v.name}/arms`, frame: t + 5, rotation: [20, 0, 0], transition: "easeoutquad" });
    kfs.push({ timeline: `${v.name}/head`, frame: t + 4, rotation: [10, 0, 0], transition: "easeoutquad" });
    kfs.push({ timeline: `${v.name}/head`, frame: t + 10, rotation: [0, 0, 0] });
  }
  // Back to rest, then celebrate with jumps
  kfs.push({ timeline: v.name, frame: END_FIGHT + 4, position: lunge(0), rotation: [0, v.yaw, 0] });
  kfs.push({ timeline: `${v.name}/arms`, frame: END_FIGHT + 4, rotation: [0, 0, 0] });
  for (let t = END_FIGHT + 16 + i * 3; t < LENGTH - 8; t += 14) {
    kfs.push({ timeline: v.name, frame: t, position: lunge(0), transition: "easeoutquad" });
    kfs.push({ timeline: v.name, frame: t + 6, position: [lunge(0)[0], 10, lunge(0)[2]], transition: "easeinquad" });
    kfs.push({ timeline: v.name, frame: t + 12, position: lunge(0) });
    kfs.push({ timeline: `${v.name}/arms`, frame: t + 6, rotation: [-120, 0, 0] });
    kfs.push({ timeline: `${v.name}/arms`, frame: t + 12, rotation: [0, 0, 0] });
  }
});

// Golem: red flash and flinch on every hit, flailing arms, then falls
kfs.push({ timeline: "Golem", frame: 0, position: [0, 0, 0], rotation: [0, 0, 0], values: { MIX_COLOR: "#FF0000", MIX_PERCENT: 0 } });
for (let t = 4; t < END_FIGHT; t += 4) {
  const v = villagers[(t / 4 - 1) % 4];
  const tilt = 6;
  kfs.push({ timeline: "Golem", frame: t, values: { MIX_PERCENT: 0.6 }, rotation: [-v.dir[2] * tilt, 0, v.dir[0] * tilt] });
  kfs.push({ timeline: "Golem", frame: t + 2, values: { MIX_PERCENT: 0 }, rotation: [0, 0, 0] });
}
for (let t = 0; t < END_FIGHT; t += 12) {
  const s = (t / 12) % 2 ? 1 : -1;
  kfs.push({ timeline: "Golem/right_arm", frame: t, rotation: [s * 40, 0, 10], transition: "easeinoutsine" });
  kfs.push({ timeline: "Golem/left_arm", frame: t, rotation: [-s * 40, 0, -10], transition: "easeinoutsine" });
  kfs.push({ timeline: "Golem/head", frame: t, rotation: [0, s * 25, 0], transition: "easeinoutsine" });
}
// Fall backwards
kfs.push({ timeline: "Golem", frame: END_FIGHT, rotation: [0, 0, 0], values: { MIX_PERCENT: 0 }, transition: "easeinquad" });
kfs.push({ timeline: "Golem", frame: END_FIGHT + 14, rotation: [-90, 0, 0], transition: "easeoutbounce" });
kfs.push({ timeline: "Golem/right_arm", frame: END_FIGHT + 14, rotation: [-160, 0, 0] });
kfs.push({ timeline: "Golem/left_arm", frame: END_FIGHT + 14, rotation: [-160, 0, 0] });
kfs.push({ timeline: "Golem/head", frame: END_FIGHT + 14, rotation: [0, 0, 0] });
kfs.push({ timeline: "Golem", frame: LENGTH, rotation: [-90, 0, 0] });

await call("set_keyframes", { project: P, keyframes: kfs });

// Items in the villagers' hands
for (const v of villagers) {
  await call("add_item", { project: P, item: v.item, name: `${v.name} arma`, parent: `${v.name}/arms`, position: [0, 0, 6], rotation: [0, 90, 45], scale: 0.7 });
}

// Camera: half orbit around the fight
const cam = [];
for (let f = 0; f <= LENGTH; f += 24) {
  const a = (-60 + (120 * f) / LENGTH) * deg;
  cam.push({ timeline: "Camara", frame: f, position: [Math.sin(a) * 110, 50, Math.cos(a) * 110], look_at: golemCenter });
}
await call("add_camera", { project: P, name: "Camara", position: cam[0].position, look_at: golemCenter, fov: 50 });
await call("set_keyframes", { project: P, keyframes: cam });

await call("add_marker", { project: P, frame: 0, name: "Pelea" });
await call("add_marker", { project: P, frame: END_FIGHT, name: "Cae el golem" });
await call("add_marker", { project: P, frame: END_FIGHT + 16, name: "Celebracion" });

const summary = await call("get_project", { project: P });
console.log(JSON.stringify({ file: summary.file, length: summary.length, counts: summary.counts, keyframes: kfs.length + cam.length }, null, 1));
await client.close();
