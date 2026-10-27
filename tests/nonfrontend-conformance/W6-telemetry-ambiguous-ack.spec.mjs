import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { TelemetrySender } from '../../src/telemetry/sender.ts';

test('W6 telemetry retries identical events after native acknowledgment loss while receiver owns deduplication', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'telemetry-ambiguous-ack-'));
  const requests = [];
  const accepted = new Map();
  let effects = 0;
  const receiver = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const bytes = Buffer.concat(chunks).toString('utf8');
    const events = JSON.parse(bytes);
    requests.push({ method: request.method, path: request.url, bytes });
    for (const event of events) {
      if (!accepted.has(event.eventId)) {
        accepted.set(event.eventId, event);
        effects++;
      }
    }
    if (requests.length === 1) {
      request.socket.destroy();
    } else {
      response.writeHead(204).end();
    }
  });
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  const sender = new TelemetrySender({ enabled: true,
    baseUrl: `http://127.0.0.1:${receiver.address().port}`, queueFilePath: join(root, 'queue.jsonl'),
    flushIntervalMs: 60000, batchSize: 10, timeoutMs: 1000, maxRetries: 2, maxQueueSize: 10 });
  const event = { schemaVersion: 'analytics.v2', eventId: 'original-ambiguous-ack', eventName: 'feature_used',
    occurredAt: '2026-10-24T00:00:00.000Z', installationId: 'local', instanceId: 'fixture',
    deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform,
    properties: { module: 'session', marker: 'original-payload' } };
  try {
    sender.enqueue(event);
    await sender.flush();
    assert.equal(requests.length, 1);
    assert.equal(effects, 1, 'receiver applied the original event before destroying the acknowledgment');
    assert.deepEqual(accepted.get(event.eventId), event);
    const ambiguous = sender.snapshot();
    assert.equal(ambiguous.sent, 0);
    assert.equal(ambiguous.sendFailures, 1);
    assert.equal(ambiguous.retries, 1);
    assert.equal(ambiguous.queueDepth, 1);
    await sender.flush();
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[1], requests[0]);
    assert.equal(effects, 1, 'receiver eventId deduplication prevents a repeated effect');
    assert.equal(accepted.size, 1);
    const complete = sender.snapshot();
    assert.equal(complete.sent, 1);
    assert.equal(complete.queueDepth, 0);
    assert.equal(complete.dropped, 0);
    await sender.shutdown();
    assert.equal(requests.length, 2);
    console.log('W6_TELEMETRY_AMBIGUOUS_ACK ' + JSON.stringify({
      requestCount: requests.length, firstAcceptedBeforeAckLoss: true,
      exactRetryBytes: requests[0].bytes === requests[1].bytes,
      eventIds: requests.map(row => JSON.parse(row.bytes)[0].eventId),
      receiverEffects: effects, uniqueAccepted: accepted.size, ambiguous, complete,
      boundary: 'Native loopback HTTP socket destruction after parsed-body acceptance. Controlled process-local receiver deduplication only; no durable/deployed dedup ledger, receiver crash, OS durability, schema migration or Session commit proof.' }));
  } finally {
    await sender.shutdown();
    receiver.closeAllConnections();
    await new Promise(resolve => receiver.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
