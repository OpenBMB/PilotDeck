import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { readArchivedInput } from './W6-archive-inputs-20261026.mjs';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W5-automation-stop-overlap-2830.spec.ts';
const frozen = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-stop-overlap-a/tests/nonfrontend-conformance/W5-automation-stop-overlap-2830.spec.ts';
const bytes = readFileSync(source);
assert.ok(bytes.equals(readArchivedInput(frozen)), 'W5 original fixture remains byte-identical to first-red');
const target = resolve('tests/nonfrontend-conformance/W5-automation-stop-overlap-2830.spec.ts');
await writeFile(target, bytes);
const root = resolve('.w6-2830-original');
await mkdir(root, { recursive: true });
const owned = await mkdtemp(join(root, 'owned-'));
try {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', target], {
    cwd: process.cwd(), encoding: 'utf8', env: { ...process.env, W5_ARTIFACT_ROOT: owned, W6_ARTIFACT_ROOT: owned,
      TMPDIR: owned, TMP: owned, TEMP: owned, PILOT_HOME: join(owned, 'home'), TSX_DISABLE_CACHE: '1' },
  });
  process.stdout.write(result.stdout); process.stderr.write(result.stderr);
  assert.equal(result.error, undefined);
  process.exitCode = result.status ?? 1;
} finally {
  await rm(root, { recursive: true, force: true });
}
