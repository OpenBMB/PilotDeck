import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const load = p => import(pathToFileURL(join(process.env.W8_CANDIDATE, p)).href);
const { createAgentProjectSessionStorage, validateAgentProjectSessionRecovery } = await load('src/session/storage/ProjectSessionStorage.ts');
const { validateSessionDomainLog } = await load('src/session/events/SessionDomainValidation.ts');
const { AgentSessionEventRecorder } = await load('src/agent/session/AgentSessionEventRecorder.ts');
const { resolveQueuedInputRecovery } = await load('src/session/resume/resumeAgentSession.ts');
const { SessionAgentLoopOperationLedger } = await load('src/agent/modules/transport/sessionOperationLedger.ts');

async function withProjection(label, unknown, body) {
  const root = join(process.env.W8_SCENES, `projection-${label}`); await mkdir(root, { recursive: true });
  const storage = createAgentProjectSessionStorage({ sessionId: 'parent', projectRoot: root, pilotHome: root });
  try {
    await storage.restore();
    const recorder = new AgentSessionEventRecorder(storage.transcript);
    const queued = (itemId, turnId) => recorder.recordTurnEnqueued('parent', turnId,
      { itemId, input: { type: 'text', text: itemId }, submitOptions: {} });
    await queued('old', 'old-turn');
    await recorder.recordTurnDiscarded('parent', 'old-turn', { itemId: 'old', reason: 'cancelled' });
    await queued('pending', 'pending-turn');
    if (unknown) {
      const ledger = new SessionAgentLoopOperationLedger({ sessionId: 'parent', transcript: storage.transcript });
      const id = { sessionId: 'parent', turnId: 'op-turn', runId: 'r', operationId: 'op', requestId: 'request',
        binding: { moduleInstanceId: 'fixture', connectionGeneration: 'one' } };
      await ledger.start(id); await ledger.accept({ ...id, streamId: 'stream' });
      await ledger.resultUnknown({ ...id, streamId: 'stream', lastAppliedSequence: 0, code: 'ACK_LOST' });
    }
    const restored = await storage.restore();
    const before = await readFile(storage.transcriptPath, 'utf8');
    const entriesBefore = JSON.stringify(restored.entries);
    const admission = validateAgentProjectSessionRecovery(restored, storage.transcript, 'parent');
    assert.deepEqual([...admission.turnInbox], [['pending', 'pending-turn']]);
    assert.deepEqual([...admission.turnInbox], [...validateSessionDomainLog(restored.entries).turnInbox]);
    await body({ storage, restored, admission });
    assert.deepEqual([...admission.turnInbox], [['pending', 'pending-turn']]);
    assert.equal(JSON.stringify(restored.entries), entriesBefore);
    assert.equal(await readFile(storage.transcriptPath, 'utf8'), before);
  } finally { await storage.dispose(); }
}

test('storage projects current owner inbox; resolver reads supplied projection without mutation or refold', async () => {
  await withProjection('current', false, async ({ storage, restored, admission }) => {
    const queried = [];
    const ownerView = new Proxy(admission.turnInbox, { get(target, key) {
      queried.push(String(key));
      if (['set', 'delete', 'clear'].includes(key)) throw new Error('owner view is read-only');
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    } });
    let callbackCount = 0;
    const value = await resolveQueuedInputRecovery({ ...admission, turnInbox: ownerView }, restored.entries,
      input => { callbackCount++; assert.equal(input.storage, storage); assert.equal(input.entries, restored.entries);
        return { itemId: 'pending', turnId: 'pending-turn' }; }, storage);
    assert.deepEqual(value, { itemId: 'pending', turnId: 'pending-turn' });
    assert.equal(callbackCount, 1); assert.ok(queried.includes('size') && queried.includes('entries'));
  });
});

test('owner projection present cannot authorize queued input while operation result is unknown', async () => {
  await withProjection('unknown', true, async ({ storage, restored, admission }) => {
    assert.equal(admission.canContinue, false);
    assert.ok(admission.unresolved.some(x => x.kind === 'operation' && x.state === 'result_unknown'));
    const value = await resolveQueuedInputRecovery(admission, restored.entries,
      () => assert.fail('unknown operation must refuse before authorization'), storage);
    assert.equal(value, undefined);
  });
});

test('compatibility fallback reuses validated owner fold for valid current and historical identities', async () => {
  await withProjection('fallback', false, async ({ storage, restored, admission }) => {
    const { turnInbox, ...legacyAdmission } = admission;
    const good = await resolveQueuedInputRecovery(legacyAdmission, restored.entries,
      () => ({ itemId: 'pending', turnId: 'pending-turn' }), storage);
    const stale = await resolveQueuedInputRecovery(legacyAdmission, restored.entries,
      () => ({ itemId: 'old', turnId: 'old-turn' }), storage);
    assert.deepEqual(good, { itemId: 'pending', turnId: 'pending-turn' });
    assert.equal(stale, undefined);
  });
});
