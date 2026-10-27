import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
import path from 'node:path';

const file = 'ui/server/routes/settings.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const compiled = ast.statements.filter(node => !ts.isImportDeclaration(node) && !ts.isExportAssignment(node))
  .map(node => node.getText(ast)).join('\n');
function fixture({ createFailure, sendFailure, preferencesFailure, saveFailure, notifyFailure, rejectSend = sendFailure !== undefined } = {}) {
  const handlers = new Map(), calls = [], logs = [], responses = [];
  const router = Object.fromEntries(['get', 'put', 'post', 'patch', 'delete'].map(method => [method, (route, handler) => handlers.set(method + route, handler)]));
  let observed = 0, release;
  const send = new Promise((resolve, reject) => { release = () => rejectSend ? reject(sendFailure) : resolve(); });
  // Host sink prevents the original fire-and-forget rejection from escaping the test process.
  Promise.prototype.then.call(send, undefined, () => {});
  const originalThen = send.then.bind(send);
  send.then = (...args) => { observed++; return originalThen(...args); };
  send.catch = callback => { observed++; return originalThen(undefined, callback); };
  vm.runInNewContext(compiled, {
    express: { Router: () => router }, console: { error(...args) { logs.push(args); } },
    pushSubscriptionsDb: { saveSubscription(...args) { calls.push(['save', ...args]); if (saveFailure) throw saveFailure; } },
    notificationPreferencesDb: {
      getPreferences(user) { calls.push(['get', user]); return { channels: { webPush: false, other: true } }; },
      updatePreferences(user, value) { calls.push(['preferences', user, value]); if (preferencesFailure) throw preferencesFailure; },
    },
    createNotificationEvent(input) { calls.push(['event', input]); if (createFailure) throw createFailure; return { id: 'event' }; },
    notifyUserIfEnabled(input) { calls.push(['notify', input]); if (notifyFailure) throw notifyFailure; return send; },
  });
  const res = { status(code) { responses.push(['status', code]); return res; }, json(body) { responses.push(['json', JSON.parse(JSON.stringify(body))]); return res; } };
  const run = () => handlers.get('post/push/subscribe')({ user: { id: 'selected-user' }, body: {
    endpoint: 'https://controlled.invalid/subscription', keys: { p256dh: 'placeholder', auth: 'placeholder' },
  } }, res);
  return { calls, logs, responses, run, release, observed: () => observed };
}

test('Push confirmation synchronous event failure cannot attempt a second response after successful save', async () => {
  const failure = new Error('event failed'), f = fixture({ createFailure: failure });
  await f.run();
  assert.deepEqual(f.responses, [['json', { success: true }]]);
  assert.equal(f.logs[0][1], failure);
  assert.equal(f.calls.filter(([name]) => name === 'save').length, 1);
});

test('Push confirmation asynchronous rejection is observed after response without replay or second response', async () => {
  const failure = new Error('notify failed'), f = fixture({ sendFailure: failure });
  const pending = f.run(); f.release(); await pending;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.observed() > 0, true, 'notification promise must have an owner');
  assert.deepEqual(f.responses, [['json', { success: true }]]);
  assert.equal(f.logs[0]?.[1], failure);
  assert.equal(f.calls.filter(([name]) => name === 'notify').length, 1);
});

test('Push subscribe persists selected user and preferences before response and confirmation', async () => {
  const f = fixture(); const pending = f.run();
  assert.deepEqual(f.responses, [['json', { success: true }]]); f.release(); await pending;
  assert.deepEqual(f.calls.map(([name]) => name), ['save', 'get', 'preferences', 'event', 'notify']);
  assert.equal(f.calls[0][1], 'selected-user');
  assert.equal(f.calls[2][2].channels.other, true); assert.equal(f.calls[2][2].channels.webPush, true);
  assert.equal(f.calls[4][1].userId, 'selected-user');
});

test('Push subscribe original save and preference failures return one error without confirmation', async () => {
  for (const stage of ['saveFailure', 'preferencesFailure']) {
    const failure = new Error(stage), f = fixture({ [stage]: failure });
    await f.run();
    assert.deepEqual(f.responses, [['status', 500], ['json', { error: 'Failed to save push subscription' }]]);
    assert.equal(f.calls.some(([name]) => name === 'notify'), false);
    assert.equal(f.logs[0][1], failure);
  }
});

test('Push confirmation synchronous send rejection and falsy asynchronous cause are observed exactly', async () => {
  for (const failure of [new Error('sync send'), false]) {
    const f = fixture(failure === false ? { sendFailure: false } : { notifyFailure: failure });
    const pending = f.run(); f.release(); await pending;
    assert.deepEqual(f.responses, [['json', { success: true }]]);
    assert.equal(f.logs[0][1], failure);
  }
});

test('Native Express subscription success remains sent while confirmation rejects later', async t => {
  const express = createRequire(path.resolve('ui/package.json'))('express');
  const failure = new Error('native confirmation');
  let reject, entered;
  const gate = new Promise((_resolve, no) => { reject = no; });
  const ready = new Promise(resolve => { entered = resolve; });
  const logs = [], calls = [];
  const router = vm.runInNewContext(compiled + '\nrouter;', {
    express, console: { error(...args) { logs.push(args); } },
    pushSubscriptionsDb: { saveSubscription() { calls.push('save'); } },
    notificationPreferencesDb: { getPreferences: () => ({ channels: { webPush: true } }) },
    createNotificationEvent: () => ({ id: 'controlled' }), notifyUserIfEnabled() { entered(); return gate; },
  });
  const app = express(); app.use(express.json()); app.use((req, _res, next) => { req.user = { id: 'selected' }; next(); }); app.use(router);
  const server = await new Promise(resolve => { const active = app.listen(0, '127.0.0.1', () => resolve(active)); });
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/push/subscribe`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint: 'https://controlled.invalid', keys: { p256dh: 'placeholder', auth: 'placeholder' } }) });
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), { success: true });
  await ready; reject(failure); await new Promise(resolve => setImmediate(resolve));
  assert.equal(logs[0][1], failure); assert.deepEqual(calls, ['save']);
});
