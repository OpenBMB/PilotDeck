import assert from 'node:assert/strict';
import test from 'node:test';
import { SopExecutionClient, type SopCall } from '../../src/sop/execution/SopExecutionClient.js';
import { SopExecutionHost } from '../../src/sop/execution/SopExecutionHost.js';

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve };
}
const original = { id: 'original-call', runId: 'original-run', attempt: 2, lease: { token: 'original-lease' } } as SopCall;

test('W5 2180 native SOP Host invalid stale and exhausted submit branches retain original receipt ownership without leaf replay', async () => {
  for (const mode of ['invalid', 'stale', 'exhausted'] as const) {
    const done = deferred(), client = new SopExecutionClient('http://unused', 'fixture');
    let claimed = false, effects = 0; const bodies: Record<string, unknown>[] = [], diagnostics: unknown[] = [];
    const failure = Object.assign(new Error('original ' + mode), { code: mode === 'invalid' ? 'NEXT_NODE_REQUIRED' : mode === 'stale' ? 'SOP_LEASE_STALE' : 'TRANSPORT_LOST' });
    client.preflight = async () => {};
    client.request = async <T>(path: string, _scope?: string, body?: unknown): Promise<T> => {
      if (path === '/healthz') return { maxConcurrency: 1 } as T;
      if (path === '/v4/worker/claim') { const calls = claimed ? [] : [original]; claimed = true; return { calls } as T; }
      assert.equal(path, '/v4/calls/original-call/submit'); bodies.push(body as Record<string, unknown>);
      if (mode === 'invalid' && bodies.length === 2) { done.resolve(); return { accepted: true } as T; }
      throw failure;
    };
    const host = new SopExecutionHost(client, async call => {
      effects++; assert.equal(call, original); return { status: 'completed', model: { provider: 'local', model: 'selected' }, usage: { original: 1 } };
    }, error => { diagnostics.push(error); done.resolve(); });
    try { await host.start(); await done.promise; } finally { await host.dispose(); }
    assert.equal(effects, 1); assert.equal(bodies.length, mode === 'invalid' ? 2 : mode === 'stale' ? 1 : 3);
    assert.equal(bodies[0].requestId, 'original-call:2:result'); assert.equal(bodies[0].leaseToken, 'original-lease');
    if (mode === 'invalid') {
      assert.deepEqual(diagnostics, []);
      assert.deepEqual(bodies[1], { requestId: 'original-call:2:result:invalid', leaseToken: 'original-lease', status: 'result_unknown',
        model: { provider: 'local', model: 'selected' }, usage: { original: 1 },
        error: { code: 'SOP_NODE_RESULT_INVALID', message: String(failure) } });
    } else {
      assert.deepEqual(diagnostics, [failure]);
      for (const body of bodies) assert.equal(body, bodies[0], 'retries retain same original body object');
    }
  }
});

test('W5 2180 native SOP Host stop waits original held heartbeat before unknown receipt and final disposal', async () => {
  const heartbeat = deferred<Record<string, unknown>>(), entered = deferred(), leafStarted = deferred();
  const client = new SopExecutionClient('http://unused', 'fixture'); let claimed = false, heartbeats = 0, effects = 0, settled = false;
  const submissions: Record<string, unknown>[] = [], diagnostics: unknown[] = [];
  client.preflight = async () => {};
  client.request = async <T>(path: string, _scope?: string, body?: unknown): Promise<T> => {
    if (path === '/healthz') return { maxConcurrency: 1 } as T;
    if (path === '/v4/worker/claim') { const calls = claimed ? [] : [original]; claimed = true; return { calls } as T; }
    if (path.endsWith('/heartbeat')) {
      heartbeats++; assert.deepEqual(body, { leaseToken: 'original-lease' }); entered.resolve(); return await heartbeat.promise as T;
    }
    assert.equal(path, '/v4/calls/original-call/submit'); submissions.push(body as Record<string, unknown>); return { accepted: true } as T;
  };
  const host = new SopExecutionHost(client, async (_call, signal) => {
    effects++; leafStarted.resolve();
    await new Promise<never>((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('original leaf stopped')), { once: true }));
    assert.fail('Aborted leaf cannot complete');
  }, error => diagnostics.push(error), 1, 1);
  await host.start(); await leafStarted.promise; await entered.promise;
  const disposal = host.dispose(); assert.equal(host.dispose(), disposal);
  void disposal.then(() => { settled = true; });
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(settled, false); assert.deepEqual(submissions, []); assert.equal(heartbeats, 1);
  } finally { heartbeat.resolve({ cancelRequested: false }); await disposal; }
  assert.equal(settled, true); assert.equal(effects, 1); assert.equal(heartbeats, 1); assert.deepEqual(diagnostics, []);
  assert.deepEqual(submissions, [{ status: 'result_unknown', error: { code: 'SOP_HOST_EXECUTION_UNKNOWN', message: 'original leaf stopped' },
    requestId: 'original-call:2:result', leaseToken: 'original-lease' }]);
  await assert.rejects(host.start(), /SOP Host is stopped/);
});
