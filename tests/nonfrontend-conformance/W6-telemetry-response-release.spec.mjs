import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { TelemetrySender } from '../../src/telemetry/sender.ts';

const config = root => ({ enabled: true, baseUrl: 'http://127.0.0.1:1', flushIntervalMs: 60000,
  batchSize: 10, timeoutMs: 1000, maxRetries: 2, maxQueueSize: 20, queueFilePath: join(root, 'queue.jsonl') });
const event = { schemaVersion: 'analytics.v2', eventId: 'response-release', eventName: 'feature_used',
  occurredAt: '2026-10-24T00:00:00.000Z', installationId: 'local', instanceId: 'fixture',
  deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform,
  properties: { module: 'session' } };

for (const status of [200, 503]) {
  test(`W6 telemetry shutdown releases native held HTTP${status} response`, async () => {
    const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'response-release-'));
    let requests = 0;
    let closed = false;
    let resolveClosed;
    const responseClosed = new Promise(resolve => { resolveClosed = resolve; });
    const receiver = createServer(async (request, response) => {
      for await (const chunk of request) void chunk;
      requests++;
      response.on('close', () => { closed = true; resolveClosed(); });
      response.writeHead(status, { 'content-type': 'text/plain' });
      response.write('held response body');
    });
    await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
    const sender = new TelemetrySender({ ...config(root), baseUrl: `http://127.0.0.1:${receiver.address().port}` });
    let timer;
    try {
      sender.enqueue(event);
      await sender.shutdown();
      await Promise.race([responseClosed, new Promise(resolve => { timer = setTimeout(resolve, 500); })]);
      assert.equal(closed, true, 'shutdown returned but the actual HTTP response remains open');
      assert.equal(requests, 1);
      assert.equal(sender.snapshot().sent, status === 200 ? 1 : 0);
      assert.equal(sender.snapshot().queueDepth, status === 200 ? 0 : 1);
      console.log('W6_RESPONSE_RELEASE ' + JSON.stringify({ scene: 'native', status, requests, closed,
        metrics: sender.snapshot() }));
    } finally {
      clearTimeout(timer);
      await sender.shutdown();
      receiver.closeAllConnections();
      await new Promise(resolve => receiver.close(resolve));
      await rm(root, { recursive: true, force: true });
    }
  });
}

test('W6 telemetry waits for response cancellation and retains accepted delivery when cleanup rejects', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'response-cancel-'));
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const refusal = new Error('controlled body cancellation refusal');
  let cancellations = 0;
  let sends = 0;
  let settled = false;
  const sender = new TelemetrySender(config(root), { fetchImpl: async () => {
    sends++;
    return { ok: true, status: 200, body: { async cancel() { cancellations++; await gate; throw refusal; } } };
  } });
  let closing;
  try {
    sender.enqueue(event);
    closing = sender.shutdown();
    void closing.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(cancellations, 1, 'response cancellation must be admitted');
    assert.equal(settled, false, 'shutdown must wait for admitted response cancellation');
    release();
    await closing;
    assert.equal(sender.snapshot().sent, 1, 'HTTP acceptance remains confirmed despite cleanup refusal');
    assert.equal(sender.snapshot().retries, 0, 'cleanup refusal must not replay an accepted event');
    assert.equal(sender.snapshot().queueDepth, 0);
    assert.equal(sends, 1);
    console.log('W6_RESPONSE_RELEASE ' + JSON.stringify({ scene: 'cancel-refusal', cancellations, sends,
      waited: true, metrics: sender.snapshot(), cleanupRefusal: 'diagnosed, not converted to send failure' }));
  } finally { release(); await (closing ?? sender.shutdown()); await rm(root, { recursive: true, force: true }); }
});
