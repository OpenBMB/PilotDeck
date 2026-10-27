import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

for (const outcome of ['success', 'failure'] as const) {
  test(`W6 SDK early consumer break waits original batched mirror ${outcome} without business replay`, async () => {
    const entered = deferred<void>(); const release = deferred<void>();
    const calls: string[] = []; const appends: unknown[] = []; const seen: unknown[] = [];
    let transportCloses = 0; let streamReads = 0;
    const original = { type: 'turn.started', runId: 'original-run', sequence: 7,
      timestamp: '2026-10-23T00:00:00.000Z' };
    const run = createQueryWithTransport('original prompt', {
      gatewayUrl: 'ws://unused.invalid', authToken: 'fixture', projectKey: 'original-project',
      sessionStoreFlush: 'batched', sessionStore: {
        async append(scope, entries) {
          appends.push(structuredClone({ scope, entries })); entered.resolve(); await release.promise;
          if (outcome === 'failure') throw new Error('original mirror refusal');
        },
        async load() { return []; }, async listSessions() { return []; },
      },
    }, {
      async connect() { calls.push('connect'); return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        calls.push(method); assert.equal(method, 'new_session'); return { sessionKey: 'original-session' };
      },
      stream(method, params) {
        calls.push(method); assert.equal(method, 'submit_turn');
        assert.ok(params && typeof params === 'object' && 'sessionKey' in params && 'message' in params);
        assert.equal(params.sessionKey, 'original-session'); assert.equal(params.message, 'original prompt');
        return { async *[Symbol.asyncIterator]() { streamReads++; yield original; streamReads++; throw new Error('must not resume business stream'); } };
      },
      close() { transportCloses++; },
    });
    let settled = false;
    const consuming = (async () => { for await (const item of run) { seen.push(item); break; } })()
      .then(() => { settled = true; });
    try {
      await entered.promise; await tick();
      assert.equal(settled, false);
      assert.equal(transportCloses, 1);
      assert.equal(streamReads, 1);
      assert.equal(seen.length, 1);
      assert.equal(appends.length, 1);
      assert.deepEqual(appends[0], { scope: { projectKey: 'original-project', sessionId: 'original-session' },
        entries: [{ type: 'sdk_event', uuid: 'original-session:original-run:7',
          timestamp: original.timestamp, event: seen[0] }] });
      release.resolve(); await consuming;
      assert.equal(settled, true);
      assert.equal((await run.next()).done, true);
      assert.deepEqual(await run.result(), { status: 'result_unknown',
        recovery: { sessionId: 'original-session', runId: 'original-run' } });
      await run.return!(); run.close();
      assert.equal(transportCloses, 1);
      assert.equal(appends.length, 1);
      assert.equal(streamReads, 1);
      assert.deepEqual(calls, ['connect', 'new_session', 'submit_turn']);
    } finally {
      release.resolve(); await consuming; await run.return!();
    }
  });
}
