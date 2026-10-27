import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import type * as Loader from '../../src/pilot/config/loadPilotConfig.js';
import type * as Store from '../../src/pilot/config/PilotConfigStore.js';
import { PilotConfigError, type PilotConfigReloadEvent } from '../../src/pilot/config/types.js';

const workspace = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const artifact = process.env.W5_ARTIFACT_ROOT; assert.ok(artifact);
const compiled = new Map<string, unknown>();
async function loadOriginal(file: string): Promise<unknown> {
  if (compiled.has(file)) return compiled.get(file);
  const filename = join(workspace, file);
  const module = { exports: {} };
  const source = readFileSync(filename, 'utf8');
  const dependencies = new Map<string, unknown>();
  for (const { fileName: id } of ts.preProcessFile(source, true, true).importedFiles) {
    if (id === './hash.js') {
      dependencies.set(id, { sha256: () => 'controlled-revision', stableStringify: (value: unknown) => JSON.stringify(value) });
    } else if (id === './loadPilotConfig.js') {
      dependencies.set(id, await loadOriginal('src/pilot/config/loadPilotConfig.ts'));
    } else {
      const target = id.startsWith('.') ? resolve(dirname(filename), id.replace(/\.js$/, '.ts')) : id;
      dependencies.set(id, await import(id.startsWith('.') && existsSync(target) ? pathToFileURL(target).href : id));
    }
  }
  const body = ts.transpileModule(source, { fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const localRequire = (id: string) => {
    assert.ok(dependencies.has(id), id); return dependencies.get(id);
  };
  runInNewContext(body, { module, exports: module.exports, require: localRequire,
    process, console, Date, Error, TypeError, Object, Set, Map, Promise, structuredClone, setTimeout, clearTimeout }, { filename });
  compiled.set(file, module.exports); return module.exports;
}
const { loadPilotConfig } = await loadOriginal('src/pilot/config/loadPilotConfig.ts') as typeof Loader;
const { createPilotConfigStoreSync } = await loadOriginal('src/pilot/config/PilotConfigStore.ts') as typeof Store;
const yaml = (alwaysOn: string) => `schemaVersion: 1
agent:
  model: controlled/selected
model:
  providers:
    controlled:
      protocol: openai
      url: http://controlled.invalid/v1
      apiKey: controlled-fixture-key
      models:
        selected: {}
alwaysOn:
${alwaysOn}
`;
function fixture(name: string) {
  const root = join(artifact!, name); mkdirSync(root);
  const configPath = join(root, 'pilotdeck.yaml');
  return { root, configPath, options: { configPath, env: { PILOT_HOME: join(root, 'home') } },
    write: (body: string) => writeFileSync(configPath, yaml(body)) };
}

test('W5 2370 original loader rejects fatal Always-On sections and retains warning-only defaults', () => {
  const f = fixture('loader');
  try {
    for (const [body, code, path] of [
      ['  trigger: []', 'ALWAYS_ON_TRIGGER_INVALID', 'alwaysOn.trigger'],
      ['  projects: false', 'ALWAYS_ON_PROJECTS_INVALID', 'alwaysOn.projects'],
      ['  projects:\n    /controlled/project: false', 'ALWAYS_ON_PROJECT_INVALID', 'alwaysOn.projects./controlled/project'],
    ]) {
      f.write(body);
      assert.throws(() => loadPilotConfig(f.options), error => error instanceof PilotConfigError
        && error.code === code && error.diagnostics.some(item => item.code === code && item.path === path
          && item.severity === 'fatal' && item.recoverable === false));
    }
    f.write('  trigger:\n    dailyBudget: -1\n  language: invalid');
    const snapshot = loadPilotConfig(f.options);
    assert.equal(snapshot.config.alwaysOn?.trigger.dailyBudget, 4);
    assert.equal(snapshot.config.alwaysOn?.language, undefined);
    assert.ok(snapshot.diagnostics.some(item => item.code === 'ALWAYS_ON_NUMBER_INVALID'));
    assert.ok(snapshot.diagnostics.every(item => item.severity !== 'fatal'));
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('W5 2370 original store rejects fatal Always-On reload without publishing and recovers on valid next version', async () => {
  const f = fixture('store');
  try {
    f.write('  trigger:\n    dailyBudget: 2');
    const store = createPilotConfigStoreSync(f.options), initial = store.getSnapshot();
    const events: PilotConfigReloadEvent[] = [], unsubscribe = store.subscribe(event => events.push(event));
    try {
      f.write('  trigger: []');
      await assert.rejects(store.reload('controlled-invalid-always-on'), error => error instanceof PilotConfigError
        && error.code === 'ALWAYS_ON_TRIGGER_INVALID');
      assert.equal(store.getSnapshot(), initial); assert.equal(events.length, 0);
      assert.equal(initial.config.alwaysOn?.trigger.dailyBudget, 2);
      assert.ok(store.getDiagnostics().some(item => item.code === 'ALWAYS_ON_TRIGGER_INVALID'));
      f.write('  trigger:\n    dailyBudget: 0');
      const next = await store.reload('controlled-valid-always-on');
      assert.equal(next.version, initial.version + 1); assert.equal(next.config.alwaysOn?.trigger.dailyBudget, 0);
      assert.equal(events.length, 1); assert.equal(events[0].previousSnapshot, initial);
      assert.equal(events[0].nextSnapshot, next);
      assert.deepEqual([...events[0].changedPaths], ['alwaysOn.trigger.dailyBudget']);
      assert.deepEqual([...events[0].changeClasses], ['next-runtime']);
      assert.ok(store.getDiagnostics().every(item => item.code !== 'ALWAYS_ON_TRIGGER_INVALID'));
    } finally { unsubscribe(); }
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});
