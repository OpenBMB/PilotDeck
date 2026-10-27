import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { WorkflowRun } from '../../src/workflow/runtime/WorkflowRun.js';
import { JsonlWorkflowEventStore } from '../../src/workflow/storage/JsonlWorkflowEventStore.js';
import type { WorkflowEventStore } from '../../src/workflow/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const definition = { id: 'original', version: '1', steps: [{ id: 'effect' }, { id: 'later', dependsOn: ['effect'] }] };

for (const mode of ['error', 'undefined'] as const) {
  test(`W5 1570 workflow dispose ${mode} cancel persistence refusal drains original admitted effect before settling`, async () => {
    const directory = await mkdtemp(join(root!, 'workflow-dispose-'));
    const native = new JsonlWorkflowEventStore({ directory });
    const failure = mode === 'error' ? new Error('original cancel persistence refusal') : undefined;
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
    let effects = 0, finished = 0, cancelWrites = 0, settled = false;
    const store: WorkflowEventStore = { create: event => native.create(event), read: id => native.read(id), async append(event) {
      if (event.type === 'run_cancel_requested') { cancelWrites++; throw failure; }
      return native.append(event);
    } };
    const run = await WorkflowRun.create({ runId: 'original-run', ownerId: 'original-owner', definition, input: null, eventStore: store,
      adapter: { async execute(step) { effects++; assert.equal(step.id, 'effect'); enter(); await held; finished++; return { outcome: 'completed', output: 'original result' }; } } });
    let started: Promise<void> | undefined, disposed: Promise<void> | undefined;
    try {
      started = run.start(); const starting = started.then(() => null, error => error); await entered;
      disposed = run.dispose(); const disposal = disposed.then(() => ({ refused: false, reason: null as unknown }), reason => ({ refused: true, reason }));
      void disposal.then(() => { settled = true; });
      for (let turn = 0; turn < 5; turn++) await new Promise(resolve => setImmediate(resolve));
      const premature = settled; assert.equal(finished, 0); assert.equal(cancelWrites, 1);
      const before = await native.read('original-run'); assert.deepEqual(before.map(event => event.type), ['run_created', 'run_started', 'step_started']);
      assert.equal(run.getSnapshot().status, 'unknown'); assert.equal(run.dispose(), disposed);
      const lateStart = await run.start().then(() => ({ refused: false, reason: null as unknown }), reason => ({ refused: true, reason }));
      assert.equal(lateStart.refused, true); assert.equal(lateStart.reason, failure); assert.equal(effects, 1);
      release(); await starting; const result = await disposal;
      assert.equal(result.refused, true); assert.equal(result.reason, failure); assert.equal(finished, 1); assert.equal(effects, 1);
      const after = await native.read('original-run');
      console.log(JSON.stringify({ mode, disposeSettledBeforeEffect: premature, eventsBefore: before.map(event => event.type), eventsAfter: after.map(event => event.type), effects, finished }));
      const path = join(directory, Buffer.from('original-run').toString('base64url') + '.jsonl');
      assert.equal((await readFile(path, 'utf8')).trim().split('\n').length, after.length);
      assert.equal(premature, false, 'dispose must drain its admitted execution even when cancellation persistence rejects');
    } finally { release(); await Promise.allSettled([started, disposed].filter((value): value is Promise<void> => !!value)); }
  });
}
