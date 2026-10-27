import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
assert.ok(process.env.W6_ARTIFACT_ROOT);
const root = mkdtempSync(join(process.env.W6_ARTIFACT_ROOT, 'modules-original-'));
try {
  const result = spawnSync(process.execPath, ['ui/node_modules/vitest/vitest.mjs', 'run', '--config',
    'tests/nonfrontend-conformance/W6-modules-original.config.mjs', '--testNamePattern',
    'deployment-owned SOP definitions|exact page-published SOP object|rejects Knowledge write|rejects legacy Knowledge management|returns sanitized module|returns module bindings when'], {
    cwd: process.cwd(), env: { ...process.env, TMPDIR: root, TMP: root, TEMP: root, PILOT_HOME: root },
    encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024,
  });
  process.stdout.write(result.stdout ?? ''); process.stderr.write(result.stderr ?? '');
  if (result.error) throw result.error;
  assert.equal(result.signal, null); assert.deepEqual(readdirSync(root), []);
  process.exitCode = result.status ?? 1;
} finally { rmSync(root, { recursive: true, force: true }); }
