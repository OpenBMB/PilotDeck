import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { ChannelStatePersistence } from '../../src/adapters/channel/protocol/ChannelStatePersistence.ts';
import { TelemetrySender } from '../../src/telemetry/sender.ts';

test('W6 channel storage preserves version-tagged JSON without version dispatch', async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'channel-versions-'));
  const cases = [
    { name: 'unversioned', value: { sessions: { original: 'session-1' } } },
    { name: 'older-tag', value: { schemaVersion: 0, sessions: { original: 'session-1' } } },
    { name: 'unknown-tag', value: { schemaVersion: 999, sessions: { original: 'session-1' }, future: { retained: true } } },
  ];
  const persistence = new ChannelStatePersistence({ stateDir: root, debounceMs: 60000 });
  try {
    for (const { name, value } of cases) {
      await writeFile(join(root, `${name}.state.json`), JSON.stringify(value));
      const loaded = await persistence.load(name);
      assert.deepEqual(loaded, value);
      persistence.save(name, loaded);
      await persistence.flush();
      assert.deepEqual(JSON.parse(await readFile(join(root, `${name}.state.json`), 'utf8')), value);
      const restarted = new ChannelStatePersistence({ stateDir: root });
      assert.deepEqual(await restarted.load(name), value);
    }
    await writeFile(join(root, 'malformed.state.json'), '{incomplete');
    assert.equal(await persistence.load('malformed'), undefined);
    console.log('W6_STORAGE_VERSION ' + JSON.stringify({ owner: 'channel', cases: cases.map(row => row.name),
      observed: 'Generic JSON load/save retains all version tags; malformed JSON returns undefined.',
      migrationObserved: false, unsupportedVersionRefusalObserved: false,
      limit: 'Storage class only; adapter restore validation and platform business watermark are separate.' }));
  } finally {
    await persistence.flush();
    await rm(root, { recursive: true, force: true });
  }
});

test('W6 telemetry storage forwards restored schema versions unchanged to a local HTTP receiver', async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'telemetry-versions-'));
  const queueFilePath = join(root, 'queue.jsonl');
  const versions = ['analytics.v1', 'analytics.v2', 'analytics.future'];
  const original = versions.map((schemaVersion, attempts) => ({ attempts, event: {
    schemaVersion, eventId: 'stored-' + schemaVersion, eventName: 'feature_used',
    occurredAt: '2026-10-24T00:00:00.000Z', installationId: 'local-fixture', instanceId: 'W6',
    deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform,
    properties: { module: 'session', retained: schemaVersion },
  } }));
  const requests = [];
  const receiver = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    requests.push({ path: request.url, method: request.method,
      body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
    response.writeHead(204).end();
  });
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  const config = { enabled: false, baseUrl: `http://127.0.0.1:${receiver.address().port}`,
    flushIntervalMs: 60000, batchSize: 10, timeoutMs: 5000, maxRetries: 3, maxQueueSize: 10, queueFilePath };
  let sender;
  let restored;
  try {
    await writeFile(queueFilePath, original.map(row => JSON.stringify(row)).join('\n') + '\nmalformed\n{}\n');
    sender = new TelemetrySender(config);
    assert.equal(sender.snapshot().queueDepth, original.length);
    await sender.shutdown();
    const persisted = (await readFile(queueFilePath, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(persisted, original);
    assert.equal(requests.length, 0);
    restored = new TelemetrySender({ ...config, enabled: true });
    await restored.flush();
    assert.deepEqual(requests, [{ path: '/collect', method: 'POST', body: original.map(row => row.event) }]);
    assert.equal(restored.snapshot().sent, original.length);
    assert.equal(restored.snapshot().queueDepth, 0);
    await restored.shutdown();
    await assert.rejects(readFile(queueFilePath), { code: 'ENOENT' });
    console.log('W6_STORAGE_VERSION ' + JSON.stringify({ owner: 'telemetry', versions,
      observed: 'eventId-bearing saved rows retain schemaVersion and payload through shutdown, restore and actual HTTP POST.',
      migrationObserved: false, unsupportedVersionRefusalObserved: false,
      limit: 'Local receiver deliberately accepts204; no released receiver compatibility, production dedup, query, retention or crash guarantee.' }));
  } finally {
    await sender?.shutdown();
    await restored?.shutdown();
    receiver.closeAllConnections();
    await new Promise(resolve => receiver.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
