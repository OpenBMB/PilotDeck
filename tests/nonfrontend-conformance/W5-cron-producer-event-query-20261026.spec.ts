import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronFire, type CronActiveRun } from '../../src/cron/runtime/CronFire.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { cronRunEventsPath, resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import type { CronTask } from '../../src/cron/protocol/types.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

async function snapshot(root: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (const entry of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(root, entry.name), info = await stat(path, { bigint: true });
    rows.push({ path, mtime: String(info.mtimeNs), bytes: entry.isFile() ? (await readFile(path)).toString('base64') : null });
    if (entry.isDirectory()) rows.push(...await snapshot(path));
  }
  return rows;
}

test('W5 actual CronFire persisted original events remain queryable through cold durable source', { timeout: 30000 }, async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'cron-event-producer-'));
  const project = join(home, 'project'), configPath = join(home, 'pilotdeck.yaml');
  await mkdir(project); await mkdir(join(home, 'projects', 'original'), { recursive: true });
  await writeFile(join(home, 'projects', 'original', '.cwd'), project);
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const timestamp = '2026-10-20T00:00:00.000Z', runId = 'original-cron-event-run';
  const paths = resolveCronPaths({ pilotHome: home, projectKey: project }), store = new CronTaskStore(paths);
  const task: CronTask = { schemaVersion: 1, taskId: 'original-cron-event-task', message: 'Original',
    schedule: { type: 'once', runAt: timestamp }, status: 'scheduled', sessionKey: 'cron:original-event-task',
    channelKey: 'cron', projectKey: project, timezone: 'UTC', revision: 0, createdAt: timestamp, updatedAt: timestamp, nextRunAt: timestamp };
  await store.putTask(task);
  const active = new Map<string, CronActiveRun>(), releases: string[] = [];
  let dispatches = 0;
  const fire = new CronFire({ store, now: () => new Date(timestamp), defaultTimezone: 'UTC', runTimeoutMs: 30000,
    registerActiveRun: run => active.set(run.runId, run), getActiveRun: id => active.get(id),
    unregisterActiveRun: id => { const run = active.get(id); active.delete(id); return run; },
    releaseTaskSession: async current => { releases.push(current.sessionKey); },
    gateway: { async *submitTurn(input) {
      dispatches++; assert.equal(input.runId, runId); assert.equal(input.sessionKey, task.sessionKey);
      yield { type: 'turn_started', runId };
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No abort'); }, async closeSession() {} } });
  await fire.runTask(task, runId); fire.stopAccepting(); await fire.drain();
  assert.equal(active.size, 0); assert.deepEqual(releases, [task.sessionKey]);
  assert.equal(await store.getTask(task.taskId), undefined);
  const runs = await new CronTaskStore(paths).listRuns();
  assert.equal(runs.length, 1); assert.equal(runs[0].runId, runId); assert.equal(runs[0].sessionKey, task.sessionKey);
  const native = (await readFile(cronRunEventsPath(paths, runId), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(native.map(row => [row.schemaVersion, row.runId, row.event.type]),
    [[1, runId, 'turn_started'], [1, runId, 'turn_completed']]);
  const before = await snapshot(paths.projectDir);
  const model = new ChainModel(async function* () { assert.fail('Cold query invoked model'); });
  const cold = createLocalGateway({ projectRoot: project, fallbackProjectRoot: project, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => model,
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) });
  try {
    await cold.ready;
    const scope = { projectId: project, sessionId: task.sessionKey, sourceId: 'cron.store', operationId: runId };
    const runPage = await cold.gateway.entitiesQueryV2!({ ...scope, entityType: 'cron.run' });
    assert.equal(runPage.records.length, 1);
    const page = await cold.gateway.entitiesQueryV2!({ ...scope, entityType: 'cron.run.event' });
    assert.deepEqual(await snapshot(paths.projectDir), before);
    assert.equal(dispatches, 1); assert.equal(model.requests.length, 0);
    await writeFile(join(home, 'event-query-observations.json'), JSON.stringify({ runId, sessionId: task.sessionKey,
      native, runs, runPage, page, dispatches, releases, modelRequests: model.requests.length, storeReadOnly: true }, null, 2));
    assert.ok(page.records.length > 0,
      'Actual CronFire durably appended original run events but public durable source has no event coverage');
  } finally { await cold.dispose(); }
});
