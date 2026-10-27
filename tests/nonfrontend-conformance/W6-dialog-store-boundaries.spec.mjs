import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { FileGatewayUserDialogStore } from '../../dist/src/gateway/user-dialog/FileGatewayUserDialogStore.js';
import {
  HttpGatewayUserDialogStore,
  createGatewayUserDialogStoreHttpHandler,
  startGatewayUserDialogStoreHttpServer,
} from '../../dist/src/gateway/user-dialog/HttpGatewayUserDialogStore.js';

const key = { projectRoot: '/w6/project', pilotHome: '/w6/home', sessionId: 'w6-dialog' };
const dialog = {
  request: {
    type: 'user_dialog_request', requestId: 'request', dialogKind: 'input',
    toolCallId: 'tool', toolName: 'request_user_input', prompt: 'Value?',
  },
  createdAt: '2026-10-22T00:00:00.000Z',
};

test('real HTTP and file store preserve exact answer, competing lease and duplicate registration', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'dialog-store-'));
  const now = new Date('2026-10-22T00:00:00.000Z');
  let server;
  try {
    const store = new FileGatewayUserDialogStore({ directory: root, now: () => now });
    server = await startGatewayUserDialogStoreHttpServer({ store, authorizationToken: 'w6-local' });
    const first = new HttpGatewayUserDialogStore({ url: server.url, authorizationToken: 'w6-local' });
    const second = new HttpGatewayUserDialogStore({ url: server.url, authorizationToken: 'w6-local' });
    await first.put(key, dialog);
    assert.equal((await first.claimLiveOwner(key, { requestId: 'request', ownerId: 'owner', ttlMs: 1000 })).owned, true);
    assert.deepEqual(await second.listLive(key), [dialog]);
    const claims = await Promise.all([first, second].map(client => client.claimLive(key, { requestId: 'request', ttlMs: 1000 })));
    assert.equal(claims.filter(claim => claim.claimed).length, 1);
    const winner = claims.find(claim => claim.claimed);
    assert.deepEqual(claims.find(claim => !claim.claimed), { claimed: false, reason: 'claimed', expiresAt: winner.expiresAt });
    assert.equal(await second.submitLiveAnswer(key, {
      requestId: 'request', leaseId: 'foreign', result: { behavior: 'answered', value: 'wrong' },
    }), false);
    const result = { behavior: 'answered', value: { command: 'local-only', nested: [0, false, null] } };
    assert.equal(await first.submitLiveAnswer(key, { requestId: 'request', leaseId: winner.leaseId, result }), true);
    await second.put(key, dialog);
    assert.deepEqual(await second.claimLive(key, { requestId: 'request', ttlMs: 1000 }), {
      claimed: false, reason: 'claimed', expiresAt: winner.expiresAt,
    });
    assert.deepEqual(await first.takeLiveAnswer(key, 'request'), {
      requestId: 'request', result, submittedAt: now.toISOString(),
    });
    assert.equal(await second.takeLiveAnswer(key, 'request'), undefined);
    assert.equal(await first.releaseLive(key, { requestId: 'request', leaseId: winner.leaseId }), true);
    assert.equal(await second.releaseLiveOwner(key, { requestId: 'request', ownerId: 'owner' }), true);
    assert.deepEqual(await first.listLive(key), []);
    await first.remove(key, 'request');
    assert.deepEqual(await second.list(key), []);
  } finally {
    await server?.close();
    await rm(root, { recursive: true, force: true });
  }
});

test('handler rejects invalid auth, version and lease input before dispatch and preserves store failure', async () => {
  let dispatches = 0;
  const methods = ['put', 'list', 'remove', 'clear', 'listLive', 'claimLive', 'releaseLive',
    'submitLiveAnswer', 'takeLiveAnswer', 'claimLiveOwner', 'renewLiveOwner', 'releaseLiveOwner'];
  const store = Object.fromEntries(methods.map(method => [method, async () => {
    dispatches++;
    throw new Error('original-store-failure');
  }]));
  const handler = createGatewayUserDialogStoreHttpHandler({ store, authorizationToken: 'w6-local' });
  const request = (operation, body, token = 'w6-local') => new Request(
    `http://localhost/v1/gateway-user-dialog-store/${operation}`,
    { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) },
  );
  for (const [operation, body, token, status, error] of [
    ['list', { version: 1, key }, 'foreign', 401, 'unauthorized'],
    ['list', { version: 2, key }, 'w6-local', 400, 'invalid_request'],
    ['claimLive', { version: 1, key, input: { requestId: 'request', ttlMs: 0 } }, 'w6-local', 400, 'invalid_request'],
  ]) {
    const response = await handler(request(operation, body, token));
    assert.equal(response.status, status);
    assert.equal((await response.json()).error, error);
  }
  assert.equal(dispatches, 0);
  const response = await handler(request('list', { version: 1, key }));
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { version: 1, error: 'store_failure', message: 'original-store-failure' });
  assert.equal(dispatches, 1);
});

test('client deadline remains active during response JSON consumption and makes no retry', async () => {
  let attempts = 0;
  let observedSignal;
  const client = new HttpGatewayUserDialogStore({
    url: 'http://localhost/v1/gateway-user-dialog-store/', authorizationToken: 'w6-local', timeoutMs: 15,
    fetch: async (_url, options) => {
      attempts++;
      observedSignal = options.signal;
      return { ok: true, json: () => new Promise((_resolve, reject) => {
        observedSignal.addEventListener('abort', () => reject(new Error('held-body-aborted')), { once: true });
      }) };
    },
  });
  await assert.rejects(client.list(key), /returned an invalid response/);
  assert.equal(observedSignal.aborted, true);
  assert.equal(observedSignal.reason, 'gateway_user_dialog_store_timeout');
  assert.equal(attempts, 1);
});
