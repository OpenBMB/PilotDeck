import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TelemetrySender } from '../../src/telemetry/sender.js';
import type { AnalyticsEvent, AnalyticsEventEnvelope, TelemetryConfig } from '../../src/telemetry/types.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const event = (eventId: string): AnalyticsEvent => ({ schemaVersion: 'analytics.v2', eventId,
  eventName: 'feature_used', occurredAt: '2026-10-23T00:00:00.000Z', installationId: 'local-fixture',
  instanceId: 'W6', deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture',
  platform: process.platform, properties: { module: 'session' } });
const config = (queueFilePath: string): TelemetryConfig => ({ enabled: false,
  baseUrl: 'http://unused.invalid', flushIntervalMs: 60000, batchSize: 3,
  timeoutMs: 10000, maxRetries: 2, maxQueueSize: 20, queueFilePath });

for (const exhausted of [false, true]) {
  test(`W6 telemetry failed batch preserves FIFO through ${exhausted ? 'partial exhaustion' : 'retry'} and cold restore`, async () => {
    const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, 'telemetry-batch-'));
    const path = join(root, 'queue.jsonl');
    const original: AnalyticsEventEnvelope[] = ['a', 'b', 'c', 'tail'].map(id => ({
      event: event(id), attempts: exhausted && id === 'b' ? 2 : 0,
    }));
    await writeFile(path, original.map(row => JSON.stringify(row)).join('\n') + '\n');
    const entered = deferred(); const release = deferred();
    const received: AnalyticsEvent[][] = [];
    const sender = new TelemetrySender(config(path), { fetchImpl: (async (_url, init) => {
      received.push(JSON.parse(String(init?.body)));
      entered.resolve(); await release.promise;
      return new Response(null, { status: 503 });
    }) as typeof fetch });
    let restored: TelemetrySender | undefined;
    let closing: Promise<void> | undefined;
    try {
      sender.setEnabled(true);
      const flushing = sender.flush(); await entered.promise;
      sender.enqueue(event('new'));
      closing = sender.shutdown();
      assert.equal(sender.shutdown(), closing);
      let settled = false; void closing.then(() => { settled = true; });
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(settled, false);
      assert.deepEqual(received, [original.slice(0, 3).map(row => row.event)]);
      release.resolve(); await flushing; await closing;
      assert.equal(received.length, 1);
      const metrics = sender.snapshot();
      assert.equal(metrics.sendFailures, 1);
      assert.equal(metrics.retries, exhausted ? 2 : 3);
      assert.equal(metrics.dropped, exhausted ? 1 : 0);
      const expected = original.slice(0, 3).filter(row => row.attempts < 2)
        .map(row => ({ event: row.event, attempts: row.attempts + 1 }))
        .concat(original.slice(3), [{ event: event('new'), attempts: 0 }]);
      const saved = (await readFile(path, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
      assert.deepEqual(saved, expected);
      assert.equal(metrics.queueDepth, expected.length);
      const replayed: AnalyticsEvent[][] = [];
      restored = new TelemetrySender({ ...config(path), enabled: true }, {
        fetchImpl: (async (_url, init) => {
          replayed.push(JSON.parse(String(init?.body)));
          return new Response(null, { status: 204 });
        }) as typeof fetch,
      });
      await restored.flush(); await restored.shutdown();
      assert.deepEqual(replayed, [expected.slice(0, 3), expected.slice(3)]
        .filter(batch => batch.length).map(batch => batch.map(row => row.event)));
      assert.equal(restored.snapshot().sent, expected.length);
      assert.equal(restored.snapshot().retries, 0);
      await assert.rejects(readFile(path), { code: 'ENOENT' });
    } finally {
      release.resolve(); await closing; await sender.shutdown(); await restored?.shutdown();
      await rm(root, { recursive: true, force: true });
    }
  });
}
