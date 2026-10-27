import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

assert.ok(process.env.W6_ARTIFACT_ROOT);
assert.ok(process.argv.length > 2, 'Explicit original tests required');
const root = mkdtempSync(join(process.env.W6_ARTIFACT_ROOT, 'owned-config-original-'));
try {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--import',
    './tests/nonfrontend-conformance/W6-native-admission-loader.mjs', '--test', '--test-concurrency=1',
    '--test-timeout=45000', ...process.argv.slice(2)], {
    cwd: process.cwd(), env: { ...process.env, HOME: root, PILOT_HOME: root,
      W6_ARTIFACT_ROOT: root, TMPDIR: root, TMP: root, TEMP: root,
      PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' },
    encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024,
  });
  process.stdout.write(result.stdout ?? ''); process.stderr.write(result.stderr ?? '');
  if (result.error) throw result.error;
  assert.equal(result.signal, null); process.exitCode = result.status ?? 1;
} finally { rmSync(root, { recursive: true, force: true }); }
