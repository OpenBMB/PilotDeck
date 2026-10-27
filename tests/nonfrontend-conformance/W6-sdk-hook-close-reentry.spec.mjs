import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { HostedHookServer } from '../../packages/sdk/src/hook-server.ts';

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
for (const action of ['close', 'start']) test(`SDK hook abort callback reentrant ${action} waits original drain`, async () => {
  const entered = deferred(), release = deferred(), aborted = deferred();
  let reentrant, reentrantSettled = false, completed = false, callbacks = 0;
  const server = new HostedHookServer({ PreToolUse: [{ hooks: [async (_input, _id, context) => {
    callbacks++;
    context.signal.addEventListener('abort', () => {
      reentrant = action === 'close' ? server.close() : server.start();
      reentrant.then(() => { reentrantSettled = true; }); aborted.resolve();
    }, { once: true });
    entered.resolve(); await release.promise; completed = true; return {};
  }] }] });
  const endpoint = await server.start();
  const request = fetch(endpoint.url + '?event=PreToolUse&matcher=0', { method: 'POST',
    headers: { ...endpoint.headers, 'content-type': 'application/json' },
    body: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 'session', cwd: '/unused', transcript_path: '/unused' }) })
    .then(async response => { await response.text(); }, () => undefined);
  let closing;
  try {
    await entered.promise;
    closing = server.close(); await aborted.promise;
    const sameClose = action === 'close' ? closing === reentrant : undefined;
    await delay(20); const settledBeforeRelease = reentrantSettled;
    release.resolve(); await closing; const next = await reentrant; await request;
    console.log('W6_SDK_HOOK_CLOSE_REENTRY ' + JSON.stringify({ action, sameClose,
      settledBeforeRelease, completed, callbacks, newToken: action === 'start' ? next.headers.authorization !== endpoint.headers.authorization : undefined }));
    assert.equal(settledBeforeRelease, false);
    assert.equal(completed, true); assert.equal(callbacks, 1);
    if (action === 'close') assert.equal(sameClose, true);
    else {
      assert.notEqual(next.headers.authorization, endpoint.headers.authorization);
      const response = await fetch(next.url); assert.equal(response.status, 404); await response.text();
    }
  } finally { release.resolve(); await closing; await reentrant; await request; await server.close(); }
});
