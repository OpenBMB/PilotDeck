import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';

const out = process.env.W5_ARTIFACT_ROOT!;
assert.ok(out);
async function snapshot(root: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (const entry of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(root, entry.name), info = await stat(path, { bigint: true });
    rows.push({ path, mtime: String(info.mtimeNs), bytes: entry.isFile() ? (await readFile(path)).toString('base64') : null });
    if (entry.isDirectory()) rows.push(...await snapshot(path));
  }
  return rows;
}

test('W5 actual AO phase session cold query must return durable facts or explicit missing-mapping incompleteness', { timeout: 30000 }, async () => {
  const home = await mkdtemp(join(out, 'ao-phase-cold-')), projectRoot = join(home, 'project');
  await mkdir(projectRoot); await mkdir(join(home, 'projects', 'original'), { recursive: true });
  await writeFile(join(home, 'projects', 'original', '.cwd'), projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey: projectRoot });
  const now = new Date(), workspace = join(storage.paths.snapshotsDir, 'original');
  await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey: projectRoot, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original AO plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local',
    rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron: { ...defaultCronConfig(), enabled: false },
    alwaysOn: { ...defaultAlwaysOnConfig(), projects: { [projectRoot]: { enabled: true } } } },
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
  const options = { projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) };
  const local = createLocalGateway({ ...options, ...bundle.getInitialGatewayOptions() });
  const submits: { runId?: string; sessionKey: string }[] = [], closes: string[] = [];
  bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn(input) { submits.push({ runId: input.runId, sessionKey: input.sessionKey });
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() { assert.fail('No abort expected'); }, async closeSession(input) { closes.push(input.sessionKey); },
  } });
  let parent = '';
  try {
    await local.ready; await bundle.start();
    const result = await local.gateway.alwaysOnRerunPlan!({ projectKey: projectRoot, planId: 'plan' });
    assert.equal(result.error, undefined); parent = result.runId;
  } finally { await bundle.stop(); await local.dispose(); }
  assert.deepEqual(submits, [
    { runId: parent + '.execute', sessionKey: DiscoveryFire.deriveExecutionSessionKey(projectRoot, parent) },
    { runId: parent + '.report', sessionKey: DiscoveryFire.deriveReportSessionKey(projectRoot, parent) },
  ]);
  assert.deepEqual(closes.sort(), submits.map(input => input.sessionKey).sort());
  const native = (await readFile(storage.paths.eventsFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.ok(native.some(event => event.phase === 'execution_completed' && event.runId === parent));
  assert.ok(native.some(event => event.phase === 'report_started' && event.runId === parent));
  const before = await snapshot(storage.paths.projectDir), pages = [];
  const cold = createLocalGateway(options);
  try {
    await cold.ready;
    for (const input of submits) pages.push({ input, page: await cold.gateway.entitiesQueryV2!({
      projectId: projectRoot, sessionId: input.sessionKey, sourceId: 'always-on.store', entityType: 'always-on.phase', limit: 100 }) });
    assert.deepEqual(await snapshot(storage.paths.projectDir), before);
    assert.equal(submits.length, 2);
    await writeFile(join(home, 'identity-observations.json'), JSON.stringify({ parent, submits, closes, native, pages,
      storeReadOnly: true, dispatches: submits.length }, null, 2));
    for (const { page } of pages) assert.ok(page.records.length > 0 || page.completeness !== 'complete',
      'Actual AO phase session has durable parent events but received a complete empty page');
  } finally { await cold.dispose(); }
});
