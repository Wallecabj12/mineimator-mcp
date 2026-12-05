#!/usr/bin/env node
// MCP server for Mine-imator (Vexel Build). Works on .miproject files directly,
// so it runs without Mine-imator being open. Transport: stdio.
import fs from "node:fs";
import path from "node:path";
import { spawn, execSync } from "node:child_process";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { config } from "./config.js";
import * as A from "./assets.js";
import * as P from "./project.js";
import { VALUE_NAMES, TRANSITIONS, SHAPE_TYPES, BACKGROUND_KEYS, RENDER_KEYS } from "./constants.js";

const server = new McpServer(
  { name: "mineimator", version: "0.1.0" },
  {
    instructions: [
      "Tools to build and animate Mine-imator scenes by editing .miproject files.",
      "Workflow: create_project (or list_projects) -> add_* objects -> set_keyframes -> open_in_mineimator to render/preview.",
      "Coordinates follow the Mine-imator editor: [x, y, z] with Y UP. 16 units = 1 block. Frames are integers; project tempo (default 24) = frames per second.",
      "Character body parts are addressed as \"<character>/<part>\" (see get_model_parts), e.g. \"Steve/right_arm\". Rotations are in degrees.",
      "If Mine-imator has the project open, close and reopen it to see changes, and do not save from Mine-imator over them.",
    ].join("\n"),
  },
);

// ---------------------------------------------------------------- helpers

const vec3 = z.array(z.number()).length(3);
const projectArg = z.string().describe("Project name (folder in the Projects dir) or path to a .miproject file");
const transformArgs = {
  position: vec3.optional().describe("[x, y(up), z] in editor units (16 = 1 block)"),
  rotation: vec3.optional().describe("[x, y, z] rotation in degrees (editor convention, Y up)"),
  scale: z.union([z.number(), vec3]).optional().describe("Uniform scale or [x, y, z]"),
  parent: z.string().optional().describe("Parent timeline (id, name or path). Default: root"),
  name: z.string().optional().describe("Display name for the timeline"),
};

function isMineimatorRunning() {
  if (process.platform !== "win32" || !config.exe) return false;
  try {
    const exe = path.basename(config.exe);
    const out = execSync(`tasklist /FI "IMAGENAME eq ${exe}" /NH`, { encoding: "utf8", windowsHide: true, timeout: 5000 });
    return out.toLowerCase().includes(exe.toLowerCase());
  } catch {
    return false;
  }
}

function ok(obj) {
  return { content: [{ type: "text", text: typeof obj === "string" ? obj : JSON.stringify(obj, null, 2) }] };
}

function fail(e) {
  return { isError: true, content: [{ type: "text", text: `Error: ${e?.message || e}` }] };
}

function tool(name, description, schema, handler) {
  server.registerTool(name, { description, inputSchema: schema }, async (args) => {
    try {
      return ok(await handler(args));
    } catch (e) {
      return fail(e);
    }
  });
}

/** Load a project, run fn, save, and report. */
function mutate(project, fn) {
  const proj = P.loadProject(project);
  const result = fn(proj) ?? {};
  P.saveProject(proj);
  const out = { ok: true, file: proj.file, ...result };
  if (isMineimatorRunning()) {
    out.warning = "Mine-imator is running. Reopen the project there to see these changes, and do not save from Mine-imator first or it will overwrite them.";
  }
  return out;
}

function initialValues(args, extra = {}) {
  return { ...P.transformToValues(args), ...extra, ...(args.values || {}) };
}

const valuesArg = z.record(z.string(), z.any()).optional()
  .describe("Extra keyframe values at frame 0, by Mine-imator value name (e.g. {\"ALPHA\": 0.5, \"RGB_MUL\": \"#FF0000\"})");

// ---------------------------------------------------------------- info / projects

tool("mineimator_info", "Show the Mine-imator install, projects folder, assets version and whether the app is running.", {}, () => ({
  install_dir: config.installDir,
  projects_dir: config.projectsDir,
  executable: config.exe,
  running: isMineimatorRunning(),
  minecraft_assets: A.assetsVersion(),
  coordinate_system: "Editor convention [x, y(up), z]; 16 units = 1 block. Internally POS_Z is up.",
}));

tool("list_projects", "List the .miproject files in the Mine-imator Projects folder.", {}, () => P.listProjects());

