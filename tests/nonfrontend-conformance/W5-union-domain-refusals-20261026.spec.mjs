import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createPlanFileManager } from '../../src/tool/builtin/planFile.js';
import { createUpdateGoalTool } from '../../src/tool/builtin/goal.js';
import { AgentSessionEventRecorder } from '../../src/agent/session/AgentSessionEventRecorder.js';
import { InMemoryTranscriptWriter } from '../../src/session/transcript/InMemoryTranscriptWriter.js';
import { withInvocationAccounting } from '../../src/agent/modules/llm/accountingModelInvokerPort.js';
import { createDurableModelInvokerPort } from '../../src/agent/modules/llm/durableModelInvokerPort.js';
import { createDurableElicitationChannel } from '../../src/agent/modules/interaction/durableElicitationChannel.js';
import { ProjectMemoryBundle } from '../../src/cli/ProjectMemoryBundle.js';
import { SessionSubagentTranscriptBundle } from '../../src/cli/SessionSubagentTranscriptBundle.js';
import { GatewayAgentEventProjector } from '../../src/gateway/client/GatewayAgentEventProjector.js';
import { finalizeLastWebSessionTurnReplacement } from '../../src/web/server/replaceLastTurn.js';
import { FileHistoryStore } from '../../src/session/filesystem/FileHistoryStore.js';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { TelemetrySender } from '../../src/telemetry/sender.js';
import { ToolRuntime, ToolRegistry } from '../../src/tool/index.js';
import { NativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';

const base = process.env.W5_ARTIFACT_ROOT;
const root = async name => mkdtemp(join(base, name + '-'));
const unknown = () => Object.assign(new Error('original owner outcome unknown'), { code: 'RESULT_UNKNOWN' });
const context = { sessionId: 's', turnId: 't', runId: 'r', operationId: 'op', invocationId: 'inv' };
const request = { provider: 'fixture', model: 'none', messages: [] };

test('session-events original transcript refusal propagates once without alternate event write', async () => {
  const transcript = new InMemoryTranscriptWriter();
  const failure = unknown();
  let calls = 0;
  transcript.recordSessionEvent = async function () { assert.equal(this, transcript); calls++; throw failure; };
  const recorder = new AgentSessionEventRecorder(transcript);
  await assert.rejects(recorder.recordInboxMutation('s', 't', { mutationId: 'm', action: 'admit' }), error => error === failure);
  await new Promise(done => setImmediate(done));
  assert.equal(calls, 1);
  assert.deepEqual(transcript.entries, []);
});

test('model-settlement rejects selected record after one drained invocation without resend or second ledger', async () => {
  const failure = unknown();
  let streams = 0, records = 0, delegatedSettlements = 0;
  const selected = { async record(identity, accounting) {
    assert.equal(this, selected); records++; assert.deepEqual(identity, context);
    assert.equal(accounting.invocationId, 'inv'); throw failure;
  } };
  const port = withInvocationAccounting({
    async prepare({ request }) { return { request, provider: 'fixture', model: 'none' }; },
    async *stream() { streams++; yield { type: 'message_end', finishReason: 'stop' }; },
    async settleInvocation() { delegatedSettlements++; return undefined; },
  }, undefined, selected);
  const prepared = await port.prepare({ request, context });
  await assert.rejects(async () => { for await (const event of port.stream({ prepared, context })) {} }, error => error === failure);
  await new Promise(done => setImmediate(done));
  assert.deepEqual({ streams, records, delegatedSettlements }, { streams: 1, records: 1, delegatedSettlements: 1 });
});

test('model-transport durable adapter preserves unknown selected stream with zero replay', async () => {
  const failure = unknown();
  let sends = 0, requests = 0, events = 0;
  const delegate = {
    async prepare({ request }) { return { request, provider: 'fixture', model: 'none' }; },
    async *stream(input) { assert.equal(this, delegate); sends++; throw failure; },
  };
  const port = createDurableModelInvokerPort(delegate, {
    async recordModelRequest() { requests++; }, async recordModelEvent() { events++; },
  });
  const prepared = await port.prepare({ request, context });
  await assert.rejects(async () => { for await (const event of port.stream({ prepared, context })) {} }, error => error === failure);
  assert.deepEqual({ sends, requests, events }, { sends: 1, requests: 1, events: 0 });
});

test('plan-file selected mkdir refusal leaves no native fallback directory', async () => {
  const home = await root('plan'), failure = unknown();
  let calls = 0;
  const storage = { ensureDirectory(path) { assert.equal(this, storage); calls++; throw failure; }, readText() { assert.fail('mkdir refused'); } };
  const manager = createPlanFileManager({ projectRoot: home, storage });
  assert.throws(() => manager.getPlanDirectoryPath(), error => error === failure);
  assert.equal(calls, 1);
  assert.deepEqual(await readdir(home), []);
});

test('goal tool delegates one original failed CAS and preserves authoritative snapshot', async () => {
  const failure = unknown(), snapshot = { goal: { id: 'g', objective: 'before', phase: 'active', revision: 8 }, revision: 8 };
  let calls = 0;
  const goal = { getSnapshot() { return structuredClone(snapshot); }, async update(input) {
    assert.equal(this, goal); calls++; assert.equal(input.expectedRevision, 8); throw failure;
  } };
  await assert.rejects(createUpdateGoalTool().execute({ action: 'edit', expected_revision: 8, objective: 'after' },
    { turnId: 't', goal }), error => error === failure);
  assert.equal(calls, 1);
  assert.deepEqual(goal.getSnapshot(), snapshot);
});

test('tool-artifact selected undefined and refusal never create fallback receipt', async () => {
  const home = await root('artifact');
  const event = { type: 'tool_result', sessionId: 's', turnId: 't', result: { type: 'success',
    toolCallId: 'c', toolName: 'write', content: [{ type: 'text', text: 'x'.repeat(25000) }],
    startedAt: '2026-10-26T00:00:00Z', completedAt: '2026-10-26T00:00:01Z' } };
  for (const fails of [false, true]) {
    const failure = unknown(); let calls = 0, drains = 0;
    const store = { persist() { assert.equal(this, store); calls++; if (fails) throw failure; return undefined; },
      async drain() { drains++; } };
    const projector = new GatewayAgentEventProjector({ toolResultArtifacts: store, toolResultsDir: home });
    try {
      if (fails) assert.throws(() => projector.project({ event, runId: 'r' }), error => error === failure);
      else {
        const frame = projector.project({ event, runId: 'r' })[0];
        assert.equal(frame.type, 'tool_call_finished'); assert.equal(frame.resultPath, undefined);
      }
      assert.equal(calls, 1);
    } finally { await projector.close(); }
    assert.equal(drains, 1);
  }
  assert.deepEqual(await readdir(home), []);
});

test('subagent original parent append and selected child creation refuse without second ledger', async () => {
  const failure = unknown(); let parents = 0, children = 0;
  const storage = { transcript: { async recordSubagentStarted() { parents++; throw failure; } },
    createSidechainStorage() { children++; throw failure; } };
  const bundle = new SessionSubagentTranscriptBundle({ storage, now: () => new Date() }).compose();
  await assert.rejects(bundle.recordSubagentStarted({ sessionId: 's', turnId: 't', subagentId: 'child',
    subagentType: 'task', prompt: 'one', transcriptRelativePath: 'child.jsonl' }), error => error === failure);
  assert.equal(children, 0);
  assert.throws(() => bundle.subagentTranscriptResolver('child'), error => error === failure);
  assert.deepEqual({ parents, children }, { parents: 1, children: 1 });
});

test('elicitation delivered answer plus rejected completion retains unknown without reask or alternate journal', async () => {
  const failure = unknown(), receiptFailure = new Error('original failed receipt unavailable');
  let asks = 0, starts = 0, completes = 0, failures = 0;
  const channel = createDurableElicitationChannel({
    async askUser() { asks++; return { type: 'answered', answers: { question: 'answer' } }; },
  }, {
    async recordQuestionStarted() { starts++; },
    async recordQuestionCompleted() { completes++; throw failure; },
    async recordQuestionFailed() { failures++; throw receiptFailure; },
  }, { sessionId: 's', uuid: () => 'original-question' });
  await assert.rejects(channel.askUser({ turnId: 't', toolCallId: 'c', toolName: 'ask', questions: [{}] }),
    error => error instanceof AggregateError && error.errors[0] === failure && error.errors[1] === receiptFailure);
  assert.deepEqual({ asks, starts, completes, failures }, { asks: 1, starts: 1, completes: 1, failures: 1 });
});

test('memory selected maintenance and disposal refuse once without replacement provider', async () => {
  const failure = unknown(); let factories = 0, maintenance = 0, closes = 0;
  const memory = {};
  const bundle = new ProjectMemoryBundle({ projectRoot: '/virtual/selected-memory',
    config: { enabled: true, provider: 'edgeclaw', captureStrategy: 'last_turn', includeAssistant: false },
    providerFactory() { factories++; return { memory, maintenance: { async runDueScheduledMaintenance() {
      maintenance++; throw failure; } }, async dispose() { closes++; throw failure; } }; } });
  const resources = bundle.stage();
  assert.equal(resources.memory, memory);
  await assert.rejects(resources.memoryService.runDueScheduledMaintenance('test'), error => error === failure);
  const disposing = bundle.dispose(); assert.equal(bundle.dispose(), disposing);
  await assert.rejects(disposing, error => error === failure);
  await assert.rejects(bundle.dispose(), error => error === failure);
  assert.deepEqual({ factories, maintenance, closes }, { factories: 1, maintenance: 1, closes: 1 });
});

test('session-replacement selected journal finalize refusal propagates without native replay', async () => {
  const home = await root('replace'), journal = join(home, 'original-journal'), failure = unknown();
  let calls = 0;
  const port = { async finalize(input) { assert.equal(this, port); calls++;
    await writeFile(journal, JSON.stringify(input)); throw failure; } };
  const input = { sessionKey: 's', transactionId: '11111111-1111-4111-8111-111111111111', action: 'commit' };
  await assert.rejects(finalizeLastWebSessionTurnReplacement(input, { projectRoot: home, pilotHome: home, sessionReplacementPort: port }),
    error => error === failure);
  assert.equal(calls, 1);
  assert.deepEqual(await readdir(home), ['original-journal']);
  assert.equal(JSON.parse(await readFile(journal, 'utf8')).action, 'commit');
});

test('file-history backup survives original ACK refusal and later mutation cannot replay', async () => {
  const home = await root('files'), file = join(home, 'original.txt'), backups = join(home, 'backups'), failure = unknown();
  await writeFile(file, 'original bytes');
  let appends = 0;
  const history = new FileHistoryStore({ backupDir: backups, onSnapshotRecorded: async () => { appends++; throw failure; } });
  await assert.rejects(history.trackEdit(file, 't'), error => error === failure);
  const names = await readdir(backups); assert.equal(names.length, 1);
  const bytes = await readFile(join(backups, names[0]));
  await assert.rejects(history.trackEdit(file, 't'), error => error.code === 'file_history_persistence_unresolved');
  assert.equal(appends, 1); assert.deepEqual(await readdir(backups), names);
  assert.ok((await readFile(join(backups, names[0]))).equals(bytes));
  assert.equal(await readFile(file, 'utf8'), 'original bytes');
});

test('permission selected denial and refusal make zero tool executions', async () => {
  for (const fails of [false, true]) {
    let decisions = 0, executions = 0;
    const registry = new ToolRegistry();
    registry.register({ name: 'write', description: 'write', kind: 'custom', inputSchema: { type: 'object' },
      isReadOnly: () => false, isConcurrencySafe: () => false, execute: async () => { executions++; return { content: [] }; } });
    const failure = unknown();
    const permission = { async decide() { decisions++; if (fails) throw failure;
      return { type: 'deny', reason: { type: 'runtime', message: 'original deny' }, message: 'original deny' }; } };
    const runtime = new ToolRuntime(registry, permission);
    const pending = runtime.execute({ id: 'c', name: 'write', input: {} }, { sessionId: 's', turnId: 't',
      cwd: '/virtual', permissionMode: 'default', permissionContext: { mode: 'default', rules: { allow: [], deny: [], ask: [] },
        cwd: '/virtual', additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false } });
    if (fails) await assert.rejects(pending, error => error === failure);
    else assert.equal((await pending).type, 'error');
    assert.equal(decisions, 1); assert.equal(executions, 0);
    registry.dispose();
  }
});

test('background-task terminal snapshot refusal preserves one exited child and emits no durable completion', async () => {
  const home = await root('task'), failure = unknown();
  let starts = 0, completions = 0, finish;
  const exit = new Promise(done => { finish = done; }), diagnostics = [], writes = [];
  const store = { load() { return []; }, async write(value) { writes.push(structuredClone(value));
    if (value.task.status === 'completed') throw failure; }, async flush() {} };
  const runtime = new BackgroundTaskRuntime({ projectId: home, diskSpillDir: join(home, 'output'), snapshotStore: store,
    shell: { async start() { starts++; return { exit, terminate() {} }; } },
    onCompletion() { completions++; }, onDiagnostic(error) { diagnostics.push(error); } });
  try {
    const task = await runtime.start({ command: 'selected-only', cwd: home, sessionId: 's' });
    finish({ exitCode: 0, exitSignal: null });
    await runtime.wait(task.taskId);
    await new Promise(done => setImmediate(done));
    assert.equal(starts, 1); assert.equal(completions, 0); assert.ok(diagnostics.includes(failure));
    assert.equal(writes.filter(row => row.task.status === 'completed').length, 1);
  } finally { await runtime.dispose(); }
  assert.equal(starts, 1);
});

test('telemetry original persistence repair retries disk only and preserves one queue', async () => {
  const home = await root('telemetry'), blocker = join(home, 'parent'), queue = join(blocker, 'queue.jsonl');
  await writeFile(blocker, 'original');
  let sends = 0;
  const sender = new TelemetrySender({ enabled: true, baseUrl: 'http://127.0.0.1:1', queueFilePath: queue,
    flushIntervalMs: 60000, batchSize: 20, timeoutMs: 1000, maxRetries: 3, maxQueueSize: 20 },
    { fetchImpl: async () => { sends++; throw new Error('offline'); } });
  sender.enqueue({ schemaVersion: 'analytics.v2', eventId: 'original', eventName: 'feature_used',
    occurredAt: '2026-10-26T00:00:00Z', installationId: 'fixture', instanceId: 'review',
    deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform, properties: {} });
  await sender.shutdown();
  assert.equal(sends, 1); assert.equal(sender.snapshot().queueDepth, 1);
  assert.equal(await readFile(blocker, 'utf8'), 'original');
  await rm(blocker); await mkdir(blocker); await sender.shutdown();
  assert.equal(sends, 1);
  const text = await readFile(queue, 'utf8'); assert.equal(text.trim().split('\n').length, 1);
  assert.ok(text.includes('original'));
});
