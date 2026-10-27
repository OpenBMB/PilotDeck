import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const index = JSON.parse(fs.readFileSync(`${store}/w8-full-migration-20261026/migration-index.json`, 'utf8'));
const restored = new Map();
let temporary;
process.once('exit', () => { if (temporary) fs.rmSync(temporary, { recursive: true, force: true }); });

export function archiveInput(input) {
  if (typeof input !== 'string') return input;
  const absolute = path.resolve(input);
  const row = index.results.find(row => absolute === row.root || absolute.startsWith(`${row.root}/`));
  if (!row) return input;
  const relative = path.relative(row.root, absolute);
  if (relative.split(path.sep).some(part => ['node_modules', '.git', '.cache'].includes(part))) return input;
  if (!restored.has(row.id)) {
    temporary ??= fs.mkdtempSync(path.join(os.tmpdir(), 'w8-archive-input-'));
    const destination = path.join(temporary, row.id);
    execFileSync('python3', [`${store}/candidate_store.py`, 'restore', '--id', row.id, '--root', destination]);
    execFileSync('python3', [new URL('../../docs/plan/nonfrontend-conformance/W8/remediation/migrate-history-20261026.py', import.meta.url).pathname,
      'restore-metadata', '--id', row.id, '--root', destination]);
    restored.set(row.id, destination);
  }
  return path.join(restored.get(row.id), relative);
}

export const readFileSync = (input, ...args) => fs.readFileSync(archiveInput(input), ...args);
export const readdirSync = (input, ...args) => fs.readdirSync(archiveInput(input), ...args);
export const statSync = (input, ...args) => fs.statSync(archiveInput(input), ...args);
export const copyFileSync = (input, ...args) => fs.copyFileSync(archiveInput(input), ...args);
export const cpSync = (input, ...args) => fs.cpSync(archiveInput(input), ...args);
export * from 'node:fs';
export default { ...fs, readFileSync, readdirSync, statSync, copyFileSync, cpSync };
