import assert from 'node:assert/strict';
import test from 'node:test';
import { ImPermissionHelper } from '../../dist/src/adapters/channel/protocol/ImPermissionHelper.js';

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('old permission completion stays stale after a newer decision completes and another begins', async () => {
  const helper = new ImPermissionHelper();
  const oldGate = deferred();
  const currentGate = deferred();
  const calls = [];
  const gateway = {
    permissionDecide: async ({ requestId }) => {
      calls.push(requestId);
      if (requestId === 'old') await oldGate.promise;
      if (requestId === 'current') await currentGate.promise;
      return { delivered: true };
    },
  };
  const capture = (requestId, sessionKey) => {
    helper.capture('chat', sessionKey, { type: 'permission_request', requestId, toolName: 'local_fixture', payload: {} });
    helper.confirmInitialPrompt('chat', true, requestId);
  };
  capture('old', 'old-session');
  const oldAnswer = helper.answerWithState('chat', '1', gateway);
  helper.clear('chat');
  capture('middle', 'new-session');
  const middle = await helper.answerWithState('chat', '0', gateway);
  helper.confirmAnswer('chat', middle.answerToken);
  capture('current', 'new-session');
  const currentAnswer = helper.answerWithState('chat', '1', gateway);
  try {
    assert.equal((await helper.answerWithState('chat', '0', gateway)).canAdvance, false);
    oldGate.resolve();
    assert.equal(await oldAnswer, undefined, 'completion from cleared session must never advance the replacement chat');
    assert.equal((await helper.answerWithState('chat', '0', gateway)).text, '权限决定处理中，请稍候。');
    assert.deepEqual(calls, ['old', 'middle', 'current']);
  } finally {
    oldGate.resolve();
    currentGate.resolve();
    await Promise.allSettled([oldAnswer, currentAnswer]);
    helper.clear('chat');
  }
});
