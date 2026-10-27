import assert from 'node:assert/strict';
import callbacks from 'node:fs';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';

const nativeRmdir = callbacks.rmdir;
let beforeRmdir;
// Install before the lazy native rm implementation captures callback fs methods.
callbacks.rmdir = function (path, ...args) {
  if (beforeRmdir) {
    Promise.resolve(beforeRmdir(path)).then(() => nativeRmdir.call(this, path, ...args), error => args.at(-1)(error));
    return;
  }
  return nativeRmdir.call(this, path, ...args);
};
syncBuiltinESMExports();
const { createLocalGateway } = await import('../../src/cli/createLocalGateway.ts');
const { FileRunRegistry } = await import('../../src/gateway/run/RunRegistry.ts');
const gate = () => {
  let resolve;
  return { promise: new Promise(done => { resolve = done; }), resolve: () => resolve() };
};

test('W4-U02 native root removal waits startup mkdir and lock creation', async () => {
  const root = await fs.mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'startup-native-overlap-'));
  const pilotHome = join(root, 'pilot-home');
  const runs = join(pilotHome, 'runs');
  const registryPath = join(runs, 'registry.json');
  const lockPath = registryPath + '.lock';
  const native = { mkdir: fs.mkdir, open: fs.open, rm: fs.rm };
  await native.mkdir(runs, { recursive: true });
  const config = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\ntelemetry: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n';
  await fs.writeFile(join(root, 'pilotdeck.yaml'), config);
  await fs.writeFile(join(pilotHome, 'pilotdeck.yaml'), config);
  await fs.writeFile(registryPath, JSON.stringify({ schemaVersion: 1, records: [], events: {} }));
  const mkdirEntered = gate(), releaseMkdir = gate(), lockEntered = gate(), releaseLock = gate(), recovered = gate();
  const trace = [];
  let recoveryPending = false, firstMkdir = true, firstLock = true, disposed = false, local, closing;
  const record = (event, extra = {}) => trace.push({ order: trace.length + 1, event, recoveryPending, ...extra });
  const originalRecovery = FileRunRegistry.prototype.markOrphansInterrupted;
  FileRunRegistry.prototype.markOrphansInterrupted = async function () {
    recoveryPending = true; record('registry.recovery.enter');
    try { return await originalRecovery.call(this); }
    finally { recoveryPending = false; record('registry.recovery.settled'); recovered.resolve(); }
  };
  fs.mkdir = async (...args) => {
    if (args[0] === runs && firstMkdir) {
      firstMkdir = false; record('fs.mkdir.runs.waiting'); mkdirEntered.resolve(); await releaseMkdir.promise;
      const result = await native.mkdir(...args); record('fs.mkdir.runs.native'); return result;
    }
    return native.mkdir(...args);
  };
  fs.open = async (...args) => {
    const handle = await native.open(...args);
    if (args[0] === lockPath && firstLock) {
      firstLock = false; record('fs.open.lock.native'); lockEntered.resolve(); await releaseLock.promise;
    }
    return handle;
  };
  beforeRmdir = async path => {
    const selected = Buffer.isBuffer(path) ? path.toString() : String(path);
    if (selected !== runs || !recoveryPending) return;
    const entries = await fs.readdir(runs);
    if (entries.length !== 0) return;
    record('fs.rmdir.runs.empty-before-native');
    releaseMkdir.resolve(); await lockEntered.promise;
    assert.ok((await fs.stat(lockPath)).isFile());
    record('fs.rmdir.runs.native-with-lock');
  };
  syncBuiltinESMExports();
  try {
    local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
      env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1' } });
    await mkdirEntered.promise;
    closing = local.dispose().then(async () => {
      disposed = true; record('gateway.dispose.resolve'); record('fs.rm.root.enter');
      try {
        await native.rm(root, { recursive: true, force: true, maxRetries: 0 });
        record('fs.rm.root.resolve'); return { removed: true };
      } catch (error) { record('fs.rm.root.reject', { code: error.code }); return { error }; }
    });
    await new Promise(resolve => setImmediate(resolve));
    if (!disposed) {
      record('gateway.dispose.pending-before-native-mkdir');
      releaseMkdir.resolve(); await lockEntered.promise;
      assert.equal(disposed, false);
      assert.equal(trace.some(row => row.event === 'fs.rm.root.enter'), false);
      record('gateway.dispose.pending-with-native-lock');
      releaseLock.resolve();
    } else {
      await closing;
      releaseMkdir.resolve(); releaseLock.resolve();
    }
    const result = await closing;
    await recovered.promise;
    assert.equal(result.error?.code, undefined, 'root removal must not overlap admitted startup recovery');
    assert.equal(result.removed, true);
    await assert.rejects(fs.stat(root), { code: 'ENOENT' });
    const recovery = trace.find(row => row.event === 'registry.recovery.settled');
    const removal = trace.find(row => row.event === 'fs.rm.root.enter');
    assert.ok(recovery.order < removal.order);
    assert.equal(removal.recoveryPending, false);
  } finally {
    releaseMkdir.resolve(); releaseLock.resolve();
    await closing; await local?.dispose();
    if (local) await recovered.promise;
    beforeRmdir = undefined; callbacks.rmdir = nativeRmdir;
    Object.assign(fs, native); FileRunRegistry.prototype.markOrphansInterrupted = originalRecovery;
    syncBuiltinESMExports();
    await native.rm(root, { recursive: true, force: true });
    for (const row of trace) console.log('W6_NATIVE_REMOVAL_OVERLAP ' + JSON.stringify(row));
  }
});
