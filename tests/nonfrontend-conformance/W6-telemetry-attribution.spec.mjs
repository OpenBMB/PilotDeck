import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { createTelemetryCollector } from '../../src/telemetry/collector.ts';

for (const entry of ['trackFeatureUsed', 'trackFeatureLoopStage']) {
  test(`telemetry ${entry} preserves explicit attribution against conflicting metadata`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'attribution-'));
    const batches = [];
    const server = createServer(async (request, response) => {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      batches.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      response.writeHead(204).end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const collector = createTelemetryCollector({ pilotHome: root, env: { ANALYTICS_ENABLED: '1',
      ANALYTICS_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANALYTICS_BATCH_SIZE: '20',
      ANALYTICS_FLUSH_INTERVAL_MS: '60000', ANALYTICS_QUEUE_FILE: join(root, 'queue.jsonl') } });
    const metadata = { module: 'router', ownerModule: 'memory', executionKind: 'memory', phase: 'foreign-phase',
      loopStage: 'loop_start', outcome: 'success', errorCategory: 'runtime_error',
      provider: 'original-provider', extension: { kept: true } };
    const originalMetadata = structuredClone(metadata);
    try {
      collector[entry]({ module: 'session', ownerModule: 'always_on', executionKind: 'always_on', phase: 'execute',
        loopStage: 'tool_call', outcome: 'failed', errorCategory: 'tool_runtime_error', metadata });
      collector[entry]({ module: 'session', loopStage: 'loop_end', metadata });
      await collector.flush();
      assert.equal(batches.length, 1);
      assert.equal(batches[0].length, 2);
      const properties = batches[0].map(event => event.properties);
      assert.deepEqual(properties, [
        { provider: 'original-provider', extension: { kept: true }, module: 'session', ownerModule: 'always_on',
          executionKind: 'always_on', phase: 'execute', loopStage: 'tool_call', outcome: 'failed', errorCategory: 'tool_runtime_error' },
        { provider: 'original-provider', extension: { kept: true }, module: 'session', ownerModule: 'session',
          loopStage: 'loop_end', outcome: 'success' },
      ]);
      assert.deepEqual(metadata, originalMetadata);
      assert.ok(batches[0].every(event => event.schemaVersion === 'analytics.v2' && event.eventName === 'feature_used'));
      console.log('W6_TELEMETRY_ATTRIBUTION ' + JSON.stringify({ entry, properties, metadataUnchanged: true }));
    } finally {
      await collector.shutdown();
      server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
      await rm(root, { recursive: true, force: true });
    }
  });
}
