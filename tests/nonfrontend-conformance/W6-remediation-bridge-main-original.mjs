import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

assert.ok(process.env.W6_ARTIFACT_ROOT, 'W6 snapshot runner required');
const temporary = mkdtempSync(join(process.env.W6_ARTIFACT_ROOT, 'bridge-main-original-'));
const home = join(temporary, 'home');
mkdirSync(home);
try {
  const result = spawnSync(process.execPath, ['ui/node_modules/vitest/vitest.mjs', 'run', '--config',
    'tests/nonfrontend-conformance/W6-bridge-main-original.config.mjs'], {
    cwd: process.cwd(), env: { ...process.env, PILOT_HOME: home, TMPDIR: temporary, TMP: temporary, TEMP: temporary },
    encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024,
  });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  assert.deepEqual(readdirSync(home), [], 'pure original bridge tests do not persist home state');
  assert.deepEqual(readdirSync(temporary), ['home'], 'original image fixture releases its native temporary root');
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
