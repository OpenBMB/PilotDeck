import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { TelemetrySender } from '../../src/telemetry/sender.ts';

const event = eventId => ({ schemaVersion: 'analytics.v2', eventId, eventName: 'feature_used',
  occurredAt: '2026-10-25T00:00:00.000Z', installationId: 'fixture', instanceId: 'W6',
  deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform,
  properties: { module: 'session' } });

for (const failure of ['partial-write', 'rename']) {
  test(`W6 telemetry ${failure} refusal preserves original queue bytes and retries exact envelopes`, async () => {
    const root = join(process.env.W6_ARTIFACT_ROOT, failure);
    fs.mkdirSync(root, { recursive: true });
    const queueFilePath = join(root, 'queue.jsonl');
    const original = { event: event('original-saved'), attempts: 2 };
    const originalBytes = JSON.stringify(original) + '\n';
    fs.writeFileSync(queueFilePath, originalBytes);
    let sends = 0;
    const config = { enabled: true, baseUrl: 'http://unused.invalid', queueFilePath,
      flushIntervalMs: 60000, batchSize: 20, timeoutMs: 1000, maxRetries: 3, maxQueueSize: 20 };
    const sender = new TelemetrySender(config, { fetchImpl: async () => {
      sends += 1;
      throw new Error('disabled persistence must not send');
    } });
    sender.enqueue(event('new-before-shutdown'));
    sender.setEnabled(false);
    const write = fs.writeFileSync;
    const rename = fs.renameSync;
    let injected = 0;
    let failedTarget;
    let restored;
    try {
      if (failure === 'partial-write') fs.writeFileSync = (path, data, options) => {
        if (dirname(String(path)) === root) {
          injected += 1;
          failedTarget = String(path);
          write(path, String(data).slice(0, 19), options);
          throw Object.assign(new Error('injected partial disk write'), { code: 'ENOSPC' });
        }
        return write(path, data, options);
      };
      if (failure === 'rename') fs.renameSync = (from, to) => {
        if (String(to) === queueFilePath) {
          injected += 1;
          failedTarget = String(from);
          throw Object.assign(new Error('injected queue replacement refusal'), { code: 'EACCES' });
        }
        return rename(from, to);
      };
      syncBuiltinESMExports();
      const first = sender.shutdown();
      assert.equal(sender.shutdown(), first);
      await first;
      fs.writeFileSync = write;
      fs.renameSync = rename;
      syncBuiltinESMExports();
      assert.equal(injected, 1);
      assert.equal(fs.readFileSync(queueFilePath, 'utf8'), originalBytes);
      assert.notEqual(failedTarget, queueFilePath);
      assert.deepEqual(fs.readdirSync(root), ['queue.jsonl']);
      const retry = sender.shutdown();
      assert.notEqual(retry, first);
      assert.equal(sender.shutdown(), retry);
      await retry;
      assert.equal(sender.shutdown(), retry);
      const expected = [original, { event: event('new-before-shutdown'), attempts: 0 }];
      assert.deepEqual(fs.readFileSync(queueFilePath, 'utf8').trim().split('\n').map(JSON.parse), expected);
      assert.deepEqual(fs.readdirSync(root), ['queue.jsonl']);
      restored = new TelemetrySender({ ...config, enabled: false });
      assert.equal(restored.snapshot().queueDepth, 2);
      await restored.shutdown();
      assert.equal(sends, 0);
      const evidence = { failure, injected, failedTarget, originalBytesPreserved: true,
        tempRemoved: true, retryPromiseDistinct: true, concurrentPromiseShared: true,
        successfulPromiseRetained: true, envelopes: expected, restored: 2, sends,
        boundary: 'Injected native fs write/rename failures with actual partial disk write and real filesystem retry. No real full disk,OS crash,fsync,multiwriter or hostile symlink proof.' };
      fs.writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log('W6_TELEMETRY_ATOMIC_PERSIST ' + JSON.stringify(evidence));
    } finally {
      fs.writeFileSync = write;
      fs.renameSync = rename;
      syncBuiltinESMExports();
      await sender.shutdown();
      await restored?.shutdown();
    }
  });
}
