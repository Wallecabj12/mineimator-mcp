// Reading, writing and editing Mine-imator .miproject files (JSON, format >= 34).
//
// Coordinate notes (from the Mine-imator source):
//  * Internally Mine-imator is Z-up: POS_Z / ROT_Z / SCA_Z are the vertical axis.
//  * The editor UI (default setting) shows Y as up, i.e. UI "Y" = POS_Z and UI "Z" = POS_Y.
//  * 16 units = 1 Minecraft block.
//  * A camera with no rotation looks along +POS_Y. Positive ROT_X tilts it down,
//    ROT_Z turns it (yaw), ROT_Y rolls it.
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import {
  PROJECT_FORMAT, CREATED_IN, VALUE_NAMES, BOOL_VALUES, COLOR_VALUES, STRING_VALUES, REF_VALUES,
  TRANSITIONS, TIMELINE_TYPES,
} from "./constants.js";

const VALUE_SET = new Set(VALUE_NAMES);

// ---------------------------------------------------------------- files

export function resolveProjectPath(ref) {
  if (!ref) throw new Error("A project is required (name in the Projects folder or a path to a .miproject file).");
  const candidates = [];
  if (path.isAbsolute(ref) || /[\\/]/.test(ref)) {
    const p = path.resolve(ref);
    candidates.push(p, p.endsWith(".miproject") ? null : p + ".miproject", path.join(p, path.basename(p) + ".miproject"));
  } else {
    const name = ref.replace(/\.miproject$/i, "");
    candidates.push(
      path.join(config.projectsDir, name, name + ".miproject"),
      path.join(config.projectsDir, name + ".miproject"),
    );
  }
  for (const c of candidates) if (c && fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  // A folder holding exactly one .miproject
  for (const c of candidates) {
    if (c && fs.existsSync(c) && fs.statSync(c).isDirectory()) {
      const f = fs.readdirSync(c).filter((x) => x.endsWith(".miproject"));
      if (f.length === 1) return path.join(c, f[0]);
    }
  }
  throw new Error(`Project not found: ${ref}. Use list_projects to see available projects.`);
}

export function listProjects() {
  const out = [];
  const dir = config.projectsDir;
  if (!fs.existsSync(dir)) return out;
  const walk = (d, depth) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth < 2 && !e.name.startsWith(".")) walk(p, depth + 1);
      else if (e.isFile() && e.name.endsWith(".miproject")) {
        const st = fs.statSync(p);
        out.push({ name: path.basename(e.name, ".miproject"), path: p, modified: st.mtime.toISOString(), size: st.size });
      }
    }
  };
  walk(dir, 0);
  return out.sort((a, b) => b.modified.localeCompare(a.modified));
}

export function loadProject(ref) {
  const file = resolveProjectPath(ref);
  let text = fs.readFileSync(file, "utf8");
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`Could not parse ${file} as JSON (${e.message}). Only .miproject files from Mine-imator 1.1+ are supported.`);
  }
  if (typeof data.format !== "number") throw new Error(`${file} has no "format" field; not a Mine-imator project.`);
  data.templates ??= [];
  data.timelines ??= [];
  data.resources ??= [];
  return { file, folder: path.dirname(file), data };
}

function cleanNumbers(v) {
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return 0;
    if (Math.abs(v) < 1e-9) return 0;
    return Math.round(v * 1e6) / 1e6;
  }
  if (Array.isArray(v)) return v.map(cleanNumbers);
  if (v && typeof v === "object") {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = cleanNumbers(x);
    return o;
  }
  return v;
}

