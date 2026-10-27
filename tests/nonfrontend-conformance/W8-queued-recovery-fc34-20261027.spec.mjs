import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const load = path => import(pathToFileURL(join(process.env.W8_CANDIDATE, path)).href);
const { createAgentProjectSessionStorage } = await load('src/session/storage/ProjectSessionStorage.ts');
const { resumeAgentSession, resolveQueuedInputRecovery } = await load('src/session/resume/resumeAgentSession.ts');
const { AgentSessionEventRecorder } = await load('src/agent/session/AgentSessionEventRecorder.ts');
const { SessionAgentLoopOperationLedger } = await load('src/agent/modules/transport/sessionOperationLedger.ts');
const { createDefaultPermissionContext } = await load('src/permission/index.ts');
const { ToolRegistry } = await load('src/tool/registry/ToolRegistry.ts');
const base = process.env.W8_SCENES;
let serial = 0;
const result = (turnId) => ({ type: 'success', sessionId: 'parent', turnId, stopReason: 'completed',
  usage: {}, permissionDenials: [], turns: 1, startedAt: '2026-10-26T00:00:00.000Z', completedAt: '2026-10-26T00:00:01.000Z' });
const exact = ({ entries, unresolved }) => {
  const e = entries.find(x => x.type === 'agent_turn_enqueued' && x.itemId === unresolved[0].id);
  return { itemId: e.itemId, turnId: e.turnId };
};
async function scene(label, setup = async () => {}) {
  const root = join(base, `${++serial}-${label}`); await mkdir(root, { recursive: true });
  const options = { projectRoot: root, pilotHome: root, sessionId: 'parent' };
  const storage = createAgentProjectSessionStorage(options);
  await storage.restore();
  const recorder = new AgentSessionEventRecorder(storage.transcript);
  await setup(storage, recorder);
  const transcriptPath = storage.transcriptPath;
  await storage.dispose();
  const runs = [];
  const loop = { snapshotFileState: () => ({}), async *run(input) {
    runs.push(input.turn.turnId);
    if (loop.beforeComplete) await loop.beforeComplete(input);
    const r = result(input.turn.turnId);
    yield { type: 'turn_completed', sessionId: r.sessionId, turnId: r.turnId, result: r };
    return { result: r, messages: input.turn.messages };
  } };
  const config = { provider: 'fixture', model: 'local', cwd: root, isSubagent: true,
    permissionMode: 'bypassPermissions', permissionContext: createDefaultPermissionContext({ cwd: root,
      mode: 'bypassPermissions', canPrompt: false, bypassAvailable: true }) };
  const resume = recovery => resumeAgentSession({ sessionId: 'parent', projectStorage: options, config,
    dependencies: { router: {}, tools: { registry: new ToolRegistry() } }, __agentLoopFactory: () => loop,
    ...(recovery === undefined ? {} : { recoverQueuedInput: recovery }) });
  const bytes = () => readFile(transcriptPath, 'utf8');
  const rows = async () => (await bytes()).trim().split('\n').filter(Boolean).map(JSON.parse);
  return { root, options, resume, runs, loop, bytes, rows };
}
const enqueue = (recorder, item = 'original', turn = 'original-turn') => recorder.recordTurnEnqueued('parent', turn,
  { itemId: item, input: { type: 'text', text: item }, submitOptions: { metadata: { evidence: 'original-durable-payload' } } });
async function refuses(s, authorize) {
  const before = await s.bytes();
  await assert.rejects(s.resume(authorize), e => e.code === 'session_execution_unresolved');
  assert.equal(await s.bytes(), before);
  assert.deepEqual(s.runs, []);
}

test('default/declined/missing/wrong item and wrong turn preserve original native queue', async () => {
  const s = await scene('refusals', (_, r) => enqueue(r));
  await refuses(s);
  for (const answer of [undefined, { itemId: 'missing', turnId: 'original-turn' },
    { itemId: 'original', turnId: 'wrong' }]) await refuses(s, () => answer);
  const marker = new Error('owner authorization failed');
  await assert.rejects(s.resume(() => { throw marker; }), e => e === marker);
  await refuses(s);
});

