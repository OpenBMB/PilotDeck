import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'apps/desktop/src/updates.ts';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const compiled = ts.transpileModule(ast.statements.filter(node => !ts.isImportDeclaration(node))
  .map(node => node.getText(ast).replace(/^export /, '')).join('\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  const logs = [], preparation = deferred(), recovery = deferred(), entered = deferred();
  const calls = { install: 0, prepare: 0, recover: 0, verify: 0, latest: 0 };
  const asset = { name: 'PilotDeck-linux-arm64.deb', platform: 'linux', arch: 'arm64', size: 42,
    sha256: 'a'.repeat(64), sha512: 'A'.repeat(86) + '==' };
  const latest = { version: '2.0.0', tagName: 'v2', assets: [asset, { ...asset, name: 'latest-linux-arm64.yml' }] };
  const updater = Object.assign(new EventEmitter(), {
    setFeedURL() {},
    async checkForUpdates() { return { isUpdateAvailable: true, updateInfo: {
      version: latest.version, files: [{ url: asset.name, size: asset.size, sha512: asset.sha512 }],
    }, cancellationToken: { cancel() {} } }; },
    async downloadUpdate() { return ['/controlled-unused-payload']; },
    quitAndInstall() { calls.install++; },
  });
  const create = vm.runInNewContext(compiled + '\ncreateUpdateController;', {
    Error, Promise, Date, Set,
    logDesktopCatch(...args) { logs.push(args); },
    createHash() { assert.fail('integrity operation forbidden'); },
    createReadStream() { assert.fail('real file verification forbidden'); },
    rm() { assert.fail('real payload removal forbidden'); },
  });
  const controller = create({ updater, repository: 'controlled/unused', platform: 'linux', arch: 'arm64',
    version: '1.0.0', packaged: true, latestRelease: async () => { calls.latest++; return latest; },
    compareVersions: () => -1,
    verifyFile: async () => { calls.verify++; },
    prepareToInstall: () => { calls.prepare++; entered.resolve(); return preparation.promise; },
    recoverRuntime: () => { calls.recover++; return recovery.promise; },
  });
  return { controller, updater, calls, preparation, recovery, entered, logs };
}

test('Desktop update error during held prepare cannot install after preparation resolves', async () => {
  const f = fixture(); f.controller.start(); await f.entered.promise;
  f.updater.emit('error', new Error('native install failed')); await tick();
  assert.equal(f.controller.status().state, 'recovering'); assert.equal(f.calls.recover, 1);
  f.preparation.resolve(); await tick();
  const earlyInstalls = f.calls.install;
  f.recovery.resolve(); await f.controller.wait(); await tick();
  assert.equal(earlyInstalls, 0); assert.equal(f.calls.install, 0);
  assert.equal(f.controller.status().reason, 'installFailed');
});

test('Desktop prepare failure after error joins the same runtime recovery', async () => {
  const f = fixture(); f.controller.start(); await f.entered.promise;
  f.updater.emit('error', new Error('native failed')); await tick();
  f.preparation.reject(new Error('prepare failed')); await tick();
  const admittedRecoveries = f.calls.recover;
  f.recovery.resolve(); await f.controller.wait(); await tick();
  assert.equal(admittedRecoveries, 1); assert.equal(f.calls.install, 0);
  assert.equal(f.controller.status().state, 'failed');
});

test('Desktop public wait observes recovery after completed install handoff', async () => {
  const f = fixture(); f.controller.start(); await f.entered.promise;
  f.preparation.resolve(); await f.controller.wait();
  assert.equal(f.calls.install, 1);
  f.updater.emit('error', new Error('late native failed')); await tick();
  let settled = false;
  const waiting = Promise.resolve(f.controller.wait()).then(() => { settled = true; });
  await tick(); const settledEarly = settled;
  f.recovery.resolve(); await waiting;
  assert.equal(settledEarly, false); assert.equal(f.calls.recover, 1);
  assert.equal(f.controller.status().state, 'failed');
  assert.equal((await f.controller.check()).canDownload, false);
  f.controller.start(); assert.equal(f.calls.install, 1);
});

test('Desktop successful original handoff and repeated check coalescing remain', async () => {
  const f = fixture();
  const first = f.controller.check(), second = f.controller.check();
  assert.equal(first, second); await first; assert.equal(f.calls.latest, 1);
  f.controller.start(); await f.entered.promise;
  f.preparation.resolve(); await f.controller.wait();
  assert.equal(f.calls.install, 1); assert.equal(f.calls.prepare, 1); assert.equal(f.calls.verify, 1);
  assert.equal(f.calls.recover, 0); assert.equal(f.controller.status().state, 'installing');
});

test('Desktop repeated installation error events and synchronous handoff throw recover once', async () => {
  const f = fixture();
  f.updater.quitAndInstall = () => {
    f.calls.install++;
    f.updater.emit('error', new Error('native event'));
    f.updater.emit('error', new Error('duplicate native event'));
    throw new Error('handoff failed');
  };
  f.controller.start(); await f.entered.promise; f.preparation.resolve(); await tick();
  const recoveries = f.calls.recover;
  f.recovery.resolve(); await f.controller.wait();
  assert.equal(recoveries, 1); assert.equal(f.calls.recover, 1); assert.equal(f.calls.install, 1);
  assert.equal(f.controller.status().reason, 'installFailed');
});

test('Desktop runtime recovery rejection retains failed state and prevents another install', async () => {
  const f = fixture(); f.controller.start(); await f.entered.promise;
  f.preparation.reject(new Error('prepare failed')); await tick();
  f.recovery.reject(false); await f.controller.wait();
  assert.equal(f.calls.recover, 1); assert.equal(f.calls.install, 0);
  assert.equal(f.controller.status().state, 'failed'); assert.equal(f.controller.status().reason, 'installFailed');
  assert.equal(f.logs.some(args => args[2] === false), true);
  f.controller.start(); assert.equal(f.calls.prepare, 1);
});
