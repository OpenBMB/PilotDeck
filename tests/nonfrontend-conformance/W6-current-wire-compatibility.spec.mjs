import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { ApiServerChannel } from '../../src/adapters/channel/api-server/ApiServerChannel.ts';
import { handlePublicHostHttpRequest } from '../../src/composition/publicHostHttpTransport.ts';
import './W6-telemetry-collector-wire.spec.mjs';

const principal = { pilotDeckUserId: 'original-user', tenantId: 'original-tenant', actorUserId: 'original-actor' };

async function withApi(events, run) {
  const channel = new ApiServerChannel({ host: '127.0.0.1', port: 0, apiKey: 'local-wire' });
  const calls = [];
  const handle = await channel.start({ gateway: { async *submitTurn(input) { calls.push(input); yield* events; } } });
  const origin = `http://127.0.0.1:${channel.server.address().port}`;
  const post = async (body, authorized = true) => {
    const response = await fetch(origin + '/v1/chat/completions', { method: 'POST',
      headers: { authorization: `Bearer ${authorized ? 'local-wire' : 'wrong'}`,
        'content-type': 'application/json', 'x-hermes-session-id': 'original-chat' },
      body: typeof body === 'string' ? body : JSON.stringify(body) });
    return { status: response.status, headers: response.headers, text: await response.text() };
  };
  try { await run(post, calls); } finally { await handle.stop(); }
}

test('current API channel maps original input and text without dist artifacts', async () => {
  await withApi([{ type: 'assistant_text_delta', text: 'exact response' }], async (post, calls) => {
    const result = await post({ messages: [{ role: 'user', content: 'original input' }] });
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('x-hermes-session-id'), 'original-chat');
    assert.equal(JSON.parse(result.text).choices[0].message.content, 'exact response');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].message, 'original input');
    assert.equal(calls[0].channelKey, 'api_server');
    assert.ok(calls[0].sessionKey);
  });
});

test('current API channel refuses invalid input and auth before Gateway submission', async () => {
  await withApi([], async (post, calls) => {
    for (const [body, authorized, status, code] of [
      [{ messages: [{ role: 'user', content: 'hello' }] }, false, 401, 'invalid_api_key'],
      ['{', true, 400, 'invalid_json'],
      [{ messages: [] }, true, 400, 'messages_required'],
      [{ messages: [{ role: 'user', content: '' }] }, true, 400, 'empty_message'],
    ]) {
      const result = await post(body, authorized);
      assert.equal(result.status, status);
      assert.equal(JSON.parse(result.text).error.code, code);
    }
    assert.equal(calls.length, 0);
  });
});

for (const stream of [false, true]) {
  test(`current API channel preserves original result_unknown (stream=${stream})`, async () => {
    await withApi([{ type: 'error', code: 'result_unknown', message: 'original outcome is unknown' }], async (post, calls) => {
      const result = await post({ messages: [{ role: 'user', content: 'original input' }], stream });
      assert.equal(result.status, stream ? 200 : 500);
      const frames = stream ? result.text.split('\n').filter(line => line.startsWith('data: '))
        .map(line => JSON.parse(line.slice(6))) : [JSON.parse(result.text)];
      assert.deepEqual(frames.map(frame => frame.error), [
        { code: 'result_unknown', message: 'original outcome is unknown', type: 'server_error' },
      ]);
      assert.equal(frames.some(frame => frame.choices?.some(choice => choice.finish_reason === 'stop')), false);
      assert.equal(calls.length, 1);
    });
  });
}

