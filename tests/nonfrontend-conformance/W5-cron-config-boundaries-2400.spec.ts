import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { defaultCronConfig, parseCronConfig } from '../../src/cron/config/parseCronConfig.js';
import type * as Loader from '../../src/pilot/config/loadPilotConfig.js';
import type * as Store from '../../src/pilot/config/PilotConfigStore.js';
import { PilotConfigError, type PilotConfigDiagnostic, type PilotConfigReloadEvent } from '../../src/pilot/config/types.js';

const workspace = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const artifact = process.env.W5_ARTIFACT_ROOT; assert.ok(artifact);
const compiled = new Map<string, unknown>();
async function loadOriginal(file: string): Promise<unknown> {
  if (compiled.has(file)) return compiled.get(file);
  const filename = join(workspace, file), module = { exports: {} };
  const source = readFileSync(filename, 'utf8'), dependencies = new Map<string, unknown>();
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
  const localRequire = (id: string) => { assert.ok(dependencies.has(id), id); return dependencies.get(id); };
  runInNewContext(body, { module, exports: module.exports, require: localRequire,
    process, console, Date, Error, TypeError, Object, Set, Map, Promise, structuredClone, setTimeout, clearTimeout }, { filename });
  compiled.set(file, module.exports); return module.exports;
}
const { loadPilotConfig } = await loadOriginal('src/pilot/config/loadPilotConfig.ts') as typeof Loader;
const { createPilotConfigStoreSync } = await loadOriginal('src/pilot/config/PilotConfigStore.ts') as typeof Store;
const yaml = (cron: string) => `schemaVersion: 1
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
cron: ${cron}
`;
function fixture(name: string) {
  const root = join(artifact!, name); mkdirSync(root);
  const configPath = join(root, 'pilotdeck.yaml');
  return { root, options: { configPath, env: { PILOT_HOME: join(root, 'home') } },
    write: (body: string) => writeFileSync(configPath, yaml(body)) };
}
const diagnosticShape = (diagnostics: PilotConfigDiagnostic[]) => diagnostics.map(({ code, path, severity, recoverable }) =>
  ({ code, path, severity, recoverable }));

test('W5 2400 Cron parser distinguishes absent fatal sections and strict positive integer boundaries', () => {
  const absent: PilotConfigDiagnostic[] = [];
  assert.equal(parseCronConfig(undefined, absent), undefined); assert.deepEqual(absent, []);
  for (const raw of [null, [], false, 'invalid', 1]) {
    const diagnostics: PilotConfigDiagnostic[] = [];
    assert.equal(parseCronConfig(raw, diagnostics), undefined);
    assert.deepEqual(diagnosticShape(diagnostics), [
      { code: 'CRON_CONFIG_INVALID', path: 'cron', severity: 'fatal', recoverable: false },
    ]);
  }
  for (const field of ['maxConcurrentRuns', 'runTimeoutMinutes'] as const) {
    for (const value of [0, -1, 0.5, NaN, Infinity, '1', null, 1, 2]) {
      const diagnostics: PilotConfigDiagnostic[] = [];
      const parsed = parseCronConfig({ [field]: value }, diagnostics)!;
      const valid = value === 1 || value === 2;
      assert.equal(parsed[field], valid ? value : defaultCronConfig()[field]);
      assert.deepEqual(diagnosticShape(diagnostics), valid ? [] : [
        { code: 'CRON_NUMBER_INVALID', path: 'cron.' + field, severity: 'warning', recoverable: true },
      ]);
    }
  }
  const raw = { enabled: 'false', timezone: ' Asia/Shanghai ', extra: true }, diagnostics: PilotConfigDiagnostic[] = [];
  const before = JSON.stringify(raw), parsed = parseCronConfig(raw, diagnostics)!;
  assert.equal(parsed.enabled, true); assert.equal(parsed.timezone, 'Asia/Shanghai');
  assert.equal(JSON.stringify(raw), before);
  assert.deepEqual(diagnosticShape(diagnostics), [
    { code: 'CRON_UNKNOWN_FIELD', path: 'cron.extra', severity: 'warning', recoverable: true },
  ]);
  assert.equal(parseCronConfig({ enabled: false }, [])!.enabled, false);
  for (const timezone of ['', ' ', false]) {
    const invalid: PilotConfigDiagnostic[] = [];
    assert.equal(parseCronConfig({ timezone }, invalid)!.timezone, 'UTC');
    assert.equal(invalid[0].code, 'CRON_STRING_INVALID');
  }
  const first = defaultCronConfig(), second = defaultCronConfig(); first.runTimeoutMinutes = 7;
  assert.equal(second.runTimeoutMinutes, 60);
});

test('W5 2400 original loader propagates fatal Cron shape and warning fallback without provider effects', () => {
  const f = fixture('loader');
  try {
    for (const raw of ['[]', 'null', 'false', 'invalid']) {
      f.write(raw);
      assert.throws(() => loadPilotConfig(f.options), error => error instanceof PilotConfigError
        && error.code === 'CRON_CONFIG_INVALID' && error.diagnostics.some(item => item.code === 'CRON_CONFIG_INVALID'
          && item.path === 'cron' && item.severity === 'fatal' && item.recoverable === false));
    }
    f.write('\n  timezone: Invalid/Zone\n  maxConcurrentRuns: 0\n  runTimeoutMinutes: 0.5');
    const snapshot = loadPilotConfig(f.options);
    assert.deepEqual({ ...snapshot.config.cron }, defaultCronConfig());
    assert.equal(snapshot.diagnostics.filter(item => item.code === 'CRON_NUMBER_INVALID').length, 2);
    assert.ok(snapshot.diagnostics.some(item => item.code === 'CRON_TIMEZONE_INVALID'));
    assert.ok(snapshot.diagnostics.every(item => item.severity !== 'fatal'));
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('W5 2400 original store retains Cron snapshot on fatal reload then publishes exact valid next runtime change', async () => {
  const f = fixture('store');
  try {
    f.write('\n  runTimeoutMinutes: 2');
    const store = createPilotConfigStoreSync(f.options), initial = store.getSnapshot();
    const events: PilotConfigReloadEvent[] = [], unsubscribe = store.subscribe(event => events.push(event));
    try {
      f.write('[]');
      await assert.rejects(store.reload('controlled-invalid-cron'), error => error instanceof PilotConfigError
        && error.code === 'CRON_CONFIG_INVALID');
      assert.equal(store.getSnapshot(), initial); assert.equal(events.length, 0);
      assert.equal(initial.config.cron?.runTimeoutMinutes, 2);
      assert.ok(store.getDiagnostics().some(item => item.code === 'CRON_CONFIG_INVALID'));
      f.write('\n  runTimeoutMinutes: 3');
      const next = await store.reload('controlled-valid-cron');
      assert.equal(next.version, initial.version + 1); assert.equal(next.config.cron?.runTimeoutMinutes, 3);
      assert.equal(events.length, 1); assert.equal(events[0].previousSnapshot, initial); assert.equal(events[0].nextSnapshot, next);
      assert.deepEqual([...events[0].changedPaths], ['cron.runTimeoutMinutes']);
      assert.deepEqual([...events[0].changeClasses], ['next-runtime']);
      assert.ok(store.getDiagnostics().every(item => item.code !== 'CRON_CONFIG_INVALID'));
    } finally { unsubscribe(); }
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});
