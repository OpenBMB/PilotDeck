import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { createServer } from 'node:http';
import { waitForSopHealth as nativeHealth } from '../../ui/server/localSopRuntime.mjs';

const file = 'ui/server/localSopRuntime.mjs';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const compiled = ast.statements.filter(node => !ts.isImportDeclaration(node)).map(node => node.getText(ast).replace(/^export /, ''))
  .join('\n').replaceAll('import.meta.url', JSON.stringify('file:///controlled/ui/server/localSopRuntime.mjs'));
const flush = () => new Promise(resolve => setImmediate(resolve));
const healthy = () => ({ ok: true, json: async () => ({ status: 'ok', contract: 'sop.lifecycle/v3', state: { ownership: 'runtime' } }) });
function fixture() {
  let now = 0, sequence = 0;
  const timers = new Map(), requests = [];
  const api = vm.runInNewContext(compiled + '\n({waitForSopHealth});', {
    resolve: () => '/controlled', dirname: () => '/controlled', fileURLToPath: () => '/controlled',
    process: { argv: [], env: {} }, Date: { now: () => now }, AbortController,
    AbortSignal: { any: AbortSignal.any.bind(AbortSignal), timeout(ms) {
      const controller = new AbortController(); requests.push({ ms, controller }); return controller.signal;
    } },
    setTimeout(callback, ms) { const id = ++sequence; timers.set(id, { callback, ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    delay(ms, _value, { signal } = {}) {
      return new Promise((resolve, reject) => {
        signal?.throwIfAborted();
        const id = ++sequence;
        const abort = () => { timers.delete(id); reject(signal.reason); };
        timers.set(id, { ms, callback() { signal?.removeEventListener('abort', abort); resolve(); } });
        signal?.addEventListener('abort', abort, { once: true });
      });
    },
  });
  return { ...api, timers, requests, advance(ms) { now += ms; },
    tick() { const [id, timer] = [...timers][0] ?? []; assert.ok(timer, 'pending timer'); timers.delete(id); now += timer.ms; timer.callback(); } };
}

for (const stage of ['headers', 'body']) test(`SOP caller abort interrupts held ${stage} with exact reason and no retry`, async () => {
  const f = fixture(), controller = new AbortController(), reason = new Error('caller stopped'); let calls = 0, settled = false, received;
  const pending = f.waitForSopHealth('http://controlled', { signal: controller.signal, request: async (_url, { signal }) => {
    calls++; received = signal;
    const hold = () => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    return stage === 'headers' ? hold() : { ok: true, json: hold };
  } });
  const observed = pending.then(value => { settled = true; return { value }; }, error => { settled = true; return { error }; });
  await flush(); controller.abort(reason); await flush();
  try { assert.equal(received.aborted, true); assert.equal(settled, true); assert.equal((await observed).error, reason); assert.equal(calls, 1); }
  finally {
    if (!settled) { for (const row of f.requests) row.controller.abort(reason); await flush(); if (f.timers.size) f.tick(); await observed; }
  }
});

test('SOP remaining total deadline bounds request signal and does not add retry sleep', async () => {
  const f = fixture(); let calls = 0;
  const pending = f.waitForSopHealth('http://controlled', { timeoutMs: 25, request: async (_url, { signal }) => {
    calls++; return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  } });
  const observed = pending.catch(error => error);
  await flush();
  try { assert.equal(f.requests[0].ms, 25); }
  finally { f.advance(25); f.requests[0].controller.abort(new Error('deadline')); await flush(); if (f.timers.size) f.tick(); await observed; }
  assert.match((await observed).message, /health check timed out/); assert.equal(calls, 1); assert.equal(f.timers.size, 0);
});

test('SOP abort interrupts pending retry delay without another request', async () => {
  const f = fixture(), controller = new AbortController(), reason = new Error('sleep stopped'); let calls = 0, settled = false;
  const pending = f.waitForSopHealth('http://controlled', { signal: controller.signal, request: async () => { calls++; return { ok: false, json: async () => ({}) }; } });
  const observed = pending.catch(error => { settled = true; return error; });
  await flush(); assert.equal(f.timers.size, 1); controller.abort(reason); await flush();
  try { assert.equal(settled, true); assert.equal(f.timers.size, 0); }
  finally { if (f.timers.size) f.tick(); await observed; }
  assert.equal(await observed, reason); assert.equal(calls, 1);
});

test('SOP already-aborted admission performs no request', async () => {
  const f = fixture(), controller = new AbortController(), reason = new Error('preabort'); controller.abort(reason);
  await assert.rejects(f.waitForSopHealth('http://controlled', { signal: controller.signal, request() { assert.fail('preabort request'); } }), error => error === reason);
});

test('SOP original matching healthy response succeeds without retry and preserves object', async () => {
  const f = fixture(), response = healthy(), value = await response.json(); response.json = async () => value;
  assert.equal(await f.waitForSopHealth('http://controlled', { request: async () => response }), value);
  assert.equal(f.timers.size, 0); assert.equal(f.requests[0].ms, 1000);
});

test('SOP wrong contract and ownership retry before accepting original healthy response', async () => {
  const f = fixture(); let calls = 0;
  const pending = f.waitForSopHealth('http://controlled', { request: async () => {
    calls++; return calls === 1 ? { ok: true, json: async () => ({ status: 'ok', contract: 'sop.lifecycle/v4', state: { ownership: 'runtime' } }) }
      : calls === 2 ? { ok: true, json: async () => ({ status: 'ok', contract: 'sop.lifecycle/v3', state: { ownership: 'host' } }) } : healthy();
  } });
  await flush(); f.tick(); await flush(); f.tick(); await pending;
  assert.equal(calls, 3); assert.equal(f.timers.size, 0);
});

test('SOP delayed healthy response after total deadline cannot publish readiness', async () => {
  const f = fixture();
  await assert.rejects(f.waitForSopHealth('http://controlled', { timeoutMs: 10, request: async () => {
    f.advance(11); return healthy();
  } }), /health check timed out/);
});

for (const stage of ['headers', 'body']) test(`Native loopback SOP held ${stage} observes caller abort`, { timeout: 3000 }, async t => {
  let enter;
  const entered = new Promise(resolve => { enter = resolve; });
  const server = createServer((_req, res) => {
    if (stage === 'body') { res.writeHead(200, { 'content-type': 'application/json' }); res.write('{'); }
    enter();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const controller = new AbortController(), failure = new Error('native caller stopped');
  const pending = nativeHealth(`http://127.0.0.1:${server.address().port}`, { signal: controller.signal });
  const observed = pending.catch(error => error);
  await entered; controller.abort(failure); assert.equal(await observed, failure);
});

test('Native SOP timer delay abort retains exact caller reason', async () => {
  const controller = new AbortController(), failure = new Error('native delay stopped');
  let enter;
  const entered = new Promise(resolve => { enter = resolve; });
  const pending = nativeHealth('http://controlled', { signal: controller.signal, request: async () => {
    enter(); return { ok: false, json: async () => ({}) };
  } });
  const observed = pending.catch(error => error);
  await entered; await flush(); controller.abort(failure);
  assert.equal(await observed, failure);
});
