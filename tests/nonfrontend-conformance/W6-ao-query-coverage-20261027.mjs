import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const candidate = process.env.W6_CANDIDATE_ROOT;
const root = process.env.W6_ARTIFACT_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, 'dist/src', file)));
const { createLocalGateway } = await load('cli/createLocalGateway.js');
const { createProjectId } = await load('pilot/index.js');
const { DEFAULT_MODEL_CAPABILITIES } = await load('model/protocol/capabilities.js');
const { createNativeAlwaysOnProjectStorageProvider } = await load('always-on/runtime/AlwaysOnProjectStorageProvider.js');
const { createAlwaysOnEntitySource } = await load('always-on/storage/AlwaysOnEntitySource.js');

test('public AO coverage bounds phase and mixed pages while retaining original state, scope and truncation', async () => {
  const home = path.join(root, 'coverage'), projectKey = path.join(home, 'project');
  await fs.mkdir(projectKey, { recursive: true });
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const now = new Date('2026-10-27T00:00:00Z');
  for (let i = 0; i < 2; i++) await storage.eventStore.appendEvent({ schemaVersion: 1, eventId: `event-${i}`,
    runId: 'run', projectKey, phase: i ? 'run_completed' : 'execution_started', timestamp: now.toISOString(),
    ...(i ? { outcome: 'executed' } : {}) });
  await storage.eventStore.appendEvent({ schemaVersion: 1, eventId: 'foreign', runId: 'foreign', projectKey,
    phase: 'run_completed', timestamp: now.toISOString(), outcome: 'executed' });
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', status: 'ready', createdAt: now.toISOString(),
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'run', planFilePath });
  const workspace = path.join(storage.paths.snapshotsDir, 'workspace');
  await fs.mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'run', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'run', 'cycle', now);
  const registration = path.join(home, 'projects', createProjectId(projectKey));
  await fs.mkdir(registration, { recursive: true });
  await fs.writeFile(path.join(registration, '.cwd'), projectKey);
  const config = path.join(projectKey, 'pilotdeck.yaml');
  await fs.writeFile(config, 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
  let providerCalls = 0;
  const model = { async *stream() { providerCalls++; assert.fail('No model'); },
    async complete() { providerCalls++; assert.fail('No model'); }, getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined };
  const local = createLocalGateway({ projectRoot: projectKey, pilotHome: home, builtinPlugins: [],
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: config }, __testModelFactory: () => model });
  const reason = 'always_on_phase_observed_records_only';
  const query = extra => local.gateway.entitiesQuery({ projectId: projectKey, sessionId: 'run', sourceId: 'always-on.store', limit: 100, ...extra });
  const pages = {};
  try {
    await local.ready;
    const before = await snapshot(storage.paths.projectDir);
    const scope = { projectId: projectKey, sessionId: 'run' };
    const source = createAlwaysOnEntitySource({ paths: storage.paths, scope });
    const original = await source.read({ scope, entityType: 'always-on.phase', limit: 100 });
    assert.equal(original.completeness, 'complete');
    pages.phase = await query({ entityType: 'always-on.phase', operationId: 'run' });
    assert.equal(pages.phase.completeness, 'incomplete'); assert.deepEqual(pages.phase.reasons, [reason]);
    assert.equal(pages.phase.durability, 'durable'); assert.equal(pages.phase.sourceId, 'always-on.store');
    assert.deepEqual(pages.phase.records.map(row => [row.eventId, row.data.entityChange.action]),
      original.records.map(row => [row.eventId, row.data.entityChange.action]));
    pages.mixed = await query({});
    assert.equal(pages.mixed.completeness, 'incomplete'); assert.deepEqual(pages.mixed.reasons, [reason]);
    assert.equal(pages.mixed.records.length, 4);
    for (const type of ['plan', 'cycle']) {
      pages[type] = await query({ entityType: `always-on.${type}` });
      assert.equal(pages[type].completeness, 'complete'); assert.deepEqual(pages[type].reasons, []);
      assert.equal(pages[type].records.length, 1);
    }
    pages.limit = await query({ entityType: 'always-on.phase', limit: 1 });
    assert.equal(pages.limit.records.length, 1); assert.equal(pages.limit.completeness, 'incomplete');
    assert.deepEqual(pages.limit.reasons, ['always_on_history_limit', reason]);
    pages.empty = await query({ entityType: 'always-on.phase', operationId: 'missing' });
    assert.deepEqual(pages.empty.records, []); assert.deepEqual(pages.empty.reasons, [reason]);
    pages.unsupported = await query({ entityType: 'foreign.type' });
    assert.equal(pages.unsupported.completeness, 'unavailable');
    await assert.rejects(query({ projectId: path.join(root, 'foreign-project') }), { code: 'ENTITY_SCOPE_DENIED' });
    assert.equal(providerCalls, 0);
    assert.deepEqual(await snapshot(storage.paths.projectDir), before);
    await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify({ candidate: process.env.W6_CANDIDATE_COMMIT,
      pages, originalRecordIdentitiesRetained: true, sourceBytesAndMtimesUnchanged: true, providerCalls }, null, 2) + '\n');
  } finally { await local.dispose(); }
});

async function snapshot(directory) {
  const result = [];
  for (const entry of (await fs.readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(directory, entry.name), info = await fs.stat(file, { bigint: true });
    result.push({ file, mtimeNs: String(info.mtimeNs), bytes: entry.isFile() ? (await fs.readFile(file)).toString('base64') : null });
    if (entry.isDirectory()) result.push(...await snapshot(file));
  }
  return result;
}
