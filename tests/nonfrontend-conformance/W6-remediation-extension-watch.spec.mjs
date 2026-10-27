import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { dirname, resolve, sep } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

test('stopped extension watcher callbacks cannot schedule work in a replacement generation', () => {
  const source = readFileSync('src/cli/ExtensionWatchManager.ts', 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022 } }).outputText.replace(/^import .*?;\n/gms, '').replaceAll('export ', '');
  const callbacks = []; const timers = new Set(); let changes = 0; let errors = 0;
  const Manager = runInNewContext(compiled + '\nExtensionWatchManager', {
    existsSync: () => true, dirname, resolve, sep, Buffer, logCaughtError() {},
    watch(_target, _options, callback) { const watcher = { callback, error: undefined, close() {},
      on(_event, handler) { this.error = handler; } }; callbacks.push(watcher); return watcher; },
    getPilotExtensionPaths: () => ({ projectPluginsDir: '/project/plugins', projectSkillsDir: '/project/skills' }),
    setTimeout(callback) { timers.add(callback); return callback; }, clearTimeout(callback) { timers.delete(callback); },
  });
  const manager = new Manager({ pilotHome: '/local', onChange() { changes++; }, onError() { errors++; } });
  manager.start(); const retired = callbacks[0]; manager.stop(); manager.start();
  retired.callback('change', ''); retired.error(new Error('retired watcher'));
  for (const callback of timers) callback(); timers.clear();
  const retiredChanges = changes; const retiredErrors = errors;
  callbacks.at(-1).callback('change', '');
  for (const callback of timers) callback(); timers.clear(); manager.stop();
  assert.equal(retiredChanges, 0); assert.equal(retiredErrors, 0); assert.equal(changes, 1);
});
