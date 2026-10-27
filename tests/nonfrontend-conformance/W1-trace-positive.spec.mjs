import assert from 'node:assert/strict';
import test from 'node:test';
import { appendFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.W1_RUNTIME_ROOT;
assert.ok(runtime);
const { RuntimeObservation } = await import(pathToFileURL(join(runtime, 'dist/src/agent/runtime/observation/RuntimeObservation.js')));
const { JsonlRuntimeTraceSink, queryRuntimeTrace } = await import(pathToFileURL(join(runtime, 'dist/src/agent/runtime/observation/TraceStore.js')));

test('current complete trace fixture reconstructs all selectors and detects a broken source chain', async t => {
  const root = await mkdtemp(join(tmpdir(), 'W1-trace-positive-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { workspaceId: 'workspace', sessionId: 'session', turnId: 'turn' };
  const sink = new JsonlRuntimeTraceSink({ root }, scope, 'snapshot');
  const observation = new RuntimeObservation(scope, sink);
  const message = { role: 'user', content: [{ type: 'text', text: 'original' }] };
  const messages = [message];
  const refs = [{ messageId: 'message', version: 1 }];
  const canonical = { provider: 'fixture', model: 'fixture', messages };
  const body = { model: 'fixture', messages: [{ role: 'user', content: 'original' }] };
  const correlation = { ...observation.correlation, logicalCallId: 'call', contextId: 'context', contextRevision: 0 };
  observation.record('mutation', 'context.initialized', { snapshot: { contextId: 'context', revision: 0,
    messages: [{ ...refs[0], value: message }] } });
  const stages = [
    ['normalize-assistant', messages, messages],
    ['context-preparation', messages, messages],
    ['request-policy-and-media', messages, canonical],
    ['model-preparation', canonical, canonical],
  ];
  for (const [transformation, input, output] of stages) observation.record('request', 'request.transformed', {
    transformation, contextId: 'context', revision: 0, mapping: 'complete',
    request: { input, output }, ...(transformation === 'normalize-assistant'
      ? { sources: [{ outputIndex: 0, sources: refs }] } : {}),
  }, correlation);
  observation.record('request', 'request.canonical', { request: canonical, contextId: 'context', revision: 0,
    sourceMapping: { status: 'complete', reasons: [] }, contextSources: refs }, correlation);
  const attempt = { ...correlation, requestId: 'request', attempt: 1 };
  observation.record('request', 'request.transformed', { transformation: 'provider-encoding', requestLogId: 'log',
    mapping: 'complete', outputBoundary: 'http-request-body', request: { input: canonical, output: body } }, attempt);
  observation.record('request', 'provider.attempt.started', { requestLogId: 'log', provider: 'fixture', model: 'fixture' }, attempt);
  observation.record('lifecycle', 'producer.ended');
  await sink.flush();
  // The query fixture supplies an audit envelope, not an actual provider call or a business receipt.
  const logPath = join(root, 'workspaces/workspace/sessions/session/llm/invocations.jsonl');
  const { mkdir } = await import('node:fs/promises');
  await mkdir(join(logPath, '..'), { recursive: true });
  const requestBody = JSON.stringify(body);
  await appendFile(logPath, JSON.stringify({ ...scope, logicalCallId: 'call', requestLogId: 'log', requestId: 'request',
    attempt: 1, provider: 'fixture', model: 'fixture', requestBody, requestBytes: Buffer.byteLength(requestBody) }) + '\n');
  const before = [await readFile(sink.path), await readFile(logPath)];
  for (const selector of [{ turnId: 'turn' }, { modelCall: 'call' }, { messageId: 'message' }]) {
    const first = await queryRuntimeTrace({ root }, { ...scope, turnId: undefined, ...selector });
    assert.equal(first.reconstructable, true, JSON.stringify(first.reasons));
    assert.equal(first.completeness, 'complete');
    assert.deepEqual(first.reasons, []);
    assert.deepEqual(first.providerLogs.map(log => log.requestBody), [requestBody]);
    assert.deepEqual(await queryRuntimeTrace({ root }, { ...scope, turnId: undefined, ...selector }), first);
  }
  assert.deepEqual([await readFile(sink.path), await readFile(logPath)], before, 'queries must not mutate original source');
  const rows = (await readFile(sink.path, 'utf8')).trim().split('\n').map(JSON.parse);
  const transformed = rows.find(row => row.record?.data?.transformation === 'context-preparation');
  transformed.record.data.request.input = [];
  // Append conflicting original identity, retaining all first fixtures and producer sequence values.
  await appendFile(sink.path, JSON.stringify(transformed) + '\n');
  const broken = await queryRuntimeTrace({ root }, scope);
  assert.equal(broken.reconstructable, false);
  assert.ok(broken.reasons.includes('event_identity_conflict'));
  assert.ok(broken.reasons.includes('request_transform_chain_broken'));
});