tool(
  "create_project",
  "Create a new, empty Mine-imator project (Projects/<name>/<name>.miproject).",
  {
    name: z.string(),
    author: z.string().optional(),
    description: z.string().optional(),
    width: z.number().int().optional().describe("Video width, default 1920"),
    height: z.number().int().optional().describe("Video height, default 1080"),
    tempo: z.number().int().optional().describe("Frames per second, default 24"),
    folder: z.string().optional().describe("Custom folder instead of the Projects dir"),
  },
  (a) => {
    const proj = P.createProject(a);
    return { ok: true, file: proj.file };
  },
);

tool(
  "get_project",
  "Summarize a project: settings, background, render settings, resources and the timeline tree (ids, names, types, keyframe frames).",
  { project: projectArg },
  ({ project }) => P.projectSummary(P.loadProject(project)),
);

tool(
  "open_in_mineimator",
  "Open a project in Mine-imator (launches the app). Use it to preview or render the result.",
  { project: projectArg },
  ({ project }) => {
    const file = P.resolveProjectPath(project);
    if (!config.exe || !fs.existsSync(config.exe)) throw new Error("Mine-imator executable not found. Set MINEIMATOR_DIR or MINEIMATOR_EXE.");
    const running = isMineimatorRunning();
    const child = spawn(config.exe, [file], { cwd: config.installDir, detached: true, stdio: "ignore" });
    child.unref();
    return {
      ok: true,
      opened: file,
      note: running ? "Mine-imator was already running; a new window may open, or open the file from the existing window." : "Mine-imator is starting.",
    };
  },
);

// ---------------------------------------------------------------- assets

tool(
  "list_assets",
  "List what can be used in scenes: characters (mobs/players), special_blocks (chests, signs, beds...), blocks, items, particle_presets, biomes, transitions, values (keyframe value names).",
  {
    category: z.enum(["characters", "special_blocks", "blocks", "items", "particle_presets", "biomes", "transitions", "values"]),
    filter: z.string().optional().describe("Case-insensitive substring filter on names"),
    limit: z.number().int().optional().describe("Max results (default 200)"),
  },
  ({ category, filter, limit = 200 }) => {
    let list;
    switch (category) {
      case "characters": list = A.listCharacters(); break;
      case "special_blocks": list = A.listSpecialBlocks(); break;
      case "blocks": list = A.listBlocks(); break;
      case "items": list = A.listItems(); break;
      case "particle_presets":
        list = fs.existsSync(config.particlesDir)
          ? fs.readdirSync(config.particlesDir).filter((f) => f.endsWith(".miparticles")).map((f) => f.replace(/\.miparticles$/, ""))
          : [];
        break;
      case "biomes": list = A.listBiomes(); break;
      case "transitions": list = TRANSITIONS; break;
      case "values": list = VALUE_NAMES; break;
    }
    const f = filter?.toLowerCase();
    const filtered = f ? list.filter((x) => (typeof x === "string" ? x : x.name).toLowerCase().includes(f)) : list;
    return { total: filtered.length, items: filtered.slice(0, limit) };
  },
);

tool(
  "get_model_parts",
  "Show the body-part tree of a character or special block (e.g. human: body > head, right_arm, left_arm; right_leg, left_leg). Use the part names in set_keyframes as \"<character>/<part>\".",
  { model: z.string().describe("Model name, e.g. human, zombie, chest"), state: z.record(z.string(), z.string()).optional() },
  ({ model, state }) => A.getModelParts(model, state || {}),
);

// ---------------------------------------------------------------- add objects

tool(
  "add_character",
  "Add a character (player or mob) to the scene. Body parts are generated by Mine-imator when the project opens; animate them with set_keyframes using \"<name>/<part>\".",
  {
    project: projectArg,
    model: z.string().describe("Character model name, e.g. human, zombie, creeper, pig (list_assets characters)"),
    state: z.record(z.string(), z.string()).optional().describe("Model states, e.g. {\"type\":\"slim\",\"variant\":\"alex\"}"),
    skin_file: z.string().optional().describe("Path to a skin .png (copied into the project folder)"),
    ...transformArgs,
    values: valuesArg,
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const entry = A.findModelEntry(a.model);
      if (!entry || !(A.listCharacters().some((c) => c.name === a.model))) throw new Error(`Unknown character "${a.model}". Use list_assets characters.`);
      let tex = "default";
      if (a.skin_file) tex = P.addResource(proj, { type: "skin", sourceFile: a.skin_file, extra: { player_skin: a.model === "human" } }).id;
      const tpl = P.addTemplate(data, {
        type: "char",
        name: a.name || "",
        model_tex: tex, model_tex_material: "default", model_tex_normal: "default",
        model: { name: a.model, state: a.state || {}, model_version: -1 },
      });
      const tl = P.addTimeline(data, { type: "char", name: a.name || "", temp: tpl.id, parent: a.parent, values: initialValues(a), extra: { parts: [] } });
      return { id: tl.id, name: P.displayName(data, tl), parts: A.flattenPartNames(A.getModelParts(a.model, a.state || {}).tree) };
    }),
);

