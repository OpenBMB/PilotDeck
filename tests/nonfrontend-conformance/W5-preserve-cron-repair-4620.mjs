import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5', root = join(artifacts, 'preserved-cron-repair-4620');
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3); assert.ok(!existsSync(root)); mkdirSync(root);
const files = ['src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts'].map(f => join(cwd, f));
for (const id of ['cron-runnow-input-4510', 'cron-manager-input-4540', 'cron-delete-input-4570', 'cron-delete-active-input-4580']) {
  const run = join(artifacts, 'r3300-' + id + '-a');
  for (const file of ['receipt.json', 'test.log', 'candidate.json', 'focused-types-3810.json']) files.push(join(run, file));
  const candidate = JSON.parse(readFileSync(join(run, 'candidate.json'), 'utf8'));
  for (const file of candidate.files.filter(f => /Cron(Runtime|Manager)\.ts$/.test(f) || f.startsWith('tests/nonfrontend-conformance/'))) files.push(join(run, file));
}
const preserved = [...new Set(files)].map((original, i) => { const copy = join(root, 'original-' + i); copyFileSync(original, copy);
  return { original, copy, bytes: statSync(original).size, mtime_ms: statSync(original).mtimeMs }; });
writeFileSync(join(root, 'preservation.json'), JSON.stringify({ authorization: 'Coordinator00:16 CR17/CR18 only;two owned production files;original reds unchanged;no expanded input refactor', preserved }, null, 2) + '\n');
console.log(JSON.stringify({ root, records: preserved.length }));
