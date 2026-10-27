import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

function gate() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function fixture({ start, requestError } = {}) {
  const handlers = new Map(), requests = [], writes = []; let callback;
  const source = readFileSync('ui/server/routes/plugins.js', 'utf8').replace(/^import .*?;\n/gms, '').replace('export default router;', ';router;');
  const router = { get() {}, put() {}, post() {}, delete() {}, all(route, handler) { handlers.set(route, handler); } };
  runInNewContext(source, { express: { Router: () => router }, path, Buffer, console: { error() {} }, logUiServerCatch() {},
    getPluginPort: () => start ? undefined : 12345, scanPlugins: () => [{ name: 'fixture', dirName: 'fixture', server: {}, enabled: true }], getPluginsDir: () => '/fixture/plugins',
    startPluginServer: start, getPluginsConfig: () => ({}),
    http: { request(options, onResponse) { if (requestError) throw requestError; callback = onResponse; const request = Object.assign(new EventEmitter(), { destroyed: false, end() {}, write() {}, setHeader() {}, destroy() { this.destroyed = true; } }); requests.push(request); return request; } },
  });
  const req = Object.assign(new EventEmitter(), { params: { name: 'fixture', 0: 'echo' }, headers: {}, method: 'GET', url: '/fixture/rpc/echo', aborted: false });
  const res = Object.assign(new EventEmitter(), { destroyed: false, writableEnded: false, headersSent: false,
    status(code) { writes.push(['status', code]); return this; }, json(body) { writes.push(['json', body]); this.writableEnded = true; this.emit('finish'); return this; },
    writeHead(...args) { writes.push(['head', ...args]); this.headersSent = true; }, end() { writes.push(['end']); this.writableEnded = true; this.emit('finish'); },
  });
  const response = () => Object.assign(new EventEmitter(), { statusCode: 200, headers: {}, destroyed: false, pipe() { writes.push(['pipe']); }, destroy() { this.destroyed = true; } });
  return { req, res, requests, writes, response, respond: value => callback(value), run: () => handlers.get('/:name/rpc/*')(req, res) };
}
const retired = f => { assert.equal(f.req.listenerCount('aborted'), 0); for (const event of ['close', 'error', 'finish']) assert.equal(f.res.listenerCount(event), 0); };

for (const outcome of ['resolve', 'reject']) test(`Plugin proxy disconnected during lazy start seals late ${outcome}`, async () => {
  const pending = gate(); const f = fixture({ start: () => pending.promise }); const running = f.run();
  f.res.destroyed = true; f.res.emit('close'); if (outcome === 'resolve') pending.resolve(12345); else pending.reject(new Error('original start'));
  await running; assert.equal(f.requests.length, 0); assert.deepEqual(f.writes, []); retired(f);
});

for (const event of ['aborted', 'close', 'error']) test(`Plugin proxy ${event} destroys admitted request and active response`, async () => {
  const f = fixture(); await f.run(); const upstream = f.response(); f.respond(upstream); f.writes.length = 0;
  if (event === 'aborted') { f.req.aborted = true; f.req.emit(event); } else f.res.emit(event, new Error('transport'));
  assert.equal(f.requests[0].destroyed, true); assert.equal(upstream.destroyed, true); assert.deepEqual(f.writes, []); retired(f);
});

test('Plugin proxy disconnected before response refuses late headers and original request error', async () => {
  const f = fixture(); await f.run(); f.res.destroyed = true; f.res.emit('close');
  const upstream = f.response(); f.respond(upstream); f.requests[0].emit('error', new Error('late failure'));
  assert.equal(upstream.destroyed, true); assert.deepEqual(f.writes, []); retired(f);
});

test('Plugin proxy ordinary request failure emits one original error response and retires listeners', async () => {
  const f = fixture(); await f.run(); f.requests[0].emit('error', new Error('original request'));
  assert.equal(f.writes[0][1], 502); assert.equal(f.writes[1][1].details, 'original request'); retired(f);
});

test('Plugin proxy already disconnected request never acquires upstream', async () => {
  const f = fixture(); f.req.aborted = true; await f.run(); assert.equal(f.requests.length, 0); assert.deepEqual(f.writes, []); retired(f);
});

test('Plugin proxy synchronous request acquisition failure retains original error and releases listeners', async () => {
  const f = fixture({ requestError: new Error('original acquisition') }); await f.run();
  assert.equal(f.writes[0][1], 502); assert.equal(f.writes[1][1].details, 'original acquisition'); retired(f);
});

for (const event of ['error', 'aborted']) test(`Plugin proxy upstream ${event} ends response once and retires owned transport`, async () => {
  const f = fixture(); await f.run(); const upstream = f.response(); f.respond(upstream); f.writes.length = 0;
  upstream.emit(event, new Error('upstream failure'));
  assert.equal(f.writes.filter(write => write[0] === 'end').length, 1);
  assert.equal(upstream.destroyed, true); assert.equal(f.requests[0].destroyed, true); retired(f);
});
