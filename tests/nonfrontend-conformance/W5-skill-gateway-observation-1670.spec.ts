import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1670 actual Gateway skill mutation observes original native settlement and cold read never replays live history', async () => {
  const home = await mkdtemp(join(root!, 'skill-gateway-')), projectRoot = join(home, 'project');
  const pilotHome = join(home, 'pilot'), configPath = join(home, 'config.json'); await mkdir(projectRoot);
  await mkdir(join(pilotHome, 'projects', 'original'), { recursive: true });
  await writeFile(join(pilotHome, 'projects', 'original', '.cwd'), projectRoot);
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture',
      models: { test: { capabilities: { supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 } } } } } } }));
  const options = { projectRoot, pilotHome, fallbackProjectRoot: projectRoot,
    env: { ...process.env, PILOT_HOME: pilotHome, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'fixture', async generate() { assert.fail('No session title call'); } }) };
  const sink = new RuntimeEntityStore(), local = createLocalGateway({ ...options, entityStore: sink });
  const path = join(projectRoot, '.pilotdeck', 'skills', 'original', 'SKILL.md');
  const first = '---\nname: Original\ndescription: Native evidence\n---\nOriginal body';
  const query = () => sink.query({ projectId: projectRoot, sessionId: '$project', entityType: 'skill' }).records;
  const changes = () => query().map(record => ({ operation: record.correlation.operationId,
    ...(record.data.entityChange as { action: string; phase: string; entity: { id: string } }) }));
  const nativeWrite = fs.promises.writeFile;
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
  let operation: Promise<unknown> | undefined;
  try {
    await local.ready;
    assert.ok(local.gateway.skillCreate); assert.ok(local.gateway.skillWrite);
    assert.ok(local.gateway.skillRead); assert.ok(local.gateway.skillsList); assert.ok(local.gateway.entitiesQueryV2);
    fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
      if (String(args[0]) === path) { enter(); await held; }
      return nativeWrite(...args);
    }) as typeof fs.promises.writeFile; syncBuiltinESMExports();
    operation = local.gateway.skillCreate({ scope: 'project', projectKey: projectRoot, slug: 'original', content: first });
    await entered;
    const pending = changes(); assert.equal(pending.length, 1); assert.equal(pending[0].phase, 'started');
    assert.equal(pending[0].action, 'create'); assert.equal(pending[0].entity.id, 'project:original');
    await assert.rejects(readFile(path, 'utf8'), { code: 'ENOENT' });
    release(); await operation;
    assert.equal(await readFile(path, 'utf8'), first);
    const completed = changes(); assert.deepEqual(completed.map(row => row.phase), ['started', 'confirmed']);
    assert.equal(completed[0].operation, completed[1].operation); assert.ok(completed[0].operation);
    fs.promises.writeFile = nativeWrite; syncBuiltinESMExports();
    const failure = new Error('Original native skill write refused');
    fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
      if (String(args[0]) === path) throw failure;
      return nativeWrite(...args);
    }) as typeof fs.promises.writeFile; syncBuiltinESMExports();
    await assert.rejects(local.gateway.skillWrite({ scope: 'project', projectKey: projectRoot, slug: 'original', content: 'not committed' }), error => error === failure);
    assert.equal(await readFile(path, 'utf8'), first);
    const refused = changes(); assert.deepEqual(refused.map(row => row.phase), ['started', 'confirmed', 'started', 'result_unknown']);
    assert.equal(refused[2].operation, refused[3].operation); assert.notEqual(refused[0].operation, refused[2].operation);
    assert.deepEqual(refused.map(row => row.action), ['create', 'create', 'write', 'write']);
    fs.promises.writeFile = nativeWrite; syncBuiltinESMExports();
    const before = query(), mtime = (await stat(path)).mtimeMs;
    assert.equal((await local.gateway.skillRead({ scope: 'project', projectKey: projectRoot, slug: 'original' })).content, first);
    assert.deepEqual((await local.gateway.skillsList({ projectKey: projectRoot })).project.map(row => row.slug), ['original']);
    const page = await local.gateway.entitiesQueryV2({ projectId: projectRoot, sessionId: '$project', entityType: 'skill', sourceId: 'runtime-live', limit: 100 });
    assert.deepEqual(page.records.map(row => row.eventId), before.map(row => row.eventId));
    assert.deepEqual(page.records.map(row => row.correlation.operationId), before.map(row => row.correlation.operationId));
    assert.deepEqual(page.records.map(row => (row.data.entityChange as { phase: string }).phase), ['started', 'confirmed', 'started', 'result_unknown']);
    assert.ok(page.records.every(row => (row.data.entityChange as { entity: { scope: string } }).entity.scope === 'authorized-session'));
    assert.equal(page.durability, 'memory'); assert.notEqual(page.completeness, 'complete');
    assert.deepEqual(query(), before); assert.equal((await stat(path)).mtimeMs, mtime);
  } finally {
    release(); await Promise.allSettled(operation ? [operation] : []);
    fs.promises.writeFile = nativeWrite; syncBuiltinESMExports(); await local.dispose();
  }
  const mtime = (await stat(path)).mtimeMs, coldSink = new RuntimeEntityStore();
  const cold = createLocalGateway({ ...options, entityStore: coldSink });
  try {
    await cold.ready;
    assert.ok(cold.gateway.skillRead); assert.ok(cold.gateway.entitiesQueryV2);
    assert.equal((await cold.gateway.skillRead({ scope: 'project', projectKey: projectRoot, slug: 'original' })).content, first);
    const page = await cold.gateway.entitiesQueryV2({ projectId: projectRoot, sessionId: '$project', entityType: 'skill', sourceId: 'runtime-live' });
    assert.equal(page.records.length, 0); assert.equal(page.completeness, 'unavailable');
    assert.ok(page.reasons.includes('entity_history_unavailable'));
    assert.equal(coldSink.query({ projectId: projectRoot, sessionId: '$project', entityType: 'skill' }).records.length, 0);
    assert.equal(await readFile(path, 'utf8'), first); assert.equal((await stat(path)).mtimeMs, mtime);
  } finally { await cold.dispose(); }
});
