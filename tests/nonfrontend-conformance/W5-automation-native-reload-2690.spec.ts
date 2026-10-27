import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import type { SubsystemUpdate } from '../../src/cli/createLocalGateway.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 2690 native automation reload replaces selected Cron owner and disables Always-On without losing original task or plan', async () => {
  const home = await mkdtemp(join(root!, 'automation-native-reload-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const now = new Date();
  const planFilePath = await storage.planStore.writePlanMarkdown('original-plan', '# Original plan');
  await storage.planStore.upsert({ id: 'original-plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local',
    rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const planBefore = await readFile(storage.paths.planIndexFile);
  const alwaysOn = { ...defaultAlwaysOnConfig(), projects: { [projectKey]: { enabled: true } } };
  const cron = defaultCronConfig(), updates: SubsystemUpdate[] = [];
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron, alwaysOn } });
  const gateway = { async *submitTurn() { assert.fail('Future tasks and untriggered discovery must not dispatch'); },
    async abortTurn() { assert.fail('No active turn to abort'); }, async closeSession() {} };
  bundle.attach({ agentGateway: gateway, updateSubsystems: update => { updates.push(update); } });
  try {
    assert.deepEqual(await bundle.start(), { cron: true, alwaysOn: true });
    const first = updates.at(-1)!; assert.ok(first.cron); assert.ok(first.alwaysOnControl);
    const created = await first.cron.createTask({ projectKey, sessionKey: 'original-session', channelKey: 'local', message: 'Original future task',
      schedule: { type: 'once', runAt: new Date(Date.now() + 86400000).toISOString() } });
    const taskId = created.task.taskId;
    const beforeReload = updates.length;
    const nextCron = { ...cron, maxConcurrentRuns: cron.maxConcurrentRuns + 1 };
    assert.deepEqual(await bundle.reload({ config: { cron: nextCron, alwaysOn }, cronChanged: true, alwaysOnChanged: false }), { cron: true, alwaysOn: true });
    const during = updates[beforeReload], next = updates.at(-1)!;
    assert.equal(during.cron, undefined); assert.equal(during.alwaysOnControl, first.alwaysOnControl);
    assert.ok(next.cron); assert.notEqual(next.cron, first.cron); assert.equal(next.alwaysOnControl, first.alwaysOnControl);
    await assert.rejects(first.cron.listTasks({ projectKey }), /draining/);
    const restored = (await next.cron.listTasks({ projectKey })).tasks.find(task => task.taskId === taskId);
    assert.ok(restored); assert.equal(restored.message, 'Original future task'); assert.equal(restored.status, 'scheduled');
    const disabled = { ...alwaysOn, projects: { [projectKey]: { enabled: false } } };
    assert.deepEqual(await bundle.reload({ config: { cron: nextCron, alwaysOn: disabled }, cronChanged: false, alwaysOnChanged: true }), { cron: true, alwaysOn: false });
    const final = updates.at(-1)!;
    assert.equal(final.cron, next.cron); assert.notEqual(final.alwaysOnControl, first.alwaysOnControl);
    const refused = await first.alwaysOnControl.rerunPlan({ projectKey, planId: 'original-plan' });
    assert.equal(refused.error?.code, 'not_ready'); assert.ok(final.alwaysOnControl);
    assert.equal((await final.cron!.listTasks({ projectKey })).tasks.filter(task => task.taskId === taskId).length, 1);
    assert.ok((await readFile(storage.paths.planIndexFile)).equals(planBefore));
    const stopping = bundle.stop(); assert.equal(bundle.stop(), stopping); await stopping;
    assert.equal(updates.at(-1)?.cron, undefined); assert.equal(updates.at(-1)?.alwaysOnControl, undefined);
    assert.deepEqual(updates.at(-1)?.extraTools, []);
    assert.ok((await readFile(storage.paths.planIndexFile)).equals(planBefore));
  } finally { await bundle.stop(); }
});