tool(
  "add_special_block",
  "Add a special block with animatable parts (chest, bed, sign, banner, door...). Parts are addressed like character parts.",
  {
    project: projectArg,
    model: z.string().describe("Special block name (list_assets special_blocks)"),
    state: z.record(z.string(), z.string()).optional(),
    ...transformArgs,
    values: valuesArg,
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      if (!A.listSpecialBlocks().some((c) => c.name === a.model)) throw new Error(`Unknown special block "${a.model}".`);
      const tpl = P.addTemplate(data, {
        type: "spblock", name: a.name || "",
        model_tex: "default", model_tex_material: "default", model_tex_normal: "default",
        model: { name: a.model, state: a.state || {}, model_version: -1 },
      });
      const tl = P.addTimeline(data, { type: "spblock", name: a.name || "", temp: tpl.id, parent: a.parent, values: initialValues(a), extra: { parts: [] } });
      return { id: tl.id, name: P.displayName(data, tl), parts: A.flattenPartNames(A.getModelParts(a.model, a.state || {}).tree) };
    }),
);

tool(
  "add_block",
  "Add a Minecraft block (optionally repeated to build a wall/floor). " +
    "Placement: use `corner` = [x, y, z] of the block's minimum corner (grid-friendly: multiples of 16 line up), " +
    "or `position`, which Mine-imator treats as the BOTTOM-CENTER of the whole repeated footprint.",
  {
    project: projectArg,
    block: z.string().describe("Block name, e.g. stone, planks, grass_block (list_assets blocks)"),
    state: z.record(z.string(), z.string()).optional().describe("Block states, e.g. {\"variant\":\"granite\"}. Missing states use the block's defaults."),
    repeat: vec3.optional().describe("Repeat count [x, y(up), z], e.g. [10,1,10] for a 10x10 floor"),
    corner: vec3.optional().describe("Minimum corner [x, y, z] in units (16 = 1 block). Alternative to position."),
    ...transformArgs,
    values: valuesArg,
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      if (!A.findBlockEntry(a.block)) throw new Error(`Unknown block "${a.block}". Use list_assets blocks.`);
      const block = { name: a.block, state: A.blockStateWithDefaults(a.block, a.state || {}), tex: "default", tex_material: "default", tex_normal: "default", randomize: false };
      if (a.repeat) {
        block.repeat_enable = true;
        // Stored in file point3D order [x, up, z] = editor convention (checked in Vexel Build).
        block.repeat = [a.repeat[0], a.repeat[1], a.repeat[2]];
      }
      if (a.corner) {
        // Mine-imator draws a block offset by half its horizontal footprint (temp_update_rot_point).
        const r = a.repeat || [1, 1, 1];
        a.position = [a.corner[0] + r[0] * 8, a.corner[1], a.corner[2] + r[2] * 8];
      }
      const tpl = P.addTemplate(data, { type: "block", name: a.name || "", block });
      const tl = P.addTimeline(data, { type: "block", name: a.name || "", temp: tpl.id, parent: a.parent, values: initialValues(a) });
      return { id: tl.id, name: P.displayName(data, tl) };
    }),
);

tool(
  "add_item",
  "Add a Minecraft item (sword, apple, ...).",
  {
    project: projectArg,
    item: z.string().describe("Item texture name, e.g. item/diamond_sword (list_assets items)"),
    three_d: z.boolean().optional().describe("Extrude in 3D (default true)"),
    face_camera: z.boolean().optional(),
    bounce: z.boolean().optional(),
    spin: z.boolean().optional(),
    ...transformArgs,
    values: valuesArg,
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const item = a.item.startsWith("item/") || a.item.startsWith("block/") ? a.item : `item/${a.item}`;
      if (!A.listItems().includes(item)) throw new Error(`Unknown item "${a.item}". Use list_assets items.`);
      const tpl = P.addTemplate(data, {
        type: "item", name: a.name || "",
        item: { tex: "default", tex_material: "default", tex_normal: "default", name: item, "3d": a.three_d ?? true, face_camera: !!a.face_camera, bounce: !!a.bounce, spin: !!a.spin },
      });
      const tl = P.addTimeline(data, { type: "item", name: a.name || "", temp: tpl.id, parent: a.parent, values: initialValues(a) });
      return { id: tl.id, name: P.displayName(data, tl) };
    }),
);

