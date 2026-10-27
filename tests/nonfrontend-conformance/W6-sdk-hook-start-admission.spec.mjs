import assert from 'node:assert/strict';
import test from 'node:test';
import { HostedHookServer } from '../../packages/sdk/src/hook-server.ts';

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const payload = JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 'session', cwd: '/unused', transcript_path: '/unused' });
const post = (endpoint, path) => fetch((path ? new URL(path, endpoint.url).href : endpoint.url) + '?event=PreToolUse&matcher=0', {
  method: 'POST', headers: { ...endpoint.headers, 'content-type': 'application/json' }, body: payload,
}).then(async response => ({ status: response.status, body: await response.text() }));

test('SDK hook initial listen retains admitted public URL', async () => {
  const server = new HostedHookServer({});
  const options = { host: '127.0.0.1', port: 0, path: '/original', publicUrl: 'https://original.example/hooks' };
  try {
    const starting = server.start(options);
    options.publicUrl = 'https://replacement.example/hooks';
    const endpoint = await starting;
    console.log('W6_SDK_HOOK_START_ADMISSION ' + JSON.stringify({ phase: 'listen', url: endpoint.url, callerUrl: options.publicUrl }));
    assert.equal(endpoint.url, 'https://original.example/hooks');
    assert.equal(options.publicUrl, 'https://replacement.example/hooks');
  } finally { await server.close(); }
});

test('SDK hook restart retains admitted path through original callback drain', async () => {
  const entered = deferred(), release = deferred();
  let calls = 0;
  const server = new HostedHookServer({ PreToolUse: [{ hooks: [async () => {
    calls++;
    if (calls === 1) { entered.resolve(); await release.promise; }
    return {};
  }] }] });
  const old = await server.start();
  const request = post(old).catch(() => undefined);
  let closing, starting;
  try {
    await entered.promise;
    closing = server.close();
    const options = { host: '127.0.0.1', port: 0, path: '/admitted' };
    starting = server.start(options);
    options.path = '/replacement';
    release.resolve(); await closing;
    const next = await starting; await request;
    const admitted = await post(next, '/admitted'), replacement = await post(next, '/replacement');
    console.log('W6_SDK_HOOK_START_ADMISSION ' + JSON.stringify({ phase: 'restart', path: new URL(next.url).pathname,
      admittedStatus: admitted.status, replacementStatus: replacement.status, calls, callerPath: options.path,
      freshToken: old.headers.authorization !== next.headers.authorization }));
    assert.equal(new URL(next.url).pathname, '/admitted');
    assert.equal(admitted.status, 200); assert.equal(replacement.status, 404);
    assert.equal(calls, 2); assert.notEqual(old.headers.authorization, next.headers.authorization);
    assert.equal(options.path, '/replacement');
  } finally { release.resolve(); await closing; await starting; await request; await server.close(); }
});
