import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readArchivedInput } from './W6-archive-inputs-20261026.mjs';

const original = process.argv[2];
assert.ok(original?.startsWith('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/'));
assert.ok(original.endsWith('.mjs'));
const check = process.argv.includes('--check');
const parent = check ? os.tmpdir() : '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const temporary = fs.mkdtempSync(path.join(parent, 'w6-retired-entry-'));
try {
  const local = path.join(temporary, 'entry.mjs');
  const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026/w6-complete-20261026';
  const row = JSON.parse(fs.readFileSync(path.join(store, 'retired-entries.json'))).find(entry => entry.source === original);
  assert.ok(row, 'Only explicitly retired frozen entries are supported');
  const restored = path.join(temporary, 'candidate');
  if (!check) {
    const migration = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/docs/plan/nonfrontend-conformance/W6/remediation/migrate-complete-20261026.py';
    const restore = spawnSync('python3', [migration, 'restore', '--id', row.archiveId, '--root', restored], { encoding: 'utf8' });
    assert.equal(restore.status, 0, restore.stderr);
  }
  let text = readArchivedInput(original, 'utf8');
  // The historical script stays immutable; only its private execution copy gets archive reads.
  const helper = new URL('./W6-archive-inputs-20261026.mjs', import.meta.url).href;
  text = `import { readArchivedInput as w6Read, copyArchivedInput as w6Copy, statArchivedInput as w6Stat } from ${JSON.stringify(helper)};\n` + text;
  text = text.replaceAll("fileURLToPath(new URL('../..', import.meta.url))", JSON.stringify(restored));
  text = text.replaceAll('fs.readFileSync(', 'w6Read(')
    .replaceAll('fs.copyFileSync(', 'w6Copy(')
    .replaceAll('fs.statSync(original)', 'w6Stat(original)')
    .replaceAll('readFileSync(frozen)', 'w6Read(frozen)');
  if (!check && process.argv.includes('--run') && path.basename(original).startsWith('W6-producer-receiver')) {
    const envelope = path.join(temporary, 'run');
    fs.mkdirSync(envelope);
    const manifest = JSON.parse(fs.readFileSync(path.join(path.dirname(row.archiveRoot), 'inputs.json')));
    manifest.candidate = restored;
    manifest.inputs = manifest.inputs.map(entry => ({ ...entry, copy: path.join(restored, entry.file) }));
    fs.writeFileSync(path.join(envelope, 'inputs.json'), JSON.stringify(manifest));
    text = text.replace('const root = path.join(artifacts, name), candidate = path.join(root, \'PilotDeck\');',
      `const root = ${JSON.stringify(envelope)}, candidate = ${JSON.stringify(restored)};`);
  }
  fs.writeFileSync(local, text);
  const args = check ? ['--check', local] : [local, ...process.argv.slice(3)];
  const result = spawnSync(process.execPath, args, { cwd: check ? process.cwd() : restored, env: process.env, stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
} finally {
  if (check) fs.rmSync(temporary, { recursive: true });
  else console.log(JSON.stringify({ restoredExecutionEvidence: temporary }));
}
