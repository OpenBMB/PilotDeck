import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 0835 manual Always-On tick shutdown waits original fire settlement and lock release', async () => {
  for (const fail of [false, true]) {
    const home = await mkdtemp(join(root, 'manual-tick-drain-')); const projectKey = join(home, 'project'); await mkdir(projectKey);
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
    let entered!: () => void, release!: () => void, calls = 0;
    const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
    const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
      now: () => now, uuid: () => 'original', logger: { info() {}, warn() {} }, isSessionInFlight: () => false,
      fire: { async run() { calls++; entered(); await gate; if (fail) throw new Error('original manual fire refusal'); return { outcome: 'executed' }; } } as never });
    const ticking = scheduler.runTickOnce(); const observed = ticking.then(result => result, error => error); let premature = false;
    try {
      await began; const stopping = scheduler.stop(); assert.equal(scheduler.stop(), stopping);
      let settled = false; void stopping.then(() => { settled = true; }); await new Promise(resolve => setImmediate(resolve)); premature = settled;
      assert.equal(existsSync(storage.paths.discoveryLockFile), true);
      assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' });
      release(); const result = await observed; await stopping;
      if (fail) assert.match(result.message, /original manual fire refusal/); else assert.deepEqual(result, { outcome: 'fired' });
      assert.equal(calls, 1); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    } finally { release(); await observed; await scheduler.stop(); }
    assert.equal(premature, false, 'Stop must wait for an admitted manual fire and original lock cleanup');
  }
});

test('W5 0835 manual Always-On tick pending native state read cannot dispatch after stop', async () => {
  const home = await mkdtemp(join(root, 'manual-tick-read-')); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  const originalRead = storage.stateStore.read.bind(storage.stateStore); let entered!: () => void, release!: () => void, calls = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  storage.stateStore.read = async date => { const state = await originalRead(date); entered(); await gate; return state; };
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
    now: () => now, uuid: () => 'forbidden', logger: { info() {}, warn() {} }, isSessionInFlight: () => false,
    fire: { async run() { calls++; return { outcome: 'executed' }; } } as never });
  const ticking = scheduler.runTickOnce(); let premature = false; let result;
  try {
    await began; const stopping = scheduler.stop(); let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); premature = settled; release(); result = await ticking; await stopping;
  } finally { release(); await ticking; await scheduler.stop(); }
  assert.equal(calls, 0, 'A pre-admission state read must not resume into a new fire after stop');
  assert.equal(premature, false); assert.deepEqual(result, { outcome: 'blocked', reason: 'project_disabled' });
  assert.equal(existsSync(storage.paths.discoveryLockFile), false); assert.equal((await originalRead(now)).todayRunCount, 0);
});

test('W5 0835 shutdown waits every concurrent manual tick and retains original read refusal', async () => {
  const home = await mkdtemp(join(root, 'manual-ticks-all-')); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  const originalRead = storage.stateStore.read.bind(storage.stateStore); const original = new Error('original tick read refusal');
  const releases: Array<() => void> = []; let entered!: () => void, reads = 0, calls = 0;
  const both = new Promise<void>(resolve => { entered = resolve; });
  storage.stateStore.read = async date => {
    const index = reads++; const state = await originalRead(date);
    await new Promise<void>(resolve => { releases[index] = resolve; if (releases.filter(Boolean).length === 2) entered(); });
    if (index === 0) throw original; return state;
  };
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
    now: () => now, uuid: () => 'forbidden', logger: { info() {}, warn() {} }, isSessionInFlight: () => false,
    fire: { async run() { calls++; return { outcome: 'executed' }; } } as never });
  const ticks = [scheduler.runTickOnce(), scheduler.runTickOnce()]; const observed = ticks.map(tick => tick.then(value => value, error => error));
  try {
    await both; const stopping = scheduler.stop(); let settled = false; void stopping.then(() => { settled = true; });
    releases[0](); assert.equal(await observed[0], original); await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    releases[1](); assert.deepEqual(await observed[1], { outcome: 'blocked', reason: 'project_disabled' }); await stopping;
    assert.equal(calls, 0); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
  } finally { releases.forEach(release => release()); await Promise.all(observed); await scheduler.stop(); }
});

test('W5 0835 shutdown during original locked state mutation drains and releases without fire dispatch', async () => {
  const home = await mkdtemp(join(root, 'manual-tick-locked-write-')); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  let entered!: () => void, release!: () => void, calls = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  const mark = storage.stateStore.markFireStarted.bind(storage.stateStore);
  storage.stateStore.markFireStarted = async (runId, date) => { await mark(runId, date); entered(); await gate; };
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
    now: () => now, uuid: () => 'original', logger: { info() {}, warn() {} }, isSessionInFlight: () => false,
    fire: { async run() { calls++; return { outcome: 'executed' }; } } as never });
  const tick = scheduler.runTickOnce();
  try {
    await began; assert.equal(existsSync(storage.paths.discoveryLockFile), true); const stopping = scheduler.stop(); let settled = false;
    void stopping.then(() => { settled = true; }); await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    release(); assert.deepEqual(await tick, { outcome: 'blocked', reason: 'project_disabled' }); await stopping;
    assert.equal(calls, 0); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.equal((await storage.stateStore.read(now)).todayRunCount, 1);
  } finally { release(); await tick; await scheduler.stop(); }
});
