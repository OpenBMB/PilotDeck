import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { WorkflowRun } from '../../src/workflow/runtime/WorkflowRun.js';
import { InMemoryWorkflowEventStore } from '../../src/workflow/storage/InMemoryWorkflowEventStore.js';
import { SkillManager } from '../../src/extension/skills/SkillManager.js';
import { PluginRegistry } from '../../src/extension/plugins/runtime/PluginRegistry.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

test('W5-WF-01: caller mutation after create cannot change the durably bound workflow input', async () => {
  const input = { value: 'committed' };
  const store = new InMemoryWorkflowEventStore();
  let received: unknown;
  const run = await WorkflowRun.create({ runId: 'w5-input', ownerId: 'w5',
    definition: { id: 'flow', version: '1', steps: [{ id: 'one' }] }, input, eventStore: store,
    adapter: { async execute(_step, context) { received = context.input; return { outcome: 'completed' }; } },
  });
  try {
    input.value = 'changed-after-create';
    await run.start();
    assert.deepEqual((await store.read('w5-input'))[0]?.input, { value: 'committed' });
    assert.deepEqual(received, { value: 'committed' });
    assert.deepEqual(run.getSnapshot().input, { value: 'committed' });
  } finally { await run.dispose(); }
});

test('W5-SK-01: concurrent create for one skill has exactly one winner and one conflict', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-skill-create-'));
  try {
    const manager = new SkillManager({ pilotHome: root });
    const outcomes = await Promise.allSettled([
      manager.create({ scope: 'user', slug: 'same', content: 'first' }),
      manager.create({ scope: 'user', slug: 'same', content: 'second' }),
    ]);
    assert.equal(outcomes.filter(result => result.status === 'fulfilled').length, 1);
    const rejected = outcomes.find(result => result.status === 'rejected');
    assert.equal(rejected?.status === 'rejected' ? rejected.reason.code : undefined, 'conflict');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('W5-PL-01: a failed plugin disposer cannot report registry disposed', async () => {
  const registry = new PluginRegistry();
  let calls = 0;
  registry.replaceAll([{ name: 'w5', source: 'builtin', path: '/w5', manifest: { name: 'w5' },
    async dispose() { calls++; throw new Error('unreleased-resource'); },
  }]);
  await assert.rejects(registry.dispose(), error => {
    const messages = (value: unknown): string[] => value instanceof AggregateError
      ? value.errors.flatMap(messages) : [String(value)];
    return messages(error).some(message => message.includes('unreleased-resource'));
  });
  assert.equal(calls, 1);
  assert.notEqual(registry.state, 'disposed');
});

test('W5-AO-01: concurrent plan upserts preserve both confirmed records', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-plan-upsert-'));
  const paths = resolveAlwaysOnPaths({ pilotHome: root, projectKey: join(root, 'project') });
  try {
    const store = new DiscoveryPlanStore(paths);
    const record = (id: string) => ({ id, title: id, createdAt: new Date(0).toISOString(), status: 'ready' as const,
      summary: '', rationale: '', dedupeKey: id, sourceRunId: id, planFilePath: join(paths.plansDir, `${id}.md`) });
    const confirmed = await Promise.all([store.upsert(record('one')), store.upsert(record('two'))]);
    assert.deepEqual(confirmed.map(item => item.id).sort(), ['one', 'two']);
    assert.deepEqual((await store.readIndex()).plans.map(item => item.id).sort(), ['one', 'two']);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('W5-AO-01: web archive and runtime upsert share the plan-store mutation owner', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-plan-web-writer-'));
  const projectRoot = join(root, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: root, projectKey: projectRoot });
  const record = (id: string, status: 'ready' | 'archived' = 'ready') => ({ id, title: id,
    createdAt: new Date(0).toISOString(), status, summary: '', rationale: '', dedupeKey: id,
    sourceRunId: id, planFilePath: join(paths.plansDir, `${id}.md`) });
  try {
    await mkdir(paths.plansDir, { recursive: true });
    await writeFile(paths.planIndexFile, JSON.stringify({ schemaVersion: 1, plans: [record('one')] }));
    await mkdir(join(paths.projectDir, 'cycles'), { recursive: true });
    await writeFile(paths.cycleIndexFile, JSON.stringify({ schemaVersion: 1, cycles: [{
      id: 'cycle-1', projectKey: projectRoot, status: 'active', workspace: { strategy: 'snapshot-copy', cwd: join(root, 'workspace') },
      planIds: ['one'], createdAt: new Date(0).toISOString(), createdByRunId: 'run-1',
    }] }));
    const store = new DiscoveryPlanStore(paths);
    const service = new DiscoveryPlanService({
      pilotHome: root,
      resolveProjectId: () => paths.projectId,
      paths: { extractProjectDirectory: async () => projectRoot },
      sessions: { getSessions: async () => ({ sessions: [] }) },
      activity: { isSessionActive: () => false },
      events: { appendRunEvent: async () => undefined, appendRunLog: async () => undefined,
        appendRunLogEvent: async () => undefined, formatLogLine: () => '' },
    });
    await Promise.all([
      service.archiveCycle('project', 'cycle-1'),
      store.upsert(record('two')),
    ]);
    const ids = (await store.readIndex()).plans.map(item => item.id).sort();
    assert.deepEqual(ids, ['one', 'two']);
    assert.equal((await store.getRecord('one'))?.status, 'archived');
  } finally { await rm(root, { recursive: true, force: true }); }
});
