import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { WorkflowRun } from '../../src/workflow/runtime/WorkflowRun.js';
import { JsonlWorkflowEventStore } from '../../src/workflow/storage/JsonlWorkflowEventStore.js';

test('W5 3910 adapter output is detached once before held durable append and reused by live and cold state', async () => {
  const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
  const directory: string = await mkdtemp(join(root, 'workflow-output-admit-'));
  const native = new JsonlWorkflowEventStore({ directory });
  let enter!: () => void, release!: () => void, reads = 0, effects = 0;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  const original = { value: 'original' };
  const output = Object.defineProperty({}, 'nested', { enumerable: true, get() { reads++; return original; } });
  const adapter = { async execute() { effects++; return { outcome: 'completed' as const, output }; } };
  const run = await WorkflowRun.create({ runId: 'admission', ownerId: 'owner', input: null,
    definition: { id: 'definition', version: '1', steps: [{ id: 'step' }] }, adapter,
    eventStore: { create: event => native.create(event), read: id => native.read(id), async append(event) {
      if (event.type === 'step_completed') { enter(); await held; }
      return native.append(event);
    } } });
  const starting = run.start();
  try {
    await entered; assert.equal(reads, 1); original.value = 'late';
    release(); await starting;
    assert.equal(reads, 1); assert.deepEqual(run.getSnapshot().steps[0]?.output, { nested: { value: 'original' } });
    const restored = await WorkflowRun.restore({ runId: 'admission', ownerId: 'owner', eventStore: native, adapter });
    try { assert.deepEqual(restored.getSnapshot(), run.getSnapshot()); await restored.start(); assert.equal(effects, 1); }
    finally { await restored.dispose(); }
  } finally { release(); await starting; await run.dispose(); }
});

test('W5 3910 uncloneable output and original Error or undefined clone refusal retain unknown without repeat execution', async () => {
  const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
  for (const mode of ['uncloneable', 'error', 'undefined'] as const) {
    const directory: string = await mkdtemp(join(root, 'workflow-output-refusal-'));
    const store: JsonlWorkflowEventStore = new JsonlWorkflowEventStore({ directory });
    const failure = mode === 'error' ? new Error('original output getter refusal') : undefined;
    let getters = 0, effects = 0;
    const output = mode === 'uncloneable' ? { callback() {} } : Object.defineProperty({}, 'value', {
      enumerable: true, get() { getters++; throw failure; },
    });
    const adapter = { async execute() { effects++; return { outcome: 'completed' as const, output }; } };
    const run = await WorkflowRun.create({ runId: mode, ownerId: 'owner',
      definition: { id: 'definition', version: '1', steps: [{ id: 'step' }] }, input: null, eventStore: store, adapter });
    try {
      const result = await run.start().then(() => ({ refused: false, reason: undefined as unknown }), reason => ({ refused: true, reason }));
      assert.equal(result.refused, true);
      if (mode === 'uncloneable') assert.equal((result.reason as Error).name, 'DataCloneError');
      else { assert.equal(result.reason, failure); assert.equal(getters, 1); }
      assert.deepEqual((await store.read(mode)).map(event => event.type), ['run_created', 'run_started', 'step_started']);
      await run.start();
      const disposed = await run.dispose().then(() => ({ refused: false, reason: undefined as unknown }), reason => ({ refused: true, reason }));
      assert.equal(disposed.refused, true); assert.equal(disposed.reason, result.reason); assert.equal(effects, 1);
      const restored = await WorkflowRun.restore({ runId: mode, ownerId: 'owner', eventStore: new JsonlWorkflowEventStore({ directory }), adapter });
      try {
        assert.equal(restored.getSnapshot().status, 'unknown');
        assert.equal(restored.getSnapshot().steps[0]?.status, 'unknown');
        await restored.start(); assert.equal(effects, 1);
        assert.deepEqual((await store.read(mode)).map(event => event.type), ['run_created', 'run_started', 'step_started', 'step_unknown', 'run_unknown']);
      } finally { await restored.dispose(); }
    } finally { await run.dispose().catch(() => undefined); }
  }
});
