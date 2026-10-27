import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const base = process.env.W1_ARTIFACT_ROOT;
assert.ok(base);
const worker = 'tests/nonfrontend-conformance/W1-session-events-accepted-cold-ack-20261027-worker.mjs';

test('W1 native accepted_input durable effect survives lost ACK and cold recovery without replay', async () => {
  const root = await mkdtemp(join(base, 'accepted-owner-'));
  const evidencePath = join(root, 'evidence.json');
  const env = { ...process.env, NODE_OPTIONS: '' };
  const run = phase => spawnSync(process.execPath, ['--import', 'tsx', worker, phase, root, evidencePath], {
    cwd: process.cwd(), env, encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 ** 2,
  });
  const write = run('write');
  assert.equal(write.status, 0, `${write.stdout}\n${write.stderr}`);
  const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'));
  assert.deepEqual({ acceptedRows: evidence.acceptedRows, toolResultRows: evidence.toolResultRows,
    appendAttempts: evidence.appendAttempts, ack: evidence.ack },
  { acceptedRows: 1, toolResultRows: 0, appendAttempts: 1, ack: 'RESULT_UNKNOWN' });
  const cold = run('cold');
  assert.equal(cold.status, 0, `${cold.stdout}\n${cold.stderr}`);
  const outcome = JSON.parse(cold.stdout.trim().split('\n').at(-1));
  assert.deepEqual(outcome, { phase: 'cold', acceptedRows: 1, toolResultRows: 0, appendAttempts: 0,
    replayCount: 0, coldRecovery: 'confirmed_saved_commit', oracle: 'accepted_input_only' });
  writeFileSync(join(root, 'result.json'), JSON.stringify({
    acceptedOracle: { durableEffect: 'accepted_input', ack: 'RESULT_UNKNOWN', appendAttempts: 1 },
    coldOracle: { acceptedRows: 1, replayCount: 0, appendAttempts: 0, bytesUnchanged: true },
    toolResultOracle: 'not exercised; prior physical-tool evidence is not reused',
  }, null, 2) + '\n');
});
