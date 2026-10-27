import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { createTelemetryCollector } from '../../src/telemetry/collector.ts';

test('W6 collector feature and error mappings retain exact wire payload through HTTP retry', async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'collector-wire-'));
  const requests = [];
  const receiver = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    requests.push({ method: request.method, path: request.url,
      contentType: request.headers['content-type'], body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
    response.writeHead(requests.length === 1 ? 503 : 204).end();
  });
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  const collector = createTelemetryCollector({ pilotHome: root, env: {
    DOCKER_CONTAINER: '1', COMMIT_HASH: 'fixture-revision', PILOTDECK_VERSION: 'wire-fixture',
    ANALYTICS_ENABLED: '1', ANALYTICS_BASE_URL: `http://127.0.0.1:${receiver.address().port}`,
    ANALYTICS_QUEUE_FILE: join(root, 'queue.jsonl'), ANALYTICS_BATCH_SIZE: '20',
    ANALYTICS_FLUSH_INTERVAL_MS: '60000', ANALYTICS_MAX_RETRIES: '2', ANALYTICS_TIMEOUT_MS: '5000',
  } });
  try {
    collector.trackFeatureUsed({ module: 'session', loopStage: 'loop_end', outcome: 'aborted',
      executionKind: 'user_session', sessionId: 'original-session', metadata: { runId: 'original-run' } });
    collector.trackError(new TypeError('controlled error'), { module: 'session', ownerModule: 'session',
      loopStage: 'tool_call', errorCategory: 'tool_param_error', code: 'invalid_argument', toolName: 'bash',
      executionKind: 'user_session', phase: 'execute', sessionId: 'original-session',
      metadata: { provider: 'local', model: 'controlled-model' } });
    collector.trackError('controlled runtime failure');
    await collector.flush();
    assert.equal(requests.length, 1);
    const original = requests[0].body;
    assert.equal(original.length, 4);
    assert.deepEqual(original.map(event => event.eventName), ['feature_used', 'error_occurred', 'feature_used', 'error_occurred']);
    assert.deepEqual(original.map(event => event.properties), [
      { module: 'session', ownerModule: 'session', executionKind: 'user_session', loopStage: 'loop_end',
        outcome: 'aborted', runId: 'original-run' },
      { module: 'session', ownerModule: 'session', executionKind: 'user_session', phase: 'execute',
        loopStage: 'tool_call', errorCategory: 'tool_param_error', code: 'invalid_argument', toolName: 'bash' },
      { module: 'session', ownerModule: 'session', executionKind: 'user_session', phase: 'execute',
        loopStage: 'tool_call', outcome: 'failed', errorCategory: 'tool_param_error', code: 'invalid_argument',
        toolName: 'bash', provider: 'local', model: 'controlled-model' },
      { module: 'runtime', ownerModule: 'runtime', loopStage: 'loop_end', errorCategory: 'runtime_error', code: 'UnknownError' },
    ]);
    assert.equal(new Set(original.map(event => event.eventId)).size, 4);
    for (const event of original) {
      assert.equal(event.schemaVersion, 'analytics.v2');
      assert.equal(event.commitHash, 'fixture-revision');
      assert.equal(event.appVersion, 'wire-fixture');
      assert.equal(event.deploymentMode, 'docker');
      assert.equal(event.platform, process.platform);
      assert.ok(Number.isFinite(Date.parse(event.occurredAt)));
    }
    assert.equal(original[0].sessionId, original[1].sessionId);
    assert.equal(original[1].sessionId, original[2].sessionId);
    assert.equal(original[3].sessionId, undefined);
    assert.equal(collector.snapshot().sendFailures, 1);
    assert.equal(collector.snapshot().queueDepth, 4);
    await collector.flush();
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[1], requests[0]);
    assert.deepEqual({ method: requests[0].method, path: requests[0].path, contentType: requests[0].contentType },
      { method: 'POST', path: '/collect', contentType: 'application/json' });
    assert.equal(collector.snapshot().sent, 4);
    assert.equal(collector.snapshot().queueDepth, 0);
    await collector.shutdown();
    console.log('W6_COLLECTOR_WIRE ' + JSON.stringify({ events: 4, requests: 2,
      schemaVersion: 'analytics.v2', featureOutcome: 'aborted', sessionErrorFeatureOutcome: 'failed',
      defaultRuntimeErrorCode: 'UnknownError', exactRetryPayload: true,
      limit: 'Native local collector/sender with deliberately controlled HTTP503/204 receiver; no independently released receiver schema, supported-version error or production dedup acceptance.' }));
  } finally {
    await collector.shutdown();
    receiver.closeAllConnections();
    await new Promise(resolve => receiver.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
