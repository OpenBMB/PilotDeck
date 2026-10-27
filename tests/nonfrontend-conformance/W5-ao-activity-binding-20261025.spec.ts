import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createAlwaysOnRuntime, type AlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import type { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

function scheduler(runtime: AlwaysOnRuntime): DiscoveryScheduler {
  const original = (runtime as unknown as { scheduler: DiscoveryScheduler }).scheduler;
  assert.ok(original); return original;
}
async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-activity-binding-'));
  const projects = ['one','two'].map(name => join(home,name)); for(const project of projects) await mkdir(project);
  const config = defaultAlwaysOnConfig(); config.trigger.dailyBudget = 0;
  config.trigger.tickIntervalMinutes = 60; config.trigger.heartbeatStaleSeconds = 30; config.trigger.recentUserMsgMinutes = 5;
  config.projects = Object.fromEntries(projects.map(project => [project,{ enabled:true }]));
  const gateway = { async *submitTurn() { assert.fail('Gates must block before dispatch'); },
    async abortTurn() { assert.fail('No abort'); }, async closeSession() { assert.fail('No session'); } };
  return { home,projects,config,gateway };
}

test('W5 AO public Runtime lease registry drives original scheduler scope idle and stale gates', async () => {
  const f = await fixture(); let clock = new Date('2026-10-25T08:00:00Z');
  const runtime = createAlwaysOnRuntime({ pilotHome:f.home,projectKey:f.projects[0],config:f.config,now:()=>clock,logger:{ info(){},warn(){} } });
  runtime.bindAgentGateway(f.gateway); await runtime.start();
  const tick = scheduler(runtime), leases = runtime.getChannelLeases();
  assert.equal(runtime.getChannelLeases(), leases);
  const own = { projectKey:f.projects[0],channelKey:'local-original',writerId:'writer',sessionKey:'user',agentBusy:true };
  try {
    leases.set({ ...own,projectKey:f.projects[1] });
    assert.deepEqual(await tick.runTickOnce(),{ outcome:'blocked',reason:'daily_budget' });
    leases.set(own); assert.deepEqual(await tick.runTickOnce(),{ outcome:'blocked',reason:'agent_busy' });
    leases.markIdle(own); assert.deepEqual(await tick.runTickOnce(),{ outcome:'blocked',reason:'recent_user_msg' });
    clock = new Date(clock.getTime()+30_000);
    assert.deepEqual(await tick.runTickOnce(),{ outcome:'blocked',reason:'recent_user_msg' });
    clock = new Date(clock.getTime()+1);
    assert.deepEqual(await tick.runTickOnce(),{ outcome:'blocked',reason:'daily_budget' });
    leases.markBusy(own); assert.deepEqual(await tick.runTickOnce(),{ outcome:'blocked',reason:'agent_busy' });
    leases.removeByWriter('writer'); assert.equal(leases.list().length,0);
    assert.deepEqual(await tick.runTickOnce(),{ outcome:'blocked',reason:'daily_budget' });
    assert.equal((await new DiscoveryStateStore(runtime.paths).read(clock)).todayRunCount,0);
    assert.equal(existsSync(runtime.paths.stateFile),false);
  } finally { await runtime.stop(); }
  assert.equal(existsSync(runtime.paths.discoveryLockFile),false);
});

test('W5 AO public Manager binding resolves live busy callback against each original project', async () => {
  const f = await fixture(), calls:string[] = []; let busy = f.projects[0];
  const manager = createAlwaysOnManager({ pilotHome:f.home,config:f.config,logger:{ info(){},warn(){} } });
  manager.bindAgentGateway(f.gateway,{ isProjectBusy(project) { calls.push(project); return project === busy; } });
  await manager.start();
  const runtimes = (manager as unknown as { runtimes:AlwaysOnRuntime[] }).runtimes;
  assert.deepEqual(runtimes.map(runtime=>runtime.projectKey),f.projects);
  try {
    assert.deepEqual(await scheduler(runtimes[0]).runTickOnce(),{ outcome:'blocked',reason:'agent_busy' });
    assert.deepEqual(await scheduler(runtimes[1]).runTickOnce(),{ outcome:'blocked',reason:'daily_budget' });
    busy = f.projects[1];
    assert.deepEqual(await scheduler(runtimes[0]).runTickOnce(),{ outcome:'blocked',reason:'daily_budget' });
    assert.deepEqual(await scheduler(runtimes[1]).runTickOnce(),{ outcome:'blocked',reason:'agent_busy' });
    assert.deepEqual(calls,[f.projects[0],f.projects[1],f.projects[0],f.projects[1]]);
    for(const runtime of runtimes) {
      assert.equal(runtime.getChannelLeases().list().length,0);
      assert.equal(existsSync(runtime.paths.stateFile),false);
    }
  } finally { await manager.stop(); }
  for(const runtime of runtimes) assert.equal(existsSync(runtime.paths.discoveryLockFile),false);
});
