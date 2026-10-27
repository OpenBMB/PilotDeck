import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, open } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { SessionRouter } from '../../src/gateway/SessionRouter.js';
import { AgentHandle } from '../../src/agent/scope/AgentHandle.js';
import type { AgentSession } from '../../src/agent/session/AgentSession.js';
const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 3500 native fallback close refusal keeps router fenced and distinguishes original descriptor release', async t => {
  for (const releasedBeforeFailure of [false, true]) {
    const home = await mkdtemp(join(root!, 'native-close-refusal-')), projectKey = join(home, 'project'); await mkdir(projectKey);
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', new Date());
    const descriptor = await open(join(home, 'owned-session-resource'), 'w+'), original = new Error('original physical owner close refusal');
    let handle: AgentHandle | undefined, sessionKey = '', creates = 0, closes = 0;
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession(context) {
      creates++; sessionKey = context.sessionKey;
      handle = new AgentHandle({ sessionId: sessionKey } as AgentSession, { async onDispose() {
        closes++; if (releasedBeforeFailure) await descriptor.close(); throw original;
      } }); return handle;
    } });
    const overrides = new SessionConfigOverrides();
    const control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: overrides,
      alwaysOnStorageProvider: { create: () => storage }, agentGateway: {
        async *submitTurn(input) {
          await router.getOrCreate({ sessionKey: input.sessionKey, channelKey: input.channelKey, projectKey });
          yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
        }, async abortTurn() {}, async closeSession(input) { await router.close(input.sessionKey); },
      } });
    try {
      const result = await control.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' }); await control.stop();
      assert.equal(result.error, undefined); assert.equal(handle?.state, 'dispose_failed'); assert.equal(closes, 1);
      assert.equal(router.cachedSessionCount(), 0); assert.equal(overrides.get(sessionKey), undefined);
      assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      await assert.rejects(router.getOrCreate({ sessionKey, channelKey: 'always-on/apply', projectKey }), e => e instanceof AggregateError && e.errors.includes(original));
      assert.equal(creates, 1); assert.equal(closes, 1);
      if (releasedBeforeFailure) await assert.rejects(descriptor.stat(), e => (e as NodeJS.ErrnoException).code === 'EBADF');
      else assert.equal((await descriptor.stat()).isFile(), true);
      t.diagnostic(JSON.stringify({ releasedBeforeFailure, nativeHandleState: handle?.state, providerStopped: true,
        originalDescriptorStillOpen: !releasedBeforeFailure, routerReacquisitionDenied: true }));
    } finally {
      await descriptor.close(); await control.stop(); await Promise.allSettled([router.shutdown()]);
    }
  }
});
