import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import type { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

for (const preference of ['preferred-local', 'missing-local']) {
  test(`W5 started AO Runtime ${preference} idle lease leaves original discovery submission and event channel internal`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-preferred-consumer-')), projectKey = join(home, 'project');
    await mkdir(projectKey);
    const now = new Date('2026-10-25T00:00:00Z');
    const config = parseAlwaysOnConfig({ trigger: { preferChannel: preference, dailyBudget: 1, cooldownMinutes: 0,
      recentUserMsgMinutes: 0, tickIntervalMinutes: 60 }, projects: { [projectKey]: { enabled: true } } }, [])!;
    const forwarded: Array<{ sessionKey: string; channelKey: string; type: string }> = [], closes: string[] = [];
    let ids = 0, submits = 0;
    const runtime = createAlwaysOnRuntime({ pilotHome: home, projectKey, config, now: () => now,
      uuid: () => 'lease-parent-' + ++ids, logger: { info() {}, warn() {} },
      onTurnEvent(sessionKey, channelKey, event) { forwarded.push({ sessionKey, channelKey, type: event.type }); },
      sessionCatalog: { async list() { return []; } }, sessionTranscriptReader: {
        async read() { assert.fail('Empty catalog'); }, async readUserPromptDigest() { assert.fail('Empty catalog'); } } });
    const leases = runtime.getChannelLeases();
    leases.set({ projectKey: join(home, 'foreign'), channelKey: 'preferred-local', writerId: 'foreign-writer', sessionKey: 'foreign-user', agentBusy: true });
    leases.set({ projectKey, channelKey: 'first-local', writerId: 'first-writer', sessionKey: 'first-user', agentBusy: false });
    leases.set({ projectKey, channelKey: 'preferred-local', writerId: 'preferred-writer', sessionKey: 'preferred-user', agentBusy: false });
    const leaseBefore = JSON.stringify(leases.list());
    const sessionKey = DiscoveryFire.deriveDiscoverySessionKey(projectKey, 'lease-parent-1');
    runtime.bindAgentGateway({ async *submitTurn(input) {
      submits++; assert.equal(input.channelKey, 'always-on/discovery'); assert.equal(input.sessionKey, sessionKey);
      assert.equal(input.runId, 'lease-parent-1.discovery'); assert.equal(input.projectKey, projectKey);
      assert.equal(input.mode, 'bypassPermissions'); assert.ok(input.message.length > 0);
      assert.ok(existsSync(runtime.paths.discoveryLockFile));
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
    try {
      await runtime.start();
      const scheduler = (runtime as unknown as { scheduler: DiscoveryScheduler }).scheduler; assert.ok(scheduler);
      assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' });
      await runtime.stop();
      assert.equal(submits, 1); assert.deepEqual(closes, [sessionKey]);
      assert.deepEqual(forwarded, [{ sessionKey, channelKey: 'always-on/discovery', type: 'turn_completed' }]);
      assert.equal(JSON.stringify(leases.list()), leaseBefore);
      const cold = await new DiscoveryStateStore(runtime.paths).read(now);
      assert.equal(cold.todayRunCount, 1); assert.equal(cold.lastFireOutcome, 'no_plan');
      assert.equal(existsSync(runtime.paths.discoveryLockFile), false);
      const history = (await readFile(runtime.paths.runHistoryFile, 'utf8')).trimEnd().split('\n').map(line => JSON.parse(line));
      assert.equal(history.length, 1); assert.equal(history[0].runId, 'lease-parent-1');
      t.diagnostic(JSON.stringify({ preference, idleOwnLeases: 2, foreignBusyIgnored: true, originalFireSubmits: 1,
        submittedChannel: 'always-on/discovery', forwardedChannels: forwarded.map(event => event.channelKey),
        externalChannelDeliveries: 0, nativeTerminal: 'no_plan', providerCalls: 0 }));
    } finally { await runtime.stop(); }
  });
}