tool(
  "add_shape",
  "Add a primitive shape (cube, sphere, cylinder, cone, surface). 16 units = 1 block; a default cube is 16x16x16.",
  {
    project: projectArg,
    shape: z.enum(SHAPE_TYPES),
    color: z.string().optional().describe("Color multiply, e.g. \"#FF0000\""),
    texture_file: z.string().optional().describe("Optional .png texture (copied into the project)"),
    ...transformArgs,
    values: valuesArg,
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const shape = {};
      if (a.texture_file) shape.tex = P.addResource(proj, { type: "texture", sourceFile: a.texture_file }).id;
      const tpl = P.addTemplate(data, { type: a.shape, name: a.name || "", shape });
      const extra = a.color ? { RGB_MUL: a.color } : {};
      const tl = P.addTimeline(data, { type: a.shape, name: a.name || "", temp: tpl.id, parent: a.parent, values: initialValues(a, extra) });
      return { id: tl.id, name: P.displayName(data, tl) };
    }),
);

tool(
  "add_text",
  "Add a 3D or flat text object.",
  {
    project: projectArg,
    text: z.string(),
    three_d: z.boolean().optional().describe("Extruded 3D text (default true)"),
    face_camera: z.boolean().optional(),
    color: z.string().optional(),
    ...transformArgs,
    values: valuesArg,
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const tpl = P.addTemplate(data, { type: "text", name: a.name || "", text: { font: "default", "3d": a.three_d ?? true, face_camera: !!a.face_camera } });
      const extra = { TEXT: a.text, ...(a.color ? { RGB_MUL: a.color } : {}) };
      const tl = P.addTimeline(data, { type: "text", name: a.name || a.text.slice(0, 32), temp: tpl.id, parent: a.parent, values: initialValues(a, extra), extra: { text: a.text } });
      return { id: tl.id, name: P.displayName(data, tl) };
    }),
);

tool(
  "add_camera",
  "Add a camera. Give position and look_at (a point or a timeline) to aim it. Optionally make it the active view.",
  {
    project: projectArg,
    position: vec3.describe("[x, y(up), z]"),
    look_at: z.union([vec3, z.string()]).optional().describe("Point [x,y,z] or timeline name/id to look at"),
    rotation: vec3.optional(),
    fov: z.number().optional().describe("Field of view in degrees (default 45)"),
    set_active: z.boolean().optional().describe("Use this camera in the main view (default true)"),
    parent: z.string().optional(),
    name: z.string().optional(),
    values: valuesArg,
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const vals = initialValues({ position: a.position, rotation: a.rotation });
      if (a.look_at) Object.assign(vals, P.lookAtValues(a.position, resolvePoint(data, a.look_at)));
      if (a.fov) vals.CAM_FOV = a.fov;
      Object.assign(vals, a.values || {});
      const tl = P.addTimeline(data, { type: "camera", name: a.name || "Camera", parent: a.parent, values: vals });
      if (a.set_active ?? true) data.project.view_main_camera = tl.id;
      return { id: tl.id, name: P.displayName(data, tl) };
    }),
);

tool(
  "add_light",
  "Add a point light or spot light.",
  {
    project: projectArg,
    kind: z.enum(["point", "spot"]),
    color: z.string().optional().describe("Light color, default #FFFFFF"),
    strength: z.number().optional().describe("Default 1"),
    range: z.number().optional().describe("Default 250"),
    spot_radius: z.number().optional().describe("Spot cone radius in degrees (spot only, default 50)"),
    look_at: z.union([vec3, z.string()]).optional().describe("Aim (spot lights): point or timeline"),
    ...transformArgs,
    values: valuesArg,
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const vals = initialValues(a);
      if (a.color) vals.LIGHT_COLOR = a.color;
      if (a.strength != null) vals.LIGHT_STRENGTH = a.strength;
      if (a.range != null) vals.LIGHT_RANGE = a.range;
      if (a.spot_radius != null) vals.LIGHT_SPOT_RADIUS = a.spot_radius;
      if (a.look_at && a.position) Object.assign(vals, P.lookAtValues(a.position, resolvePoint(data, a.look_at)));
      const tl = P.addTimeline(data, { type: a.kind === "spot" ? "spotlight" : "pointlight", name: a.name || "", parent: a.parent, values: vals });
      return { id: tl.id, name: P.displayName(data, tl) };
    }),
);