async function withHost(response, run) {
  const calls = [];
  const principals = [];
  const failures = [];
  const server = createServer((request, reply) => {
    void handlePublicHostHttpRequest(request, reply, { token: 'local-wire', resolve(value) {
      principals.push(value);
      return { operations: ['list_tools', 'model_stream', 'private_operation'], async call(...args) {
        calls.push(args);
        return response;
      } };
    } }).catch(error => { failures.push(error); reply.destroy(); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = async (body, { path = 'call', token = 'local-wire', method = 'POST' } = {}) => {
    const result = await fetch(origin + '/api/module-host/' + path, { method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) });
    return { status: result.status, headers: result.headers, text: await result.text() };
  };
  try { await run(post, calls, principals); assert.deepEqual(failures, []); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('current public-host rejects malformed requests and unavailable operations before call', async () => {
  await withHost({ status: 200, body: {} }, async (post, calls, principals) => {
    const valid = { principal, operation: 'list_tools', input: {} };
    for (const [body, options, status, code] of [
      [valid, { token: 'wrong' }, 401, 'PUBLIC_HOST_TRANSPORT_UNAUTHORIZED'],
      [valid, { method: 'GET' }, 405, 'PUBLIC_HOST_METHOD_NOT_ALLOWED'],
      ['{', {}, 400, 'PUBLIC_HOST_INPUT_INVALID'],
      [{ ...valid, principal: { ...principal, actorUserId: '' } }, {}, 400, 'PUBLIC_HOST_PRINCIPAL_REQUIRED'],
      [{ ...valid, operation: 'private_operation' }, {}, 409, 'PILOTDECK_HOST_CAPABILITY_UNAVAILABLE'],
      [{ ...valid, operation: 'unknown_operation' }, {}, 409, 'PILOTDECK_HOST_CAPABILITY_UNAVAILABLE'],
      [{ ...valid, input: [] }, {}, 400, 'PUBLIC_HOST_INPUT_INVALID'],
      [{ ...valid, input: { tenantId: 'foreign' } }, {}, 400, 'PUBLIC_SCOPE_OVERRIDE'],
    ]) {
      const result = await post(body, options);
      assert.equal(result.status, status);
      assert.equal(JSON.parse(result.text).code, code);
    }
    const described = await post({ principal }, { path: 'describe' });
    assert.deepEqual(JSON.parse(described.text), { operations: ['list_tools', 'model_stream'] });
    assert.equal(calls.length, 0);
    assert.equal(principals.length, 5);
  });
});

test('current public-host preserves selected principal input status body and allowed headers', async () => {
  const body = { items: [], completeness: 'unknown', extension: { preserved: true } };
  await withHost({ status: 207, body, headers: { 'content-type': 'application/json', etag: 'original-revision',
    'retry-after': '9', 'x-request-id': 'original-request', 'x-private-provider': 'local-only' } }, async (post, calls, principals) => {
    const input = { extension: { optional: true } };
    const result = await post({ principal: { ...principal, ignored: 'extra' }, operation: 'list_tools', input });
    assert.equal(result.status, 207);
    assert.deepEqual(JSON.parse(result.text), body);
    assert.equal(result.headers.get('etag'), 'original-revision');
    assert.equal(result.headers.get('retry-after'), '9');
    assert.equal(result.headers.get('x-request-id'), 'original-request');
    assert.equal(result.headers.get('x-private-provider'), null);
    assert.deepEqual(principals, [principal]);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].slice(0, 2), ['list_tools', input]);
    assert.deepEqual(calls[0][2].principal, principal);
  });
});

test('current public-host frames NDJSON objects once and preserves existing wire bytes', async () => {
  const event = { type: 'extension_event', completeness: 'unknown', detail: { optional: true } };
  const existing = '{"type":"existing"}\n';
  const bytes = new TextEncoder().encode('{"type":"bytes"}\n');
  await withHost({ status: 200, headers: { 'content-type': 'application/x-ndjson' },
    body: (async function* () { yield event; yield existing; yield bytes; })() }, async (post, calls) => {
    const result = await post({ principal, operation: 'model_stream', input: { requestId: 'original-request' } });
    assert.equal(result.status, 200);
    assert.equal(result.text, JSON.stringify(event) + '\n' + existing + new TextDecoder().decode(bytes));
    assert.equal(calls.length, 1);
  });
});
