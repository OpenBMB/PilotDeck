import assert from 'node:assert/strict';
import { mkdtemp, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';

test('W5 retired AO binding characterizes direct-runtime acceptance and manager refusal without activation', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'retired-binding-'));
  let effects = 0;
  const gateway = { async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } };
  const observed: { method: string; directBound: boolean; directStartRefused: boolean; managerBound: boolean }[] = [];
  for (const method of ['bindAgentGateway', 'bindGateway'] as const) {
    const projectKey = join(home, method), config = defaultAlwaysOnConfig();
    config.projects = { [projectKey]: { enabled: true } };
    const runtime = createAlwaysOnRuntime({ pilotHome: home, projectKey, config, skipToolCreation: true,
      logger: { info() {}, warn() {} } });
    const manager = createAlwaysOnManager({ pilotHome: home, config, logger: { info() {}, warn() {} } });
    await runtime.stop(); await manager.stop();
    try {
      assert.doesNotThrow(() => runtime[method](gateway));
      await assert.rejects(runtime.start(), /draining/);
      assert.equal((await runtime.applyCycle({ projectKey, projectName: 'Retired', workCycleId: 'missing' })).error?.code, 'not_ready');
      assert.equal((await runtime.rerunPlan({ projectKey, planId: 'missing' })).error?.code, 'not_ready');
      assert.equal((await runtime.abortRun({ projectKey, sessionKey: 'missing' })).error?.code, 'not_ready');
      assert.throws(() => manager[method](gateway), /draining/);
      observed.push({ method, directBound: true, directStartRefused: true, managerBound: false });
    } finally { await runtime.stop(); await manager.stop(); }
  }
  assert.equal(effects, 0); assert.deepEqual(await readdir(home), []);
  t.diagnostic(JSON.stringify({ observed, gatewayEffects: effects, diskEntries: 0,
    scope: 'No scheduler start, timer/watcher acquisition, physical resource leak or successful restart claimed' }));
});