export function saveProject(proj) {
  const { file, data } = proj;
  if (fs.existsSync(file) && config.maxBackups > 0) {
    const bdir = path.join(path.dirname(file), ".mcp-backups");
    fs.mkdirSync(bdir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    fs.copyFileSync(file, path.join(bdir, `${path.basename(file, ".miproject")}.${stamp}.miproject.bak`));
    const olds = fs.readdirSync(bdir).filter((f) => f.endsWith(".bak")).sort();
    while (olds.length > config.maxBackups) fs.unlinkSync(path.join(bdir, olds.shift()));
  }
  const text = JSON.stringify(cleanNumbers(data), null, "\t");
  const tmp = file + ".mcp-tmp";
  fs.writeFileSync(tmp, text, "utf8");
  fs.renameSync(tmp, file);
  return file;
}

export function createProject({ name, author = "", description = "", width = 1920, height = 1080, tempo = 24, folder }) {
  if (!name || /[<>:"/\\|?*]/.test(name)) throw new Error("Invalid project name (avoid < > : \" / \\ | ? *).");
  const dir = folder ? path.resolve(folder) : path.join(config.projectsDir, name);
  const file = path.join(dir, name + ".miproject");
  if (fs.existsSync(file)) throw new Error(`Project already exists: ${file}`);
  fs.mkdirSync(dir, { recursive: true });
  const data = {
    format: PROJECT_FORMAT,
    created_in: CREATED_IN,
    project: {
      name, author, description,
      video_width: width, video_height: height, video_keep_aspect_ratio: true,
      tempo,
    },
    templates: [],
    timelines: [],
    resources: [],
  };
  const proj = { file, folder: dir, data };
  saveProject(proj);
  return proj;
}

// ---------------------------------------------------------------- ids & lookup

function allIds(data) {
  const ids = new Set();
  for (const l of [data.templates, data.timelines, data.resources, data.markers || []]) for (const o of l) ids.add(o.id);
  for (const t of data.templates) for (const pt of t.particles?.types || []) ids.add(pt.id);
  return ids;
}

export function newId(data, taken = allIds(data)) {
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let id;
  do {
    id = "";
    for (let i = 0; i < 16; i++) id += chars[Math.floor(Math.random() * chars.length)];
  } while (taken.has(id));
  taken.add(id);
  return id;
}

export function displayName(data, tl) {
  if (tl.name) return tl.name;
  if (tl.type === "bodypart" && tl.model_part_name) return tl.model_part_name;
  const t = data.templates.find((x) => x.id === tl.temp);
  if (t?.name) return t.name;
  if (t?.model?.name) return t.model.name;
  if (t?.block?.name) return t.block.name;
  if (t?.item?.name) return t.item.name.replace(/^item\//, "");
  return tl.type;
}

function childrenOf(data, parentId) {
  return data.timelines
    .filter((t) => (t.parent ?? "root") === parentId)
    .sort((a, b) => (a.parent_tree_index ?? 0) - (b.parent_tree_index ?? 0));
}

/** Find a timeline by id, by (unique) name, or by "Parent/child" path. */
export function findTimeline(data, ref, { required = true } = {}) {
  if (ref == null || ref === "") {
    if (required) throw new Error("A timeline reference is required.");
    return null;
  }
  const byId = data.timelines.find((t) => t.id === ref);
  if (byId) return byId;
  if (typeof ref === "string" && ref.includes("/")) {
    const [head, ...rest] = ref.split("/");
    let cur = findTimeline(data, head, { required });
    for (const seg of rest) {
      if (!cur) return null;
      const kids = data.timelines.filter((t) => t.parent === cur.id || t.part_of === cur.id);
      const next =
        kids.find((t) => t.id === seg) ||
        kids.find((t) => displayName(data, t) === seg) ||
        kids.find((t) => t.model_part_name === seg);
      if (!next) {
        // Body part of a character that was not created yet.
        if (required) throw new Error(`"${seg}" not found under "${displayName(data, cur)}".`);
        return null;
      }
      cur = next;
    }
    return cur;
  }
  const byName = data.timelines.filter((t) => displayName(data, t) === ref);
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) {
    throw new Error(`Several timelines are named "${ref}": ${byName.map((t) => t.id).join(", ")}. Use the id or a "Parent/child" path.`);
  }
  const ci = data.timelines.filter((t) => displayName(data, t).toLowerCase() === String(ref).toLowerCase());
  if (ci.length === 1) return ci[0];
  if (required) throw new Error(`Timeline not found: ${ref}. Use get_project to list timelines.`);
  return null;
}

function findResourceOrTimelineId(data, ref) {
  if (ref === null || ref === "null" || ref === "none") return ref === "none" ? "none" : "null";
  if (ref === "default") return "default";
  if (data.resources.find((r) => r.id === ref)) return ref;
  const tl = findTimeline(data, ref, { required: false });
  if (tl) return tl.id;
  throw new Error(`Reference not found: ${ref}`);
}

// ---------------------------------------------------------------- values

export function normColor(c) {
  if (Array.isArray(c)) {
    const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return ("#" + h(c[0]) + h(c[1]) + h(c[2])).toUpperCase();
  }
  if (typeof c === "number") return "#" + c.toString(16).padStart(6, "0").toUpperCase();
  let s = String(c).trim();
  if (!s.startsWith("#")) s = "#" + s;
  if (/^#[0-9a-f]{3}$/i.test(s)) s = "#" + s.slice(1).split("").map((x) => x + x).join("");
  if (!/^#[0-9a-f]{6}$/i.test(s)) throw new Error(`Invalid color "${c}". Use "#RRGGBB" or [r,g,b].`);
  return s.toUpperCase();
}

/** Convert user-friendly value input to the stored form. */
export function normalizeValues(data, values = {}) {
  const out = {};
  for (const [rawKey, v] of Object.entries(values)) {
    const key = rawKey.toUpperCase();
    if (!VALUE_SET.has(key)) throw new Error(`Unknown value "${rawKey}". Use list_assets category "values" for valid names.`);
    if (BOOL_VALUES.has(key)) out[key] = Boolean(v);
    else if (COLOR_VALUES.has(key)) out[key] = normColor(v);
    else if (STRING_VALUES.has(key)) {
      if (key === "TRANSITION" && !TRANSITIONS.includes(String(v))) throw new Error(`Unknown transition "${v}". Valid: ${TRANSITIONS.join(", ")}`);
      out[key] = String(v);
    } else if (REF_VALUES.has(key)) out[key] = findResourceOrTimelineId(data, v);
    else if (key === "ITEM_NAME") out[key] = String(v);
    else {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`Value ${key} must be a number (got ${JSON.stringify(v)}).`);
      out[key] = n;
    }
  }
  return out;
}

/**
 * Convert UI-convention vectors (Y up) to internal values (Z up).
 * position/rotation/scale: [x, y, z] as shown in the Mine-imator editor.
 */
export function transformToValues({ position, rotation, scale } = {}) {
  const o = {};
  if (position) { o.POS_X = position[0]; o.POS_Z = position[1]; o.POS_Y = position[2]; }
  if (rotation) { o.ROT_X = rotation[0]; o.ROT_Z = rotation[1]; o.ROT_Y = rotation[2]; }
  if (scale != null) {
    const s = typeof scale === "number" ? [scale, scale, scale] : scale;
    o.SCA_X = s[0]; o.SCA_Z = s[1]; o.SCA_Y = s[2];
  }
  return o;
}

/** Rotation values that make a camera at `from` look at `to` (both UI convention, Y up). */
export function lookAtValues(from, to, roll = 0) {
  const dx = to[0] - from[0];
  const dy = to[2] - from[2]; // internal Y = UI Z
  const dz = to[1] - from[1]; // internal Z = UI Y (up)
  const len = Math.hypot(dx, dy, dz) || 1;
  const pitch = -Math.asin(dz / len) * (180 / Math.PI);
  const yaw = Math.atan2(dx, dy) * (180 / Math.PI);
  return { ROT_X: pitch, ROT_Z: yaw, ROT_Y: roll };
}

// ---------------------------------------------------------------- timelines

function attach(data, tl, parentRef) {
  let parentId = "root";
  if (parentRef && parentRef !== "root") parentId = findTimeline(data, parentRef).id;
  tl.parent = parentId;
  tl.parent_tree_index = childrenOf(data, parentId).filter((t) => t.part_of == null).length;
  data.timelines.push(tl);
  return tl;
}

export function addTimeline(data, { type, name, temp, parent, values, extra = {} }) {
  if (!TIMELINE_TYPES.includes(type)) throw new Error(`Unknown timeline type ${type}`);
  const tl = { id: newId(data), type, name: name ?? "" };
  if (temp) tl.temp = temp;
  Object.assign(tl, extra);
  tl.default_values = {};
  tl.keyframes = {};
  const v = normalizeValues(data, values || {});
  if (Object.keys(v).length) tl.keyframes["0"] = v;
  return attach(data, tl, parent);
}

export function addTemplate(data, tpl) {
  const t = { id: newId(data), ...tpl };
  data.templates.push(t);
  return t;
}

export function addResource(proj, { type, sourceFile, extra = {} }) {
  const { data, folder } = proj;
  let filename = "";
  if (sourceFile) {
    const src = path.resolve(sourceFile);
    if (!fs.existsSync(src)) throw new Error(`File not found: ${src}`);
    filename = path.basename(src);
    const dest = path.join(folder, filename);
    if (path.resolve(dest) !== src) {
      if (fs.existsSync(dest)) {
        const same = fs.statSync(dest).size === fs.statSync(src).size;
        if (!same) {
          const ext = path.extname(filename);
          filename = `${path.basename(filename, ext)}_${Date.now()}${ext}`;
        }
      }
      if (!fs.existsSync(path.join(folder, filename))) fs.copyFileSync(src, path.join(folder, filename));
    }
  }
  const r = { id: newId(data), type, filename, ...extra, material_format: extra.material_format ?? 0 };
  data.resources.push(r);
  return r;
}

/** Set (merge) a keyframe. Returns the stored keyframe. */
export function setKeyframe(data, tl, frame, values, { replace = false } = {}) {
  const f = Math.round(Number(frame));
  if (!Number.isFinite(f) || f < 0) throw new Error(`Invalid frame ${frame}`);
  tl.keyframes ??= {};
  const key = String(f);
  const v = normalizeValues(data, values);
  tl.keyframes[key] = replace ? v : { ...(tl.keyframes[key] || {}), ...v };
  // Keep keyframes sorted by position.
  const sorted = Object.keys(tl.keyframes).map(Number).sort((a, b) => a - b);
  const kf = {};
  for (const k of sorted) kf[String(k)] = tl.keyframes[String(k)];
  tl.keyframes = kf;
  return tl.keyframes[key];
}

/**
 * Get (or create) the body-part timeline of a character / special block.
 * Mine-imator regenerates the missing parts on load because model_version is set to -1.
 */
export function getOrCreatePart(data, owner, partName) {
  if (!["char", "spblock", "model"].includes(owner.type)) {
    throw new Error(`"${displayName(data, owner)}" is a ${owner.type}, it has no body parts.`);
  }
  const existing = data.timelines.find((t) => t.part_of === owner.id && t.model_part_name === partName);
  if (existing) return existing;
  const tpl = data.templates.find((t) => t.id === owner.temp);
  if (tpl?.model) tpl.model.model_version = -1;
  const part = {
    id: newId(data),
    type: "bodypart",
    name: "",
    temp: owner.temp,
    model_part_name: partName,
    part_of: owner.id,
    default_values: {},
    keyframes: {},
    parent: owner.id,
    parent_tree_index: 0,
    inherit: { position: true, rotation: true, scale: true, alpha: true, color: true, texture: true, surface: true, subsurface: true, visibility: true, bend: true, rot_point: true, glow_color: true, select: true, pose: true },
    scale_resize: false,
  };
  owner.parts ??= [];
  owner.parts.push(part.id);
  data.timelines.push(part);
  return part;
}

/** All timelines in the subtree of `tl` (including tl). */
export function subtree(data, tl) {
  const out = [tl];
  for (let i = 0; i < out.length; i++) {
    for (const t of data.timelines) if ((t.parent === out[i].id || t.part_of === out[i].id) && !out.includes(t)) out.push(t);
  }
  return out;
}

export function deleteTimeline(data, tl) {
  const victims = subtree(data, tl);
  const ids = new Set(victims.map((t) => t.id));
  data.timelines = data.timelines.filter((t) => !ids.has(t.id));
  // Scrub references
  for (const t of data.timelines) {
    if (t.parts) t.parts = t.parts.filter((p) => !ids.has(p));
    for (const kf of [t.default_values || {}, ...Object.values(t.keyframes || {})]) {
      for (const k of Object.keys(kf)) if (REF_VALUES.has(k) && ids.has(kf[k])) kf[k] = "null";
    }
  }
  if (data.project?.view_main_camera && ids.has(data.project.view_main_camera)) data.project.view_main_camera = -4;
  if (data.project?.view_second_camera && ids.has(data.project.view_second_camera)) data.project.view_second_camera = -5;
  // Re-index siblings
  const parents = new Set(victims.map((t) => t.parent));
  for (const p of parents) childrenOf(data, p).forEach((t, i) => (t.parent_tree_index = i));
  const removedTemplates = pruneUnused(data);
  return { removed: victims.length, removedTemplates };
}

/** Remove templates/resources nothing refers to. */
export function pruneUnused(data) {
  const usedTemps = new Set(data.timelines.map((t) => t.temp).filter(Boolean));
  const before = data.templates.length;
  data.templates = data.templates.filter((t) => usedTemps.has(t.id));
  const text = JSON.stringify({ t: data.templates, l: data.timelines, p: data.project, b: data.background });
  data.resources = data.resources.filter((r) => text.includes(`"${r.id}"`));
  return before - data.templates.length;
}

export function duplicateTimeline(data, tl, { name, parent, offset } = {}) {
  const src = subtree(data, tl);
  const map = new Map();
  const taken = allIds(data);
  for (const t of src) map.set(t.id, newId(data, taken));
  const remap = (id) => (map.has(id) ? map.get(id) : id);
  const copies = src.map((t) => {
    const c = JSON.parse(JSON.stringify(t));
    c.id = remap(t.id);
    if (c.parent) c.parent = remap(c.parent);
    if (c.part_of) c.part_of = remap(c.part_of);
    if (c.part_root) c.part_root = remap(c.part_root);
    if (c.parts) c.parts = c.parts.map(remap);
    for (const kf of [c.default_values || {}, ...Object.values(c.keyframes || {})]) {
      for (const k of Object.keys(kf)) if (REF_VALUES.has(k)) kf[k] = remap(kf[k]);
    }
    return c;
  });
  const root = copies[0];
  if (name) root.name = name;
  data.timelines.push(...copies.slice(1));
  const parentRef = parent ?? (!tl.parent || tl.parent === "root" ? null : tl.parent);
  attach(data, root, parentRef);
  // attach() appends the root after its parts; parents should come first in the file.
  data.timelines.splice(data.timelines.indexOf(root), 1);
  data.timelines.splice(data.timelines.length - (copies.length - 1), 0, root);
  if (offset) {
    const o = transformToValues({ position: offset });
    for (const kf of Object.values(root.keyframes || {})) {
      for (const k of ["POS_X", "POS_Y", "POS_Z"]) if (o[k]) kf[k] = (kf[k] ?? 0) + o[k];
    }
    if (!Object.keys(root.keyframes || {}).length) root.keyframes = { 0: { POS_X: o.POS_X, POS_Y: o.POS_Y, POS_Z: o.POS_Z } };
  }
  return root;
}

// ---------------------------------------------------------------- summaries

export function timelineInfo(data, tl, { keyframes = false } = {}) {
  const info = { id: tl.id, type: tl.type, name: displayName(data, tl) };
  const tpl = data.templates.find((t) => t.id === tl.temp);
  if (tpl) {
    if (tpl.model?.name) info.model = tpl.model.name;
    if (tpl.model?.state && Object.keys(tpl.model.state).length) info.state = tpl.model.state;
    if (tpl.block?.name) info.block = tpl.block.name;
    if (tpl.item?.name) info.item = tpl.item.name;
  }
  if (tl.model_part_name) info.part = tl.model_part_name;
  if (tl.hide) info.hidden = true;
  if (tl.lock) info.locked = true;
  const frames = Object.keys(tl.keyframes || {}).map(Number).sort((a, b) => a - b);
  if (frames.length) info.keyframe_frames = frames;
  if (keyframes) {
    info.keyframes = tl.keyframes || {};
    info.default_values = tl.default_values || {};
    info.parent = tl.parent ?? "root";
    for (const k of ["text", "color_tag", "depth", "shadows", "glow", "backfaces", "fog", "inherit"]) if (tl[k] !== undefined) info[k] = tl[k];
  }
  return info;
}

export function timelineTree(data) {
  const build = (parentId) =>
    childrenOf(data, parentId).map((t) => {
      const node = timelineInfo(data, t);
      const kids = build(t.id);
      if (kids.length) node.children = kids;
      return node;
    });
  return build("root");
}

export function projectSummary(proj) {
  const { data } = proj;
  const lastFrame = Math.max(0, ...data.timelines.flatMap((t) => Object.keys(t.keyframes || {}).map(Number)));
  const tempo = data.project?.tempo ?? 24;
  return {
    file: proj.file,
    format: data.format,
    created_in: data.created_in,
    project: data.project,
    length: { last_keyframe: lastFrame, tempo, seconds: +(lastFrame / tempo).toFixed(2) },
    counts: { timelines: data.timelines.length, templates: data.templates.length, resources: data.resources.length, markers: (data.markers || []).length },
    background: data.background || {},
    render: data.render || {},
    markers: data.markers || [],
    resources: data.resources.map((r) => ({ id: r.id, type: r.type, filename: r.filename })),
    tree: timelineTree(data),
  };
}

// ---------------------------------------------------------------- raw JSON access

export function getPath(obj, p) {
  if (!p) return obj;
  let cur = obj;
  for (const seg of p.split(".")) {
    if (cur == null) return undefined;
    cur = cur[seg];
  }
  return cur;
}

export function setPath(obj, p, value) {
  const segs = p.split(".");
  let cur = obj;
  for (let i = 0; i < segs.length - 1; i++) {
    const s = segs[i];
    if (cur[s] == null || typeof cur[s] !== "object") cur[s] = /^\d+$/.test(segs[i + 1]) ? [] : {};
    cur = cur[s];
  }
  const last = segs[segs.length - 1];
  if (value === undefined) delete cur[last];
  else cur[last] = value;
}
