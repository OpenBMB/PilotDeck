import { TelemetrySender } from '../../src/telemetry/sender.ts';

const [mode, queueFilePath, baseUrl] = process.argv.slice(2);
const sender = new TelemetrySender({ enabled: true, queueFilePath, baseUrl,
  flushIntervalMs: 60000, batchSize: 20, timeoutMs: 5000, maxRetries: 3, maxQueueSize: 20 });
const before = sender.snapshot();
if (mode === 'enqueue') {
  sender.enqueue({ schemaVersion: 'analytics.v2', eventId: 'new-before-crash', eventName: 'feature_used',
    occurredAt: '2026-10-24T00:00:00.000Z', installationId: 'fixture', instanceId: 'W6',
    deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform,
    properties: { marker: 'unsent-new-event' } });
} else if (mode === 'flush') {
  await sender.flush();
} else {
  throw new Error('Unknown worker mode: ' + mode);
}
const keepAlive = setInterval(() => {}, 60000);
process.on('message', async command => {
  if (command !== 'shutdown') return;
  await sender.shutdown();
  clearInterval(keepAlive);
  process.disconnect();
});
process.send({ type: 'settled', mode, before, after: sender.snapshot() });