tool(
  "add_folder",
  "Add a folder (an empty group). Children move with it; use it to group objects or as a pivot.",
  { project: projectArg, ...transformArgs },
  (a) =>
    mutate(a.project, (proj) => {
      const tl = P.addTimeline(proj.data, { type: "folder", name: a.name || "Folder", parent: a.parent, values: P.transformToValues(a) });
      return { id: tl.id, name: P.displayName(proj.data, tl) };
    }),
);

tool(
  "add_scenery",
  "Import a Minecraft build from a .schematic, .nbt structure or .blocks file as scenery.",
  { project: projectArg, file: z.string().describe("Path to the .schematic/.nbt file"), ...transformArgs },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const res = P.addResource(proj, {
        type: "scenery", sourceFile: a.file,
        extra: { scenery_tl_add: true, scenery_download_skins: false, scenery_palette: 0, scenery_integrity: 1, scenery_integrity_invert: false, randomize: false },
      });
      const tpl = P.addTemplate(data, {
        type: "scenery", name: a.name || path.basename(res.filename, path.extname(res.filename)), scenery: res.id,
        block: { tex: "default", tex_material: "default", tex_normal: "default", repeat_enable: false, repeat: [1, 1, 1] },
      });
      const tl = P.addTimeline(data, { type: "scenery", name: a.name || "", temp: tpl.id, parent: a.parent, values: P.transformToValues(a) });
      return { id: tl.id, name: P.displayName(data, tl), resource: res.filename };
    }),
);

tool(
  "add_particles",
  "Add a particle spawner from a .miparticles preset (rain, snow, fire, smoke, explosion...).",
  { project: projectArg, preset: z.string().describe("Preset name from list_assets particle_presets, or a path to a .miparticles file"), ...transformArgs },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      let file = a.preset;
      if (!fs.existsSync(file)) {
        const f = fs.existsSync(config.particlesDir)
          ? fs.readdirSync(config.particlesDir).find((x) => x.toLowerCase() === a.preset.toLowerCase() + ".miparticles" || x.toLowerCase() === a.preset.toLowerCase())
          : null;
        if (!f) throw new Error(`Particle preset "${a.preset}" not found. Use list_assets particle_presets.`);
        file = path.join(config.particlesDir, f);
      }
      const pdata = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
      const particles = pdata.particles;
      if (!particles) throw new Error(`${file} has no "particles" object.`);
      const idmap = new Map();
      for (const t of particles.types || []) { const n = P.newId(data); idmap.set(t.id, n); t.id = n; }
      // Remap any references between particle types.
      const fix = (o) => { for (const [k, v] of Object.entries(o)) { if (typeof v === "string" && idmap.has(v)) o[k] = idmap.get(v); else if (v && typeof v === "object") fix(v); } };
      fix(particles);
      const tpl = P.addTemplate(data, { type: "particles", name: a.name || path.basename(file, ".miparticles"), particles });
      const tl = P.addTimeline(data, { type: "particles", name: a.name || "", temp: tpl.id, parent: a.parent, values: P.transformToValues(a) });
      return { id: tl.id, name: P.displayName(data, tl) };
    }),
);

tool(
  "add_audio",
  "Add a sound/music clip that starts at a frame.",
  {
    project: projectArg,
    file: z.string().describe("Path to .ogg/.wav/.mp3 (copied into the project)"),
    frame: z.number().int().optional().describe("Start frame (default 0)"),
    volume: z.number().optional(),
    name: z.string().optional(),
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const res = P.addResource(proj, { type: "sound", sourceFile: a.file });
      const tl = P.addTimeline(data, { type: "audio", name: a.name || res.filename, values: {} });
      P.setKeyframe(data, tl, a.frame ?? 0, { SOUND_OBJ: res.id, ...(a.volume != null ? { SOUND_VOLUME: a.volume } : {}) });
      return { id: tl.id, resource: res.filename };
    }),
);

