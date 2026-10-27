import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { FileGatewayUserDialogStore } from '../../src/gateway/user-dialog/FileGatewayUserDialogStore.ts';

function worker(input) {
  const child = fork('tests/nonfrontend-conformance/W6-dialog-store-process-worker.mjs', [JSON.stringify(input)], {
    execArgv: ['--import', 'tsx'], env: { ...process.env, NODE_OPTIONS: '' }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  let next = 0;
  const pending = new Map();
  const ready = new Promise((resolve, reject) => {
    child.on('message', message => {
      if (message.ready) resolve(message.pid);
      else {
        const request = pending.get(message.id);
        if (!request) return;
        pending.delete(message.id);
        if (message.error) request.reject(new Error(message.error)); else request.resolve(message.value);
      }
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code !== 0 || signal) reject(new Error(`Worker exited ${code}/${signal}`));
      for (const request of pending.values()) request.reject(new Error('Worker exited before response'));
      pending.clear();
    });
  });
  const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  const call = (method, ...args) => new Promise((resolve, reject) => {
    const id = ++next;
    pending.set(id, { resolve, reject });
    child.send({ id, method, args }, error => {
      if (error) { pending.delete(id); reject(error); }
    });
  });
  return { child, ready, call, exited };
}

test('W6 independent dialog store processes share one lease answer and owner-expiry record', async () => {
  const directory = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'dialog-process-'));
  const now = '2026-10-25T00:00:00.000Z';
  const key = { projectRoot: '/w6/process-project', pilotHome: '/w6/process-home', sessionId: 'original-session' };
  const requestId = 'original-request';
  const dialog = { request: { type: 'user_dialog_request', requestId, dialogKind: 'input',
    toolCallId: 'original-tool', toolName: 'request_user_input', prompt: 'Value?' }, createdAt: now };
  const native = new FileGatewayUserDialogStore({ directory, now: () => new Date(now) });
  await native.put(key, dialog);
  const workers = [worker({ directory, now }), worker({ directory, now })];
  const observations = { parent: process.pid, directory };
  try {
    observations.pids = await Promise.all(workers.map(value => value.ready));
    assert.equal(new Set([process.pid, ...observations.pids]).size, 3);
    assert.deepEqual(await workers[1].call('list', key), [dialog]);
    const owner = await workers[0].call('claimLiveOwner', key, { requestId, ownerId: 'original-gateway', ttlMs: 1000 });
    assert.equal(owner.owned, true);
    assert.deepEqual(await workers[1].call('listLive', key), [dialog]);
    const claims = await Promise.all(workers.map(value => value.call('claimLive', key, { requestId, ttlMs: 1000 })));
    assert.equal(claims.filter(value => value.claimed).length, 1);
    const winner = claims.findIndex(value => value.claimed), loser = 1 - winner;
    assert.deepEqual(claims[loser], { claimed: false, reason: 'claimed', expiresAt: claims[winner].expiresAt });
    assert.equal(await workers[loser].call('submitLiveAnswer', key, {
      requestId, leaseId: 'foreign', result: { behavior: 'cancelled', reason: 'foreign' },
    }), false);
    const result = { behavior: 'answered', value: { original: [0, false, null, 'answer'] } };
    assert.equal(await workers[winner].call('submitLiveAnswer', key, { requestId, leaseId: claims[winner].leaseId, result }), true);
    const before = await readFile(native.recordPath(key));
    assert.equal(await workers[loser].call('submitLiveAnswer', key, {
      requestId, leaseId: claims[winner].leaseId, result: { behavior: 'cancelled', reason: 'late' },
    }), false);
    assert.deepEqual(await readFile(native.recordPath(key)), before);
    const answers = await Promise.all(workers.map(value => value.call('takeLiveAnswer', key, requestId)));
    assert.equal(answers.filter(Boolean).length, 1);
    assert.deepEqual(answers.find(Boolean), { requestId, result, submittedAt: now });
    assert.deepEqual(await Promise.all(workers.map(value => value.call('takeLiveAnswer', key, requestId))), [undefined, undefined]);
    await Promise.all(workers.map(value => value.call('setClock', '2026-10-25T00:00:01.001Z')));
    assert.deepEqual(await workers[1].call('listLive', key), []);
    assert.deepEqual(await workers[1].call('list', key), [dialog]);
    assert.equal(await workers[0].call('renewLiveOwner', key, { requestId, ownerId: 'original-gateway', ttlMs: 1000 }), false);
    observations.claims = claims;
    observations.answers = answers;
    observations.pendingAfterOwnerExpiry = await workers[1].call('list', key);
    await workers[1].call('remove', key, requestId);
    assert.deepEqual(await workers[0].call('list', key), []);
  } finally {
    await Promise.all(workers.map(async value => {
      if (value.child.connected) await value.call('close');
      const exit = await value.exited;
      assert.deepEqual(exit, { code: 0, signal: null });
    }));
  }
  observations.workersExited = true;
  await writeFile(join(process.env.W6_ARTIFACT_ROOT, 'evidence.json'), JSON.stringify(observations, null, 2) + '\n');
  console.log('W6_DIALOG_PROCESSES ' + JSON.stringify(observations));
});
