import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {createAgentProjectSessionStorage} from '../../src/session/storage/ProjectSessionStorage.ts';
import {AgentSessionEventRecorder} from '../../src/agent/session/AgentSessionEventRecorder.ts';
import {commitTranscript} from '../../src/agent/runtime/context/CommitReceipt.ts';

test('W8 eligible receipt recovery suppresses the original save callback and refuses changed input or descriptor', async () => {
  const root = await mkdtemp(join(process.env.W8_REVIEW_SCENES, 'receipt-'));
  const options = {projectRoot: root, pilotHome: root, sessionId: 'receipt-owner'};
  const storage = createAgentProjectSessionStorage(options);
  const input = {effectId: 'bounded-local-effect', version: 1};
  const descriptor = {sessionId: options.sessionId, turnId: 'turn',
    expectedEntries: [{type: 'turn_started'}]};
  const original = Object.assign(new Error('independent ACK loss'), {code: 'RESULT_UNKNOWN'});
  let writes = 0, saves = 0;
  try {
    await storage.restore();
    await storage.transcript.recordAcceptedInput(options.sessionId, 'turn', [{role: 'user', content: [{type: 'text', text: 'input'}]}]);
    const append = storage.persistence.append.bind(storage.persistence);
    storage.persistence.append = async entry => { writes++; await append(entry); throw original; };
    const recorder = new AgentSessionEventRecorder(storage.transcript);
    await assert.rejects(commitTranscript(storage.transcript, 'review-operation', input, async () => {
      saves++;
      await recorder.startTurn(options.sessionId, 'turn');
    }, descriptor), error => error.code === 'AGENT_LOOP_RESULT_UNKNOWN' && error.cause === original);
    assert.deepEqual([writes, saves], [1, 1]);
    await storage.dispose();
    const bytes = await readFile(storage.transcriptPath, 'utf8');
    await writeFile(join(root, 'review-input.json'), JSON.stringify({options, input, descriptor,
      bytes, operationId: 'review-operation', parentPid: process.pid}));
    const cold = spawnSync(process.execPath, [process.env.W8_REVIEW_COLD_WORKER, root],
      {env: process.env, encoding: 'utf8', timeout: 15000, maxBuffer: 2 * 1024 ** 2});
    await writeFile(join(root, 'cold.stdout.log'), cold.stdout ?? '');
    await writeFile(join(root, 'cold.stderr.log'), cold.stderr ?? '');
    assert.equal(cold.status, 0, cold.stdout + cold.stderr);
    assert.equal(cold.signal, null);
    const result = JSON.parse(cold.stdout.trim().split('\n').at(-1));
    assert.notEqual(result.pid, process.pid);
    assert.deepEqual([result.recoverySaves, result.conflictSaves, result.freshSaves, result.appends], [0, 0, 1, 0]);
    await writeFile(join(root, 'result.json'), JSON.stringify(result, null, 2));
  } finally { await storage.dispose(); }
});