tool(
  "add_custom_model",
  "Import a custom model file (.mimodel or .obj) into the scene.",
  { project: projectArg, file: z.string(), ...transformArgs, values: valuesArg },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const res = P.addResource(proj, { type: "model", sourceFile: a.file });
      const tpl = P.addTemplate(data, { type: "model", name: a.name || path.basename(res.filename, path.extname(res.filename)), model: res.id, model_tex: "default", model_tex_material: "default", model_tex_normal: "default" });
      const tl = P.addTimeline(data, { type: "model", name: a.name || "", temp: tpl.id, parent: a.parent, values: initialValues(a), extra: { parts: [] } });
      return { id: tl.id, name: P.displayName(data, tl) };
    }),
);

// ---------------------------------------------------------------- keyframes

function resolvePoint(data, target) {
  if (Array.isArray(target)) return target;
  const tl = P.findTimeline(data, target);
  const kf = tl.keyframes?.["0"] || Object.values(tl.keyframes || {})[0] || {};
  // internal -> editor convention
  return [kf.POS_X ?? 0, kf.POS_Z ?? 0, kf.POS_Y ?? 0];
}

function resolveTarget(data, ref) {
  const found = P.findTimeline(data, ref, { required: false });
  if (found) return found;
  if (typeof ref === "string" && ref.includes("/")) {
    const idx = ref.lastIndexOf("/");
    const owner = P.findTimeline(data, ref.slice(0, idx));
    const partName = ref.slice(idx + 1);
    const tpl = data.templates.find((t) => t.id === owner.temp);
    if (tpl?.model?.name) {
      const names = A.flattenPartNames(A.getModelParts(tpl.model.name, tpl.model.state || {}).tree);
      if (!names.includes(partName)) throw new Error(`"${partName}" is not a part of ${tpl.model.name}. Parts: ${names.join(", ")}`);
    }
    return P.getOrCreatePart(data, owner, partName);
  }
  return P.findTimeline(data, ref);
}

const keyframeSpec = z.object({
  timeline: z.string().describe("Timeline id, name, or path like \"Steve/right_arm\""),
  frame: z.number().int().min(0),
  position: vec3.optional(),
  rotation: vec3.optional(),
  scale: z.union([z.number(), vec3]).optional(),
  look_at: z.union([vec3, z.string()]).optional().describe("Cameras/spot lights: aim at a point or timeline (needs position in the same keyframe or at frame 0)"),
  transition: z.enum(TRANSITIONS).optional().describe("Interpolation from this keyframe to the next (default linear)"),
  values: z.record(z.string(), z.any()).optional().describe("Raw values by name, e.g. {\"ALPHA\":0, \"CAM_FOV\":60, \"BEND_ANGLE_X\":45}"),
  replace: z.boolean().optional().describe("Replace the keyframe instead of merging"),
});

tool(
  "set_keyframes",
  "Create or update keyframes (batch). Each entry sets values at a frame for one timeline; existing keyframes are merged. " +
    "Body parts: use \"<character>/<part>\" (e.g. \"Steve/right_arm\"; rotate its X axis to swing the arm). " +
    "Positions of body parts are offsets from their rest pose.",
  { project: projectArg, keyframes: z.array(keyframeSpec).min(1) },
  ({ project, keyframes }) =>
    mutate(project, (proj) => {
      const { data } = proj;
      const done = [];
      for (const k of keyframes) {
        const tl = resolveTarget(data, k.timeline);
        const vals = P.transformToValues(k);
        if (k.look_at) {
          let from = k.position;
          if (!from) {
            const kf = tl.keyframes?.[String(k.frame)] || tl.keyframes?.["0"] || {};
            from = [kf.POS_X ?? 0, kf.POS_Z ?? 0, kf.POS_Y ?? 0];
          }
          Object.assign(vals, P.lookAtValues(from, resolvePoint(data, k.look_at)));
        }
        if (k.transition) vals.TRANSITION = k.transition;
        Object.assign(vals, k.values || {});
        P.setKeyframe(data, tl, k.frame, vals, { replace: k.replace });
        done.push({ timeline: tl.id, name: P.displayName(data, tl), frame: k.frame });
      }
      return { set: done.length, keyframes: done };
    }),
);

