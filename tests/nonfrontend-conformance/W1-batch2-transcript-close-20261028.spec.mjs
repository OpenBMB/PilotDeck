import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {createAgentProjectSessionStorage} from '../../src/session/storage/ProjectSessionStorage.ts';
import {AgentSessionEventRecorder} from '../../src/agent/session/AgentSessionEventRecorder.ts';
import {commitTranscript} from '../../src/agent/runtime/context/CommitReceipt.ts';

const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
};

test('W1 batch2 recorder event lost ACK holds original close and cleanup before cold receipt recovery', async () => {
  const root = await mkdtemp(join(process.env.W1_ARTIFACT_ROOT, 'event-close-'));
  const options = {projectRoot: root, pilotHome: root, sessionId: 'event-owner'};
  const storage = createAgentProjectSessionStorage(options);
  const recorder = new AgentSessionEventRecorder(storage.transcript);
  const descriptor = {sessionId: options.sessionId, turnId: 'turn', expectedEntries: [{type: 'turn_started'}]};
  const input = {effectId: 'original-controlled-effect'};
  const lost = Object.assign(new Error('original recorder event ACK lost'), {code: 'RESULT_UNKNOWN'});
  const appended = deferred(), ack = deferred(), cleanup = deferred(), closeEntered = deferred();
  const append = storage.persistence.append.bind(storage.persistence);
  const close = storage.persistence.close.bind(storage.persistence);
  let nativeAppends = 0, cleanupCalls = 0, saveCalls = 0, disposed = false, writerClosed = false;
  let disposal, closing;
  try {
    await storage.restore();
    await storage.transcript.recordAcceptedInput(options.sessionId, 'turn', [{role: 'user', content: [{type: 'text', text: 'original input'}]}]);
    storage.persistence.append = async entry => {
      nativeAppends++;
      await append(entry);
      appended.resolve();
      await ack.promise;
      throw lost;
    };
    storage.persistence.close = async () => {
      cleanupCalls++;
      closeEntered.resolve();
      await cleanup.promise;
      await close();
    };
    await writeFile(join(root, 'effect.json'), JSON.stringify({effectId: input.effectId, executions: 1}));
    const pending = commitTranscript(storage.transcript, 'original-operation', input, async () => {
      saveCalls++;
      await recorder.startTurn(options.sessionId, 'turn');
    }, descriptor);
    const pendingOutcome = pending.then(value => ({value}), error => ({error}));
    await appended.promise;
    const bytes = await readFile(storage.transcriptPath, 'utf8');
    const rows = bytes.trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(rows.map(row => row.type), ['accepted_input', 'turn_started']);
    assert.equal(rows[1].sequence, 2);
    assert.equal(rows[1].parentEntryId, rows[0].entryId);
    assert.equal(rows[1].runtimeCommit.operationId, 'original-operation');
    assert.equal(rows[1].transcriptFormatVersion, 1);
    assert.equal(storage.transcript.snapshotState().sequence, 1, 'Physical append is not a confirmed ACK');
    disposal = storage.dispose();
    assert.equal(storage.dispose(), disposal);
    disposal.then(() => { disposed = true; }, () => { disposed = true; });
    const disposalOutcome = disposal.then(value => ({value}), error => ({error}));
    closing = storage.transcript.close();
    assert.equal(storage.transcript.close(), closing);
    closing.then(() => { writerClosed = true; }, () => { writerClosed = true; });
    const closeOutcome = closing.then(value => ({value}), error => ({error}));
    await assert.rejects(storage.transcript.recordSessionMetadata(options.sessionId, 'turn', {title: 'late'}), /closed/);
    assert.deepEqual([disposed, writerClosed, cleanupCalls, nativeAppends], [false, false, 0, 1]);
    const contender = createAgentProjectSessionStorage(options);
    try { await assert.rejects(contender.restore(), /writer ownership unavailable/); }
    finally { await contender.dispose(); }
    assert.equal(await readFile(storage.transcriptPath, 'utf8'), bytes);
    ack.resolve();
    const commitResult = await pendingOutcome;
    assert.equal(commitResult.error?.code, 'AGENT_LOOP_RESULT_UNKNOWN');
    assert.equal(commitResult.error.cause, lost);
    assert.equal(commitResult.error.receipt.confirmation, 'unknown');
    assert.deepEqual(commitResult.error.receipt.entries, []);
    assert.equal((await closeOutcome).error, lost);
    await closeEntered.promise;
    assert.deepEqual([disposed, cleanupCalls, nativeAppends, saveCalls], [false, 1, 1, 1]);
    assert.equal(storage.transcript.snapshotState().sequence, 1);
    assert.equal(JSON.parse(await readFile(`${storage.transcriptPath}.writer.lock`, 'utf8')).pid, process.pid);
    cleanup.resolve();
    const disposalResult = await disposalOutcome;
    assert.ok(disposalResult.error instanceof AggregateError);
    assert.equal(disposalResult.error.errors[0], lost);
    assert.equal(cleanupCalls, 1);
    await assert.rejects(readFile(`${storage.transcriptPath}.writer.lock`), {code: 'ENOENT'});
    assert.equal(await readFile(storage.transcriptPath, 'utf8'), bytes);
    await writeFile(join(root, 'evidence.json'), JSON.stringify({options, descriptor, input, bytes, event: rows[1], parentPid: process.pid}));
    const cold = spawnSync(process.execPath, [process.env.W1_COLD_WORKER, root], {
      env: process.env, encoding: 'utf8', timeout: 15000, maxBuffer: 2 * 1024 ** 2,
    });
    await writeFile(join(root, 'cold.stdout.log'), cold.stdout ?? '');
    await writeFile(join(root, 'cold.stderr.log'), cold.stderr ?? '');
    assert.equal(cold.status, 0, `${cold.stdout}\n${cold.stderr}`);
    assert.equal(cold.signal, null);
    const result = JSON.parse(cold.stdout.trim().split('\n').at(-1));
    assert.notEqual(result.pid, process.pid);
    assert.deepEqual([result.appends, result.saves, result.effects, result.sequence], [0, 0, 1, 2]);
    await writeFile(join(root, 'result.json'), JSON.stringify({nativeAppends, saveCalls, cleanupCalls,
      originalCommitCause: true, originalCloseError: true, disposalPendingUntilCleanup: true, cold: result}, null, 2));
  } finally {
    ack.resolve();
    cleanup.resolve();
    await Promise.allSettled([disposal ?? storage.dispose(), closing ?? storage.transcript.close()]);
  }
});
