import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const artifacts = process.env.W6_ARTIFACT_ROOT;
assert.ok(artifacts, 'Run through the W6 snapshot runner');
const temporary = mkdtempSync(join(artifacts, 'original-dialog-channel-'));
const selected = process.argv.slice(2);
const files = selected.length ? selected : [
  'tests/cli/pilotdeck-server-channel-lifecycle.spec.ts',
  'tests/gateway/file-user-dialog-store.spec.ts',
  'tests/gateway/user-dialog-journal.spec.ts',
];
try {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...files], {
    cwd: process.cwd(),
    env: { ...process.env, TMPDIR: temporary, TMP: temporary, TEMP: temporary },
    encoding: 'utf8', timeout: 120000, maxBuffer: 4 * 1024 * 1024,
  });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
