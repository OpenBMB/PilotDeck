import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const record = status => ({ uploadId: 'original', projectKey: '/project', status, totalBytes: 1, uploadedBytes: 0 });
function fixture({ subscribeHook, get, write } = {}) {
  const routes = new Map(); let listener; let releases = 0; let nextId = 0;
  const lifecycle = { subscribe(_id, callback) { listener = callback; subscribeHook?.(); return () => { releases++; }; }, get: get ?? (async () => record('created')) };
  const source = readFileSync('ui/server/routes/uploads.js', 'utf8').replace(/^import .*?;\n/gms, '').replaceAll('export default router;', '').replace(/export\s*\{[^}]*\};?/g, '').replaceAll('export ', '');
  const api = runInNewContext(`${source}\n;({createUploadRoutes})`, {
    express: { Router() { return { get(path, ...handlers) { routes.set(path, handlers.at(-1)); }, post() {}, delete() {} }; } },
    multer: () => ({ any() {} }), rateLimit() {}, ipKeyGenerator() {}, UploadStore: class {},
    readUploadLimits: () => ({}), setInterval: () => ({ unref() {} }), logUiServerCatch() {}, console: { warn() {} },
  });
  api.createUploadRoutes(lifecycle);
  const req = Object.assign(new EventEmitter(), { params: { uploadId: 'original' }, id: 'request' });
  const writes = []; const res = Object.assign(new EventEmitter(), { headersSent: false, destroyed: false, writableEnded: false,
    status(value) { writes.push(['status', value]); return this; }, setHeader(...args) { writes.push(['header', ...args]); },
    flushHeaders() { this.headersSent = true; }, write(value) { writes.push(['write', value]); return write?.(value) ?? true; },
    end() { this.writableEnded = true; writes.push(['end']); this.emit('close'); }, json(value) { writes.push(['json', value]); return this; }, destroy() { this.destroyed = true; this.emit('close'); },
  });
  return { req, res, writes, run: () => routes.get('/:uploadId/events')(req, res), emit: value => listener(value), get releases() { return releases; } };
}
function gate() { let resolve; let reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }

for (const mode of ['request-close', 'response-close', 'response-error']) test(`Upload events ${mode} before snapshot releases subscription and seals late continuation`, async () => {
  const pending = gate(); const f = fixture({ get: () => pending.promise }); const running = f.run();
  if (mode === 'request-close') f.req.emit('close');
  else if (mode === 'response-close') { f.res.destroyed = true; f.res.emit('close'); }
  else f.res.emit('error', new Error('closed transport'));
  assert.equal(f.releases, 1); pending.resolve(record('created')); await running;
  f.emit(record('completed')); assert.deepEqual(f.writes, []); assert.equal(f.releases, 1);
});

test('Upload events disconnect followed by failed snapshot does not write error to closed transport', async () => {
  const pending = gate(); const f = fixture({ get: () => pending.promise }); const running = f.run();
  f.req.emit('close'); pending.reject(new Error('original get')); await running;
  assert.equal(f.releases, 1); assert.deepEqual(f.writes, []);
});

test('Upload events terminal publication releases once and ignores late provider events', async () => {
  const f = fixture(); await f.run(); f.emit(record('completed')); f.emit(record('failed')); f.req.emit('close');
  assert.equal(f.releases, 1); assert.equal(f.writes.filter(item => item[0] === 'write').length, 2);
  assert.equal(f.writes.filter(item => item[0] === 'end').length, 1);
  assert.equal(f.req.listenerCount('close'), 0); assert.equal(f.res.listenerCount('close'), 0); assert.equal(f.res.listenerCount('error'), 0);
});

test('Upload events latest pending publication wins snapshot and original get failure releases', async () => {
  const pending = gate(); const f = fixture({ get: () => pending.promise }); const running = f.run();
  f.emit(record('completed')); pending.resolve(record('created')); await running;
  assert.equal(f.releases, 1); assert.equal(f.writes.filter(item => item[0] === 'write').length, 1);
  assert.match(f.writes.find(item => item[0] === 'write')[1], /upload_completed/);
  const failed = fixture({ get: async () => { throw Object.assign(new Error('missing'), { code: 'UPLOAD_NOT_FOUND' }); } });
  await failed.run(); assert.equal(failed.releases, 1); assert.equal(failed.writes[0][1], 404);
});

