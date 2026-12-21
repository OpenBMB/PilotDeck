import { readdir, lstat, realpath } from "node:fs/promises";
import { join, resolve, relative, isAbsolute, basename, dirname, sep } from "node:path";

export type SessionFile = {
  path: string;
  sessionId: string;
  mtime: number;
  ctime: number;
  size: number;
};

const scans = new Map<string, Promise<SessionFile[]>>();

export function isInternalSession(sessionId: string): boolean {
  return /^(?:always-on-(?:discovery|workspace|report)|cron)[:\-]/.test(sessionId);
}

export function isSessionTranscriptFile(name: string): boolean {
  return name.endsWith(".jsonl") && !name.endsWith(".jsonl.active.jsonl");
}

function isProjectChatDirectory(projectsRoot: string, chatDir: string): boolean {
  if (!chatDir.startsWith(projectsRoot + sep)) return false;
  const local = relative(projectsRoot, chatDir);
  const parts = local.split(sep);
  return !isAbsolute(local) && parts.length === 2 && parts[0] !== '..' && parts[1] === 'chats';
}

/** History search needs the same validated paths as the catalog, without a stat per file. */
export async function listTranscriptPaths(
  pilotHome: string,
  chatDir: string,
): Promise<Pick<SessionFile, "path" | "sessionId">[]> {
  const projectsRoot = resolve(pilotHome, 'projects');
  const requested = resolve(chatDir);
  if (!isProjectChatDirectory(projectsRoot, requested)) return [];
  const projectId = basename(dirname(requested));
  if (projectId === '.' || projectId === '..') return [];
  const canonicalRoot = await realpath(projectsRoot).catch(() => null);
  if (!canonicalRoot) return [];
  // Build from the trusted storage root and a single project-name component;
  // never send the caller's arbitrary path to a filesystem operation.
  const directory = join(canonicalRoot, projectId, 'chats');
  if (!directory.startsWith(canonicalRoot + sep)) return [];
  const canonicalDirectory = await realpath(directory).catch(() => null);
  // A legacy name is allowed; a project/chats symlink escaping PilotHome is not.
  if (!canonicalDirectory || !isProjectChatDirectory(canonicalRoot, canonicalDirectory)) return [];
  const entries = await readdir(canonicalDirectory, { withFileTypes: true }).catch(() => []);
  return entries.filter((entry) => entry.isFile() && isSessionTranscriptFile(entry.name))
    .map(({ name }) => ({ path: join(canonicalDirectory, name), sessionId: name.slice(0, -".jsonl".length) }));
}

/** File attributes only: project counts must never parse every transcript. */
export function listSessionFiles(pilotHome: string, chatDir: string): Promise<SessionFile[]> {
  const key = `${resolve(pilotHome, 'projects')}\0${resolve(chatDir)}`;
  const running = scans.get(key);
  if (running) return running;
  const scan = scanSessionFiles(pilotHome, chatDir).finally(() => {
    if (scans.get(key) === scan) scans.delete(key);
  });
  scans.set(key, scan);
  return scan;
}

async function scanSessionFiles(pilotHome: string, chatDir: string): Promise<SessionFile[]> {
  const names = await listTranscriptPaths(pilotHome, chatDir);
  const files: SessionFile[] = [];
  for (let start = 0; start < names.length; start += 16) {
    const batch = await Promise.all(names.slice(start, start + 16).map(async ({ path, sessionId }) => {
      const info = await lstat(path).catch(() => null);
      return info?.isFile() && info.size > 0 ? {
        path, sessionId, mtime: info.mtimeMs,
        ctime: info.ctimeMs, size: info.size,
      } : null;
    }));
    files.push(...batch.filter((file): file is SessionFile => file !== null));
  }
  // Stable ties are important for offset pagination across refreshes.
  return files.sort((a, b) => b.mtime - a.mtime || a.sessionId.localeCompare(b.sessionId));
}
