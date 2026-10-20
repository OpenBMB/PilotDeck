import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(name) {
  const source = readFileSync(new URL(`../src/${name}.ts`, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', 'require', code)(module, module.exports, id => id.startsWith('./') ? load(id.slice(2)) : require(id));
  return module.exports;
}

test('desktop logger bounds errors and console failure leaves the original result intact', () => {
  const { logDesktopCatch } = load('catchLogging');
  const original = console.warn;
  const records = [];
  try {
    console.warn = (...args) => records.push(args);
    logDesktopCatch('warn', 'test.desktop', Object.assign(new Error('token=private'), { code: 'ENOENT' }));
    assert.equal(records[0][1].level, 'warn');
    assert.doesNotMatch(JSON.stringify(records), /private|token/);
    console.warn = () => { throw new Error('console failed'); };
    assert.doesNotThrow(() => logDesktopCatch('warn', 'test.console', new Error('original')));
  } finally { console.warn = original; }
});

test('update check fallback emits one warning and keeps the original unavailable state', async () => {
  const { createUpdateController } = load('updates');
  const original = console.warn;
  const records = [];
  try {
    console.warn = (...args) => records.push(args);
    const controller = createUpdateController({ updater: new EventEmitter(), repository: 'fixture', platform: 'darwin', arch: 'arm64', version: '1', packaged: true,
      latestRelease: async () => { throw new Error('password=private'); }, compareVersions: () => 0,
      prepareToInstall: async () => {}, recoverRuntime: async () => {},
    });
    const result = await controller.check();
    assert.equal(result.checkUnavailable, true);
    assert.equal(result.reason, 'checkFailed');
    assert.equal(records.length, 1);
    assert.equal(records[0][1].level, 'warn');
    assert.doesNotMatch(JSON.stringify(records), /private|password/);
  } finally { console.warn = original; }
});

test('file picker cleanup rejection is logged and does not undo successful file assignment', async () => {
  const { assignSelectedFiles } = load('filePicker');
  const original = console.warn;
  const records = [];
  let assigned = 0, detached = 0;
  let attached = false;
  try {
    console.warn = (...args) => records.push(args);
    await assignSelectedFiles({ webContents: { debugger: {
      isAttached: () => attached, attach() { attached = true; }, detach() { attached = false; detached++; },
      async sendCommand(method) {
        if (method === 'DOM.performSearch') return { searchId: 'search', resultCount: 1 };
        if (method === 'DOM.getSearchResults') return { nodeIds: [7] };
        if (method === 'DOM.setFileInputFiles') assigned++;
        if (method === 'DOM.discardSearchResults') throw new Error('private-path');
        return {};
      },
    } } }, 'picker', ['/unused']);
    assert.equal(assigned, 1);
    assert.equal(detached, 1);
    assert.equal(records.length, 1);
    assert.equal(records[0][1].operation, 'filePicker.assignSelectedFiles.catch53');
    assert.doesNotMatch(JSON.stringify(records), /private-path/);
  } finally { console.warn = original; }
});

test('RPM AppArmor cleanup failure logs to stderr and preserves successful uninstall exit', t => {
  const root = mkdtempSync(join(tmpdir(), 'D-rpm-log-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const profile = join(root, 'profile');
  writeFileSync(profile, 'fixture');
  for (const [name, status] of [['apparmor_status', 0], ['ischroot', 1], ['apparmor_parser', 1], ['rm', 0]]) {
    writeFileSync(join(root, name), `#!/bin/sh\nexit ${status}\n`, { mode: 0o755 });
  }
  const template = readFileSync(new URL('../resources/rpm-after-remove.sh', import.meta.url), 'utf8');
  const result = spawnSync('/bin/sh', ['-s', '0'], { input: template.replace('/etc/apparmor.d/${executable}', profile), env: { ...process.env, PATH: root }, encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /level=warn operation=desktop.rpm.removeAppArmor/);
});
