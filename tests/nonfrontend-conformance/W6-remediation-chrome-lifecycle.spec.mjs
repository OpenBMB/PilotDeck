import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import ts from 'typescript';

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture(fetchImpl) {
  const source = readFileSync('ui/server/utils/globalChrome.js', 'utf8');
  const ast = ts.createSourceFile('globalChrome.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const compiled = ast.statements.filter(node => !ts.isImportDeclaration(node)).map(node => node.getText(ast).replace(/^export /, '')).join('\n');
  const timeouts = new Map(), intervals = new Map(); let sequence = 0, spawned = 0, kills = 0, removes = 0;
  const environment = {};
  const api = vm.runInNewContext(compiled + '\n({isCDPHealthy,getChromeMajorFromCDP,startChromeHealthCheck,stopChromeHealthCheck,shutdownGlobalChrome,ensureCDPUrl,ensureGlobalChrome});', {
    join, homedir: () => '/controlled/unopened', AbortController,
    console: { log() {}, warn() {}, error() {} }, logUiServerCatch() {},
    process: { env: environment, platform: 'darwin', pid: 999999, kill() { kills++; } },
    setTimeout(callback, ms) { const timer = { id: ++sequence, ms, unref() {} }; timeouts.set(timer, callback); return timer; },
    clearTimeout(timer) { timeouts.delete(timer); },
    setInterval(callback, ms) { const timer = { id: ++sequence, ms, unref() {} }; intervals.set(timer, callback); return timer; },
    clearInterval(timer) { intervals.delete(timer); },
    fetch: fetchImpl,
    createConnection() { const socket = new EventEmitter(); socket.setTimeout = () => {}; socket.destroy = () => {}; queueMicrotask(() => socket.emit('error', new Error('controlled closed port'))); return socket; },
    fs: { existsSync: path => path.includes('/Applications/'), mkdirSync() {}, writeFileSync() {}, readFileSync() { return '{"pid":999999}'; }, unlinkSync() { removes++; } },
    spawn() { spawned++; const child = new EventEmitter(); child.pid = 888888; child.unref = () => {}; child.kill = () => { kills++; }; return child; },
    execSync() { return ''; },
  });
  return { ...api, timeouts, intervals, environment, spawned: () => spawned, kills: () => kills, removes: () => removes,
    tick: () => [...intervals.values()][0]() };
}

test('Chrome health request releases its deadline after fetch rejection', async () => {
  const f = fixture(async () => { throw new Error('controlled failure'); });
  assert.equal(await f.isCDPHealthy(), false);
  assert.equal(f.timeouts.size, 0, 'failed health fetch cannot retain15s abort timer');
});

test('Chrome version request keeps deadline through body and releases it after rejection', async () => {
  const body = deferred(), entered = deferred();
  const f = fixture(async () => ({ ok: true, json() { entered.resolve(); return body.promise; } }));
  const pending = f.getChromeMajorFromCDP();
  await entered.promise;
  try { assert.equal(f.timeouts.size, 1, 'version body remains inside3s deadline'); }
  finally { body.reject(new Error('controlled body failure')); await pending; }
  assert.equal(f.timeouts.size, 0);
});

test('Chrome version request releases deadline after header rejection', async () => {
  const f = fixture(async () => { throw new Error('controlled failure'); });
  assert.equal(await f.getChromeMajorFromCDP(), 0);
  assert.equal(f.timeouts.size, 0);
});

test('Stopped Chrome health generation cannot restart from its third late failure', async () => {
  const gate = deferred(); let calls = 0;
  const f = fixture(async () => { calls++; return calls <= 2 ? { ok: false } : calls === 3 ? gate.promise : { ok: true }; });
  f.startChromeHealthCheck();
  await f.tick(); await f.tick();
  const pending = f.tick();
  f.stopChromeHealthCheck();
  gate.resolve({ ok: false }); await pending;
  assert.equal(calls, 3, 'retired health callback must not enter restart health loop');
  assert.equal(f.spawned(), 0);
  assert.equal(f.intervals.size, 0);
});

test('One Chrome health generation never overlaps its pending probe', async () => {
  const gate = deferred(); let calls = 0;
  const f = fixture(async () => { calls++; return gate.promise; });
  f.startChromeHealthCheck();
  const first = f.tick(), second = f.tick();
  try { assert.equal(calls, 1, 'interval cannot overlap active probe'); }
  finally { f.stopChromeHealthCheck(); gate.resolve({ ok: true }); await Promise.all([first, second]); }
});

test('Chrome shutdown fences an admitted lazy initializer after health settles', async () => {
  const gate = deferred(); let calls = 0;
  const f = fixture(async () => { calls++; return gate.promise; });
  const pending = f.ensureCDPUrl();
  await flush();
  f.shutdownGlobalChrome();
  gate.resolve({ ok: true, json: async () => ({ Browser: 'Chrome/146.0' }) });
  assert.equal(await pending, null, 'retired initializer cannot publish CDP after shutdown');
  assert.equal(calls, 1, 'retired initializer cannot start version discovery');
  assert.equal(f.environment.CDP_URL, undefined);
  assert.equal(f.intervals.size, 0);
});

test('Chrome version body observes its original deadline abort', async () => {
  let bodyEntered;
  const entered = deferred();
  const f = fixture(async (_url, { signal }) => ({ ok: true, json() {
    bodyEntered = true; entered.resolve();
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  } }));
  const pending = f.getChromeMajorFromCDP();
  await entered.promise; assert.equal(bodyEntered, true);
  assert.equal(f.timeouts.size, 1);
  [...f.timeouts.values()][0]();
  assert.equal(await pending, 0);
  assert.equal(f.timeouts.size, 0);
});

test('Chrome current initializer coalesces callers, publishes compatible version and reuses healthy URL', async () => {
  const gate = deferred(); let calls = 0;
  const f = fixture(async () => { calls++; return calls === 1 ? gate.promise : { ok: true, json: async () => ({ Browser: 'Chrome/146.0' }) }; });
  const first = f.ensureCDPUrl(), second = f.ensureCDPUrl();
  assert.equal(calls, 1);
  gate.resolve({ ok: true });
  assert.deepEqual(await Promise.all([first, second]), ['http://127.0.0.1:9222', 'http://127.0.0.1:9222']);
  assert.equal(calls, 2);
  assert.equal(f.intervals.size, 1);
  assert.equal(await f.ensureCDPUrl(), 'http://127.0.0.1:9222');
  assert.equal(calls, 3);
  f.shutdownGlobalChrome();
  assert.equal(f.timeouts.size, 0); assert.equal(f.intervals.size, 0);
});

test('Chrome incompatible version preserves original no-publication policy', async () => {
  const f = fixture(async () => ({ ok: true, json: async () => ({ Browser: 'Chrome/147.0' }) }));
  assert.equal(await f.ensureCDPUrl(), null);
  assert.equal(f.environment.CDP_URL, undefined);
  assert.equal(f.intervals.size, 0); assert.equal(f.timeouts.size, 0);
});

test('Chrome shutdown retires old initializer without clearing the next initializer', async () => {
  const oldGate = deferred(), newGate = deferred(); let calls = 0;
  const f = fixture(async () => { calls++; return calls === 1 ? oldGate.promise : calls === 2 ? newGate.promise : { ok: true, json: async () => ({ Browser: 'Chrome/146.0' }) }; });
  const old = f.ensureCDPUrl(); f.shutdownGlobalChrome();
  const next = f.ensureCDPUrl();
  oldGate.resolve({ ok: true }); assert.equal(await old, null);
  const concurrent = f.ensureCDPUrl();
  assert.equal(calls, 2, 'retired finalizer cannot clear replacement admission');
  newGate.resolve({ ok: true });
  assert.deepEqual(await Promise.all([next, concurrent]), ['http://127.0.0.1:9222', 'http://127.0.0.1:9222']);
  assert.equal(calls, 3); assert.equal(f.intervals.size, 1);
  f.shutdownGlobalChrome();
});

test('Chrome controlled fresh launch waits readiness and shutdown signals only acquired child', async () => {
  let calls = 0;
  const f = fixture(async () => ({ ok: ++calls > 1 }));
  assert.equal(await f.ensureGlobalChrome(), 'http://127.0.0.1:9222');
  assert.equal(f.spawned(), 1);
  f.shutdownGlobalChrome(); assert.equal(f.kills(), 1);
  f.shutdownGlobalChrome(); assert.equal(f.kills(), 1);
  assert.equal(f.timeouts.size, 0);
});

test('Chrome shutdown during version body cannot publish a late compatible result', async () => {
  const body = deferred(), entered = deferred(); let calls = 0;
  const f = fixture(async () => ({ ok: true, json() { calls++; entered.resolve(); return body.promise; } }));
  const pending = f.ensureCDPUrl(); await entered.promise;
  f.shutdownGlobalChrome(); body.resolve({ Browser: 'Chrome/146.0' });
  assert.equal(await pending, null); assert.equal(calls, 1);
  assert.equal(f.environment.CDP_URL, undefined); assert.equal(f.intervals.size, 0); assert.equal(f.timeouts.size, 0);
});

test('Chrome shutdown during launched-child readiness refuses late success', async () => {
  const ready = deferred(), entered = deferred(); let calls = 0;
  const f = fixture(async () => { calls++; if (calls === 1) return { ok: false }; entered.resolve(); return ready.promise; });
  const pending = f.ensureGlobalChrome(); await entered.promise;
  assert.equal(f.spawned(), 1); f.shutdownGlobalChrome();
  ready.resolve({ ok: true }); assert.equal(await pending, null);
  assert.equal(f.kills(), 1); assert.equal(calls, 2); assert.equal(f.timeouts.size, 0);
});

test('Chrome health restart already awaiting readiness cannot republish after stop', async () => {
  const ready = deferred(), entered = deferred(); let calls = 0;
  const f = fixture(async () => { calls++; if (calls <= 3) return { ok: false }; entered.resolve(); return ready.promise; });
  f.startChromeHealthCheck(); await f.tick(); await f.tick();
  const restarting = f.tick(); await entered.promise;
  assert.equal(f.spawned(), 1); f.stopChromeHealthCheck(); ready.resolve({ ok: true }); await restarting;
  assert.equal(f.environment.CDP_URL, undefined); assert.equal(f.intervals.size, 0);
  f.shutdownGlobalChrome(); assert.equal(f.kills(), 1);
});

test('Chrome current third health failure retains existing restart and publication', async () => {
  let calls = 0;
  const f = fixture(async () => ({ ok: ++calls > 3 }));
  f.startChromeHealthCheck(); await f.tick(); await f.tick(); await f.tick();
  assert.equal(f.spawned(), 1); assert.equal(calls, 4);
  assert.equal(f.environment.CDP_URL, 'http://127.0.0.1:9222');
  assert.equal(f.intervals.size, 1); assert.equal(f.timeouts.size, 0);
  f.shutdownGlobalChrome(); assert.equal(f.kills(), 1);
});
