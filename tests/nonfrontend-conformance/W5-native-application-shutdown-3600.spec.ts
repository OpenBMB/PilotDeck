import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, open } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { PilotDeckServerShutdownBundle } from '../../src/cli/PilotDeckServerShutdownBundle.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { InProcessGateway } from '../../src/gateway/client/InProcessGateway.js';
import { SessionRouter } from '../../src/gateway/SessionRouter.js';
import { AgentHandle } from '../../src/agent/scope/AgentHandle.js';
import type { AgentSession } from '../../src/agent/session/AgentSession.js';
import type { AgentSubmitOptions } from '../../src/agent/protocol/input.js';
import type { AlwaysOnControlPort } from '../../src/always-on/protocol/AlwaysOnControlPort.js';
const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise<void>(done => setImmediate(done));

test('W5 3600 application shutdown waits native standalone actual Gateway close before downstream teardown', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'native-app-shutdown-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', new Date());
  const descriptor = await open(join(home, 'owned-session-resource'), 'w+');
  const submitEntered = gate(), submitRelease = gate(), closeEntered = gate(), closeRelease = gate();
  let handle: AgentHandle | undefined, sessionKey = '', submits = 0, closes = 0;
  const stages: string[] = [];
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession(context) {
    sessionKey = context.sessionKey;
    const session = { sessionId: sessionKey, snapshot: () => ({ messages: [] }),
      async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
        submits++; submitEntered.resolve(); await submitRelease.promise;
        yield { type: 'turn_completed', sessionId: sessionKey, turnId: options.turnId!,
          result: { type: 'success', stopReason: 'completed', usage: {}, messages: [] } };
      }, recordAgentStatusMessage: async () => true,
    } as unknown as AgentSession;
    handle = new AgentHandle(session, { async onDispose() { closes++; closeEntered.resolve(); await closeRelease.promise; await descriptor.close(); stages.push('native-close'); } });
    return handle;
  } });
  const gateway = new InProcessGateway(router, { setSessionCwd() {} });
  const automation = new ProjectAutomationBundle({ config: {}, pilotHome: home, alwaysOnStorageProvider: { create: () => storage } });
  let control: AlwaysOnControlPort | undefined;
  automation.attach({ agentGateway: gateway, updateSubsystems(update) { control = update.alwaysOnControl; } });
  const shutdown = new PilotDeckServerShutdownBundle({ automation,
    async closeServer() { stages.push('server'); }, async flushChannelState() { stages.push('flush'); },
    async disposeGateway() { stages.push('gateway'); await gateway.disposeAsync(); await router.shutdown(); },
    telemetry: { snapshot: () => ({}), async shutdown() { stages.push('telemetry'); } }, log() {},
  });
  let applying: ReturnType<AlwaysOnControlPort['applyCycle']> | undefined, stopping: Promise<void> | undefined, stopped = false;
  try {
    await automation.start(); const original = control!; assert.ok(original);
    applying = original.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' }); await submitEntered.promise;
    stopping = shutdown.stop(); assert.equal(shutdown.stop(), stopping); void stopping.then(() => { stopped = true; });
    await tick(); assert.equal(stopped, false); assert.deepEqual(stages, []);
    await assert.rejects(original.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' }), /draining or stopped/);
    submitRelease.resolve(); await closeEntered.promise; await tick();
    assert.equal(handle?.state, 'draining'); assert.equal(stopped, false); assert.deepEqual(stages, []);
    assert.equal((await descriptor.stat()).isFile(), true); assert.equal(existsSync(storage.paths.discoveryLockFile), true);
    closeRelease.resolve(); const result = await applying; await stopping;
    assert.equal(result.error, undefined); assert.equal(result.sessionKey, sessionKey);
    assert.equal(submits, 1); assert.equal(closes, 1); assert.equal(handle?.state, 'disposed');
    assert.deepEqual(stages, ['native-close', 'server', 'flush', 'gateway', 'telemetry']);
    assert.equal(router.cachedSessionCount(), 0); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.equal(automation.getInitialGatewayOptions().sessionOverrides.get(sessionKey), undefined);
    await assert.rejects(descriptor.stat(), error => (error as NodeJS.ErrnoException).code === 'EBADF');
  } finally {
    submitRelease.resolve(); closeRelease.resolve();
    await Promise.allSettled([...(applying ? [applying] : []), ...(stopping ? [stopping] : [])]);
    await automation.stop(); await gateway.disposeAsync(); await router.shutdown(); await descriptor.close();
  }
});
