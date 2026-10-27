import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createNativeHostCapabilityProvider } from '../../src/composition/nativeHostCapabilityProvider.ts';
import { handlePublicHostHttpRequest } from '../../src/composition/publicHostHttpTransport.ts';
import { parseModelConfig } from '../../src/model/config/parseModelConfig.ts';
import { validateModelRequest } from '../../src/model/request/validateModelRequest.ts';

const principal = { pilotDeckUserId: 'original-user', tenantId: 'original-tenant', actorUserId: 'original-actor' };

async function withHost(provider, run) {
  const failures = [];
  const server = createServer((request, response) => {
    void handlePublicHostHttpRequest(request, response, { token: 'local-native-wire', resolve: () => provider })
      .catch(error => { failures.push(error); response.destroy(); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = async (operation, input) => {
    const response = await fetch(origin + '/api/module-host/call', { method: 'POST',
      headers: { authorization: 'Bearer local-native-wire', 'content-type': 'application/json' },
      body: JSON.stringify({ principal, operation, input }) });
    return { status: response.status, headers: response.headers, text: await response.text() };
  };
  try { await run(post); assert.deepEqual(failures, []); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('public-host native HTTP delegates selected canonical validation and preserves original model errors', async () => {
  const config = parseModelConfig({ providers: { original: { protocol: 'openai',
    url: 'https://unused.invalid/v1', apiKey: 'local-unused', models: { selected: {} } } } });
  const requests = [];
  const signals = [];
  const events = [{ type: 'text_delta', text: 'original reply' },
    { type: 'usage', usage: { inputTokens: 7, outputTokens: 3 } },
    { type: 'message_end', finishReason: 'stop' }];
  const provider = createNativeHostCapabilityProvider({ modelConfig: config, modelRuntime: {
    stream(request, options) {
      requests.push(request); signals.push(options.signal);
      return (async function* () { yield* events; })();
    },
  } });
  const request = { provider: 'foreign-input-provider', model: 'foreign-input-model',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'original input' }] }], stream: true };
  const selected = { ...request, provider: 'original', model: 'selected' };
  const observations = [];
  await withHost(provider, async post => {
    for (const speed of [-1, 2, 'invalid']) {
      let expected;
      try { validateModelRequest({ ...selected, speed }, config); } catch (error) { expected = error; }
      assert.ok(expected);
      assert.equal(expected.code, 'invalid_speed');
      for (const operation of ['model_prepare', 'model_stream']) {
        const result = await post(operation, { requestId: 'original-request', modelId: 'original/selected',
          request: { ...request, speed } });
        assert.equal(result.status, 400);
        const body = JSON.parse(result.text);
        assert.deepEqual(body, { code: expected.code, message: expected.message });
        assert.equal(requests.length, 0);
        observations.push({ operation, speed, status: result.status, code: body.code });
      }
    }
    const prepared = await post('model_prepare', { requestId: 'original-request', modelId: 'original/selected', request });
    assert.equal(prepared.status, 200);
    assert.deepEqual(JSON.parse(prepared.text), { requestId: 'original-request',
      selection: { requestedModelId: 'original/selected', selectedModelId: 'selected', providerId: 'original' },
      request: selected });
    assert.equal(requests.length, 0);
    const streamed = await post('model_stream', { requestId: 'original-request', modelId: 'original/selected', request });
    assert.equal(streamed.status, 200);
    assert.equal(streamed.headers.get('content-type'), 'application/x-ndjson');
    assert.equal(streamed.headers.get('x-pilotdeck-model-id'), 'selected');
    assert.equal(streamed.headers.get('x-pilotdeck-provider-id'), 'original');
    assert.deepEqual(streamed.text.trim().split('\n').map(JSON.parse), events);
    assert.deepEqual(requests, [selected]);
    assert.ok(signals[0] instanceof AbortSignal);
    console.log('W6_PUBLIC_NATIVE_WIRE ' + JSON.stringify({ observations, nativeCalls: requests.length,
      selectedRequest: requests[0], frames: streamed.text.trim().split('\n').map(JSON.parse) }));
  });
});

for (const contentType of ['application/x-ndjson; charset=utf-8', 'text/event-stream; charset=utf-8']) {
  test(`public-host HTTP preserves declared ${contentType.split(';')[0]} wire bytes and original headers`, async () => {
    const calls = [];
    const ndjson = contentType.startsWith('application/x-ndjson');
    const text = ndjson ? '{"type":"original","data":{"extension":true}}\n'
      : 'id: original-id\nevent: original-event\ndata: {"extension":true}\n\n';
    const tail = ndjson ? '{"type":"tail"}\n' : ': original-comment\n\n';
    const bytes = new TextEncoder().encode(tail);
    const provider = { operations: ['task_events'], async call(...args) {
      calls.push(args);
      return { status: 200, headers: { 'content-type': contentType, etag: 'original-revision',
        'x-request-id': 'original-request', 'x-private-extension': 'private' },
      body: (async function* () { yield text; yield bytes; })() };
    } };
    await withHost(provider, async post => {
      const input = { taskId: 'original-task', cursor: 'original-cursor' };
      const result = await post('task_events', input);
      assert.equal(result.status, 200);
      assert.equal(result.text, text + tail);
      assert.equal(result.headers.get('content-type'), contentType);
      assert.equal(result.headers.get('etag'), 'original-revision');
      assert.equal(result.headers.get('x-request-id'), 'original-request');
      assert.equal(result.headers.get('x-private-extension'), null);
      assert.equal(calls.length, 1);
      assert.deepEqual(calls[0].slice(0, 2), ['task_events', input]);
      assert.deepEqual(calls[0][2].principal, principal);
      console.log('W6_PUBLIC_RAW_WIRE ' + JSON.stringify({ contentType, body: result.text, calls: calls.length }));
    });
  });
}
