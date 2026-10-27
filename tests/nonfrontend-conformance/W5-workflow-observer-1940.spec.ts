import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { WorkflowRun } from '../../src/workflow/runtime/WorkflowRun.js';
import { JsonlWorkflowEventStore } from '../../src/workflow/storage/JsonlWorkflowEventStore.js';
import type { WorkflowEvent, WorkflowEventStore } from '../../src/workflow/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const types = ['run_created', 'run_started', 'step_started', 'step_completed', 'run_completed'];
const immediate = () => new Promise<void>(resolve => setImmediate(resolve));

async function fixture() {
  const directory = await mkdtemp(join(root!, 'workflow-observer-'));
  const native = new JsonlWorkflowEventStore({ directory }), returned: WorkflowEvent[] = [];
  const store: WorkflowEventStore = {
    async create(event) { const result = await native.create(event); returned.push(result); return result; },
    async append(event) { const result = await native.append(event); returned.push(result); return result; },
    read: runId => native.read(runId),
  };
  const runId = 'original-run', path = join(directory, Buffer.from(runId).toString('base64url') + '.jsonl');
  return { native, returned, path, options: { runId, ownerId: 'original-owner',
    definition: { id: 'original-definition', version: 'original-version', steps: [{ id: 'original-step' }] },
    input: { nested: { value: 'original-input' } }, eventStore: store,
    adapter: { async execute() { return { outcome: 'completed' as const, output: { nested: { value: 'original-output' } } }; } },
  } };
}

test('W5 1940 native workflow observer nested mutation cannot alter committed return objects snapshots or cold history', async () => {
  const f = await fixture(), observed: number[] = [];
  const run = await WorkflowRun.create({ ...f.options, eventObserver(event) {
    assert.notEqual(event, f.returned.at(-1)); observed.push(event.sequence);
    if (event.definition) (event.definition.steps[0] as { id: string }).id = 'observer-step';
    if (event.input) (event.input as { nested: { value: string } }).nested.value = 'observer-input';
    if (event.output) (event.output as { nested: { value: string } }).nested.value = 'observer-output';
  } });
  try {
    await run.start();
    assert.deepEqual(observed, [1, 2, 3, 4, 5]);
    assert.deepEqual(f.returned.map(event => event.type), types);
    assert.equal(f.returned[0]?.definition?.steps[0]?.id, 'original-step');
    assert.deepEqual(f.returned[0]?.input, { nested: { value: 'original-input' } });
    assert.deepEqual(f.returned[3]?.output, { nested: { value: 'original-output' } });
    const snapshot = run.getSnapshot(); assert.equal(snapshot.status, 'completed');
    assert.deepEqual(snapshot.input, f.options.input);
    assert.deepEqual(snapshot.steps[0]?.output, { nested: { value: 'original-output' } });
    const bytes = await readFile(f.path), mtime = (await stat(f.path)).mtimeMs;
    const restored = await WorkflowRun.restore({ runId: f.options.runId, ownerId: f.options.ownerId,
      eventStore: new JsonlWorkflowEventStore({ directory: join(f.path, '..') }), adapter: f.options.adapter });
    try { assert.deepEqual(restored.getSnapshot(), snapshot); } finally { await restored.dispose(); }
    assert.ok((await readFile(f.path)).equals(bytes)); assert.equal((await stat(f.path)).mtimeMs, mtime);
  } finally { await run.dispose(); }
});

test('W5 1940 native workflow async observer Error and undefined refusal remain advisory after original disposal', async () => {
  for (const reason of [new Error('original-observer-refusal'), undefined]) {
    const f = await fixture(), observed: number[] = [], finished: number[] = [];
    let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
    const run = await WorkflowRun.create({ ...f.options, async eventObserver(event) {
      observed.push(event.sequence); await gate; finished.push(event.sequence); throw reason;
    } });
    try {
      await run.start(); await run.dispose();
      assert.equal(run.getSnapshot().status, 'completed');
      assert.deepEqual(observed, [1, 2, 3, 4, 5]); assert.deepEqual(finished, []);
      const bytes = await readFile(f.path), mtime = (await stat(f.path)).mtimeMs;
      release(); await immediate();
      assert.deepEqual(finished, [1, 2, 3, 4, 5]);
      assert.equal(run.getSnapshot().status, 'completed');
      assert.deepEqual((await f.native.read(f.options.runId)).map(event => event.type), types);
      assert.ok((await readFile(f.path)).equals(bytes)); assert.equal((await stat(f.path)).mtimeMs, mtime);
    } finally { release(); await run.dispose(); await immediate(); }
  }
});
