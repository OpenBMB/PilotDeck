import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { RuntimeEntityStore, type EntityChange } from '../../src/agent/runtime/observation/EntityTracking.js';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { createNativeGoalRuntime } from '../../src/goal/runtime/NativeGoalRuntime.js';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { WorkflowRun } from '../../src/workflow/runtime/WorkflowRun.js';
import { JsonlWorkflowEventStore } from '../../src/workflow/storage/JsonlWorkflowEventStore.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1970 four native domains share original live identities while cold fresh sink retains only task restore observation', async () => {
  const projectId = await mkdtemp(join(root!, 'domain-shared-sink-')), sessionId = 'original-session', turnId = 'original-turn';
  const sink = new RuntimeEntityStore(), observation = new RuntimeObservation({ projectId, sessionId, turnId }, sink);
  const sessionPath = join(projectId, 'session.jsonl'), taskPath = join(projectId, 'tasks.json');
  const workflowDirectory = join(projectId, 'workflow'), runId = 'original-run';
  const workflowPath = join(workflowDirectory, Buffer.from(runId).toString('base64url') + '.jsonl');
  const events = new JsonlSessionEventStore({ path: sessionPath });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const writer = new JsonlTranscriptWriter({ path: sessionPath, eventStore: events });
  const goal = createNativeGoalRuntime({ sessionId, transcript: writer, projections, observation }).forSession(sessionId);
  const todo = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections, observation }).forSession(sessionId);
  let shellCalls = 0, adapterCalls = 0, finish!: (value: { exitCode: number; exitSignal: null }) => void;
  const exit = new Promise<{ exitCode: number; exitSignal: null }>(resolve => { finish = resolve; });
  const tasks = new BackgroundTaskRuntime({ projectId, observation, diskSpillDir: join(projectId, 'output'),
    snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath: taskPath }),
    shell: { async start() { shellCalls++; return { pid: 1970, exit, terminate() { assert.fail('Original child completed'); } }; } } });
  const adapter = { async execute() { adapterCalls++; return { outcome: 'completed' as const, output: 'original-output' }; } };
  const workflow = await WorkflowRun.create({ runId, ownerId: 'original-owner',
    definition: { id: 'original-definition', version: '1', steps: [{ id: 'original-step' }] }, input: null,
    eventStore: new JsonlWorkflowEventStore({ directory: workflowDirectory }), adapter, observation });
  try {
    await events.append(sessionId, turnId, { type: 'turn_started' });
    await goal.create('Original goal', { id: 'original-goal', turnId });
    await todo.markPlanApproved('Original plan', { turnId });
    await todo.writeTodos([{ id: 'original-todo', content: 'Original todo', status: 'pending' }], { turnId });
    await workflow.start();
    const task = await tasks.start({ command: 'injected-only', cwd: projectId, sessionId, agentId: 'original-agent' });
    finish({ exitCode: 0, exitSignal: null }); await tasks.wait(task.taskId);
    await tasks.dispose(); await workflow.dispose();
    const expected = { goal: goal.getSnapshot(), todo: todo.getSnapshot(), workflow: workflow.getSnapshot(), task: tasks.get(task.taskId) };
    const queries = [
      { entityType: 'goal', entityId: 'original-goal', actions: ['active'] },
      { entityType: 'plan-todo', entityId: sessionId, actions: ['plan_approved', 'todos_written'] },
      { entityType: 'workflow.run', entityId: runId, actions: ['run_created', 'run_started', 'run_completed'] },
      { entityType: 'workflow.step', entityId: runId + ':original-step', actions: ['step_started', 'step_completed'] },
      { entityType: 'task', entityId: task.taskId, actions: ['admitted', 'running', 'completed'] },
    ];
    const files = [sessionPath, taskPath, workflowPath];
    const before = await Promise.all(files.map(async path => ({ bytes: await readFile(path), mtime: (await stat(path)).mtimeMs })));
    const all = sink.query({ projectId, sessionId }); assert.equal(all.records.length, 11);
    assert.equal(all.durability, 'memory'); assert.equal(all.completeness, 'process_local');
    for (const { actions, ...query } of queries) {
      const history = sink.query({ projectId, sessionId, ...query });
      assert.deepEqual(history.records.map(record => (record.data.entityChange as EntityChange).action), actions);
      assert.ok(history.records.every(record => record.correlation.projectId === projectId && record.correlation.sessionId === sessionId));
      assert.deepEqual(sink.query({ projectId: projectId + '-foreign', sessionId, ...query }).records, []);
      const source = sink.source({ projectId, sessionId });
      const page = await source.read({ scope: { projectId, sessionId }, ...query, limit: 20 });
      assert.deepEqual(page.records, history.records); assert.ok(page.reasons.includes('memory_history_process_local'));
    }
    assert.ok(all.records.every(record => record.correlation.traceId === observation.correlation.traceId));
    assert.deepEqual(all.records.map(record => record.producerSequence), Array.from({ length: 11 }, (_, index) => index + 1));
    projections.dispose(); await writer.close(); await events.close();

    const freshSink = new RuntimeEntityStore(), coldObservation = new RuntimeObservation({ projectId, sessionId, turnId }, freshSink);
    const coldEvents = new JsonlSessionEventStore({ path: sessionPath });
    const coldProjections = new SessionProjectionDriver({ entries: (await coldEvents.read()).entries, registry: createDefaultSessionProjectionRegistry() });
    const coldWriter = new JsonlTranscriptWriter({ path: sessionPath, eventStore: coldEvents });
    const coldTasks = new BackgroundTaskRuntime({ projectId, observation: coldObservation, diskSpillDir: join(projectId, 'output'),
      snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath: taskPath }),
      shell: { async start(): Promise<never> { shellCalls++; throw Error('No cold replay'); } } });
    const coldWorkflow = await WorkflowRun.restore({ runId, ownerId: 'original-owner',
      eventStore: new JsonlWorkflowEventStore({ directory: workflowDirectory }), adapter, observation: coldObservation });
    try {
      assert.deepEqual(createNativeGoalRuntime({ sessionId, transcript: coldWriter, projections: coldProjections, observation: coldObservation }).forSession(sessionId).getSnapshot(), expected.goal);
      assert.deepEqual(createNativePlanTodoRuntime({ sessionId, transcript: coldWriter, projections: coldProjections, observation: coldObservation }).forSession(sessionId).getSnapshot(), expected.todo);
      assert.deepEqual(coldWorkflow.getSnapshot(), expected.workflow); assert.deepEqual(coldTasks.get(task.taskId), expected.task);
      await coldWorkflow.start(); assert.equal(adapterCalls, 1); assert.equal(shellCalls, 1);
      const coldHistory = freshSink.query({ projectId, sessionId }); assert.equal(coldHistory.records.length, 1);
      const change = coldHistory.records[0]!.data.entityChange as EntityChange;
      assert.equal(change.entity.type, 'task'); assert.equal(change.entity.id, task.taskId); assert.equal(change.action, 'restored');
      for (const { actions: _, ...query } of queries.slice(0, 4)) {
        const page = await freshSink.source({ projectId, sessionId }).read({ scope: { projectId, sessionId }, ...query, limit: 20 });
        assert.deepEqual(page.records, []); assert.equal(page.completeness, 'unavailable');
        assert.ok(page.reasons.includes('entity_history_unavailable'));
      }
      assert.deepEqual(sink.query({ projectId, sessionId }), all);
    } finally { await coldTasks.dispose(); await coldWorkflow.dispose(); coldProjections.dispose(); await coldWriter.close(); await coldEvents.close(); }
    for (const [index, path] of files.entries()) { assert.ok((await readFile(path)).equals(before[index]!.bytes)); assert.equal((await stat(path)).mtimeMs, before[index]!.mtime); }
  } finally { finish({ exitCode: 0, exitSignal: null }); await tasks.dispose(); await workflow.dispose(); projections.dispose(); await writer.close(); await events.close(); }
});
