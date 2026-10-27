import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { AgentSessionEventRecorder } from '../../src/agent/session/AgentSessionEventRecorder.js';
import { createDurableContextRuntime } from '../../src/agent/modules/context/durableContextRuntime.js';
import { DefaultContextRuntime } from '../../src/context/DefaultContextRuntime.js';
import { NativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { createDurableElicitationChannel } from '../../src/agent/modules/interaction/durableElicitationChannel.js';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { createEntityQuery } from '../../src/composition/entityQuery.js';
import { createAgentSession } from '../../src/agent/session/createAgentSession.js';
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from '../../src/agent/modules/transport/AgentLoopDeploymentProfile.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { startPilotDeckServer } from '../../src/cli/pilotdeckServer.js';

const base = process.env.W5_ARTIFACT_ROOT;
const failure = () => Object.assign(new Error('original selected ACK unknown'), { code: 'RESULT_UNKNOWN' });

test('context selected preparation commits no fabricated snapshot when original recorder refuses', async () => {
  const original = failure(); let prepares = 0, appends = 0;
  const runtime = createDurableContextRuntime({ async prepareForModel(input) {
    prepares++; assert.equal(input.stepId, 1);
    return { messages: [], materialization: { runtimeContexts: [] } };
  } }, { peekAdmissionStep: () => 1, async recordContextMaterialization() { appends++; throw original; } });
  await assert.rejects(runtime.prepareForModel({ sessionId: 's', turnId: 't', messages: [] }), error => error === original);
  assert.deepEqual({ prepares, appends }, { prepares: 1, appends: 1 });
});

for (const boundary of ['tool_result', 'turn_result']) {
  test(`turn original native ${boundary} append lost ACK stays unknown then reconciles saved fact without duplicate`, async () => {
    const home = await mkdtemp(join(base, 'native-ack-'));
    const storage = createAgentProjectSessionStorage({ projectRoot: home, pilotHome: home, sessionId: 's' });
    const original = failure(), append = storage.persistence.append.bind(storage.persistence);
    let appends = 0, release, entered;
    const held = new Promise(done => { release = done; }), written = new Promise(done => { entered = done; });
    storage.persistence.append = async entry => {
      await append(entry);
      if (entry.type === boundary) { appends++; entered(); await held; throw original; }
    };
    try {
      await storage.restore();
      const recorder = new AgentSessionEventRecorder(storage.transcript);
      await recorder.startTurn('s', 't');
      await recorder.recordModelRequest('s', 't', { request: { messages: [] } });
      if (boundary === 'tool_result') await recorder.recordToolCalls('s', 't', [{ id: 'call', name: 'write', input: {} }]);
      const result = { type: 'success', toolCallId: 'call', toolName: 'write', content: [], startedAt: 'now', completedAt: 'now' };
      const turn = { type: 'success', sessionId: 's', turnId: 't', stopReason: 'completed', turns: 1,
        permissionDenials: [], usage: {}, startedAt: 'now', completedAt: 'now' };
      const commit = () => boundary === 'tool_result' ? recorder.recordToolResults('s', 't', [result]) : recorder.completeTurn(turn);
      let settled = false;
      const pending = commit().finally(() => { settled = true; });
      const rejected = assert.rejects(pending, error => error.code === 'AGENT_LOOP_RESULT_UNKNOWN' && error.cause === original);
      await written;
      const disk = () => readFile(storage.transcriptPath, 'utf8').then(text => text.trim().split('\n').map(JSON.parse));
      const saved = (await disk()).filter(row => row.type === boundary);
      assert.equal(saved.length, 1); assert.ok(saved[0].runtimeCommit.receiptId); assert.equal(settled, false);
      release(); await rejected;
      if (boundary === 'tool_result') {
        await assert.rejects(commit(), error => error.code === 'AGENT_LOOP_RESULT_UNKNOWN');
        await storage.restore();
      }
      await commit();
      assert.equal(appends, 1); assert.deepEqual((await disk()).filter(row => row.type === boundary), saved);
      if (boundary === 'tool_result') assert.equal((await disk()).filter(row => row.type === 'step_completed').length, 1);
    } finally { release(); await storage.dispose(); }
  });
}

test('session projection selected snapshot refusal and foreign session cannot trigger fallback transcript writes', () => {
  const original = failure(); let snapshots = 0, writes = 0;
  const runtime = new NativePlanTodoRuntime({ sessionId: 's', transcript: { recordSessionEvent() { writes++; } },
    projections: { snapshot() { snapshots++; throw original; } } });
  assert.throws(() => runtime.forSession('foreign'), /belongs to/);
  assert.equal(snapshots, 0);
  assert.throws(() => runtime.forSession('s').getSnapshot(), error => error === original);
  assert.deepEqual({ snapshots, writes }, { snapshots: 1, writes: 0 });
});

test('memory selected capture refusal stays advisory with one call and no replacement provider', async () => {
  const original = failure(); let captures = 0;
  const memory = { async retrieve() { assert.fail('Capture must not retrieve'); }, async captureTurn(input) {
    captures++; assert.equal(input.sessionId, 's'); assert.equal(input.messages.length, 1); throw original;
  } };
  const runtime = new DefaultContextRuntime({ projectRoot: '/virtual', memoryResolver: memory });
  try {
    await runtime.captureTurn({ sessionId: 's', turnId: 't', messages: [
      { role: 'user', content: [] }, { role: 'assistant', content: [], metadata: { forkCarryover: true } }], errored: false });
    assert.equal(captures, 1);
  } finally { runtime.dispose(); }
});

test('entity query preserves selected unavailable and incomplete sources without certifying empty history', async () => {
  const scope = { projectId: 'p', sessionId: 's' }, original = failure(); let reads = 0;
  const source = { id: 'private-source', publicId: 'original', scope, entityTypes: ['session.entry'],
    async read() { reads++; throw original; } };
  const query = createEntityQuery({ authorize: async () => scope, resolve: async () => [source] });
  await assert.rejects(query({ projectId: 'p', sessionId: 's', entityType: 'session.entry' }),
    error => error.code === 'ENTITY_SOURCE_UNAVAILABLE' && error.cause === original);
  assert.equal(reads, 1);
  source.read = async () => { reads++; return { schemaVersion: 1, durability: 'durable', completeness: 'incomplete', reasons: ['original_gap'], records: [] }; };
  const result = await query({ projectId: 'p', sessionId: 's', entityType: 'session.entry' });
  assert.equal(result.completeness, 'incomplete'); assert.deepEqual(result.reasons, ['original_gap']); assert.equal(reads, 2);
});

test('elicitation completed answer with lost terminal ACK must remain unknown rather than certify failed delivery', async () => {
  const original = failure(), records = []; let asks = 0, completed = 0, failed = 0;
  const observation = new RuntimeObservation({ projectId: 'p', sessionId: 's' }, { emit: row => records.push(row) });
  const channel = createDurableElicitationChannel({ async askUser() { asks++; return { type: 'answered', answers: {} }; } },
    { async recordQuestionStarted() {}, async recordQuestionCompleted() { completed++; throw original; },
      async recordQuestionFailed() { failed++; } }, { sessionId: 's', uuid: () => 'original', observation });
  await assert.rejects(channel.askUser({ turnId: 't', toolCallId: 'call', toolName: 'ask', questions: [{}] }), error => error === original);
  assert.deepEqual({ asks, completed }, { asks: 1, completed: 1 });
  const phases = records.filter(row => row.name === 'interaction.question').map(row => row.data.entityChange.phase);
  assert.equal(phases.at(-1), 'result_unknown');
  assert.equal(failed, 0);
});

test('deployment missing selected stdio entry refuses with zero model calls and no host fallback', async () => {
  let models = 0;
  const registry = new ToolRegistry();
  const profile = resolveAgentLoopDeploymentProfile({ env: { ...process.env,
    PILOTDECK_AGENT_LOOP_SIDECAR_PATH: join(process.env.TMPDIR, 'missing-sidecar-entry.js') } });
  const session = createAgentSession({ sessionId: 'missing-selected', config: { provider: 'fixture', model: 'none',
    cwd: process.cwd(), permissionMode: 'default', permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) },
    dependencies: { router: {}, ports: { model: { async prepare({ request }) { models++; return { request }; },
      async *stream() { models++; assert.fail('Missing sidecar must not invoke host model'); } },
      tools: { list: () => [], executeAll: async () => [] } }, tools: { registry, scheduler: { executeAll: async () => [] } } },
    agentLoopFactory: createAgentLoopDeploymentFactory(profile) });
  try {
    const events = [];
    for await (const event of session.submit({ type: 'text', text: 'local probe' })) events.push(event);
    assert.equal(models, 0);
    const terminal = events.find(event => event.type === 'turn_completed');
    assert.equal(terminal.result.type, 'error');
  } finally { await session.dispose(); registry.dispose(); }
});

test('channel registered selected delivery unknown is retained after one attempted send', async () => {
  const home = await mkdtemp(join(base, 'channel-unknown-'));
  const server = await startPilotDeckServer({ gateway: {}, host: '127.0.0.1', port: 0, pilotHome: home,
    sessionSearch: { async search(input) { return { query: input.query, matches: [], truncated: false, sessionsScanned: 0 }; } } });
  let sends = 0, starts = 0, stops = 0;
  const receipt = { outcome: 'result_unknown', error: 'Original platform ACK lost' };
  try {
    await server.hotStartChannel({ channelKey: 'telegram', registration: { id: 'telegram', configKey: 'telegram',
      capabilities: ['cron-text'], delivery: 'structured', deduplication: { key: 'fixture', retention: 'fixture', restart: 'none', gaps: 'local control only' } },
      async start() { starts++; return { async stop() { stops++; } }; },
      async deliverCronResultWithResult() { sends++; return receipt; } });
    const result = await server.deliverCronResultWithResult({ channelKey: 'telegram', runId: 'original', taskId: 'task' });
    assert.deepEqual(result, receipt); assert.equal(sends, 1); assert.equal(starts, 1);
  } finally { await server.close(); }
  assert.equal(stops, 1); assert.equal(sends, 1);
});
