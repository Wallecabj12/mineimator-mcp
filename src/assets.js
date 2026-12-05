// Read-only access to the Minecraft assets bundled with Mine-imator (Data/Minecraft/<version>.midata + .zip).
import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import { config } from "./config.js";

let cache = null;

function findAssetsFiles() {
  const dir = path.join(config.installDir, "Data", "Minecraft");
  if (!fs.existsSync(dir)) throw new Error(`Minecraft assets folder not found: ${dir}`);
  const midatas = fs.readdirSync(dir).filter((f) => f.endsWith(".midata"));
  if (!midatas.length) throw new Error(`No .midata file in ${dir}`);
  // Pick the highest version (e.g. "26.3.midata").
  midatas.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const midata = path.join(dir, midatas[midatas.length - 1]);
  const zip = midata.replace(/\.midata$/, ".zip");
  return { midata, zip: fs.existsSync(zip) ? zip : null };
}

export function assets() {
  if (cache) return cache;
  const files = findAssetsFiles();
  const data = JSON.parse(fs.readFileSync(files.midata, "utf8"));
  let zip = null;
  const modelIndex = new Map(); // basename -> zip entry name
  if (files.zip) {
    zip = new AdmZip(files.zip);
    for (const e of zip.getEntries()) {
      if (e.entryName.endsWith(".mimodel")) modelIndex.set(path.posix.basename(e.entryName), e.entryName);
    }
  }
  cache = { files, data, zip, modelIndex };
  return cache;
}

function parseDefaultState(str) {
  const out = {};
  if (!str) return out;
  for (const pair of String(str).split(",")) {
    const [k, v] = pair.split("=");
    if (k && v !== undefined) out[k.trim()] = v.trim();
  }
  return out;
}

function describeModel(entry) {
  const states = {};
  for (const [name, values] of Object.entries(entry.states || {})) {
    states[name] = values.map((v) => (v && typeof v === "object" ? v.value : v));
  }
  return { name: entry.name, states, default_state: parseDefaultState(entry.default_state) };
}

export function listCharacters() {
  return (assets().data.characters || []).map(describeModel);
}

export function listSpecialBlocks() {
  return (assets().data.special_blocks || []).map(describeModel);
}

export function listBlocks() {
  return (assets().data.blocks || []).map(describeModel);
}

export function listItems() {
  return assets().data.item_textures || [];
}

export function listBiomes() {
  const out = [];
  for (const b of assets().data.biomes || []) {
    out.push(b.name);
    for (const v of b.variant || []) out.push(v.name);
  }
  return out;
}

export function listParticleTemplates() {
  return (assets().data.particles || []).map((p) => p.name);
}

export function assetsVersion() {
  const d = assets().data;
  return `${d.version} (patch ${d.patch})`;
}

export function findModelEntry(name) {
  const d = assets().data;
  return (
    (d.characters || []).find((c) => c.name === name) ||
    (d.special_blocks || []).find((c) => c.name === name) ||
    null
  );
}

/** Default state of a block, merged with the given state (so e.g. logs keep axis=y). */
export function blockStateWithDefaults(name, state = {}) {
  const entry = findBlockEntry(name);
  return { ...parseDefaultState(entry?.default_state), ...state };
}

export function findBlockEntry(name) {
  return (assets().data.blocks || []).find((b) => b.name === name) || null;
}

/** Resolve the .mimodel file a character/special block uses for a given state. */
export function resolveModelFile(name, state = {}) {
  const entry = findModelEntry(name);
  if (!entry) return null;
  const full = { ...parseDefaultState(entry.default_state), ...state };
  let file = entry.file || null;
  for (const [sname, values] of Object.entries(entry.states || {})) {
    const cur = full[sname] ?? values[0]?.value;
    const v = values.find((x) => x.value === cur);
    if (v && v.file) file = v.file;
  }
  return file;
}

/** Return the body-part tree of a character / special block model. */
export function getModelParts(name, state = {}) {
  const file = resolveModelFile(name, state);
  if (!file) throw new Error(`Unknown model "${name}". Use list_assets with category "characters" or "special_blocks".`);
  const a = assets();
  const entryName = a.modelIndex.get(path.posix.basename(file));
  if (!entryName) throw new Error(`Model file ${file} not found in assets zip`);
  const json = JSON.parse(a.zip.readAsText(entryName));
  const walk = (parts) =>
    (parts || []).map((p) => {
      const node = { name: p.name };
      if (p.position) node.position = p.position;
      if (p.bend) node.bend_axis = p.bend.axis;
      const kids = walk(p.parts);
      if (kids.length) node.parts = kids;
      return node;
    });
  return { model: name, file, tree: walk(json.parts) };
}

export function flattenPartNames(tree) {
  const out = [];
  const rec = (nodes) => nodes.forEach((n) => { out.push(n.name); if (n.parts) rec(n.parts); });
  rec(tree);
  return out;
}
