import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { ImAttachmentStore } from '../../dist/src/adapters/channel/protocol/ImAttachmentStore.js';

test('W6 attachment download deadline remains active while the response body is pending', async () => {
  let signal;
  let rejectBody;
  let bodyStarted;
  const enteredBody = new Promise(resolve => { bodyStarted = resolve; });
  const body = new Promise((_resolve, reject) => { rejectBody = reject; });
  const fixtureCleanup = new Error('W6-body-cleanup');
  const store = new ImAttachmentStore({
    rootDir: process.env.W6_ARTIFACT_ROOT,
    channelKey: 'W6-local', fetchTimeoutMs: 15,
    async fetchImpl(_url, options) {
      signal = options.signal;
      signal.addEventListener('abort', () => rejectBody(new DOMException('Aborted', 'AbortError')), { once: true });
      return {
        ok: true, headers: new Headers(),
        arrayBuffer() { bodyStarted(); return body; },
      };
    },
  });
  const pending = store.saveFromUrl({ url: 'https://W6-injected.invalid/file', chatId: 'chat', messageId: 'message', type: 'file' })
    .then(value => ({ value }), error => ({ error }));
  try {
    await enteredBody;
    await delay(60);
    assert.equal(signal.aborted, true, 'headers completed but the configured download timeout no longer covers the stalled body');
    const result = await pending;
    assert.equal(result.error?.name, 'AbortError');
  } finally {
    rejectBody(fixtureCleanup);
    await pending;
  }
});
