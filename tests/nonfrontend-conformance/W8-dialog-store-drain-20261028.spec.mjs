import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayUserDialogChannel} from '../../src/gateway/user-dialog/GatewayUserDialogChannel.ts';
import {GatewayUserDialogBus} from '../../src/gateway/user-dialog/GatewayUserDialogBus.ts';
import {FileGatewayUserDialogStore} from '../../src/gateway/user-dialog/FileGatewayUserDialogStore.ts';

function gate() {
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  return {promise, resolve};
}

test('W8 dialog store drain cancellation joins in-flight read owner release and durable removal', async () => {
  const directory = path.join(process.env.W8_ARTIFACT_ROOT, 'dialog-authority');
  const store = new FileGatewayUserDialogStore({directory});
  const key = {projectRoot: '/original-project', pilotHome: '/original-pilot-home', sessionId: 'original-dialog-session'};
  const bus = new GatewayUserDialogBus(), abort = new AbortController();
  const reading = gate(), readRelease = gate(), releasing = gate(), ownerRelease = gate(), removing = gate(), removeRelease = gate();
  const published = gate(), timeline = [], events = [];
  let settled = false, claimedRequestId, claimedOwnerId, answer;
  const channel = new GatewayUserDialogChannel({sessionKey: key.sessionId, projectKey: key.projectRoot,
    bus, storeKey: key,
    store: {put: (...args) => store.put(...args), list: (...args) => store.list(...args),
      async remove(...args) {
        timeline.push('remove-enter'); removing.resolve(); await removeRelease.promise;
        await store.remove(...args); timeline.push('remove-complete');
      }},
    async claimStoredOwner(requestId, ownerId) {
      claimedRequestId = requestId; claimedOwnerId = ownerId;
      return (await store.claimLiveOwner(key, {requestId, ownerId, ttlMs: 60000})).owned;
    },
    renewStoredOwner: (requestId, ownerId) => store.renewLiveOwner(key, {requestId, ownerId, ttlMs: 60000}),
    async releaseStoredOwner(requestId, ownerId) {
      timeline.push('owner-release-enter'); releasing.resolve(); await ownerRelease.promise;
      const result = await store.releaseLiveOwner(key, {requestId, ownerId});
      timeline.push('owner-release-complete'); return result;
    },
    async takeStoredAnswer(requestId) {
      timeline.push('read-enter'); reading.resolve(); await readRelease.promise;
      const result = await store.takeLiveAnswer(key, requestId);
      timeline.push('read-complete'); return result;
    },
    emit(event) {events.push(event); if (event.type === 'user_dialog_request') published.resolve();},
  });
  try {
    answer = channel.requestConfirm({toolCallId: 'original-dialog-tool', toolName: 'request_user_confirm',
      prompt: 'Original confirmation', defaultValue: false, signal: abort.signal});
    answer.then(() => {settled = true; timeline.push('answer-settled');}, () => {settled = true;});
    await published.promise; await reading.promise;
    const [stored] = await store.list(key);
    assert.equal(stored.request.requestId, claimedRequestId);
    assert.equal((await store.listLive(key)).length, 1);
    assert.equal(bus.pendingCount(key.sessionId), 1);
    abort.abort(); timeline.push('abort');
    await new Promise(setImmediate);
    assert.equal(bus.pendingCount(key.sessionId), 0);
    assert.equal(settled, false);
    assert.equal(timeline.includes('owner-release-enter'), false, 'in-flight physical read must finish first');
    assert.equal(events.filter(event => event.type === 'user_dialog_cancelled').length, 1);
    readRelease.resolve(); await releasing.promise;
    assert.equal(settled, false); assert.equal((await store.listLive(key)).length, 1);
    assert.equal(timeline.includes('remove-enter'), false);
    ownerRelease.resolve(); await removing.promise;
    assert.equal(settled, false);
    assert.deepEqual(await store.listLive(key), []);
    assert.equal((await store.list(key)).length, 1, 'durable pending record remains until original remove completes');
    removeRelease.resolve();
    assert.deepEqual(await answer, {type: 'cancelled', reason: 'aborted'});
    assert.deepEqual(await store.list(key), []);
    assert.deepEqual(await store.listLive(key), []);
    assert.equal(await store.releaseLiveOwner(key, {requestId: claimedRequestId, ownerId: claimedOwnerId}), false);
    const residualFiles = fs.readdirSync(directory, {recursive: true}).filter(name => name.endsWith('.json') || name.endsWith('.lock') || name.endsWith('.tmp'));
    assert.deepEqual(residualFiles, []);
    assert.deepEqual(timeline, ['read-enter', 'abort', 'read-complete', 'owner-release-enter',
      'owner-release-complete', 'remove-enter', 'remove-complete', 'answer-settled']);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'dialog-store-drain.json'), JSON.stringify({
      timeline, events, originalStoredRequest: stored, claimedRequestId, claimedOwnerId, residualFiles,
      scope: 'Actual GatewayUserDialogChannel/Bus and FileGatewayUserDialogStore physical files. Controlled gates wrap original read/release/remove; no native browser/SDK submitTurn/cross-process/remote lease recovery claim.',
    }, null, 2));
  } finally {
    readRelease.resolve(); ownerRelease.resolve(); removeRelease.resolve(); abort.abort();
    await answer;
  }
});
