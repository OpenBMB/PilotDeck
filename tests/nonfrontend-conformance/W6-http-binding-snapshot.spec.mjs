import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

const identity = slot => ({ protocolVersion: '2.0', implementationId: slot, contract: `${slot}/v1`,
  transport: 'module-http-v2', methods: ['execute'] });

async function fixture(hold = false, methods = ['execute']) {
  const entered = gate(); const release = gate(); const requests = [];
  const server = createServer(async (request, response) => {
    const slot = request.url.split('/')[1];
    requests.push({ method: request.method, path: request.url });
    if (request.method === 'GET') {
      entered.release(); if (hold) await release.promise;
      response.writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ ...identity(slot), methods }));
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ kind: 'response',
      messageId: 'peer', inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload: { slot } }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  const binding = slot => ({ enabled: true, ...identity(slot), endpoint: `${endpoint}/${slot}/`,
    manifestPath: 'manifest', callPath: 'call', timeoutMs: 3000 });
  return { entered, release, requests, binding, async close() {
    release.release(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  } };
}

test('HTTP existing client retains selected binding and cold replacement selects new binding', async () => {
  const f = await fixture();
  try {
    const binding = f.binding('original'); const client = new HttpModuleClient(binding);
    Object.assign(binding, f.binding('replacement'));
    const old = await client.call({ requestId: 'old', payload: {} });
    const next = await new HttpModuleClient(binding).call({ requestId: 'new', payload: {} });
    assert.equal(old.payload.slot, 'original'); assert.equal(next.payload.slot, 'replacement');
    assert.deepEqual(f.requests.map(row => row.path),
      ['/original/manifest', '/original/call', '/replacement/manifest', '/replacement/call']);
    console.log('W6_HTTP_BINDING_COLD ' + JSON.stringify({ old: old.payload.slot, next: next.payload.slot, requests: f.requests }));
  } finally { await f.close(); }
});

test('HTTP held discovery retains original identity and POST route after caller binding mutation', async () => {
  const f = await fixture(true); let pending;
  try {
    const binding = f.binding('original'); const client = new HttpModuleClient(binding);
    pending = client.call({ requestId: 'held', payload: {} }).then(value => ({ value }), error => ({ error }));
    await f.entered.promise; Object.assign(binding, f.binding('replacement')); f.release.release();
    const result = await pending;
    assert.ok('value' in result, result.error?.message);
    assert.equal(result.value.payload.slot, 'original');
    assert.deepEqual(f.requests.map(row => row.path), ['/original/manifest', '/original/call']);
    assert.equal((await client.manifest()).implementationId, 'original');
    console.log('W6_HTTP_BINDING_HELD ' + JSON.stringify({ slot: result.value.payload.slot, requests: f.requests }));
  } finally { f.release.release(); await pending; await f.close(); }
});

test('HTTP required methods cannot be removed through caller array while discovery waits', async () => {
  const f = await fixture(true, []); let pending;
  try {
    const binding = f.binding('original'); const client = new HttpModuleClient(binding);
    pending = client.call({ requestId: 'missing-method', payload: {} }).then(value => ({ value }), error => ({ error }));
    await f.entered.promise; binding.methods.splice(0); f.release.release();
    const result = await pending;
    assert.ok('error' in result, 'Missing originally required method must refuse dispatch.');
    assert.equal(result.error.code, 'MODULE_PROTOCOL_INCOMPATIBLE');
    assert.equal(result.error.message, "Module manifest does not provide required method 'execute'.");
    assert.deepEqual(f.requests, [{ method: 'GET', path: '/original/manifest' }]);
    assert.deepEqual(binding.methods, []);
    console.log('W6_HTTP_BINDING_METHODS ' + JSON.stringify({ code: result.error.code, message: result.error.message,
      callerMethods: binding.methods, requests: f.requests }));
  } finally { f.release.release(); await pending; await f.close(); }
});
