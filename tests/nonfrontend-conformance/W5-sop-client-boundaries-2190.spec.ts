import assert from 'node:assert/strict';
import test from 'node:test';
import { SopExecutionClient, type SopJson } from '../../src/sop/execution/SopExecutionClient.js';

const runId = 'a'.repeat(32);

test('W5 2190 native SOP Client refuses invalid pagination and original run identity before request', async () => {
  const client = new SopExecutionClient('http://unused', 'fixture');
  let requests = 0;
  client.request = async <T>(): Promise<T> => { requests++; throw new Error('Unexpected request'); };
  for (const [operation, key, values] of [
    ['sop_status', 'offset', [-1, 0.5, NaN, Number.MAX_SAFE_INTEGER + 1, '0']],
    ['sop_result', 'limit', [0, -1, 1.5, Infinity, '1']],
    ['sop_events', 'after', [-1, 0.5, '0']],
    ['sop_wait', 'timeoutMs', [-1, 0.5, '0']],
  ] as const) {
    for (const value of values) await assert.rejects(client.call(operation, 'project', { runId, [key]: value }), new RegExp('Invalid ' + key));
  }
  for (const id of [undefined, null, 1, '', 'a'.repeat(31), 'A'.repeat(32), 'g'.repeat(32)]) {
    await assert.rejects(client.call('sop_status', 'project', { runId: id }), /A valid runId is required/);
  }
  await assert.rejects(client.call('unknown', 'project', {}), /Unknown SOP execution field or operation/);
  assert.equal(requests, 0);
});

test('W5 2190 native SOP Client preserves exact routes scope signal and async successful binding admission', async () => {
  let release!: () => void, entered!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const bindingEntered = new Promise<void>(resolve => { entered = resolve; });
  const definitions = [{ id: 'original-definition' }], model = { provider: 'local', model: 'selected' };
  const controller = new AbortController(), signal = controller.signal;
  const calls: { path: string; scope?: string; body?: unknown; signal?: AbortSignal }[] = [];
  const client = new SopExecutionClient('http://unused', 'fixture', async (scope, actual, selected) => {
    assert.equal(scope, 'original-project'); assert.equal(actual, definitions); assert.equal(selected, model);
    entered(); await pending;
  });
  const result = { original: true };
  client.request = async <T>(path: string, scope?: string, body?: unknown, requestSignal?: AbortSignal): Promise<T> => {
    calls.push({ path, scope, body, signal: requestSignal });
    return (path === '/healthz' ? { contract: 'sop.lifecycle/v4' } : path === '/v4/preflight' ? { definitions } : result) as T;
  };
  const input = { requestId: 'original-request', sopId: 'leaf', version: '1', input: { original: 1 }, model };
  const running = client.call('run_sop', 'original-project', input, signal);
  await bindingEntered;
  assert.deepEqual(calls.map(call => call.path), ['/healthz', '/v4/ready', '/v4/preflight']);
  release(); assert.equal(await running, result);
  assert.deepEqual(calls, [
    { path: '/healthz', scope: undefined, body: undefined, signal: undefined },
    { path: '/v4/ready', scope: undefined, body: undefined, signal: undefined },
    { path: '/v4/preflight', scope: undefined, body: { sopId: 'leaf', version: '1' }, signal },
    { path: '/v4/runs', scope: 'original-project', body: input, signal },
  ]);
  const routes: [string, SopJson, string, unknown][] = [
    ['sop_status', {}, '', undefined],
    ['sop_status', { offset: 2, limit: 3 }, '?offset=2&limit=3', undefined],
    ['sop_result', {}, '/results?offset=0&limit=100', undefined],
    ['sop_events', {}, '/events?after=0', undefined],
    ['sop_events', { after: 4 }, '/events?after=4', undefined],
    ['sop_cancel', { requestId: 'cancel' }, '/cancel', { requestId: 'cancel' }],
    ['sop_retry', { requestId: 'retry', callIds: ['original-call'] }, '/retry', { requestId: 'retry', callIds: ['original-call'] }],
    ['sop_resume_execution', { requestId: 'resume', callId: 'call', waitId: 'wait', message: 'reply', subjectUserId: 'user' }, '/resume',
      { requestId: 'resume', callId: 'call', waitId: 'wait', message: 'reply', subjectUserId: 'user' }],
  ];
  routes[0][2] = '?offset=0&limit=100';
  for (const [operation, fields, suffix, body] of routes) {
    calls.length = 0;
    assert.equal(await client.call(operation, 'original-project', { runId, ...fields }, signal), result);
    assert.deepEqual(calls, [{ path: '/v4/runs/' + runId + suffix, scope: 'original-project', body, signal }]);
  }
  assert.deepEqual(input, { requestId: 'original-request', sopId: 'leaf', version: '1', input: { original: 1 }, model });
});

test('W5 2190 native SOP Client wait returns original terminal or zero budget result and aborts before another poll', async () => {
  const client = new SopExecutionClient('http://unused', 'fixture');
  const terminal = { status: 'completed', original: true }, running = { status: 'running', original: true };
  const controller = new AbortController(), reason = new Error('original wait abort');
  let requests = 0;
  client.request = async <T>(path: string, scope?: string, body?: unknown, signal?: AbortSignal): Promise<T> => {
    requests++; assert.equal(path, '/v4/runs/' + runId); assert.equal(scope, 'project'); assert.equal(body, undefined);
    assert.equal(signal, controller.signal); return terminal as T;
  };
  assert.equal(await client.call('sop_wait', 'project', { runId }, controller.signal), terminal);
  client.request = async <T>(): Promise<T> => { requests++; return running as T; };
  assert.equal(await client.call('sop_wait', 'project', { runId, timeoutMs: 0 }, controller.signal), running);
  client.request = async <T>(): Promise<T> => { requests++; controller.abort(reason); return running as T; };
  await assert.rejects(client.call('sop_wait', 'project', { runId }, controller.signal), error => error === reason);
  assert.equal(requests, 3);
});
