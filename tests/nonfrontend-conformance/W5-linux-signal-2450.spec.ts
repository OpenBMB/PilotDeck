import assert from 'node:assert/strict';
import { watch } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { SignalWatcher } from '../../src/always-on/runtime/SignalWatcher.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function bounded<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>;
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Linux native signal timed out')), ms); })]); }
  finally { clearTimeout(timer); }
}

test('W5 2450 Linux native recursive watcher receives nested changes and closes its original handle once', async () => {
  assert.equal(process.platform, 'linux');
  const projectRoot = await mkdtemp(join(root!, 'native-watch-')); await mkdir(join(projectRoot, 'nested'));
  const source = join(projectRoot, 'nested', 'source.txt'); await writeFile(source, 'original');
  const entered = deferred(); let opens = 0, closes = 0, signals = 0; const errors: Error[] = [];
  const watcher = new SignalWatcher({ projectRoot, ignoreGlobs: [], debounceMs: 50, baselineAt: now,
    onSignal() { signals++; entered.resolve(); }, onError(error) { errors.push(error); },
    watchFn: ((...args: Parameters<typeof watch>) => {
      opens++; const native = watch(...args); const close = native.close.bind(native);
      native.close = () => { closes++; close(); }; return native;
    }) as typeof watch });
  try {
    watcher.start(); watcher.start(); await writeFile(source, 'changed');
    await bounded(entered.promise, 6000); assert.deepEqual(errors, []); assert.equal(opens, 1); assert.ok(signals >= 1);
    watcher.stop(); watcher.stop(); assert.equal(closes, 1);
    const stoppedSignals = signals; await writeFile(source, 'after stop');
    await new Promise(resolve => setTimeout(resolve, 150)); assert.equal(signals, stoppedSignals);
  } finally { watcher.stop(); }
});

test('W5 2450 Linux public Always-On stop drains original native watcher dormancy write', async () => {
  assert.equal(process.platform, 'linux');
  const home = await mkdtemp(join(root!, 'native-drain-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const source = join(projectKey, 'source.txt'); await writeFile(source, 'original');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  await storage.stateStore.setDormant(now); const entered = deferred(), release = deferred(), settled = deferred();
  const clear = storage.stateStore.clearDormant.bind(storage.stateStore); let clears = 0, effects = 0;
  storage.stateStore.clearDormant = async date => {
    clears++; entered.resolve(); await release.promise;
    try { return await clear(date); } finally { settled.resolve(); }
  };
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true }; config.trigger.tickIntervalMinutes = 5;
  const runtime = createAlwaysOnRuntime({ config, pilotHome: home, projectKey, now: () => now,
    alwaysOnStorageProvider: { create: () => storage }, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  try {
    await runtime.start(); await writeFile(source, 'native change');
    await bounded(entered.promise, 7000); assert.equal(clears, 1);
    const before = await readFile(storage.paths.stateFile, 'utf8'); assert.ok((await new DiscoveryStateStore(storage.paths).read(now)).dormant);
    let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
    assert.equal(await readFile(storage.paths.stateFile, 'utf8'), before);
    release.resolve(); await bounded(settled.promise, 2000); await stopping;
    assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).dormant, undefined); assert.equal(effects, 0);
    await writeFile(source, 'after stop'); await new Promise(resolve => setTimeout(resolve, 550)); assert.equal(clears, 1);
  } finally { release.resolve(); if (clears) await settled.promise; await runtime.stop(); }
});
