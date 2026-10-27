import assert from 'node:assert/strict';
import test from 'node:test';
import { realpathSync } from 'node:fs';
import { createCommandClient, runWebUpdateCommand } from '../../ui/server/services/webUpdateCommand.js';

const latest = { tagName: 'v2026.09.07', sourceSha: 'a'.repeat(40) };
const available = { canUpdate: true, latest };
const json = body => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
function fixture(handler) {
  const calls = [], output = [], auth = { Authorization: 'Bearer controlled' };
  let offlineCalls = 0, authCalls = 0;
  const options = { projectRoot: realpathSync(process.cwd()), env: { SERVER_PORT: '38123' },
    headers: async () => { authCalls++; return auth; },
    offline() { offlineCalls++; throw new Error('unexpected offline'); },
    async fetchImpl(url, options) {
      const route = url.split('/').at(-1); calls.push({ route, options });
      assert.equal(url.startsWith('http://127.0.0.1:38123/'), true);
      assert.equal(options.redirect, 'error'); assert.ok(options.signal instanceof AbortSignal);
      if (route === 'health') return json({ status: 'ok' });
      assert.equal(options.headers, auth);
      if (route === 'context') return json({ projectRoot: realpathSync(process.cwd()) });
      if (route === 'check') return json(available);
      return handler(route, options);
    } };
  return { options, calls, output, get offlineCalls() { return offlineCalls; }, get authCalls() { return authCalls; } };
}
const execute = async f => runWebUpdateCommand({ client: await createCommandClient(f.options), restart: true, output: line => f.output.push(line) });

test('Fragmented progress retains one apply identity and confirms restart after complete success', async () => {
  let updateId;
  const f = fixture((route, options) => {
    if (route === 'apply') {
      const body = JSON.parse(options.body); assert.deepEqual(body.target, latest);
      updateId = body.updateId; assert.match(updateId, /^[a-f0-9-]+$/);
      const encoder = new TextEncoder();
      return new Response(new ReadableStream({ start(controller) {
        for (const chunk of ['{"message":"pre', 'pared"}\n\n{"stage":"com', 'plete","status":"success"}\n'])
          controller.enqueue(encoder.encode(chunk));
        controller.close();
      } }));
    }
    assert.equal(route, 'restart'); assert.deepEqual(JSON.parse(options.body), {}); return json({ status: 'accepted' });
  });
  assert.equal(await execute(f), 0);
  assert.deepEqual(f.calls.map(x => x.route), ['health', 'context', 'check', 'apply', 'restart']);
  assert.ok(f.output.includes('prepared')); assert.equal(f.authCalls, 1); assert.equal(f.offlineCalls, 0);
});

test('Lost progress stream queries only its exact task identity before restart', async () => {
  let updateId;
  const f = fixture((route, options) => {
    if (route === 'apply') { updateId = JSON.parse(options.body).updateId; throw new TypeError('lost stream'); }
    if (route === 'status') return json({ lastUpdateResult: { updateId, success: true } });
    assert.equal(route, 'restart'); return json({ status: 'accepted' });
  });
  assert.equal(await execute(f), 0);
  assert.deepEqual(f.calls.map(x => x.route), ['health', 'context', 'check', 'apply', 'status', 'restart']);
});

test('Unrelated task result and retired task never authorize restart or replay', async () => {
  for (const state of [{ lastUpdateResult: { updateId: 'other', success: true } }, { updateInProgress: false }]) {
    const f = fixture(route => { if (route === 'apply') throw new TypeError('lost stream'); assert.equal(route, 'status'); return json(state); });
    await assert.rejects(execute(f), error => error.reason === 'updateUnconfirmed');
    assert.deepEqual(f.calls.map(x => x.route), ['health', 'context', 'check', 'apply', 'status']);
  }
});

test('Matching failed task retains selected failure reason and prohibits restart', async () => {
  let updateId;
  const f = fixture((route, options) => {
    if (route === 'apply') { updateId = JSON.parse(options.body).updateId; return new Response(''); }
    assert.equal(route, 'status'); return json({ lastUpdateResult: { updateId, success: false, reason: 'cleanupUnknown' } });
  });
  await assert.rejects(execute(f), error => error.reason === 'cleanupUnknown');
  assert.equal(f.calls.filter(x => x.route === 'apply').length, 1);
  assert.equal(f.calls.some(x => x.route === 'restart'), false);
});

test('Explicit stream failure preserves server reason without querying or replaying task', async () => {
  const f = fixture(route => {
    assert.equal(route, 'apply');
    return new Response(JSON.stringify({ status: 'error', reason: 'processStopFailed', message: 'held owner' }) + '\n');
  });
  await assert.rejects(execute(f), error => error.reason === 'processStopFailed' && error.message === 'held owner');
  assert.deepEqual(f.calls.map(x => x.route), ['health', 'context', 'check', 'apply']);
});

