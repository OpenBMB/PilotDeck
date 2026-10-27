import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const repository = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
let mappings;
const manifests = new Map();
function manifest(id) {
  if (!manifests.has(id)) manifests.set(id, json(`${store}/candidates/${id}.json`));
  return manifests.get(id);
}
function inputs() {
  if (mappings) return mappings;
  mappings = [];
  const add = (root, ids) => {
    const previous = mappings.find(row => row.root === root);
    if (previous) previous.ids = [...new Set([...previous.ids, ...ids])];
    else mappings.push({ root, ids });
  };
  const supplements = json(`${store}/w1-full-migration-20261026/supplements.json`);
  for (const row of json(`${store}/w1-full-migration-20261026/index.json`)) add(row.oldPath,
    [row.id, ...supplements.filter(entry => entry.originalPath === row.oldPath).map(entry => entry.id)]);
  for (const row of json(`${store}/w8-full-migration-20261026/path-mapping.json`)) add(row.root, [row.id]);
  for (const row of json(`${artifacts}/W5/migration-20261026/candidate-mapping.json`)) add(row.original_path, row.archives.map(entry => entry.id));
  for (const row of json(`${artifacts}/W3/migration-20261026/migration-index.json`).rows) add(row.originalPath, [row.id]);
  for (const row of json(`${store}/w4-full-migration-20261026/path-index.json`)) add(row.old_path, [row.id]);
  for (const row of json(`${store}/w6-complete-20261026/path-index.json`)) add(row.oldPath, [row.ref.split('/').at(-1)]);
  const retired = `${store}/w6-complete-20261026/retired-entries.json`;
  if (fs.existsSync(retired)) for (const row of json(retired)) add(row.archiveRoot, [row.archiveId]);
  const w7 = json(`${store}/candidates/w7-full-remediation-w8-native-delete54-review-pilotdeck.json`);
  add(w7.originalPath, [w7.id]);
  return mappings.sort((a, b) => b.root.length - a.root.length);
}
export function archivedInput(file) {
  if (typeof file !== 'string') return undefined;
  const mapping = inputs().find(row => file.startsWith(row.root + '/'));
  if (!mapping) return undefined;
  const relative = path.relative(mapping.root, file);
  const entries = mapping.ids.flatMap(id => {
    const value = manifest(id);
    return value.entries.filter(entry => entry.path === relative).map(entry => ({ ...entry, commit: value.commit, id }));
  });
  if (!entries.length) throw new Error(`Mapped archive lacks requested input: ${file}`);
  assert.ok(entries.every(entry => entry.blob === entries[0].blob), `Conflicting archive inputs: ${file}`);
  return entries[0];
}
export function readArchivedInput(file, encoding) {
  const entry = archivedInput(file);
  if (!entry) return fs.readFileSync(file, encoding);
  const result = spawnSync('git', ['-C', repository, 'cat-file', 'blob', entry.blob], { maxBuffer: 64 * 1024 ** 2 });
  assert.equal(result.status, 0, result.stderr.toString());
  const codec = typeof encoding === 'object' ? encoding?.encoding : encoding;
  return codec ? result.stdout.toString(codec) : result.stdout;
}
export function copyArchivedInput(file, target) {
  const entry = archivedInput(file);
  if (!entry) return fs.copyFileSync(file, target);
  assert.equal(entry.link, null, `Expected regular archived input: ${file}`);
  fs.writeFileSync(target, readArchivedInput(file));
  fs.chmodSync(target, entry.mode);
  fs.utimesSync(target, Number(entry.mtimeNs) / 1e9, Number(entry.mtimeNs) / 1e9);
}
export function statArchivedInput(file) {
  const entry = archivedInput(file);
  return entry ? { size: entry.size, mtime: new Date(Number(entry.mtimeNs) / 1e6),
    mtimeMs: Number(entry.mtimeNs) / 1e6, isFile: () => entry.link === null } : fs.statSync(file);
}

export function existsSync(file) {
  if (typeof file !== 'string') return fs.existsSync(file);
  const mapping = inputs().find(row => file === row.root || file.startsWith(row.root + '/'));
  if (!mapping) return fs.existsSync(file);
  const relative = path.relative(mapping.root, file);
  return mapping.ids.some(id => manifest(id).entries.some(entry => entry.path === relative || entry.path.startsWith(relative ? relative + '/' : ''))) || fs.existsSync(file);
}
export function readdirSync(file, options) {
  if (typeof file !== 'string') return fs.readdirSync(file, options);
  const mapping = inputs().find(row => file === row.root || file.startsWith(row.root + '/'));
  if (!mapping) return fs.readdirSync(file, options);
  const prefix = path.relative(mapping.root, file);
  const start = prefix ? prefix + '/' : '';
  const names = new Map();
  for (const id of mapping.ids) for (const entry of manifest(id).entries) {
    if (!entry.path.startsWith(start)) continue;
    const parts = entry.path.slice(start.length).split('/');
    if (parts[0]) names.set(parts[0], { name: parts[0], isDirectory: () => parts.length > 1,
      isFile: () => parts.length === 1 && entry.link === null, isSymbolicLink: () => parts.length === 1 && entry.link !== null });
  }
  if (fs.existsSync(file)) for (const entry of fs.readdirSync(file, { withFileTypes: true })) names.set(entry.name, entry);
  const archivedDirectory = mapping.ids.some(id => (manifest(id).directories ?? []).some(entry => entry.path === (prefix || '.')));
  if (!names.size && !archivedDirectory && !fs.existsSync(file)) return fs.readdirSync(file, options);
  return [...names.values()].map(entry => options?.withFileTypes ? entry : options === 'buffer' || options?.encoding === 'buffer' ? Buffer.from(entry.name) : entry.name);
}
export function cpSync(source, target, options) {
  const entry = archivedInput(source);
  return entry ? copyArchivedInput(source, target) : fs.cpSync(source, target, options);
}
export const readFileSync = readArchivedInput;
export const copyFileSync = copyArchivedInput;
export const statSync = statArchivedInput;
export const { appendFileSync, writeFileSync, mkdirSync, statfsSync, symlinkSync, realpathSync, rmSync, chmodSync, lstatSync } = fs;

export default new Proxy(fs, {
  get(target, key) {
    if (key === 'readFileSync') return readArchivedInput;
    if (key === 'copyFileSync') return copyArchivedInput;
    if (key === 'statSync') return statArchivedInput;
    if (key === 'existsSync') return existsSync;
    if (key === 'readdirSync') return readdirSync;
    if (key === 'cpSync') return cpSync;
    return target[key];
  },
});
