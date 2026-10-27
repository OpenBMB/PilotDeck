import assert from 'node:assert/strict';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { experimentalEntities } from '../../packages/sdk/src/entities.js';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

test('W5 committed native PlanTodo facts remain durable entity facts after Gateway drain and cold SDK query', { timeout: 30000 }, async () => {
  const root = process.env.W5_ARTIFACT_ROOT!;
  assert.ok(root);
  const home = join(root, 'native-home'), project = join(root, 'project'), config = join(home, 'pilotdeck.yaml');
  await mkdir(project, { recursive: true });
  await mkdir(join(home, 'projects', 'original'), { recursive: true });
  await writeFile(join(home, 'projects', 'original', '.cwd'), project);
  await writeFile(config, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const sessionId = 'original-plan-todo-session', turnId = 'original-plan-todo-turn';
  const model = new ChainModel(async function* () { assert.fail('No model replay allowed'); });
  const options = { projectRoot: project, fallbackProjectRoot: project, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: config, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => model,
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title generation allowed'); } }) };
  const producer = createLocalGateway(options);
  let transcriptPath = '', original: Awaited<ReturnType<typeof producer.registry.createPersistentSessionStorageAsync>> | undefined;
  let committed: Awaited<ReturnType<NonNullable<typeof original>['persistence']['load']>>['entries'] = [];
  try {
    await producer.ready;
    original = await producer.registry.createPersistentSessionStorageAsync(project, sessionId);
    await original.restore();
    const handle = createNativePlanTodoRuntime({ sessionId, transcript: original.transcript, projections: original.projections }).forSession(sessionId);
    await original.transcript.recordSessionEvent(sessionId, turnId, { type: 'turn_started' });
    await handle.markPlanApproved('# Original committed plan', { turnId });
    await handle.writeTodos([{ id: 'original-todo', content: 'Original committed task', status: 'in_progress' }], { turnId });
    await handle.markToolProgressChanged('write_file', { turnId });
    assert.equal(handle.getSnapshot().toolCallsSinceLastTodoWrite, 1);
    committed = (await original.persistence.load()).entries;
    assert.deepEqual(committed.map(entry => entry.type), ['turn_started', 'plan_todo_plan_changed', 'plan_todo_written', 'plan_todo_progressed']);
    assert.ok(committed.every(entry => entry.entryId && entry.sessionId === sessionId && entry.turnId === turnId));
    transcriptPath = original.transcriptPath;
  } finally {
    try { await original?.dispose(); } finally { await producer.dispose(); }
  }
  const bytes = await readFile(transcriptPath), mtime = (await stat(transcriptPath, { bigint: true })).mtimeNs;
  const cold = createLocalGateway(options);
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, transport: GatewayTransport | undefined;
  try {
    await cold.ready;
    server = await startGatewayServer({ gateway: cold.gateway, port: 0, token: 'w5-plan-todo-cold' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' });
    await transport.connect();
    const entities = experimentalEntities(transport), scope = { projectId: project, sessionId };
    const raw = await entities.query({ ...scope, sourceId: 'session.entry+session.turn', entityType: 'session.entry' });
    assert.equal(raw.durability, 'durable'); assert.equal(raw.completeness, 'complete');
    assert.deepEqual(raw.records.map(record => record.data.entityChange.action), committed.slice(1).map(entry => entry.type));
    assert.deepEqual(raw.records.map(record => record.producerSequence), committed.slice(1).map(entry => entry.sequence));
    for (let index = 0; index < raw.records.length; index++) {
      const record = raw.records[index], entry = committed[index + 1];
      assert.ok(record.eventId.endsWith(`:entry:${entry.entryId}`));
      assert.equal(record.timestamp, entry.createdAt); assert.equal(record.correlation.turnId, turnId);
    }
    const page = await entities.query({ ...scope, entityType: 'plan-todo' });
    const repeat = await entities.query({ ...scope, entityType: 'plan-todo' });
    const explicit = await entities.query({ ...scope, sourceId: 'session.entry+session.turn', entityType: 'plan-todo' });
    assert.deepEqual(repeat, page);
    await assert.rejects(entities.query({ ...scope, entityType: 'plan-todo', projectId: join(root, 'foreign') }), { code: 'entity_scope_denied' });
    assert.deepEqual(await readFile(transcriptPath), bytes);
    assert.equal((await stat(transcriptPath, { bigint: true })).mtimeNs, mtime);
    assert.equal(model.requests.length, 0);
    await writeFile(join(root, 'observations.json'), JSON.stringify({ transcriptPath, committed, raw, page, explicit,
      modelRequests: model.requests.length, originalProducerDisposed: true, transcriptUnchanged: true,
      boundary: 'Native domain writer on original Gateway-resolved storage;fresh same-process Gateway/auth SDK;no actual model/tool or process restart' }, null, 2));
    assert.equal(page.durability, 'durable', 'Committed PlanTodo facts must resolve a durable source after original Gateway drain');
    assert.equal(page.completeness, 'complete');
    assert.equal(page.records.length, 3);
    assert.deepEqual(page.records.map(record => record.producerSequence), committed.slice(1).map(entry => entry.sequence));
  } finally {
    transport?.close();
    try { await server?.close(); } finally { await cold.dispose(); }
  }
});
