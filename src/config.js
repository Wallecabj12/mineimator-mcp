import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// Default install dir: the folder that contains this "mineimator-mcp" folder,
// if it looks like a Mine-imator install; otherwise the env var must be set.
function guessInstallDir() {
  const parent = path.resolve(here, "..", "..");
  if (fs.existsSync(path.join(parent, "Data", "Minecraft"))) return parent;
  return parent;
}

function findExe(dir) {
  if (process.env.MINEIMATOR_EXE) return process.env.MINEIMATOR_EXE;
  try {
    const exe = fs.readdirSync(dir).find((f) => /^Mine-imator.*\.exe$/i.test(f));
    if (exe) return path.join(dir, exe);
  } catch {}
  return null;
}

const installDir = path.resolve(process.env.MINEIMATOR_DIR || guessInstallDir());

export const config = {
  installDir,
  projectsDir: path.resolve(process.env.MINEIMATOR_PROJECTS_DIR || path.join(installDir, "Projects")),
  particlesDir: path.join(installDir, "Particles"),
  exe: findExe(installDir),
  maxBackups: Number(process.env.MINEIMATOR_MAX_BACKUPS || 10),
};