tool(
  "delete_keyframes",
  "Delete keyframes of a timeline: specific frames, a frame range, or all.",
  {
    project: projectArg,
    timeline: z.string(),
    frames: z.array(z.number().int()).optional(),
    from_frame: z.number().int().optional(),
    to_frame: z.number().int().optional(),
    all: z.boolean().optional(),
  },
  (a) =>
    mutate(a.project, (proj) => {
      const tl = P.findTimeline(proj.data, a.timeline);
      let removed = 0;
      for (const key of Object.keys(tl.keyframes || {})) {
        const f = Number(key);
        const hit = a.all || a.frames?.includes(f) || (a.from_frame != null && a.to_frame != null && f >= a.from_frame && f <= a.to_frame);
        if (hit) { delete tl.keyframes[key]; removed++; }
      }
      return { removed };
    }),
);

tool(
  "shift_keyframes",
  "Move all keyframes of a timeline (and optionally its children) by a number of frames, e.g. to delay an animation.",
  { project: projectArg, timeline: z.string(), offset: z.number().int(), include_children: z.boolean().optional() },
  (a) =>
    mutate(a.project, (proj) => {
      const tl = P.findTimeline(proj.data, a.timeline);
      const list = a.include_children ? P.subtree(proj.data, tl) : [tl];
      for (const t of list) {
        const kf = {};
        for (const [k, v] of Object.entries(t.keyframes || {})) {
          const nf = Number(k) + a.offset;
          if (nf < 0) throw new Error(`Shift would move frame ${k} of "${P.displayName(proj.data, t)}" below 0.`);
          kf[String(nf)] = v;
        }
        t.keyframes = kf;
      }
      return { shifted: list.length };
    }),
);

// ---------------------------------------------------------------- timelines

tool(
  "get_timeline",
  "Show a timeline in full: keyframes with all values, defaults, parent and flags.",
  { project: projectArg, timeline: z.string() },
  ({ project, timeline }) => {
    const { data } = P.loadProject(project);
    const tl = P.findTimeline(data, timeline);
    return P.timelineInfo(data, tl, { keyframes: true });
  },
);

tool(
  "update_timeline",
  "Change timeline properties: name, parent, visibility, lock, and render flags (shadows, glow, fog, backfaces...).",
  {
    project: projectArg,
    timeline: z.string(),
    name: z.string().optional(),
    parent: z.string().optional().describe("New parent (id/name) or \"root\""),
    hide: z.boolean().optional(),
    lock: z.boolean().optional(),
    color_tag: z.number().int().optional(),
    flags: z.record(z.string(), z.any()).optional().describe("Other timeline fields, e.g. {\"shadows\":false, \"glow\":true, \"fog\":false, \"backfaces\":true, \"wind\":true}"),
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const tl = P.findTimeline(data, a.timeline);
      if (a.name !== undefined) tl.name = a.name;
      if (a.hide !== undefined) tl.hide = a.hide;
      if (a.lock !== undefined) tl.lock = a.lock;
      if (a.color_tag !== undefined) tl.color_tag = a.color_tag;
      const protectedKeys = new Set(["id", "type", "temp", "part_of", "parts", "keyframes", "parent", "parent_tree_index"]);
      for (const [k, v] of Object.entries(a.flags || {})) {
        if (protectedKeys.has(k)) throw new Error(`Use the dedicated tool/argument to change "${k}".`);
        tl[k] = v;
      }
      if (a.parent !== undefined) {
        const newParent = a.parent === "root" ? "root" : P.findTimeline(data, a.parent).id;
        if (P.subtree(data, tl).some((t) => t.id === newParent)) throw new Error("Cannot parent a timeline to itself or its children.");
        tl.parent = newParent;
        tl.parent_tree_index = data.timelines.filter((t) => t !== tl && (t.parent ?? "root") === newParent && !t.part_of).length;
      }
      return { timeline: P.timelineInfo(data, tl) };
    }),
);

tool(
  "delete_timeline",
  "Delete a timeline and everything parented to it.",
  { project: projectArg, timeline: z.string() },
  (a) => mutate(a.project, (proj) => P.deleteTimeline(proj.data, P.findTimeline(proj.data, a.timeline))),
);

tool(
  "duplicate_timeline",
  "Duplicate a timeline with its children and animation (e.g. to make a crowd). Optional position offset [x,y,z] is added to all its position keyframes.",
  { project: projectArg, timeline: z.string(), name: z.string().optional(), parent: z.string().optional(), offset: vec3.optional() },
  (a) =>
    mutate(a.project, (proj) => {
      const tl = P.duplicateTimeline(proj.data, P.findTimeline(proj.data, a.timeline), a);
      return { id: tl.id, name: P.displayName(proj.data, tl) };
    }),
);

