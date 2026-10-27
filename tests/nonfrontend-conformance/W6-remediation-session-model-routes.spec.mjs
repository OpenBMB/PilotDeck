import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const requireUi = createRequire(path.resolve('ui/package.json'));
const express = requireUi('express');
function gate() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
async function fixture(t, { capabilities = ['session_model_get', 'session_model_set', 'session_model_clear'], get, set, clear } = {}) {
  const calls = [], accepted = [], observed = [];
  const gateway = { async describeServer() { return { capabilities }; }, async sessionModelGet(input) { calls.push(['get', input]); return get?.(input) ?? { projectKey: '/original', sessionKey: 'original-session', saved: { mode: 'auto' } }; },
    async sessionModelSet(input) { calls.push(['set', input]); return set?.(input) ?? { projectKey: '/original', sessionKey: 'original-session', selection: input.selection }; },
    async sessionModelClear(input) { calls.push(['clear', input]); return clear?.(input); } };
  const source = readFileSync('ui/server/routes/models.js', 'utf8').replace(/^import .*?;\n/gms, '').replaceAll('export ', '').replace('default router;', ';createSessionModelHandlers();');
  const handlers = runInNewContext(source, { express, Error, logUiServerCatch() {}, getModelConfigurationState: () => ({ state: 'ready' }), getPilotDeckGateway: async () => gateway,
    getAcceptedModelSelection(project, session) { observed.push([project, session]); return { mode: 'auto' }; }, recordAcceptedModelSelection(...args) { accepted.push(args); } });
  const app = express(); app.use(express.json()); app.use((req, _res, next) => { req.id = 'original-request'; next(); });
  app.get('/session', handlers.get); app.put('/session', handlers.set); app.delete('/session', handlers.clear);
  const server = await new Promise(resolve => { const active = app.listen(0, '127.0.0.1', () => resolve(active)); });
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  return { calls, accepted, observed, async request(method, body) { const response = await fetch(`http://127.0.0.1:${server.address().port}/session?projectKey=%20%2Fselected%20&sessionKey=%20selected-session%20`, { method, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) }); return { status: response.status, body: response.status === 204 ? undefined : await response.json() }; } };
}
const plain = value => JSON.parse(JSON.stringify(value));

test('Session model get delegates selected scope and observes accepted selection at original returned identity', async t => {
  const f = await fixture(t); const result = await f.request('GET');
  assert.equal(result.status, 200); assert.deepEqual(plain(f.calls), [['get', { projectKey: '/selected', sessionKey: 'selected-session' }]]);
  assert.deepEqual(f.observed, [['/original', 'original-session']]); assert.deepEqual(result.body.acceptedSelection, { mode: 'auto' }); assert.deepEqual(f.accepted, []);
});

for (const method of ['GET', 'PUT', 'DELETE']) test(`Session model ${method} missing capability refuses before original operation`, async t => {
  const f = await fixture(t, { capabilities: [] }); const result = await f.request(method, method === 'PUT' ? { projectKey: '/selected', sessionKey: 'selected-session', selection: { mode: 'auto' } } : undefined);
  assert.equal(result.status, 501); assert.equal(result.body.error.code, 'CAPABILITY_UNAVAILABLE'); assert.deepEqual(f.calls, []); assert.deepEqual(f.accepted, []); assert.deepEqual(f.observed, []);
});

test('Session model set records exact requested selection only after original acknowledgement', async t => {
  const pending = gate(), entered = gate(); const f = await fixture(t, { set() { entered.resolve(); return pending.promise; } });
  const selection = { mode: 'model', providerId: 'fixture', modelId: 'fixture-model' };
  const running = f.request('PUT', { projectKey: ' /selected ', sessionKey: ' selected-session ', selection });
  await entered.promise; assert.deepEqual(f.accepted, []); pending.resolve({ projectKey: '/original', sessionKey: 'original-session' });
  assert.equal((await running).status, 200); assert.deepEqual(plain(f.calls[0]), ['set', { projectKey: '/selected', sessionKey: 'selected-session', selection }]);
  assert.deepEqual(plain(f.accepted), [['/original', 'original-session', selection, 'explicit-model-setting']]);
});

test('Session model clear records original selected identity only after successful acknowledgement', async t => {
  const pending = gate(), entered = gate(); const f = await fixture(t, { clear() { entered.resolve(); return pending.promise; } });
  const running = f.request('DELETE'); await entered.promise; assert.deepEqual(f.accepted, []); pending.resolve();
  assert.equal((await running).status, 204); assert.deepEqual(plain(f.accepted), [['/selected', 'selected-session', null, 'explicit-model-clear']]);
});

for (const [method, code, status] of [['PUT', 'SESSION_BUSY', 409], ['DELETE', 'PROJECT_NOT_FOUND', 404], ['GET', 'INVALID_SESSION_KEY', 400], ['PUT', 'UNSUPPORTED_MODEL_PARAMETER', 422]]) test(`Session model ${method} original ${code} preserves failure without accepted update`, async t => {
  const failure = () => { throw Object.assign(new Error('original refusal'), { code, details: { original: true } }); };
  const f = await fixture(t, { get: failure, set: failure, clear: failure }); const result = await f.request(method, method === 'PUT' ? { selection: { mode: 'auto' } } : undefined);
  assert.equal(result.status, status); assert.deepEqual(result.body.error, { code, message: 'original refusal', details: { original: true }, requestId: 'original-request' });
  assert.equal(f.calls.length, 1); assert.deepEqual(f.accepted, []); assert.deepEqual(f.observed, []);
});
