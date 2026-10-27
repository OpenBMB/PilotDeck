import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/routes/onboarding.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['createInFlightLimiter', 'prepareConnectionTest', 'text', 'hasOnlyKeys', 'testStatus', 'aggregateError', 'publicResult',
  'abortOnDisconnect', 'modelConnectionTestsHandler', 'apiError'];
const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(nodes.length, names.length);
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

function fixture({ holdImage = false, probeFailure } = {}) {
  const tests = new Map(), calls = [];
  const entered = deferred(), release = deferred();
  let hold = true, sequence = 0;
  const api = vm.runInNewContext(nodes.map(node => node.getText(ast).replace(/^export /, '')).join('\n')
    + '\nconst probeInFlight = createInFlightLimiter(3, 1); ({prepareConnectionTest, modelConnectionTestsHandler});', {
    Error, Map, Set, Date, Object, Promise, AbortController, tests, MAX_MODELS_PER_TEST: 10, TEST_TTL_MS: 600000,
    resolveProvider: () => ({ providerId: 'ollama', protocol: 'openai', endpoint: 'http://controlled.invalid/v1' }),
    presetIdFor: () => 'ollama', retryPolicy: () => ({ maxRetries: 0 }),
    keyFingerprint: () => 'opaque-equality-only', randomUUID: () => `test-${++sequence}`, logUiServerCatch() {},
    async probeModelConnection(request) {
      calls.push(request);
      if (hold && Boolean(request.image) === holdImage) { entered.resolve(); await release.promise; }
      if (probeFailure) throw probeFailure;
      return { ok: true, endpointUrl: 'http://controlled.invalid/v1/chat/completions' };
    },
  });
  const body = { providerId: 'ollama', models: ['first', 'second'], retryPolicy: { maxRetries: 0 } };
  return { prepare: () => api.prepareConnectionTest(body, 'user'), handler: api.modelConnectionTestsHandler, body,
    calls, tests, entered, release, unhold() { hold = false; } };
}

test('Onboarding cancellation after admitted text probe prevents a new image probe and releases only after text drain', async () => {
  const f = fixture(), controller = new AbortController(), reason = new Error('controlled cancellation');
  const run = f.prepare();
  let completed = false;
  const result = run(controller.signal).then(value => ({ value }), error => ({ error })).finally(() => { completed = true; });
  try {
    await f.entered.promise; controller.abort(reason);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(completed, false);
    assert.throws(f.prepare, error => error.code === 'TEST_BUSY');
    f.unhold(); f.release.resolve();
    assert.equal((await result).error, reason);
    assert.equal(f.tests.size, 0);
    assert.equal(f.calls.length, 1, 'cancelled text completion started a new image probe');
    assert.equal(f.calls[0].model, 'first');
    assert.equal(f.calls[0].image, undefined);
    const next = await f.prepare()(new AbortController().signal);
    assert.equal(next.status, 'passed');
    assert.equal(f.calls.length, 5);
    assert.equal(f.tests.size, 1);
  } finally { f.unhold(); f.release.resolve(); await result; }
});

test('Onboarding preaborted probe releases reserved slot without dispatch or saved record', async () => {
  const f = fixture(), controller = new AbortController(), reason = new Error('already cancelled');
  controller.abort(reason);
  await assert.rejects(f.prepare()(controller.signal), error => error === reason);
  assert.equal(f.calls.length, 0); assert.equal(f.tests.size, 0);
  f.unhold(); f.release.resolve();
  const next = await f.prepare()(new AbortController().signal);
  assert.equal(next.status, 'passed'); assert.equal(f.calls.length, 4);
});

test('Onboarding cancellation during image probe drains it without starting next model or storing a record', async () => {
  const f = fixture({ holdImage: true }), controller = new AbortController();
  const reason = false;
  let completed = false;
  const result = f.prepare()(controller.signal).catch(error => error).finally(() => { completed = true; });
  try {
    await f.entered.promise; controller.abort(reason);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(completed, false);
    assert.throws(f.prepare, error => error.code === 'TEST_BUSY');
    f.unhold(); f.release.resolve();
    assert.equal(await result, reason);
    assert.equal(f.calls.length, 2); assert.equal(f.calls[1].image, true);
    assert.equal(f.tests.size, 0);
    assert.equal((await f.prepare()(new AbortController().signal)).status, 'passed');
  } finally { f.unhold(); f.release.resolve(); await result; }
});

test('Onboarding cancelled rejected text preserves cancellation reason and frees the original slot', async () => {
  const f = fixture({ probeFailure: new Error('late text rejection') }), controller = new AbortController();
  const reason = new Error('original cancel reason');
  const result = f.prepare()(controller.signal).catch(error => error);
  try {
    await f.entered.promise; controller.abort(reason); f.unhold(); f.release.resolve();
    assert.equal(await result, reason); assert.equal(f.calls.length, 1); assert.equal(f.tests.size, 0);
    assert.equal((await f.prepare()(new AbortController().signal)).status, 'failed');
    assert.equal(f.tests.size, 1);
  } finally { f.unhold(); f.release.resolve(); await result; }
});

test('Onboarding original HTTP disconnect handler drains text and retires listeners without image dispatch or response', async () => {
  const f = fixture(), req = new EventEmitter(), res = new EventEmitter();
  Object.assign(req, { body: f.body, user: { id: 'user' } });
  let responses = 0;
  Object.assign(res, { writableEnded: false, json() { responses++; }, status() { return this; }, setHeader() {} });
  const result = f.handler(req, res);
  try {
    await f.entered.promise; res.emit('close');
    assert.equal(f.calls[0].signal.aborted, true);
    assert.equal(f.calls[0].signal.reason.code, 'CLIENT_DISCONNECTED');
    assert.throws(f.prepare, error => error.code === 'TEST_BUSY');
    f.unhold(); f.release.resolve(); await result;
    assert.equal(f.calls.length, 1); assert.equal(f.tests.size, 0); assert.equal(responses, 0);
    assert.equal(req.listenerCount('aborted'), 0); assert.equal(res.listenerCount('close'), 0);
    assert.equal((await f.prepare()(new AbortController().signal)).status, 'passed');
  } finally { f.unhold(); f.release.resolve(); await result; }
});
