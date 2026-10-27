import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { TelemetrySender } from '../../src/telemetry/sender.ts';

const config = queueFilePath => ({ enabled: true, baseUrl: 'http://unused.invalid', queueFilePath,
  flushIntervalMs: 60000, batchSize: 20, timeoutMs: 1000, maxRetries: 3, maxQueueSize: 20 });

test('W6 telemetry retries failed native queue persistence after repair without reopening admission or HTTP', async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'persist-retry');
  mkdirSync(root, { recursive: true });
  const blocker = join(root, 'queue-parent');
  const queueFilePath = join(blocker, 'queue.jsonl');
  writeFileSync(blocker, 'original-blocking-file');
  const event = { schemaVersion: 'analytics.v2', eventId: 'native-persist-retry', eventName: 'feature_used',
    occurredAt: '2026-10-25T00:00:00.000Z', installationId: 'fixture', instanceId: 'W6',
    deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform,
    properties: { module: 'session' } };
  let sends = 0;
  const sender = new TelemetrySender(config(queueFilePath), { fetchImpl: async () => {
    sends += 1;
    throw new Error('controlled offline receiver');
  } });
  let restored;
  try {
    sender.enqueue(event);
    const first = sender.shutdown();
    assert.equal(sender.shutdown(), first);
    await first;
    assert.equal(existsSync(queueFilePath), false);
    assert.equal(readFileSync(blocker, 'utf8'), 'original-blocking-file');
    const failedAgain = sender.shutdown();
    assert.notEqual(failedAgain, first);
    assert.equal(sender.shutdown(), failedAgain);
    await failedAgain;
    rmSync(blocker);
    mkdirSync(blocker);
    sender.setEnabled(true);
    sender.enqueue({ ...event, eventId: 'late-refused' });
    const retry = sender.shutdown();
    assert.notEqual(retry, failedAgain);
    assert.equal(sender.shutdown(), retry);
    await retry;
    assert.equal(sender.shutdown(), retry);
    const rows = readFileSync(queueFilePath, 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(rows, [{ event, attempts: 1 }]);
    await sender.flush();
    assert.equal(sends, 1);
    assert.equal(sender.snapshot().queued, 1);
    assert.equal(sender.snapshot().queueDepth, 1);
    restored = new TelemetrySender({ ...config(queueFilePath), enabled: false });
    assert.equal(restored.snapshot().queueDepth, 1);
    await restored.shutdown();
    assert.deepEqual(readFileSync(queueFilePath, 'utf8').trim().split('\n').map(JSON.parse), rows);
    const evidence = { failedAttempts: 2, shutdownResolved: true, concurrentPromiseShared: true,
      retryPromiseDistinct: true, successfulPromiseRetained: true, sends,
      rows, restoredQueueDepth: restored.snapshot().queueDepth, lateAdmissionRefused: true };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_TELEMETRY_PERSIST_RETRY ' + JSON.stringify(evidence));
  } finally {
    if (existsSync(blocker) && !existsSync(queueFilePath)) {
      rmSync(blocker, { recursive: true, force: true });
      mkdirSync(blocker);
    }
    await sender.shutdown();
    await restored?.shutdown();
  }
});

test('W6 telemetry retries failed empty-queue removal after repair and then retains successful shutdown', async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'persist-remove-retry');
  const queueFilePath = join(root, 'queue.jsonl');
  mkdirSync(queueFilePath, { recursive: true });
  let sends = 0;
  const sender = new TelemetrySender(config(queueFilePath), { fetchImpl: async () => {
    sends += 1;
    throw new Error('empty sender must not send');
  } });
  try {
    const first = sender.shutdown();
    assert.equal(sender.shutdown(), first);
    await first;
    assert.equal(existsSync(queueFilePath), true);
    rmSync(queueFilePath, { recursive: true });
    const retry = sender.shutdown();
    assert.notEqual(retry, first);
    assert.equal(sender.shutdown(), retry);
    await retry;
    assert.equal(sender.shutdown(), retry);
    assert.equal(existsSync(queueFilePath), false);
    assert.equal(sends, 0);
    const evidence = { failedRemovalRetained: true, retryPromiseDistinct: true,
      concurrentPromiseShared: true, successfulPromiseRetained: true, sends, queueFileAbsent: true };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_TELEMETRY_REMOVE_RETRY ' + JSON.stringify(evidence));
  } finally {
    await sender.shutdown();
  }
});
