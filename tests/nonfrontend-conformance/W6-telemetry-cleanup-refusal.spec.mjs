import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { TelemetrySender } from '../../src/telemetry/sender.ts';

const event = eventId => ({ schemaVersion: 'analytics.v2', eventId, eventName: 'feature_used',
  occurredAt: '2026-10-25T00:00:00.000Z', installationId: 'fixture', instanceId: 'W6',
  deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform,
  properties: { module: 'session', nested: { marker: eventId } } });

for (const failure of ['partial-write', 'rename']) test(`W6 telemetry ${failure} plus cleanup refusal retains orphan without replaying it`, async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, failure);
  fs.mkdirSync(root, { recursive: true });
  const queueFilePath = join(root, 'queue.jsonl');
  const original = { event: event('original-saved'), attempts: 2 };
  const added = { event: event('new-before-shutdown'), attempts: 0 };
  const originalBytes = JSON.stringify(original) + '\n';
  fs.writeFileSync(queueFilePath, originalBytes);
  const uploads = [];
  const receiver = createServer((request, response) => {
    let body = '';
    request.setEncoding('utf8'); request.on('data', chunk => { body += chunk; });
    request.on('end', () => { uploads.push(JSON.parse(body)); response.writeHead(204); response.end(); });
  });
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  const config = { enabled: true, baseUrl: `http://127.0.0.1:${receiver.address().port}`, queueFilePath,
    flushIntervalMs: 60000, batchSize: 20, timeoutMs: 1000, maxRetries: 3, maxQueueSize: 20 };
  const sender = new TelemetrySender(config);
  sender.enqueue(added.event); sender.setEnabled(false);
  const write = fs.writeFileSync, rename = fs.renameSync, remove = fs.rmSync;
  let orphan, primaryFailures = 0, cleanupFailures = 0, restored;
  try {
    fs.writeFileSync = (path, data, options) => {
      if (String(path).startsWith(queueFilePath + '.') && failure === 'partial-write') {
        orphan = String(path); primaryFailures++;
        write(path, String(data).slice(0, 19), options);
        throw Object.assign(new Error('controlled partial write'), { code: 'ENOSPC' });
      }
      return write(path, data, options);
    };
    fs.renameSync = (from, to) => {
      if (String(to) === queueFilePath && failure === 'rename') {
        orphan = String(from); primaryFailures++;
        throw Object.assign(new Error('controlled rename refusal'), { code: 'EACCES' });
      }
      return rename(from, to);
    };
    fs.rmSync = (path, options) => {
      if (String(path) === orphan) {
        cleanupFailures++;
        throw Object.assign(new Error('controlled temporary cleanup refusal'), { code: 'EPERM' });
      }
      return remove(path, options);
    };
    syncBuiltinESMExports();
    const first = sender.shutdown(); assert.equal(sender.shutdown(), first); await first;
    fs.writeFileSync = write; fs.renameSync = rename; fs.rmSync = remove; syncBuiltinESMExports();
    assert.equal(primaryFailures, 1); assert.equal(cleanupFailures, 1);
    assert.equal(fs.readFileSync(queueFilePath, 'utf8'), originalBytes);
    assert.equal(sender.snapshot().queueDepth, 2); assert.deepEqual(uploads, []);
    const orphanBytes = fs.readFileSync(orphan);
    if (failure === 'partial-write') assert.equal(orphanBytes.length, 19);
    else assert.deepEqual(orphanBytes.toString().trim().split('\n').map(JSON.parse), [original, added]);
    sender.enqueue(event('rejected-after-shutdown'));
    const retry = sender.shutdown(); assert.notEqual(retry, first); assert.equal(sender.shutdown(), retry);
    await retry; assert.equal(sender.shutdown(), retry);
    assert.deepEqual(fs.readFileSync(queueFilePath, 'utf8').trim().split('\n').map(JSON.parse), [original, added]);
    assert.ok(fs.readFileSync(orphan).equals(orphanBytes)); assert.deepEqual(uploads, []);
    restored = new TelemetrySender({ ...config, enabled: false });
    assert.equal(restored.snapshot().queueDepth, 2);
    restored.setEnabled(true); await restored.flush(); await restored.shutdown();
    assert.deepEqual(uploads, [[original.event, added.event]]);
    assert.equal(restored.snapshot().sent, 2); assert.equal(restored.snapshot().queueDepth, 0);
    assert.equal(fs.existsSync(queueFilePath), false); assert.ok(fs.readFileSync(orphan).equals(orphanBytes));
    const observation = { failure, primaryFailures, cleanupFailures, orphan, orphanLength: orphanBytes.length,
      originalBytesPreserved: true, bestEffortShutdownFulfilled: true, explicitRetryOnlyDisk: true,
      retryShared: true, successfulPromiseCached: true, restored: 2, uploads,
      orphanPreservedThroughRetryRestoreSend: true, lateAdmissionRefused: true,
      boundary: 'Injected native fs failures and actual loopback HTTP;orphan retained for owner cleanup-policy decision. No automatic retry,fsync,OS crash,multiwriter or deployed receiver claim.' };
    fs.writeFileSync(join(root, 'evidence.json'), JSON.stringify(observation, null, 2) + '\n');
    console.log('W6_TELEMETRY_CLEANUP_REFUSAL ' + JSON.stringify(observation));
  } finally {
    fs.writeFileSync = write; fs.renameSync = rename; fs.rmSync = remove; syncBuiltinESMExports();
    await sender.shutdown(); await restored?.shutdown();
    await new Promise(resolve => receiver.close(resolve));
  }
});
