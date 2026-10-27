import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

assert.ok(process.env.W6_ARTIFACT_ROOT);
const root = mkdtempSync(join(process.env.W6_ARTIFACT_ROOT, 'native-admission-'));
try {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--import',
    './tests/nonfrontend-conformance/W6-native-admission-loader.mjs', '--test',
    '--test-name-pattern', 'holds original reservation through write failure',
    'tests/cli/E-phase1-native-session-admission.spec.ts'], {
    cwd: process.cwd(), env: { ...process.env, HOME: root, PILOT_HOME: root,
      TMPDIR: root, TMP: root, TEMP: root, PILOTDECK_TELEMETRY_DISABLED: '1' },
    encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024,
  });
  process.stdout.write(result.stdout ?? ''); process.stderr.write(result.stderr ?? '');
  if (result.error) throw result.error;
  assert.equal(result.signal, null); process.exitCode = result.status ?? 1;
} finally { rmSync(root, { recursive: true, force: true }); }
