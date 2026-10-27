import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repository = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const store = "/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026/candidates";
const ids = ["w3-full-history-014-20261026", "w3-full-history-034-20261026", "w3-full-history-040-20261026",
  "w5-full-history-20261026-0691", "w5-full-history-20261026-0691-supplement"];
const roots = new Map();
for (const id of ids) {
  const manifest = JSON.parse(fs.readFileSync(path.join(store, `${id}.json`), "utf8"));
  if (!manifest.verifiedRestore) throw new Error(`Unverified archive ${id}`);
  const entries = roots.get(manifest.originalPath) ?? new Map();
  for (const entry of manifest.entries) {
    if (entries.has(entry.path) && entries.get(entry.path).blob !== entry.blob) throw new Error(`Archive collision: ${entry.path}`);
    entries.set(entry.path, entry);
  }
  roots.set(manifest.originalPath, entries);
}

function lookup(filename) {
  if (typeof filename !== "string") return undefined;
  for (const [root, entries] of roots) {
    if (filename === root) return { root, directory: true };
    if (filename.startsWith(`${root}/`)) {
      const relative = filename.slice(root.length + 1);
      const entry = entries.get(relative);
      if (entry) return { root, entry };
      if ([...entries.keys()].some(key => key.startsWith(`${relative}/`))) return { root, directory: true };
    }
  }
  return undefined;
}

export function restoreArchivedInput(source, destination) {
  if (!roots.has(source)) throw new Error(`Input not in composed archive mapping: ${source}`);
  const helper = fileURLToPath(new URL("./W2-reference-archive-20261026.py", import.meta.url));
  return JSON.parse(execFileSync("python3", [helper, "restore", "--source", source, "--destination", destination],
    { encoding: "utf8", maxBuffer: 1024 * 1024 }));
}

export function retainedEvidence(filename) {
  const root = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r2650-linux-task-descendant-a";
  const manifest = JSON.parse(fs.readFileSync(path.join(store, "w5-full-history-20261026-0691.json"), "utf8"));
  if (!filename.startsWith(`${root}/`) || !manifest.evidenceRetained.includes(filename.slice(root.length + 1))) {
    throw new Error(`Evidence not declared retained: ${filename}`);
  }
  return filename;
}

export default new Proxy(fs, {
  get(target, property) {
    if (property === "readFileSync") return (filename, options) => {
      const archived = lookup(filename);
      if (!archived?.entry) return fs.readFileSync(filename, options);
      const raw = execFileSync("git", ["-C", repository, "cat-file", "blob", archived.entry.blob], { maxBuffer: 64 * 1024 * 1024 });
      const encoding = typeof options === "string" ? options : options?.encoding;
      return encoding ? raw.toString(encoding) : raw;
    };
    if (property === "existsSync") return filename => Boolean(lookup(filename)) || fs.existsSync(filename);
    return Reflect.get(target, property);
  },
});
