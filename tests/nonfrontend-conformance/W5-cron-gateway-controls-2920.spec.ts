import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 2920 actual Gateway Cron update delete and active stop preserve native revision and cold original ownership', async () => {
  const home: string = await mkdtemp(join(root!, 'cron-gateway-controls-')), projectRoot = join(home, 'project'); await mkdir(projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const localOptions = { projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot, permissionMode: 'bypassPermissions' as const,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) };
  const paths = resolveCronPaths({ pilotHome: home, projectKey: projectRoot }), store = new CronTaskStore(paths);
  const automation = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() }, cronLogger: { info() {}, warn() {} } });
  const local = createLocalGateway({ ...localOptions, ...automation.getInitialGatewayOptions() });
  const executeEntered = deferred(), executeRelease = deferred(), abortEntered = deferred(), abortRelease = deferred(), closed = deferred();
  const submits: { runId?: string; sessionKey: string }[] = [], aborts: unknown[] = [], closes: string[] = [];
  automation.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn(input) { submits.push(input); executeEntered.resolve(); await executeRelease.promise;
      yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' }; },
    async abortTurn(input) { aborts.push(input); abortEntered.resolve(); await abortRelease.promise; },
    async closeSession(input) { closes.push(input.sessionKey); if (submits.some(call => call.sessionKey === input.sessionKey)) closed.resolve(); },
  } });
  let stopping: ReturnType<typeof local.gateway.cronStop> | undefined;
  let finalParent: Awaited<ReturnType<typeof store.getTask>>;
  let history: Buffer | undefined;
  try {
    await local.ready; await automation.start();
    const schedule = { type: 'once' as const, runAt: new Date(Date.now() + 86400000).toISOString() };
    const { task } = await local.gateway.cronCreate({ projectKey: projectRoot, message: 'Original parent', schedule });
    const original = await store.getTask(task.taskId); assert.ok(original);
    assert.notEqual(original.revision, undefined); const revision = original.revision!;
    assert.deepEqual(await local.gateway.cronUpdate({ projectKey: projectRoot, taskId: task.taskId, expectedRevision: revision + 1,
      message: 'Must not commit', schedule }), { updated: false, reason: 'conflict' });
    assert.deepEqual(await store.getTask(task.taskId), original);
    const updated = await local.gateway.cronUpdate({ projectKey: projectRoot, taskId: task.taskId, expectedRevision: revision,
      message: 'Committed parent', schedule }); assert.equal(updated.updated, true); if (!updated.updated) assert.fail('Expected committed update');
    assert.equal(updated.task.revision, revision + 1); assert.equal(updated.task.message, 'Committed parent');
    assert.equal(updated.task.taskId, task.taskId); assert.equal(updated.task.sessionKey, task.sessionKey);
    finalParent = await store.getTask(task.taskId); assert.deepEqual(finalParent, updated.task);
    const disposable = await local.gateway.cronCreate({ projectKey: projectRoot, message: 'Delete exactly this owner', schedule });
    assert.equal((await local.gateway.cronDelete({ projectKey: projectRoot, taskId: disposable.task.taskId })).deleted, true);
    assert.equal(await store.getTask(disposable.task.taskId), undefined); assert.deepEqual(await store.getTask(task.taskId), finalParent);
    const child = await local.gateway.cronRunNow({ projectKey: projectRoot, taskId: task.taskId }); assert.equal(child.started, true); assert.ok(child.taskId);
    await executeEntered.promise; assert.equal(submits.length, 1); const call = submits[0]; assert.ok(call.runId);
    const childRecord = await store.getTask(child.taskId); assert.ok(childRecord); assert.equal(childRecord.lastRunId, call.runId);
    assert.equal(childRecord.sessionKey, call.sessionKey); assert.notEqual(childRecord.taskId, task.taskId);
    let settled = false; stopping = local.gateway.cronStop({ projectKey: projectRoot, runId: call.runId });
    void stopping.then(() => { settled = true; }); await abortEntered.promise;
    assert.deepEqual(aborts, [{ sessionKey: call.sessionKey, runId: call.runId }]);
    executeRelease.resolve(); await closed.promise; await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false, 'Public Gateway stop waits original held abort after native turn and close');
    abortRelease.resolve(); assert.deepEqual(await stopping, { stopped: true, taskId: child.taskId, runId: call.runId, deletedOneTimeTask: true });
    assert.equal(await store.getTask(child.taskId), undefined); assert.deepEqual(await store.getTask(task.taskId), finalParent);
    const rows = await store.listRuns(); assert.equal(rows.length, 1); assert.equal(rows[0].runId, call.runId); assert.equal(rows[0].taskId, child.taskId);
    assert.equal(rows[0].sessionKey, call.sessionKey); assert.equal(rows[0].outcome, 'stopped');
    assert.deepEqual(closes, [disposable.task.sessionKey, call.sessionKey]);
    history = await readFile(paths.runHistoryFile);
  } finally { executeRelease.resolve(); abortRelease.resolve(); if (stopping) await stopping; await automation.stop(); await local.dispose(); }
  const coldAutomation = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() }, cronLogger: { info() {}, warn() {} } });
  const cold = createLocalGateway({ ...localOptions, ...coldAutomation.getInitialGatewayOptions() });
  coldAutomation.attach({ updateSubsystems: cold.updateSubsystems, agentGateway: { async *submitTurn() { assert.fail('Cold query must not dispatch'); },
    async abortTurn() { assert.fail('Cold query must not abort'); }, async closeSession() {} } });
  try {
    await cold.ready; await coldAutomation.start(); const page = await cold.gateway.cronList({ projectKey: projectRoot, includeHistory: true });
    assert.deepEqual(page.tasks, [finalParent]); assert.equal(page.recentRuns?.length, 1); assert.equal(page.recentRuns?.[0].outcome, 'stopped');
    assert.deepEqual(await readFile(paths.runHistoryFile), history); assert.equal(submits.length, 1); assert.equal(aborts.length, 1);
  } finally { await coldAutomation.stop(); await cold.dispose(); }
});
