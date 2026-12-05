// Smoke test: starts the server over stdio and builds a small animated scene.
// Usage: node test/smoke.js [projectsDir]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectsDir = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "mi-mcp-"));
const name = process.argv[3] || "MCP Smoke Test";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(here, "..", "src", "index.js")],
  env: { ...process.env, MINEIMATOR_PROJECTS_DIR: projectsDir },
});
const client = new Client({ name: "smoke", version: "1.0.0" });
await client.connect(transport);

let failures = 0;
async function call(tool, args = {}) {
  const r = await client.callTool({ name: tool, arguments: args });
  const text = r.content?.[0]?.text ?? "";
  if (r.isError) { failures++; console.log(`FAIL ${tool}: ${text}`); return null; }
  console.log(`ok   ${tool}`);
  try { return JSON.parse(text); } catch { return text; }
}

const { tools } = await client.listTools();
console.log(`${tools.length} tools: ${tools.map((t) => t.name).join(", ")}`);

await call("mineimator_info");
const p = name;
const existing = path.join(projectsDir, p, p + ".miproject");
if (fs.existsSync(existing)) fs.rmSync(path.dirname(existing), { recursive: true });
await call("create_project", { name: p, author: "MCP", width: 1280, height: 720 });
console.log((await call("list_assets", { category: "characters", filter: "zomb" }))?.items?.map((c) => c.name));
const parts = await call("get_model_parts", { model: "human" });
console.log(JSON.stringify(parts?.tree));

await call("add_block", { project: p, block: "grass_block", name: "Floor", repeat: [9, 1, 9], position: [-72, -16, -72] });
await call("add_character", { project: p, model: "human", name: "Steve", position: [0, 0, 0] });
await call("add_character", { project: p, model: "zombie", name: "Zombie", position: [48, 0, 0], rotation: [0, -90, 0] });
await call("add_item", { project: p, item: "diamond_sword", name: "Sword", parent: "Steve", position: [-6, 10, 0] });
await call("add_shape", { project: p, shape: "sphere", name: "Ball", color: "#FF3300", position: [0, 40, 32], scale: 0.5 });
await call("add_text", { project: p, text: "Hola MCP", position: [0, 64, -32], color: "#FFFF00" });
await call("add_light", { project: p, kind: "point", color: "#FFAA55", strength: 2, position: [0, 48, 16] });
await call("add_particles", { project: p, preset: "Snow", position: [0, 160, 0] });
await call("add_camera", { project: p, name: "Cam", position: [80, 48, 120], look_at: [16, 16, 0], fov: 50 });

await call("set_keyframes", {
  project: p,
  keyframes: [
    { timeline: "Steve/right_arm", frame: 0, rotation: [0, 0, 0] },
    { timeline: "Steve/right_arm", frame: 12, rotation: [-120, 0, 0], transition: "easeinoutquad" },
    { timeline: "Steve/right_arm", frame: 24, rotation: [0, 0, 0] },
    { timeline: "Steve/head", frame: 12, rotation: [0, 30, 0] },
    { timeline: "Zombie", frame: 0, position: [48, 0, 0] },
    { timeline: "Zombie", frame: 48, position: [20, 0, 0] },
    { timeline: "Ball", frame: 0, values: { ALPHA: 1 } },
    { timeline: "Ball", frame: 48, position: [0, 8, 32], transition: "easeoutbounce" },
    { timeline: "Cam", frame: 48, position: [120, 64, 80], look_at: "Steve" },
  ],
});
await call("duplicate_timeline", { project: p, timeline: "Zombie", name: "Zombie 2", offset: [0, 0, 32] });
await call("set_background", { project: p, settings: { sky_time: -20, fog_show: false, sky_color: "#88BBFF" } });
await call("set_project_settings", { project: p, render: { render_ssao: true, render_samples: 32 } });
await call("add_marker", { project: p, frame: 24, name: "Swing" });
await call("update_timeline", { project: p, timeline: "Ball", flags: { glow: true } });
const tl = await call("get_timeline", { project: p, timeline: "Steve/right_arm" });
console.log(JSON.stringify(tl?.keyframes));

// Error handling
const bad = await client.callTool({ name: "add_character", arguments: { project: p, model: "notamob" } });
console.log(bad.isError ? "ok   rejects unknown model" : (failures++, "FAIL accepted unknown model"));

const summary = await call("get_project", { project: p });
console.log(JSON.stringify(summary?.tree, null, 1).slice(0, 3000));
console.log(`length: ${JSON.stringify(summary?.length)}`);

await call("delete_timeline", { project: p, timeline: "Zombie 2" });
console.log("timelines after delete:", (await call("get_project", { project: p }))?.counts);

await client.close();
console.log(`\nProject: ${path.join(projectsDir, p, p + ".miproject")}`);
console.log(failures ? `${failures} FAILURES` : "ALL OK");
process.exit(failures ? 1 : 0);