test('Upload events synchronous disconnect during subscription releases late acquired handle', async () => {
  let f; let reads = 0;
  f = fixture({ subscribeHook: () => f.req.emit('close'), get: async () => { reads++; return record('created'); } });
  await f.run(); assert.equal(f.releases, 1); assert.equal(reads, 0); assert.deepEqual(f.writes, []);
});

test('Upload events backpressure retains latest snapshot until drain and first terminal seals provider', async () => {
  let writable = false; const f = fixture({ write: () => writable }); await f.run();
  for (let uploadedBytes = 1; uploadedBytes <= 1000; uploadedBytes++) f.emit({ ...record('uploading'), uploadedBytes });
  assert.equal(f.writes.filter(item => item[0] === 'write').length, 1);
  writable = true; f.res.emit('drain');
  assert.equal(f.writes.filter(item => item[0] === 'write').length, 2);
  assert.match(f.writes.filter(item => item[0] === 'write')[1][1], /"uploadedBytes":1000/);
  writable = false; f.emit(record('uploading')); f.emit(record('completed')); f.emit(record('failed'));
  assert.equal(f.releases, 1); assert.equal(f.res.writableEnded, false);
  assert.equal(f.writes.filter(item => item[0] === 'write').length, 3);
  writable = true; f.res.emit('drain');
  const frames = f.writes.filter(item => item[0] === 'write'); assert.equal(frames.length, 4); assert.match(frames[3][1], /upload_completed/);
  assert.equal(f.res.writableEnded, true); assert.equal(f.res.listenerCount('drain'), 0); assert.equal(f.releases, 1);
});

test('Upload events close while blocked drops queued snapshot and drain listener', async () => {
  const f = fixture({ write: () => false }); await f.run(); f.emit(record('completed')); f.req.emit('close'); f.res.emit('drain');
  assert.equal(f.writes.filter(item => item[0] === 'write').length, 1); assert.equal(f.releases, 1);
  assert.equal(f.res.listenerCount('drain'), 0); assert.equal(f.res.writableEnded, false);
});

test('Upload events terminal frame accepted with backpressure still ends once', async () => {
  const f = fixture({ get: async () => record('completed'), write: () => false }); await f.run(); f.res.emit('drain');
  assert.equal(f.writes.filter(item => item[0] === 'write').length, 1); assert.equal(f.writes.filter(item => item[0] === 'end').length, 1);
  assert.equal(f.releases, 1); assert.equal(f.res.listenerCount('drain'), 0);
});

test('Upload events repeated blocked drains retain one latest snapshot and one listener', async () => {
  const f = fixture({ write: () => false }); await f.run();
  for (let uploadedBytes = 1; uploadedBytes <= 3; uploadedBytes++) {
    f.emit({ ...record('uploading'), uploadedBytes });
    assert.equal(f.res.listenerCount('drain'), 1); f.res.emit('drain'); assert.equal(f.res.listenerCount('drain'), 1);
  }
  f.req.emit('close'); assert.equal(f.res.listenerCount('drain'), 0); assert.equal(f.releases, 1);
  assert.equal(f.writes.filter(item => item[0] === 'write').length, 4);
});

for (const status of ['completed', 'failed', 'cancelled', 'expired']) test(`Upload events blocked ${status} retains terminal original status through drain`, async () => {
  let writable = false; const f = fixture({ write: () => writable }); await f.run();
  f.emit(record(status)); f.emit(record('uploading')); assert.equal(f.releases, 1); writable = true; f.res.emit('drain');
  const frames = f.writes.filter(item => item[0] === 'write'); assert.equal(frames.length, 2); assert.match(frames[1][1], new RegExp(`"status":"${status}"`));
  assert.equal(f.res.writableEnded, true); assert.equal(f.res.listenerCount('drain'), 0);
});
