import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { readArchivedInput } from './W6-archive-inputs-20261026.mjs';

assert.ok(process.env.W6_ARTIFACT_ROOT);
const source = 'src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts';
const ownerCandidate = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W1/remediation/checkpoint-basename-after-1404/candidate';
assert.ok(readFileSync(source).equals(readArchivedInput(join(ownerCandidate, source))), 'Capture exact W1 stable store');
const id = process.env.W6_A2A_CHECKPOINT_ID;
assert.match(id ?? '', /^[A-Za-z0-9_-]+$/);
const evidenceRoot = join(process.env.W6_ARTIFACT_ROOT, `a2a-checkpoint-output${id}`);
assert.equal(existsSync(evidenceRoot), false);
const root = mkdtempSync(join(process.env.W6_ARTIFACT_ROOT, 'a2a-continuation-'));
try {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--import',
    './tests/nonfrontend-conformance/W6-remediation-a2a-checkpoint-loader.mjs', '--test',
    '--test-name-pattern', 'C real host input producer',
    'tests/adapters/a2a/C-remediation-continuation.spec.ts'], {
    cwd: process.cwd(), env: { ...process.env, HOME: root, PILOT_HOME: root,
      TMPDIR: root, TMP: root, TEMP: root, PILOTDECK_TELEMETRY_DISABLED: '1' },
    encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024,
  });
  process.stdout.write(result.stdout ?? ''); process.stderr.write(result.stderr ?? '');
  if (result.error) throw result.error;
  const log = (result.stdout ?? '') + (result.stderr ?? '');
  assert.equal(result.signal, null); assert.equal(result.status, 0);
  assert.equal(log.includes('ENAMETOOLONG'), false, 'No checkpoint filename overflow in actual combination');
  assert.equal((log.match(/W6_CHECKPOINT_VERIFIED /g) ?? []).length, 2);
  const outputs = readdirSync(root).filter(value => value.startsWith('C-continuation-input-'));
  assert.equal(outputs.length, 2);
  for (const name of outputs) {
    assert.equal(existsSync(join(root, name, 'checkpoint-evidence.json')), true);
    cpSync(join(root, name), join(evidenceRoot, name), { recursive: true, errorOnExist: true });
  }
  console.log(JSON.stringify({ ownerCandidate, output: evidenceRoot, checkpointVerified: 2,
    overflowDiagnostics: 0,
    approvalReadWarning: log.includes('approval.installationOwner.read') && log.includes('ERR_SQLITE_ERROR'),
    approvalMissingTableTextVisible: log.includes('no such table: approval_requests'),
    approvalAccepted: false }));
} finally { rmSync(root, { recursive: true, force: true }); }
