import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

assert.ok(process.env.W6_ARTIFACT_ROOT, 'W6 snapshot runner required');
const temporary = mkdtempSync(join(process.env.W6_ARTIFACT_ROOT, 'sop-config-original-'));
try {
  const result = spawnSync(process.execPath, ['--test', '--test-name-pattern=local service is opt-in',
    'ui/server/localSopRuntime.test.mjs'], {
    cwd: process.cwd(), env: { ...process.env, SOP_TEST_REAL_RUNTIME: '0', TMPDIR: temporary, TMP: temporary, TEMP: temporary },
    encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024,
  });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  assert.deepEqual(readdirSync(temporary), [], 'original config fixture releases its native root');
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