test('exact restored owner authorizes original queue once; duplicate wake and second cold are inert', async () => {
  const s = await scene('once', (_, r) => enqueue(r));
  let callbacks = 0;
  const first = await s.resume(input => {
    callbacks++;
    assert.equal(input.unresolved[0].id, 'original');
    assert.equal(input.entries.find(x => x.type === 'agent_turn_enqueued').submitOptions.metadata.evidence, 'original-durable-payload');
    assert.equal(typeof input.storage.restore, 'function');
    return exact(input);
  });
  // A duplicate request can be refused after claim or coalesce before claim; neither may run twice.
  try { first.handle.recoverQueuedTurn('original', 'original-turn'); } catch (e) { assert.match(e.message, /FIFO/); }
  await first.handle.whenIdle(); await first.handle.dispose();
  assert.deepEqual(s.runs, ['original-turn']); assert.equal(callbacks, 1);
  const second = await s.resume(() => { assert.fail('continuable session must not request authorization'); });
  assert.deepEqual(second.handle.pendingTurns(), []);
  await second.handle.whenIdle(); await second.handle.dispose();
  const rows = await s.rows();
  for (const type of ['agent_turn_enqueued', 'turn_started', 'turn_result']) assert.equal(rows.filter(x => x.type === type).length, 1);
  assert.equal(rows.find(x => x.type === 'turn_started').inboxItemId, 'original');
  assert.deepEqual(s.runs, ['original-turn']);
});

test('original FIFO finishes recovered turn before a newly admitted followup', async () => {
  const s = await scene('fifo', (_, r) => enqueue(r));
  let release; const held = new Promise(resolve => { release = resolve; });
  let observed; const started = new Promise(resolve => { observed = resolve; });
  s.loop.beforeComplete = async input => { if (input.turn.turnId === 'original-turn') { observed(); await held; } };
  const first = await s.resume(exact); await started;
  await first.handle.followup({ type: 'text', text: 'later' }, { itemId: 'later', turnId: 'later-turn' });
  assert.deepEqual(s.runs, ['original-turn']);
  release(); await first.handle.whenIdle(); await first.handle.dispose();
  assert.deepEqual(s.runs, ['original-turn', 'later-turn']);
  const rows = await s.rows();
  assert.deepEqual(rows.filter(x => x.type === 'turn_started').map(x => [x.turnId, x.inboxItemId]),
    [['original-turn', 'original'], ['later-turn', 'later']]);
});

test('multiple items, open turn, incomplete and result_unknown operations refuse before authorization', async () => {
  for (const kind of ['multi', 'open-turn', 'incomplete', 'result_unknown']) {
    const s = await scene(kind, async (storage, r) => {
      await enqueue(r);
      if (kind === 'multi') await enqueue(r, 'second', 'second-turn');
      else if (kind === 'open-turn') await r.startTurn('parent', 'unresolved-turn');
      else {
        const ledger = new SessionAgentLoopOperationLedger({ sessionId: 'parent', transcript: storage.transcript });
        const identity = { sessionId: 'parent', turnId: 'operation-turn', runId: 'r', operationId: 'op', requestId: 'request',
          binding: { moduleInstanceId: 'fixture', connectionGeneration: 'one' } };
        await ledger.start(identity);
        if (kind === 'result_unknown') { await ledger.accept({ ...identity, streamId: 'stream' });
          await ledger.resultUnknown({ ...identity, streamId: 'stream', lastAppliedSequence: 0, code: 'ACK_LOST' }); }
      }
    });
    await refuses(s, () => { assert.fail(`${kind} cannot request authorization`); });
  }
});

test('historical discarded identity cannot discard or claim the different pending item', async () => {
  const s = await scene('historical', async (_, r) => {
    await enqueue(r, 'historical', 'historical-turn');
    await r.recordTurnDiscarded('parent', 'historical-turn', { itemId: 'historical', reason: 'cancelled' });
    await enqueue(r);
  });
  const before = await s.bytes();
  let caught;
  try { const resumed = await s.resume(() => ({ itemId: 'historical', turnId: 'historical-turn' })); await resumed.handle.dispose(); }
  catch (e) { caught = e; }
  const after = await s.bytes();
  await writeFile(join(s.root, 'observation.json'), JSON.stringify({ before, after, error: caught?.message,
    code: caught?.code, parentRuns: s.runs, queueDiscardedDuringRefusal: after !== before }, null, 2));
  assert.equal(after, before, 'Refusing historical identity must preserve the original pending durable item');
  assert.equal(caught?.code, 'session_execution_unresolved');
  assert.deepEqual(s.runs, []);
});

test('exported resolver rejects historical identity instead of accepting a different unresolved item', async () => {
  const answer = await resolveQueuedInputRecovery({ canContinue: false,
    unresolved: [{ kind: 'queued_input', id: 'pending', state: 'incomplete' }] }, [
    { type: 'agent_turn_enqueued', itemId: 'old', turnId: 'old-turn' },
    { type: 'agent_turn_discarded', itemId: 'old', turnId: 'old-turn' },
    { type: 'agent_turn_enqueued', itemId: 'pending', turnId: 'pending-turn' },
  ], () => ({ itemId: 'old', turnId: 'old-turn' }), {});
  assert.equal(answer, undefined);
});
