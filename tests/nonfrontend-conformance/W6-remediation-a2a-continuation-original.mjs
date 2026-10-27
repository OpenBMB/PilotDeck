import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

assert.ok(process.env.W6_ARTIFACT_ROOT);
const root = mkdtempSync(join(process.env.W6_ARTIFACT_ROOT, 'a2a-continuation-'));
try {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--import',
    './tests/nonfrontend-conformance/W6-native-admission-loader.mjs', '--test',
    '--test-name-pattern', 'C real host input producer',
    'tests/adapters/a2a/C-remediation-continuation.spec.ts'], {
    cwd: process.cwd(), env: { ...process.env, HOME: root, PILOT_HOME: root,
      TMPDIR: root, TMP: root, TEMP: root, PILOTDECK_TELEMETRY_DISABLED: '1' },
    encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024,
  });
  process.stdout.write(result.stdout ?? ''); process.stderr.write(result.stderr ?? '');
  if (result.error) throw result.error;
  assert.equal(result.signal, null); process.exitCode = result.status ?? 1;
  const evidenceRoot = join(process.env.W6_ARTIFACT_ROOT, 'a2a-original-output568');
  assert.equal(existsSync(evidenceRoot), false);
  for (const name of readdirSync(root).filter(value => value.startsWith('C-continuation-input-'))) {
    cpSync(join(root, name), join(evidenceRoot, name), { recursive: true, errorOnExist: true });
  }
} finally { rmSync(root, { recursive: true, force: true }); }