// ---------------------------------------------------------------- scene settings

tool(
  "set_background",
  `Set sky, sun, fog, wind, ground and biome settings. Colors as "#RRGGBB". sky_time is the sun angle in degrees: 0 = noon (sun overhead), -45 = default morning, -90 / 90 = sunrise / sunset, 180 = midnight. sky_rotation turns the sun path. Valid keys: ${BACKGROUND_KEYS.join(", ")}`,
  { project: projectArg, settings: z.record(z.string(), z.any()) },
  (a) =>
    mutate(a.project, (proj) => {
      const bg = (proj.data.background ??= {});
      for (const [k, v] of Object.entries(a.settings)) {
        if (!BACKGROUND_KEYS.includes(k)) throw new Error(`Unknown background key "${k}". Valid: ${BACKGROUND_KEYS.join(", ")}`);
        bg[k] = k.endsWith("_color") && typeof v !== "boolean" ? P.normColor(v) : v;
      }
      return { background: bg };
    }),
);

tool(
  "set_project_settings",
  `Change project settings (name, author, description, video_width, video_height, tempo, video_keep_aspect_ratio), the active camera, and render settings (keys: ${RENDER_KEYS.join(", ")}).`,
  {
    project: projectArg,
    project_settings: z.record(z.string(), z.any()).optional(),
    active_camera: z.string().optional().describe("Camera timeline for the main view, or \"work\" for the free work camera"),
    render: z.record(z.string(), z.any()).optional(),
  },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      const allowed = ["name", "author", "description", "video_width", "video_height", "tempo", "video_keep_aspect_ratio", "grid_rows", "grid_columns"];
      for (const [k, v] of Object.entries(a.project_settings || {})) {
        if (!allowed.includes(k)) throw new Error(`Unknown project setting "${k}". Valid: ${allowed.join(", ")}`);
        data.project[k] = v;
      }
      if (a.active_camera) {
        if (a.active_camera === "work") data.project.view_main_camera = -4;
        else {
          const cam = P.findTimeline(data, a.active_camera);
          if (cam.type !== "camera") throw new Error(`${a.active_camera} is not a camera.`);
          data.project.view_main_camera = cam.id;
        }
      }
      if (a.render) {
        const r = (data.render ??= {});
        for (const [k, v] of Object.entries(a.render)) {
          if (!RENDER_KEYS.includes(k)) throw new Error(`Unknown render key "${k}". Valid: ${RENDER_KEYS.join(", ")}`);
          r[k] = k.endsWith("_color") ? P.normColor(v) : v;
        }
        // A named render preset would override these values on load.
        data.project.render_settings = "";
      }
      return { project: data.project, render: data.render };
    }),
);

tool(
  "add_marker",
  "Add a named marker on the timeline at a frame (useful to note scenes/beats).",
  { project: projectArg, frame: z.number().int().min(0), name: z.string(), color: z.number().int().optional() },
  (a) =>
    mutate(a.project, (proj) => {
      const { data } = proj;
      data.markers ??= [];
      const m = { id: P.newId(data), position: a.frame, name: a.name, color: a.color ?? 0 };
      data.markers.push(m);
      return { marker: m };
    }),
);

// ---------------------------------------------------------------- raw access

tool(
  "get_raw_json",
  "Read raw project JSON at a dot path (e.g. \"project\", \"background\", \"timelines.0\"). Escape hatch for anything the other tools don't cover.",
  { project: projectArg, path: z.string().optional() },
  (a) => {
    const v = P.getPath(P.loadProject(a.project).data, a.path || "");
    const text = JSON.stringify(v, null, 1) ?? "undefined";
    return text.length > 60000 ? text.slice(0, 60000) + "\n... (truncated, use a narrower path)" : text;
  },
);

tool(
  "set_raw_json",
  "Set (or delete, with value omitted) a raw JSON value at a dot path. Use with care; a backup is kept in .mcp-backups.",
  { project: projectArg, path: z.string(), value: z.any().optional() },
  (a) =>
    mutate(a.project, (proj) => {
      if (["format", "templates", "timelines", "resources"].includes(a.path)) throw new Error(`Refusing to replace "${a.path}" wholesale.`);
      P.setPath(proj.data, a.path, a.value);
      return { path: a.path };
    }),
);

// ---------------------------------------------------------------- start

const transport = new StdioServerTransport();
await server.connect(transport);
