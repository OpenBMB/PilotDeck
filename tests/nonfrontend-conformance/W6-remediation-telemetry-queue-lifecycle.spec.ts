import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TelemetrySender } from '../../src/telemetry/sender.js';
import type { AnalyticsEvent, AnalyticsEventEnvelope, TelemetryConfig } from '../../src/telemetry/types.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const event = (eventId: string): AnalyticsEvent => ({ schemaVersion: 'analytics.v2', eventId,
  eventName: 'feature_used', occurredAt: '2026-10-23T00:00:00.000Z', installationId: 'local-fixture',
  instanceId: 'W6', deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture',
  platform: process.platform, properties: { module: 'session' } });
const config = (queueFilePath: string): TelemetryConfig => ({ enabled: true,
  baseUrl: 'http://unused.invalid', flushIntervalMs: 60000, batchSize: 1,
  timeoutMs: 10000, maxRetries: 2, maxQueueSize: 2, queueFilePath });
const saved = async (path: string): Promise<AnalyticsEventEnvelope[]> =>
  (await readFile(path, 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line));

test('W6 telemetry restores valid saved overflow without truncation and gates only new admission', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, 'telemetry-overflow-'));
  const path = join(root, 'queue.jsonl');
  const original = ['original-a', 'original-b', 'original-c'].map((id, attempts) => ({ event: event(id), attempts }));
  let requests = 0;
  let sender: TelemetrySender | undefined;
  let restored: TelemetrySender | undefined;
  try {
    await writeFile(path, original.map(row => JSON.stringify(row)).join('\n') + '\nmalformed\n{}\n');
    sender = new TelemetrySender({ ...config(path), enabled: false }, {
      fetchImpl: (async () => { requests++; throw new Error('disabled restore must not send'); }) as typeof fetch,
    });
    assert.equal(sender.snapshot().queueDepth, 3);
    sender.setEnabled(true);
    sender.enqueue(event('rejected-new'));
    assert.equal(sender.snapshot().dropped, 1);
    assert.equal(sender.snapshot().queued, 0);
    sender.setEnabled(false);
    const closing = sender.shutdown();
    assert.equal(sender.shutdown(), closing);
    sender.setEnabled(true); sender.enqueue(event('after-close'));
    await closing;
    assert.equal(requests, 0);
    assert.deepEqual(await saved(path), original);

    const received: AnalyticsEvent[][] = [];
    restored = new TelemetrySender(config(path), {
      fetchImpl: (async (_url, init) => {
        received.push(JSON.parse(String(init?.body)));
        return new Response(null, { status: 204 });
      }) as typeof fetch,
    });
    await restored.flush(); await restored.shutdown();
    assert.deepEqual(received, original.map(row => [row.event]));
    assert.equal(restored.snapshot().sent, 3);
    await assert.rejects(readFile(path), { code: 'ENOENT' });
  } finally {
    await sender?.shutdown(); await restored?.shutdown();
    await rm(root, { recursive: true, force: true });
  }
});

for (const outcome of ['success', 'failure'] as const) {
  test(`W6 telemetry ${outcome} shutdown shares held flush through enable toggles and seals admission`, async () => {
    const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, 'telemetry-toggle-'));
    const path = join(root, 'queue.jsonl');
    const entered = deferred<void>(); const release = deferred<void>();
    const received: AnalyticsEvent[][] = [];
    const sender = new TelemetrySender(config(path), {
      fetchImpl: (async (_url, init) => {
        received.push(JSON.parse(String(init?.body)));
        if (received.length === 1) { entered.resolve(); await release.promise; }
        return new Response(null, { status: outcome === 'success' ? 204 : 503 });
      }) as typeof fetch,
    });
    let closing: Promise<void> | undefined;
    try {
      sender.enqueue(event('admitted-original')); await entered.promise;
      sender.enqueue(event('queued-original'));
      const flushing = sender.flush();
      sender.setEnabled(false); sender.enqueue(event('disabled-refused'));
      sender.setEnabled(true);
      assert.equal(sender.flush(), flushing);
      closing = sender.shutdown(); assert.equal(sender.shutdown(), closing);
      let settled = false; void closing.then(() => { settled = true; });
      sender.setEnabled(false); sender.setEnabled(true); sender.enqueue(event('closed-refused'));
      await tick();
      assert.equal(settled, false);
      assert.equal(received.length, 1);
      await assert.rejects(readFile(path), { code: 'ENOENT' });
      release.resolve(); await closing;
      assert.equal(sender.snapshot().queued, 2);
      assert.equal(sender.snapshot().queueDepth, outcome === 'success' ? 0 : 2);
      assert.deepEqual(received, outcome === 'success'
        ? [[event('admitted-original')], [event('queued-original')]] : [[event('admitted-original')]]);
      if (outcome === 'success') {
        assert.equal(sender.snapshot().sent, 2);
        await assert.rejects(readFile(path), { code: 'ENOENT' });
      } else {
        assert.deepEqual(await saved(path), [
          { event: event('admitted-original'), attempts: 1 }, { event: event('queued-original'), attempts: 0 },
        ]);
        assert.equal(sender.snapshot().sendFailures, 1);
        assert.equal(sender.snapshot().retries, 1);
      }
      await sender.flush(); await sender.shutdown();
      assert.equal(received.length, outcome === 'success' ? 2 : 1);
    } finally {
      release.resolve(); await closing; await sender.shutdown();
      await rm(root, { recursive: true, force: true });
    }
  });
}