test('Rejected and unconfirmed restart report prepared state and never repeat apply', async () => {
  for (const rejected of [false, true]) {
    const f = fixture(route => {
      if (route === 'apply') return new Response('{"stage":"complete","status":"success"}\n');
      assert.equal(route, 'restart');
      if (rejected) throw new TypeError('restart connection lost');
      return json({ status: 'pending' });
    });
    await assert.rejects(execute(f), error => error.reason === 'restartFailed' && /Update prepared/.test(error.message));
    assert.equal(f.calls.filter(x => x.route === 'apply').length, 1);
    assert.equal(f.calls.filter(x => x.route === 'restart').length, 1);
  }
});

test('Health failures and context mismatch never enter offline fallback or dispatch update', async () => {
  for (const phase of ['health-status', 'health-timeout', 'context']) {
    const f = fixture(() => assert.fail('must not dispatch'));
    const original = f.options.fetchImpl, timeout = new Error('timeout');
    f.options.fetchImpl = async (url, options) => {
      if (phase === 'health-status') return new Response('', { status: 503 });
      if (phase === 'health-timeout') throw timeout;
      if (url.endsWith('/context')) return json({ projectRoot: '/different' });
      return original(url, options);
    };
    await assert.rejects(createCommandClient(f.options), error => phase === 'health-timeout'
      ? error === timeout : error.reason === (phase === 'context' ? 'differentInstallation' : 'runtimeUnavailable'));
    assert.equal(f.offlineCalls, 0);
    assert.equal(f.calls.some(x => ['check', 'apply', 'restart'].includes(x.route)), false);
  }
});

test('Connection refusal alone selects the injected offline owner with no restart capability', async () => {
  const f = fixture(() => assert.fail('online route forbidden'));
  const calls = [], service = { check: async () => { calls.push('check'); return available; },
    apply: async (target, output) => { assert.equal(target, latest); output('offline prepared'); calls.push('apply'); } };
  f.options.fetchImpl = async () => { throw Object.assign(new TypeError('connection'), { cause: { code: 'ECONNREFUSED' } }); };
  f.options.offline = () => { calls.push('offline'); return service; };
  const client = await createCommandClient(f.options);
  assert.equal(client.restart, null);
  await assert.rejects(runWebUpdateCommand({ client, restart: true, output() {} }), error => error.reason === 'restartUnavailable');
  assert.deepEqual(calls, ['offline', 'check']);
  assert.equal(await runWebUpdateCommand({ client, output: line => f.output.push(line) }), 0);
  assert.deepEqual(calls, ['offline', 'check', 'check', 'apply']); assert.equal(f.authCalls, 0);
});

test('Status lookup failure propagates exactly without replay or restart after apply uncertainty', async () => {
  const original = new TypeError('status connection failed');
  const f = fixture(route => {
    if (route === 'apply') return new Response('');
    assert.equal(route, 'status'); throw original;
  });
  await assert.rejects(execute(f), error => error === original);
  assert.deepEqual(f.calls.map(x => x.route), ['health', 'context', 'check', 'apply', 'status']);
});

test('Apply response deadline abort enters status recovery without canceling or repeating server work', async t => {
  const timers = [];
  t.mock.method(AbortSignal, 'timeout', milliseconds => {
    const controller = new AbortController(); timers.push({ milliseconds, controller }); return controller.signal;
  });
  let updateId, activeSignal, bodyEntered;
  const entered = new Promise(resolve => { bodyEntered = resolve; });
  const f = fixture((route, options) => {
    if (route === 'apply') {
      updateId = JSON.parse(options.body).updateId; activeSignal = options.signal;
      return new Response(new ReadableStream({ start(controller) {
        options.signal.addEventListener('abort', () => controller.error(options.signal.reason), { once: true });
        bodyEntered();
      } }));
    }
    if (route === 'status') return json({ lastUpdateResult: { updateId, success: true } });
    assert.equal(route, 'restart'); return json({ status: 'accepted' });
  });
  let settled = false;
  const pending = execute(f).finally(() => { settled = true; });
  await entered; await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  const timeout = timers.find(timer => timer.controller.signal === activeSignal);
  assert.equal(timeout.milliseconds, 60 * 60 * 1000);
  timeout.controller.abort(new DOMException('deadline', 'TimeoutError'));
  assert.equal(await pending, 0);
  assert.deepEqual(f.calls.map(x => x.route), ['health', 'context', 'check', 'apply', 'status', 'restart']);
});

test('Matching task identity requires a boolean outcome before authorizing restart', async () => {
  for (const success of ['false', 'true', 1, {}, null, undefined]) {
    let updateId;
    const f = fixture((route, options) => {
      if (route === 'apply') { updateId = JSON.parse(options.body).updateId; return new Response(''); }
      if (route === 'status') return json({ lastUpdateResult: { updateId, success } });
      return json({ status: 'accepted' });
    });
    await assert.rejects(execute(f), error => error.reason === 'updateUnconfirmed');
    assert.deepEqual(f.calls.map(x => x.route), ['health', 'context', 'check', 'apply', 'status']);
  }
});
