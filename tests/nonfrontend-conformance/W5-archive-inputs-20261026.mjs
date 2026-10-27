import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire, registerHooks } from 'node:module';
export * from 'node:fs';

const work = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const indexPath = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/migration-20261026/owned-reference-targets.json';
const targets = JSON.parse(fs.readFileSync(indexPath, 'utf8')).sort((a, b) => b.root.length - a.root.length);
const manifests = new Map(), files = new Map(), restored = new Map();
const parse = text => JSON.parse(text, (key, value, context) => key === 'mtimeNs' ? BigInt(context.source) : value);
function pathname(value) {
  return value instanceof URL ? fileURLToPath(value) : typeof value === 'string' || Buffer.isBuffer(value) ? resolve(String(value)) : undefined;
}
function targetFor(value) {
  const path = pathname(value);
  return path && targets.find(row => path === row.root || path.startsWith(row.root + '/'));
}
function entries(target) {
  if (!manifests.has(target.root)) {
    const result = new Map();
    for (const archive of target.archives) {
      const manifest = parse(fs.readFileSync(join(store, 'candidates', archive.id + '.json'), 'utf8'));
      for (const entry of manifest.entries) {
        if (result.has(entry.path)) throw new Error('Overlapping archive inputs: ' + entry.path);
        result.set(entry.path, entry);
      }
    }
    manifests.set(target.root, result);
  }
  return manifests.get(target.root);
}
function archived(value, follow = true) {
  const target = targetFor(value);
  if (!target) return undefined;
  const path = pathname(value), entry = entries(target).get(relative(target.root, path));
  if (!entry) return undefined;
  if (entry.link !== null && follow) return archived(resolve(dirname(path), entry.link)) ?? { native: resolve(dirname(path), entry.link) };
  return { target, entry };
}
function bytes(entry) {
  if (!files.has(entry.blob)) files.set(entry.blob, execFileSync('git', ['-C', work, 'cat-file', 'blob', entry.blob], { maxBuffer: Math.max(entry.size + 1024, 1024 * 1024) }));
  return files.get(entry.blob);
}
export function readFileSync(path, options) {
  if (fs.existsSync(path)) return fs.readFileSync(path, options);
  const input = archived(path);
  if (!input) return fs.readFileSync(path, options);
  if (input.native) return fs.readFileSync(input.native, options);
  const data = Buffer.from(bytes(input.entry));
  const encoding = typeof options === 'string' ? options : options?.encoding;
  return encoding ? data.toString(encoding) : data;
}
export function existsSync(path) {
  return Boolean(archived(path, false)) || fs.existsSync(path);
}
function metadata(path, options, follow) {
  if (fs.existsSync(path)) return follow ? fs.statSync(path, options) : fs.lstatSync(path, options);
  const input = archived(path, follow);
  if (!input) return follow ? fs.statSync(path, options) : fs.lstatSync(path, options);
  if (input.native) return follow ? fs.statSync(input.native, options) : fs.lstatSync(input.native, options);
  const actual = archivePath(path);
  return follow ? fs.statSync(actual, options) : fs.lstatSync(actual, options);
}
export const statSync = (path, options) => metadata(path, options, true);
export const lstatSync = (path, options) => metadata(path, options, false);
export function readlinkSync(path, options) {
  const input = archived(path, false);
  if (!input?.entry?.link) return fs.readlinkSync(path, options);
  return options === 'buffer' || options?.encoding === 'buffer' ? Buffer.from(input.entry.link) : input.entry.link;
}
export function copyFileSync(source, destination, mode) {
  if (fs.existsSync(source) || !archived(source)) return fs.copyFileSync(source, destination, mode);
  fs.writeFileSync(destination, readFileSync(source), { flag: mode & fs.constants.COPYFILE_EXCL ? 'wx' : 'w', mode: Number(statSync(source).mode) });
}

// Restore only a requested immutable input tree; raw evidence is never copied or rewritten.
export function archivePath(path) {
  const target = targetFor(path);
  if (!target) return path;
  const rel = relative(target.root, pathname(path));
  if (rel && !entries(target).has(rel) && ![...entries(target).keys()].some(name => name.startsWith(rel + '/'))) return path;
  if (!restored.has(target.root)) {
    const parent = fs.mkdtempSync(join(tmpdir(), 'w5-archive-input-'));
    const destination = join(parent, 'candidate');
    try {
      execFileSync('python3', [join(work, 'docs/plan/nonfrontend-conformance/W5/remediation/restore-reference-input-20261026.py'), '--source', target.root, '--destination', destination], { maxBuffer: 1024 * 1024 });
      restored.set(target.root, destination);
      process.once('exit', () => fs.rmSync(parent, { recursive: true, force: true }));
    } catch (error) { fs.rmSync(parent, { recursive: true, force: true }); throw error; }
  }
  return join(restored.get(target.root), rel);
}
export function cpSync(source, destination, options) { return fs.cpSync(archivePath(source), destination, options); }
export function readdirSync(path, options) {
  const actual = archivePath(path);
  if (actual === path || !fs.existsSync(path)) return fs.readdirSync(actual, options);
  const original = fs.readdirSync(path, options), restoredEntries = fs.readdirSync(actual, options);
  const key = entry => String(options?.withFileTypes ? entry.name : entry);
  const combined = new Map(original.map(entry => [key(entry), entry]));
  for (const entry of restoredEntries) combined.set(key(entry), entry);
  return [...combined.values()].sort((a, b) => key(a).localeCompare(key(b)));
}
export function realpathSync(path, options) { return fs.realpathSync(archivePath(path), options); }
const archiveFs = { ...fs, readFileSync, existsSync, statSync, lstatSync, readlinkSync, copyFileSync, cpSync, readdirSync, realpathSync };
export default archiveFs;

// TypeScript's compiler host reads ts.sys directly instead of the runner's fs imports.
const ts = createRequire(import.meta.url)('typescript');
const nativeSys = { ...ts.sys };
ts.sys.readFile = (path, encoding) => {
  if (!archived(path)) return nativeSys.readFile(path, encoding);
  return readFileSync(path, encoding ?? 'utf8');
};
ts.sys.fileExists = existsSync;
ts.sys.directoryExists = path => nativeSys.directoryExists(archivePath(path));
ts.sys.getDirectories = path => nativeSys.getDirectories(archivePath(path));
ts.sys.readDirectory = (path, ...args) => {
  const actual = archivePath(path);
  return nativeSys.readDirectory(actual, ...args).map(file => actual === path ? file : join(path, relative(actual, file)));
};
ts.sys.getModifiedTime = path => archived(path) ? statSync(path).mtime : nativeSys.getModifiedTime(path);
ts.sys.realpath = path => nativeSys.realpath ? nativeSys.realpath(archivePath(path)) : archivePath(path);

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('file:')) {
    const path = fileURLToPath(specifier);
    if (archived(path)) return nextResolve(pathToFileURL(archivePath(path)).href, context);
  }
  return nextResolve(specifier, context);
} });
