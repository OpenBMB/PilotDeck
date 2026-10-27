import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { WorkflowRun } from '../../src/workflow/runtime/WorkflowRun.js';
import { JsonlWorkflowEventStore } from '../../src/workflow/storage/JsonlWorkflowEventStore.js';

test('W5 3880 adapter retained output cannot rewrite completed live state away from original durable result', async () => {
  const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
  const directory = await mkdtemp(join(root, 'workflow-output-'));
  const output = { nested: { value: 'original-output' } };
  let effects = 0;
  const adapter = { async execute() { effects++; return { outcome: 'completed' as const, output }; } };
  const run = await WorkflowRun.create({ runId: 'output-run', ownerId: 'output-owner',
    definition: { id: 'output-definition', version: '1', steps: [{ id: 'step' }] }, input: null,
    eventStore: new JsonlWorkflowEventStore({ directory }), adapter });
  try {
    await run.start(); await run.dispose();
    const original = run.getSnapshot();
    assert.equal(original.status, 'completed');
    assert.deepEqual(original.steps[0]?.output, { nested: { value: 'original-output' } });
    const path = join(directory, Buffer.from('output-run').toString('base64url') + '.jsonl');
    const bytes = await readFile(path), mtime = (await stat(path)).mtimeMs;
    output.nested.value = 'adapter-late-mutation';
    const restored = await WorkflowRun.restore({ runId: 'output-run', ownerId: 'output-owner',
      eventStore: new JsonlWorkflowEventStore({ directory }), adapter });
    try {
      await restored.start(); await restored.dispose();
      assert.equal(effects, 1);
      assert.ok((await readFile(path)).equals(bytes));
      assert.equal((await stat(path)).mtimeMs, mtime);
      assert.deepEqual(restored.getSnapshot(), original);
      assert.deepEqual(run.getSnapshot(), restored.getSnapshot(), 'Completed live state must retain the originally committed output');
    } finally { await restored.dispose(); }
  } finally { await run.dispose(); }
});
