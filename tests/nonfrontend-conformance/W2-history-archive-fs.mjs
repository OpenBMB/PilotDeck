import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const store = "/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026";
const repository = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const artifactRoot = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/";
const cache = new Map();

function archivedEntry(filename) {
  const encoder = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W1/remediation/encoder-assembly-review-0203/candidate/";
  if (typeof filename === "string" && filename.startsWith(encoder)) {
    const id = "w1-full-20261026-016";
    if (!cache.has(id)) {
      const manifest = JSON.parse(fs.readFileSync(path.join(store, "candidates", `${id}.json`), "utf8"));
      if (!manifest.verifiedRestore) throw new Error("Unverified W1 encoder archive");
      cache.set(id, new Map(manifest.entries.map(entry => [entry.path, entry])));
    }
    return cache.get(id).get(filename.slice(encoder.length));
  }
  if (typeof filename !== "string" || !filename.startsWith(artifactRoot)) return undefined;
  const relative = filename.slice(artifactRoot.length);
  const parts = relative.split("/");
  const boundary = parts.indexOf("candidate");
  if (boundary < 0) return undefined;
  const candidate = parts.slice(0, boundary + 1).join("/");
  const id = `w2-full-20261026-${candidate.replaceAll("/", "-")}`;
  if (!cache.has(id)) {
    const manifestPath = path.join(store, "candidates", `${id}.json`);
    if (!fs.existsSync(manifestPath)) return undefined;
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    cache.set(id, new Map(manifest.entries.map(entry => [entry.path, entry])));
  }
  return cache.get(id).get(parts.slice(boundary + 1).join("/"));
}

// Historical receipt paths remain unchanged; read missing frozen files from Git.
export default new Proxy(fs, {
  get(target, property) {
    if (property === "existsSync") return filename => fs.existsSync(filename) || Boolean(archivedEntry(filename));
    if (property === "readFileSync") return (filename, options) => {
      const entry = archivedEntry(filename);
      if (!entry || entry.link !== null) return fs.readFileSync(filename, options);
      const bytes = execFileSync("git", ["-C", repository, "cat-file", "blob", entry.blob], { maxBuffer: 64 * 1024 * 1024 });
      const encoding = typeof options === "string" ? options : options?.encoding;
      return encoding ? bytes.toString(encoding) : bytes;
    };
    return Reflect.get(target, property);
  },
});
