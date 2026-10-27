import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnDiscoveryPlanTool } from '../../src/always-on/tool/AlwaysOnDiscoveryPlanTool.js';
import '../nonfrontend-conformance/W5-ao-plan-persistence-4040.spec.js';
import '../nonfrontend-conformance/W5-task-admission-refusal-1870.spec.js';
import '../nonfrontend-conformance/W5-task-group-consumer-2710.spec.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 4252 task snapshot getter and clone errors preserve identity before writes and quota stopped gates read nothing', async t => {
  const home = await mkdtemp(join(root!, 'task-command-controls-')), store = new JsonFileBackgroundTaskSnapshotStore({ filePath: join(home, 'state.json') });
  let writes = 0, starts = 0, reads = 0; const finish = deferred(), write = store.write.bind(store);
  store.write = async snapshot => { writes++; return write(snapshot); };
  const runtime = new BackgroundTaskRuntime({ maxTasks: 1, snapshotStore: store, diskSpillDir: join(home, 'output'), shell: { async start() {
    starts++; return { exit: finish.promise.then(() => ({ exitCode: 0, exitSignal: null })), terminate() { finish.resolve(); } };
  } } });
  const reason = new Error('exact task getter failure'), input = { command: 'original', cwd: home };
  Object.defineProperty(input, 'command', { enumerable: true, get() { reads++; throw reason; } });
  try {
    let pending!: ReturnType<typeof runtime.start>; assert.doesNotThrow(() => { pending = runtime.start(input); });
    await assert.rejects(pending, error => error === reason); assert.equal(reads, 1); assert.equal(writes, 0); assert.equal(starts, 0); assert.deepEqual(runtime.list(), []);
    const clone = structuredClone; let cloneError: unknown;
    const spy = t.mock.method(globalThis, 'structuredClone', function(value: unknown, options?: StructuredSerializeOptions) {
      try { return clone(value, options); } catch (error) { cloneError = error; throw error; }
    });
    await assert.rejects(runtime.start({ command: 'original', cwd: home, extra: () => undefined } as typeof input), error => error === cloneError && error instanceof DOMException && error.name === 'DataCloneError');
    spy.mock.restore(); assert.equal(writes, 0); assert.equal(starts, 0); assert.deepEqual(runtime.list(), []);
    const task = await runtime.start({ command: 'valid', cwd: home }); assert.equal(starts, 1); assert.equal(writes, 2);
    await assert.rejects(runtime.start(input), /max tasks/); assert.equal(reads, 1);
    finish.resolve(); await runtime.wait(task.taskId); await runtime.dispose();
    const before = writes; await assert.rejects(runtime.start(input), /disposed/); assert.equal(reads, 1); assert.equal(writes, before); assert.equal(starts, 1);
  } finally { finish.resolve(); await runtime.dispose(); }
});

test('W5 4252 plan snapshot getter and clone errors preserve identity quota and original explicit retry', async t => {
  const home = await mkdtemp(join(root!, 'plan-command-controls-')), projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const native = new DiscoveryPlanStore(paths), registry = new AlwaysOnRunContextRegistry(), now = new Date('2026-10-23T00:00:00Z');
  const ctx = { kind: 'discovery' as const, sessionKey: 'session', runId: 'run', projectKey, paths, startedAt: now, planStore: native, planCallCount: 0 };
  registry.register(ctx); const tool = createAlwaysOnDiscoveryPlanTool({ runContexts: registry, now: () => now });
  const content = `# Original plan\n> Always-On Discovery Plan\n> id: plan\n> sourceRunId: run\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: original\n\n## Summary\nOriginal summary.\n\n## Rationale\nOriginal rationale.\n\n## Context Signals\n- Original signal.\n\n## Proposed Change\nUpdate the local fixture.\n\n## Execution Steps\n1. Update the local fixture.\n\n## Verification\n- Run the focused assertion.\n`;
  const valid = { title: 'Original', summary: 'Summary', rationale: 'Rationale', dedupeKey: 'original', content }, bad = { ...valid };
  let reads = 0, writes = 0, upserts = 0; const reason = new Error('exact plan getter failure');
  Object.defineProperty(bad, 'content', { enumerable: true, get() { reads++; throw reason; } });
  const write = native.writePlanMarkdown.bind(native), upsert = native.upsert.bind(native);
  native.writePlanMarkdown = async (...args) => { writes++; return write(...args); };
  native.upsert = async record => { upserts++; return upsert(record); };
  const execute = (input: typeof valid) => tool.execute(input, { sessionId: 'session' } as never);
  try {
    await assert.rejects(execute(bad), error => error === reason); assert.equal(reads, 1); assert.equal(ctx.planCallCount, 1);
    const clone = structuredClone; let cloneError: unknown;
    const spy = t.mock.method(globalThis, 'structuredClone', function(value: unknown, options?: StructuredSerializeOptions) {
      try { return clone(value, options); } catch (error) { cloneError = error; throw error; }
    });
    await assert.rejects(execute(Object.assign({ ...valid }, { extra: () => undefined })), error => error === cloneError && error instanceof DOMException && error.name === 'DataCloneError');
    spy.mock.restore(); assert.equal(ctx.planCallCount, 2); assert.equal(writes, 0); assert.equal(upserts, 0);
    assert.deepEqual((await native.readIndex()).plans, []);
    assert.equal((await execute(valid)).data?.ok, true); assert.equal(ctx.planCallCount, 3); assert.equal(writes, 1); assert.equal(upserts, 1);
    assert.equal((await new DiscoveryPlanStore(paths).getRecord('plan'))?.title, 'Original');
    await assert.rejects(execute(bad), /plan_quota_exhausted/); assert.equal(reads, 1); assert.equal(ctx.planCallCount, 4);
    registry.unregister('session'); await assert.rejects(execute(bad), /outside of an Always-On discovery turn/);
    assert.equal(reads, 1); assert.equal(ctx.planCallCount, 4); assert.equal(writes, 1); assert.equal(upserts, 1);
  } finally { registry.unregister('session'); }
});
