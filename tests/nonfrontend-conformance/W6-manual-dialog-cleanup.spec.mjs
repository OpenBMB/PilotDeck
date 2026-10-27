import assert from 'node:assert/strict';
import test from 'node:test';
import { createManualUserDialogRenderer } from '../../packages/sdk/dist/manual-dialog-renderer.js';

test('W6 failed manual renderer startup releases its acquired watch subscription', async () => {
  const watches = new Set();
  const failure = new Error('W6-list-refused');
  const client = { dialogs: {
    async watch(_input, callback) { watches.add(callback); return () => watches.delete(callback); },
    async list() { throw failure; },
  } };
  try {
    await assert.rejects(createManualUserDialogRenderer(client, {
      sessionId: 'W6-session', render() { assert.fail('no dialog was listed'); },
    }), error => error === failure);
    assert.equal(watches.size, 0, 'startup rejected without returning a handle but the watch remains subscribed');
  } finally {
    watches.clear();
  }
});

test('W6 manual renderer releases a lease acquired after close', async () => {
  let records = [];
  let resolveClaim;
  let enteredClaim;
  const entered = new Promise(resolve => { enteredClaim = resolve; });
  const claim = new Promise(resolve => { resolveClaim = resolve; });
  const releases = [];
  let watches = 0;
  const client = { dialogs: {
    async watch() { watches++; return () => watches--; },
    async list() { return records; },
    claim() { enteredClaim(); return claim; },
    async release(input) { releases.push(input); return true; },
  } };
  const renderer = await createManualUserDialogRenderer(client, {
    sessionId: 'W6-session', render() { assert.fail('closed renderer must not render'); },
  });
  try {
    records = [{ requestId: 'W6-dialog', dialogKind: 'input', payload: { prompt: 'W6' } }];
    const refresh = renderer.refresh();
    await entered;
    renderer.close();
    assert.equal(watches, 0);
    resolveClaim({ claimed: true, leaseId: 'W6-late-lease' });
    await refresh;
    assert.deepEqual(releases, [{ sessionId: 'W6-session', requestId: 'W6-dialog', leaseId: 'W6-late-lease' }],
      'successful late claim is dropped without releasing the Gateway lease');
  } finally {
    renderer.close();
    resolveClaim({ claimed: false });
  }
});
