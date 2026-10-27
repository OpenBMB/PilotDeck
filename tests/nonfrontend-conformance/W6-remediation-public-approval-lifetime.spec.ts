import assert from 'node:assert/strict';
import test from 'node:test';
import { createPublicApprovalBridge } from '../../src/composition/publicApprovalBridge.js';
import type { GatewaySopResumeInput } from '../../src/gateway/protocol/types.js';
import type { StaffDeckSopResumeResult } from '../../src/sop/staffdeck/types.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const binding = { tenantId: 'original-tenant', agentId: 'original-agent', pilotDeckUserId: 'original-owner' };
const subject = { tenantId: binding.tenantId, userId: 'original-approver', source: 'web' as const,
  role: 'member' as const, disabled: false };
const session = { ...binding, sessionKey: 'original-session', projectKey: '/original-project' };
const command = (requestId: string): GatewaySopResumeInput => ({ sessionKey: session.sessionKey,
  projectKey: session.projectKey, source: 'human', requestId, waitId: 'original-wait', expectedRevision: 7,
  message: 'original approval', approverAuthorization: 'Bearer local-fixture' });

test('W6 public approval same-scope resolver refusal stays original while independent request completes once', async () => {
  const entered = deferred<void>(); const release = deferred<void>();
  const refusal = new Error('original resolver refusal');
  let resolutions = 0; let authentications = 0;
  const forwarded: unknown[] = [];
  const receipt = { original: 'controlled-owner-receipt' } as unknown as StaffDeckSopResumeResult;
  const bridge = createPublicApprovalBridge({ binding,
    authenticate: async ({ bearer }) => { assert.equal(bearer, 'local-fixture'); authentications++; return subject; },
    resolveSession: async input => {
      assert.deepEqual(input, { sessionKey: session.sessionKey, projectKey: session.projectKey, binding, subject, signal: undefined });
      if (++resolutions === 1) { entered.resolve(); await release.promise; throw refusal; }
      return session;
    },
    status: async () => { throw new Error('resume has no status preflight'); },
    resume: async input => { forwarded.push(input); return receipt; },
  });
  const first = bridge.resume(command('first-request')).catch(error => error);
  await entered.promise;
  try {
    assert.equal(await bridge.resume(command('second-request')), receipt);
    assert.equal(forwarded.length, 1);
    release.resolve(); assert.equal(await first, refusal);
    await tick();
    assert.equal(authentications, 2); assert.equal(resolutions, 2);
    assert.deepEqual(forwarded, [{ sessionKey: session.sessionKey, projectKey: session.projectKey,
      source: 'human', requestId: 'second-request', waitId: 'original-wait', message: 'original approval',
      expectedRevision: 7, authority: { tenantId: binding.tenantId, sessionId: session.sessionKey, subject } }]);
  } finally { release.resolve(); await first; }
});

for (const operation of ['status', 'resume'] as const) {
  test(`W6 public approval canceled held ${operation} resolver admits no owner callback`, async () => {
    const entered = deferred<void>(); const release = deferred<void>();
    const controller = new AbortController(); const reason = new Error('original caller cancel');
    let callbacks = 0;
    const bridge = createPublicApprovalBridge({ binding,
      authenticate: async input => { assert.equal(input.signal, controller.signal); return subject; },
      resolveSession: async input => {
        assert.equal(input.signal, controller.signal); entered.resolve(); await release.promise; return session;
      },
      status: async () => { callbacks++; return undefined; },
      resume: async () => { callbacks++; throw new Error('canceled resolver must not resume'); },
    });
    let settled = false;
    const pending = bridge[operation](command('original-request'), controller.signal)
      .then(value => { settled = true; return value; }, error => { settled = true; return error; });
    await entered.promise;
    try {
      controller.abort(reason); await tick();
      assert.equal(settled, false); assert.equal(callbacks, 0);
      release.resolve(); assert.equal(await pending, reason);
      assert.equal(callbacks, 0);
    } finally { release.resolve(); await pending; }
  });
}
