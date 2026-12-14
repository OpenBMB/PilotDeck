import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import ts from 'typescript';
const nodeRequire = createRequire(import.meta.url);
function compile(name) {
  const source = fs.readFileSync(new URL(`../src/${name}.ts`, import.meta.url), 'utf8');
  return ts.transpileModule(source, { compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
}
const compiled = compile('windowsNotifications');
const icons = {};
new Function('exports', 'require', compile('windowsNotificationIcon'))(icons, nodeRequire);
const require = name => name === './windowsNotificationIcon' ? icons : nodeRequire(name);
test('packaged EXE identity registers the PNG asset, stable activator and shortcut even under Unicode paths', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pilotdeck-notification-图标 '));
  try {
    const resources = path.join(root, 'resources');
    fs.mkdirSync(path.join(resources, 'icons'), { recursive: true });
    const png = path.join(resources, 'icons/icon.png');
    fs.copyFileSync(new URL('../resources/icons/icon.png', import.meta.url), png);
    const registry = new Map(); let shortcut;
    const module = { exports: {} };
    const mockedRequire = name => name === 'electron' ? { app: { isPackaged: true, getPath: () => root }, shell: { writeShortcutLink: (...args) => { shortcut = args; return true; } } }
      : name === 'node:child_process' ? { execFile: (exe, args, options, callback) => {
        assert.equal(options.windowsHide, true); registry.set(args[3], { type: args[5], value: args[7] }); callback(null, '', '');
      } } : require(name);
    new Function('module', 'exports', 'require', 'process', '__dirname', compiled)(module, module.exports, mockedRequire, { ...process, env: { SystemRoot: process.env.SystemRoot }, execPath: path.join(root, 'PilotDeck.exe'), resourcesPath: resources }, root);
    await module.exports.registerWindowsNotifications('test.pilotdeck');
    assert.deepEqual(registry.get('IconUri'), { type: 'REG_EXPAND_SZ', value: png });
    // Simulate two versions installed into the same path, retaining the old PNG.
    for (const file of ['icon.png', 'icon-mac.png']) {
      fs.copyFileSync(new URL(`../resources/icons/${file}`, import.meta.url), png);
      const digest = createHash('sha256').update(fs.readFileSync(png)).digest('hex').slice(0, 16);
      const expected = path.join(resources, 'icons', `notification-${digest}.png`);
      fs.copyFileSync(png, expected);
      await module.exports.registerWindowsNotifications('test.pilotdeck');
      assert.deepEqual(registry.get('IconUri'), { type: 'REG_EXPAND_SZ', value: expected });
    }
    assert.equal(registry.get('CustomActivator').value, module.exports.TOAST_ACTIVATOR_CLSID);
    assert.equal(shortcut[2].appUserModelId, 'test.pilotdeck');
    assert.equal(shortcut[2].icon, path.join(root, 'PilotDeck.exe'));
    fs.unlinkSync(path.join(resources, 'icons/icon.png'));
    await assert.rejects(module.exports.registerWindowsNotifications('test.pilotdeck'), /icon is missing/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

for (const marker of ['PORTABLE_EXECUTABLE_FILE', 'PORTABLE_EXECUTABLE_DIR']) {
  test(`portable ${marker} leaves installed shortcuts, registry and filesystem untouched`, async () => {
    const module = { exports: {} };
    const unexpected = () => assert.fail('Portable notification registration must have no persistent side effects');
    const mockedRequire = name => name === 'electron'
      ? { app: { isPackaged: true, getPath: unexpected }, shell: { writeShortcutLink: unexpected } }
      : name === 'node:fs' ? { existsSync: unexpected, mkdirSync: unexpected }
      : name === 'node:child_process' ? { execFile: unexpected }
      : require(name);
    new Function('module', 'exports', 'require', 'process', '__dirname', compiled)(module, module.exports, mockedRequire, {
      env: { [marker]: 'C:\\Portable\\PilotDeck portable.exe' },
      execPath: 'C:\\Temp\\disposable\\PilotDeck.exe', resourcesPath: 'C:\\Temp\\disposable\\resources',
    }, 'C:\\Temp\\disposable');
    await module.exports.registerWindowsNotifications('test.pilotdeck');
  });
}
