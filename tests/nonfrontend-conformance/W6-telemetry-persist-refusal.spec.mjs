import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { TelemetrySender } from '../../src/telemetry/sender.ts';

test('W6 telemetry shutdown resolves after native persistence refusal and cannot retry after storage repair', async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'persist-refusal');
  mkdirSync(root, { recursive: true });
  const blocker = join(root, 'queue-parent');
  const queueFilePath = join(blocker, 'queue.jsonl');
  writeFileSync(blocker, 'original-blocking-file');
  const config = { enabled: true, baseUrl: 'http://127.0.0.1:1', queueFilePath,
    flushIntervalMs: 60000, batchSize: 20, timeoutMs: 1000, maxRetries: 3, maxQueueSize: 20 };
  const event = { schemaVersion: 'analytics.v2', eventId: 'native-persist-refusal', eventName: 'feature_used',
    occurredAt: '2026-10-25T00:00:00.000Z', installationId: 'fixture', instanceId: 'W6',
    deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform,
    properties: { module: 'session' } };
  let sends = 0;
  const sender = new TelemetrySender(config, { fetchImpl: async () => {
    sends += 1;
    throw new Error('controlled offline receiver');
  } });
  let restored;
  try {
    sender.enqueue(event);
    const shuttingDown = sender.shutdown();
    await shuttingDown;
    const afterRefusal = sender.snapshot();
    assert.equal(sends, 1);
    assert.equal(afterRefusal.queueDepth, 1);
    assert.equal(afterRefusal.sendFailures, 1);
    assert.equal(afterRefusal.retries, 1);
    assert.equal(existsSync(queueFilePath), false);
    assert.equal(readFileSync(blocker, 'utf8'), 'original-blocking-file');
    rmSync(blocker);
    mkdirSync(blocker);
    assert.equal(sender.shutdown(), shuttingDown);
    await sender.shutdown();
    assert.equal(existsSync(queueFilePath), false);
    restored = new TelemetrySender({ ...config, enabled: false });
    assert.equal(restored.snapshot().queueDepth, 0);
    sender.enqueue({ ...event, eventId: 'after-closed' });
    assert.equal(sender.snapshot().queueDepth, 1);
    const evidence = { shutdownResolved: true, sends, afterRefusal,
      originalBlockerPreserved: true, queueFileWritten: false, repairedStorageRetryWritten: false,
      repeatedShutdownSamePromise: true, freshRestoredQueueDepth: restored.snapshot().queueDepth,
      originalMemoryQueueDepth: sender.snapshot().queueDepth,
      boundary: 'Real ENOTDIR/EEXIST filesystem path failure,controlled offline fetch. Current best-effort characterization,not a durability repair or process-crash test.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_TELEMETRY_PERSIST_REFUSAL ' + JSON.stringify(evidence));
  } finally {
    await sender.shutdown();
    await restored?.shutdown();
  }
});
