import assert from 'node:assert/strict';
import test from 'node:test';
import { WorkflowRun } from '../../src/workflow/runtime/WorkflowRun.js';
import type { WorkflowRunHandle } from '../../src/workflow/protocol/types.js';
import { InMemoryWorkflowEventStore } from '../../src/workflow/storage/InMemoryWorkflowEventStore.js';

test('W5 3810 workflow structural declaration includes every public handle method and retains original dependencies', async () => {
  const store = new InMemoryWorkflowEventStore();
  let executions = 0;
  const run = await WorkflowRun.create({
    runId: 'surface-run', ownerId: 'surface-owner',
    definition: { id: 'surface-definition', version: '1', steps: [{ id: 'step' }] },
    input: null, eventStore: store,
    adapter: { async execute() { executions++; return { outcome: 'completed' }; } },
  });
  try {
    const owner = run.moduleAssembly.find(record => record.moduleId === 'WorkflowRunHandle');
    assert.ok(owner);
    const methods = ['start', 'getSnapshot', 'cancel', 'dispose', 'pause', 'resume'] as const satisfies readonly (keyof WorkflowRunHandle)[];
    assert.deepEqual(owner.provides[0]?.methods, methods);
    for (const method of methods) assert.equal(typeof run[method], 'function');
    assert.equal(owner.contractVersion, 'host-structural-1');
    assert.deepEqual(owner.requires.map(record => [record.port, record.methods]), [
      ['WorkflowEventStore', ['create', 'append', 'read']], ['WorkflowExecutionAdapter', ['execute']],
    ]);
    assert.ok(Object.isFrozen(owner.provides[0]?.methods));
    assert.deepEqual((await store.read('surface-run')).map(event => event.type), ['run_created']);
    assert.equal(executions, 0);
  } finally {
    await run.dispose();
  }
});
