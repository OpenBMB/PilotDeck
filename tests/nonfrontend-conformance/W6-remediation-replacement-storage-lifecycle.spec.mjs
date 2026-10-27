import assert from 'node:assert/strict';
import test from 'node:test';
import { replaceLastWebSessionTurn } from '../../src/web/server/replaceLastTurn.ts';
import { GatewaySessionHistoryBundle } from '../../src/cli/GatewaySessionHistoryBundle.ts';

const stamp = '2026-10-23T00:00:00.000Z';
const input = { sessionKey: 'parent', expectedTurnId: 'turn', replacementTurnId: 'replacement' };
const entries = [{ type: 'accepted_input', sessionId: 'parent', turnId: 'turn', sequence: 1, createdAt: stamp, entryId: 'input', messages: [{ role: 'user', content: [{ type: 'text', text: 'prompt' }] }] }];
function fixture({ restoreError, prepareError, cleanupError, restoreFails = false, prepareFails = false, cleanupFails = false } = {}) {
  let disposed = 0;
  const calls = [];
  const storage = { chatDir: '/fixture/chats', async restore() { calls.push('restore'); if (restoreFails) throw restoreError; return { entries, diagnostics: [] }; },
    async prepareTranscriptReplacement() { calls.push('prepare'); assert.equal(disposed, 0, 'prepare must retain the selected storage'); if (prepareFails) throw prepareError; },
    async finalizeTranscriptReplacement() {}, async dispose() { disposed++; calls.push('dispose'); if (cleanupFails) throw cleanupError; } };
  return { storage, calls, get disposed() { return disposed; } };
}

test('Direct replacement retains storage through prepare then releases exactly once', async () => {
  const f = fixture();
  const result = await replaceLastWebSessionTurn(input, { projectRoot: '/fixture/project', pilotHome: '/fixture/home', storage: f.storage });
  assert.equal(result.replacedTurnId, 'turn'); assert.deepEqual(f.calls, ['restore', 'prepare', 'dispose']); assert.equal(f.disposed, 1);
});

test('Gateway replacement has one outer storage release after original prepare', async () => {
  const f = fixture();
  const bundle = new GatewaySessionHistoryBundle({ fallbackProjectRoot: '/fixture/project', pilotHome: '/fixture/home', now: () => new Date(stamp), sessionCatalog: {}, transactionOwner: { instanceId: 'fixture', pid: 42 }, resolveStorage: () => f.storage });
  await bundle.replaceLastTurn(input);
  assert.deepEqual(f.calls, ['restore', 'prepare', 'dispose']); assert.equal(f.disposed, 1);
});

test('Direct replacement preserves exact and falsy restore/prepare failures with cleanup causes', async () => {
  for (const phase of ['restore', 'prepare']) for (const primary of [undefined, null, false, 0, '', new Error('primary')]) for (const cleanupFails of [false, true]) {
    const cleanupError = new Error('cleanup');
    const f = fixture({ [phase + 'Fails']: true, [phase + 'Error']: primary, cleanupFails, cleanupError });
    let rejected = false;
    try { await replaceLastWebSessionTurn(input, { projectRoot: '/fixture/project', pilotHome: '/fixture/home', storage: f.storage }); }
    catch (error) { rejected = true; if (cleanupFails) { assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, [primary, cleanupError]); assert.equal(error.cause, primary); } else assert.equal(error, primary); }
    assert.equal(rejected, true); assert.equal(f.disposed, 1);
  }
});

test('Direct replacement releases storage after validation conflict without preparing', async () => {
  const f = fixture();
  await assert.rejects(replaceLastWebSessionTurn({ ...input, expectedTurnId: 'old' }, { projectRoot: '/fixture/project', pilotHome: '/fixture/home', storage: f.storage }), error => error.code === 'replace_turn_conflict');
  assert.deepEqual(f.calls, ['restore', 'dispose']);
});

test('Direct replacement keeps held prepare and disposal inside returned completion', async () => {
  const f = fixture(); let releasePrepare, releaseDispose, prepared, disposing;
  const prepareEntered = new Promise(resolve => { prepared = resolve; });
  const disposeEntered = new Promise(resolve => { disposing = resolve; });
  const prepareGate = new Promise(resolve => { releasePrepare = resolve; });
  const disposeGate = new Promise(resolve => { releaseDispose = resolve; });
  const originalPrepare = f.storage.prepareTranscriptReplacement, originalDispose = f.storage.dispose;
  f.storage.prepareTranscriptReplacement = async () => { await originalPrepare(); prepared(); await prepareGate; };
  f.storage.dispose = async () => { disposing(); await disposeGate; await originalDispose(); };
  let settled = false;
  const pending = replaceLastWebSessionTurn(input, { projectRoot: '/fixture/project', pilotHome: '/fixture/home', storage: f.storage }).finally(() => { settled = true; });
  await prepareEntered; assert.equal(f.disposed, 0); assert.equal(settled, false);
  releasePrepare(); await disposeEntered; assert.equal(settled, false);
  releaseDispose(); await pending; assert.equal(f.disposed, 1); assert.equal(settled, true);
});

test('Gateway replacement preserves prepare and cleanup failures with one outer release', async () => {
  for (const primary of [undefined, null, false, 0, '', new Error('primary')]) {
    const cleanupError = new Error('cleanup'); const f = fixture({ prepareFails: true, prepareError: primary, cleanupFails: true, cleanupError });
    const bundle = new GatewaySessionHistoryBundle({ fallbackProjectRoot: '/fixture/project', pilotHome: '/fixture/home', now: () => new Date(stamp), sessionCatalog: {}, transactionOwner: { instanceId: 'fixture', pid: 42 }, resolveStorage: () => f.storage });
    await assert.rejects(bundle.replaceLastTurn(input), error => { assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, [primary, cleanupError]); return true; });
    assert.equal(f.disposed, 1);
  }
});
