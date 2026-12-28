import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { createProjectId } from "./paths.js";

export async function resolveProjectPathFromId(projectsDir: string, projectId: string): Promise<string | null> {
  const markerPath = resolve(projectsDir, projectId, ".cwd");
  try {
    const marker = (await readFile(markerPath, "utf8")).trim();
    if (!marker) {
      return null;
    }
    const markerStat = await stat(marker);
    if (markerStat.isDirectory()) {
      return marker;
    }
  } catch {
    // No marker (or stale marker) — fall back to legacy id decoding.
  }
  return tryDecodeProjectId(projectId);
}

/**
 * Legacy project IDs are path-slug encodings where separators become `-`.
 * Recovery is heuristic-only; we keep this for backwards compatibility
 * when `.cwd` markers are missing.
 */
async function tryDecodeProjectId(id: string): Promise<string | null> {
  // Walk every `-` and treat it as a `/` boundary. Validate by checking
  // that the path exists AND `createProjectId(decoded)` round-trips back
  // to the original id (this catches names that happen to share an
  // encoded form but live on different paths).
  const segments = id.split("-");
  const isWindows = process.platform === "win32";
  for (let firstSlash = 0; firstSlash < segments.length; firstSlash += 1) {
    const candidates: string[] = [];
    if (isWindows) {
      // On Windows, try common drive letter prefixes (e.g. C:\Users\...)
      const rest = segments.slice(firstSlash).join("\\");
      for (const drive of ["C", "D", "E"]) {
        candidates.push(`${drive}:\\${rest}`);
      }
    }
    // Always try Unix-style as well (works on macOS/Linux, harmless on Windows)
    candidates.push("/" + segments.slice(firstSlash).join("/"));

    for (const candidate of candidates) {
      const reEncoded = createProjectId(candidate);
      if (reEncoded !== id) continue;
      try {
        const stats = await stat(candidate);
        if (stats.isDirectory()) {
          return candidate;
        }
      } catch {
        // ignore — try next candidate
      }
    }
  }
  return null;
}
