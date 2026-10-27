import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import type { DetachedShellPort } from '../../src/tool/execution-world/DetachedShellPort.js';
import { validateModuleAssembly } from '../../src/composition/moduleAssembly.js';

test('W5 task/MAN: execution-world manifest binds BackgroundTaskPort with explicit owner and lifecycle contract', async () => {
  const [world, runtime] = await Promise.all([
    readFile(new URL('../../src/tool/execution-world/ExecutionWorldBundle.ts', import.meta.url), 'utf8'),
    readFile(new URL('../../src/task/runtime/BackgroundTaskRuntime.ts', import.meta.url), 'utf8'),
  ]);
  assert.match(world, /backgroundTasks:\s*new BackgroundTaskRuntime\(/);
  assert.match(runtime, /moduleId:\s*["']BackgroundTaskPort["']/);
  assert.match(runtime, /methods:\s*\[[^\]]*"start"[^\]]*"stop"/s);
  assert.match(runtime, /dispose:\s*["']killAll and flush snapshot store["']/);
  assert.match(runtime, /rollback:\s*["']start failure settles original entry["']/);
  assert.match(runtime, /BackgroundTaskSnapshotStore/);
});

test('W5 task/MAN: injected detached-shell failure settles the admitted task and rolls back active work', async () => {
  let starts = 0;
  const shell: DetachedShellPort = {
    async start() {
      starts += 1;
      throw new Error('injected detached-shell failure');
    },
  };
  const runtime = new BackgroundTaskRuntime({ shell });
  try {
    const task = await runtime.start({ command: 'echo never-started', cwd: '/tmp' });
    assert.equal(starts, 1);
    assert.equal(task.status, 'failed');
    assert.equal(runtime.list({ status: 'pending' }).length, 0);
    assert.equal(runtime.list({ status: 'running' }).length, 0);
    assert.match(runtime.getOutput(task.taskId, 0).content, /spawn error: injected detached-shell failure/);
    assert.equal((await runtime.wait(task.taskId))?.outcome, 'completed');
  } finally {
    await runtime.dispose();
  }
});

test('W5 task/MAN: dispose waits for a pending detached-shell start and drains the admitted child', async () => {
  let releaseStart!: () => void;
  const startGate = new Promise<void>(resolve => { releaseStart = resolve; });
  let releaseExit!: (value: { exitCode: number | null; exitSignal: NodeJS.Signals | null }) => void;
  const exit = new Promise<{ exitCode: number | null; exitSignal: NodeJS.Signals | null }>(resolve => { releaseExit = resolve; });
  let terminated = 0;
  const shell: DetachedShellPort = {
    async start() {
      await startGate;
      return {
        exit,
        terminate() {
          terminated += 1;
          releaseExit({ exitCode: null, exitSignal: 'SIGTERM' });
        },
      };
    },
  };
  const runtime = new BackgroundTaskRuntime({ shell });
  const start = runtime.start({ command: 'controlled', cwd: '/tmp' });
  const disposal = runtime.dispose();
  const early = await Promise.race([
    disposal.then(() => 'disposed'),
    new Promise(resolve => setTimeout(() => resolve('pending'), 20)),
  ]);
  assert.equal(early, 'pending', 'dispose remains gated by the active shell start');
  releaseStart();
  const task = await start;
  assert.equal(task.status, 'running');
  await disposal;
  assert.equal(terminated, 1);
  assert.equal(runtime.list({ status: ['pending', 'running'] }).length, 0);
  await assert.rejects(runtime.start({ command: 'after-dispose', cwd: '/tmp' }), /runtime is disposed/);
});

test('W5 task/MAN: selected assembly fields validate and malformed dependency graphs reject independently', async () => {
  const runtime = new BackgroundTaskRuntime({ shell: { async start() { throw new Error('unused'); } } });
  try {
    const records = runtime.moduleAssembly;
    const owner = records.find(record => record.moduleId === 'BackgroundTaskPort');
    assert.ok(owner);
    assert.equal(owner.implementationId, 'BackgroundTaskRuntime');
    assert.equal(owner.scope.kind, 'operation');
    assert.ok(owner.provides.some(port => port.port === 'BackgroundTaskPort' && port.version === 'host-structural-1'));
    assert.ok(owner.requires.some(dependency => dependency.port === 'DetachedShellPort' && dependency.methods.includes('start')));
    assert.equal(owner.lifecycle.rollback, 'start failure settles original entry');
    const malformed = records.map(record => structuredClone(record)) as Array<any>;
    const malformedOwner = malformed.find(record => record.moduleId === 'BackgroundTaskPort')!;
    malformedOwner.requires[0]!.providerId = 'missing-provider';
    assert.throws(() => validateModuleAssembly(malformed), /Unsatisfied module dependency/);
  } finally {
    await runtime.dispose();
  }
});

test('W5 support-product/CODE: coverage and executable review inventory are present for the assigned product set', async () => {
  const coverage = (await readFile(new URL('../../docs/plan/nonfrontend-conformance/W5/coverage.jsonl', import.meta.url), 'utf8'))
    .trim().split('\n').map(line => JSON.parse(line));
  const product = coverage.filter((row: { primary_owner?: string }) => row.primary_owner === 'support-product');
  assert.equal(product.length, 162);
  assert.ok(product.some((row: { source_review_status?: string }) => row.source_review_status === 'R1-complete'));
  assert.ok(product.some((row: { source_review_status?: string }) => row.source_review_status === 'support-data-triage'));
});
