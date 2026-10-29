import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { networkFetch, networkFetchBytes, networkFetchJson } from '../../src/network/fetch.js';
import { streamModel } from '../../src/model/streaming/streamModel.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const frame = text => `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text }, finish_reason: null }] })}\n\n`;
const terminal = `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`;
const request = { provider: 'local', model: 'local', messages: [{ role: 'user', content: [{ type: 'text', text: 'local fixture' }] }] };

async function fixture(handler) {
  let requests = 0;
  const server = createServer((req, res) => { requests++; req.resume(); handler(req, res); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, requests: () => requests,
    async close() { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); } };
}

function config(url) {
  return { providers: { local: { id: 'local', protocol: 'openai', url: `${url}/v1`, apiKey: 'local-only',
    timeoutMs: 20, retry: { streamMaxRetries: 2, streamIdleTimeoutMs: 120, baseDelayMs: 1 },
    models: { local: { id: 'local', capabilities: { supportsStreaming: true }, multimodal: { input: ['text'] } } } } } };
}

async function events(url, options = {}) {
  const result = [];
  for await (const event of streamModel(request, config(url), options)) result.push(event);
  return result;
}

test('raw Response hands body ownership to its consumer after headers without a later fetch deadline', { timeout: 5000 }, async () => {
  let response;
  const local = await fixture((_req, res) => { response = res; res.writeHead(200); res.write('first'); });
  const parent = new AbortController();
  try {
    const raw = await networkFetch(local.url, {}, { timeoutMs: 200, signal: parent.signal, retry: { maxRetries: 2 } });
    const reader = raw.body.getReader();
    assert.equal(new TextDecoder().decode((await reader.read()).value), 'first');
    let settled = false;
    const pending = reader.read().then(value => { settled = true; return value; });
    parent.abort(new Error('after header handoff'));
    await wait(300);
    assert.equal(settled, false, 'raw fetch budget ends at headers; it must not be advertised as body coverage');
    response.end('last');
    assert.equal(new TextDecoder().decode((await pending).value), 'last');
    assert.equal((await reader.read()).done, true);
    reader.releaseLock();
    assert.equal(local.requests(), 1);
  } finally { await local.close(); }
});

for (const [name, consume] of [['bytes', networkFetchBytes], ['JSON', networkFetchJson]]) {
  test(`${name} consumer keeps the original budget through held real HTTP body without retry`, { timeout: 5000 }, async () => {
    const local = await fixture((_req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.write('{"held":'); });
    try {
      await assert.rejects(consume(local.url, {}, { timeoutMs: 120, retry: { maxRetries: 2, baseDelayMs: 1 } }), { code: 'network_timeout' });
      assert.equal(local.requests(), 1);
    } finally { await local.close(); }
  });
}

test('live SSE yields content before HTTP completion and renews idle budget across a longer stream', { timeout: 5000 }, async () => {
  let release;
  const released = new Promise(resolve => { release = resolve; });
  let complete = false;
  let timer;
  const local = await fixture((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(frame('first'));
    timer = setInterval(() => res.write(': heartbeat\n\n'), 30);
    released.then(() => { clearInterval(timer); complete = true; res.end(frame('last') + terminal); });
  });
  try {
    const iterator = streamModel(request, config(local.url))[Symbol.asyncIterator]();
    const received = [];
    while (!received.some(event => event.type === 'text_delta')) {
      const next = await iterator.next();
      assert.equal(next.done, false); received.push(next.value);
    }
    assert.equal(complete, false);
    await wait(300);
    release();
    while (true) { const next = await iterator.next(); if (next.done) break; received.push(next.value); }
    assert.equal(received.filter(event => event.type === 'text_delta').map(event => event.text).join(''), 'firstlast');
    assert.equal(received.filter(event => event.type === 'message_end').length, 1);
    assert.equal(received.some(event => event.type === 'error'), false);
    assert.equal(local.requests(), 1);
  } finally { clearInterval(timer); release(); await local.close(); }
});

test('live SSE idle after delivered content is incomplete and never resent', { timeout: 5000 }, async () => {
  const local = await fixture((_req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(frame('kept')); });
  try {
    const received = await events(local.url);
    assert.equal(received.filter(event => event.type === 'text_delta').map(event => event.text).join(''), 'kept');
    assert.equal(received.filter(event => event.type === 'error').length, 1);
    assert.equal(received.some(event => event.type === 'message_end'), false);
    assert.equal(local.requests(), 1);
  } finally { await local.close(); }
});

test('live SSE parent abort after content closes the active consumer without resend', { timeout: 5000 }, async () => {
  const local = await fixture((_req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(frame('kept')); });
  const parent = new AbortController();
  const received = [];
  let failure;
  try {
    try {
      for await (const event of streamModel(request, config(local.url), { signal: parent.signal })) {
        received.push(event);
        if (event.type === 'text_delta') parent.abort(new Error('local stream cancelled'));
      }
    } catch (error) { failure = error; }
    assert.ok(failure);
    assert.equal(received.some(event => event.type === 'text_delta'), true);
    assert.equal(received.some(event => event.type === 'message_end'), false);
    assert.equal(local.requests(), 1);
  } finally { await local.close(); }
});

test('live SSE socket interruption preserves delivered content and emits no completion or retry', { timeout: 5000 }, async () => {
  const local = await fixture((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(frame('kept'), () => setTimeout(() => res.destroy(), 30));
  });
  try {
    const received = [];
    let failure;
    try {
      for await (const event of streamModel(request, config(local.url))) received.push(event);
    } catch (error) { failure = error; }
    assert.equal(received.filter(event => event.type === 'text_delta').map(event => event.text).join(''), 'kept');
    assert.equal(received.some(event => event.type === 'message_end'), false);
    assert.equal(local.requests(), 1);
    const canonical = received.find(event => event.type === 'error')?.error ?? failure?.error;
    assert.equal(canonical?.code, 'RESULT_UNKNOWN', `admitted stream termination must preserve uncertainty; actual ${failure?.name}: ${failure?.message}`);
    assert.equal(canonical.retryable, false);
    assert.equal(canonical.streamInterruption?.phase, 'text');
  } finally { await local.close(); }
});
