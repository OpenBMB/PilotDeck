import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { watch } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { SignalWatcher } from '../../src/always-on/runtime/SignalWatcher.js';
import { DEFAULT_IGNORE_GLOBS } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import '../../src/always-on/runtime/AlwaysOnRuntime.js';
import '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1490 native macOS watcher default ignored directories suppress signals while original source callback remains active', async t => {
  assert.equal(process.platform, 'darwin');
  const projectRoot = await mkdtemp(join(root!, 'ao-native-ignore-'));
  for (const directory of ['node_modules', '.git', 'dist', 'source']) {
    await mkdir(join(projectRoot, directory)); await writeFile(join(projectRoot, directory, 'file.txt'), 'original');
  }
  const callbacks: string[] = [], errors: Error[] = []; let signals = 0;
  const watcher = new SignalWatcher({ projectRoot, ignoreGlobs: DEFAULT_IGNORE_GLOBS, debounceMs: 40, baselineAt: new Date(),
    onSignal() { signals++; }, onError(error) { errors.push(error); }, watchFn: ((path: string, options: object, callback: (event: string, filename: string | Buffer | null) => void) =>
      watch(path, options, (event, filename) => { callbacks.push(String(filename)); callback(event, filename); })) as typeof watch });
  async function waitFor(predicate: () => boolean) {
    const end = Date.now() + 4000;
    while (!predicate() && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 20));
    assert.ok(predicate(), 'Original native callback must arrive');
  }
  try {
    watcher.start();
    await new Promise(resolve => setTimeout(resolve, 300)); callbacks.length = 0; signals = 0;
    for (const directory of ['node_modules', '.git', 'dist']) {
      await writeFile(join(projectRoot, directory, 'file.txt'), 'changed');
      await waitFor(() => callbacks.some(file => file.includes(directory + '/file.txt')));
    }
    await new Promise(resolve => setTimeout(resolve, 120));
    t.diagnostic(JSON.stringify({ callbacks, signals, errors })); assert.equal(signals, 0); assert.deepEqual(errors, []);
    await writeFile(join(projectRoot, 'source', 'file.txt'), 'changed'); await waitFor(() => signals > 0);
    assert.ok(callbacks.some(file => file.includes('source/file.txt'))); assert.deepEqual(errors, []);
  } finally { watcher.stop(); }
});

test('W5 1490 public native watcher state refusal is handled without original unhandled promise rejection', async t => {
  assert.equal(process.platform, 'darwin');
  const results: unknown[] = [];
  for (const mode of ['error', 'undefined']) {
    const home = await mkdtemp(join(root!, 'ao-signal-refusal-'));
    const runtimeUrl = new URL('../../src/always-on/runtime/AlwaysOnRuntime.ts', import.meta.url).href;
    const configUrl = new URL('../../src/always-on/config/parseAlwaysOnConfig.ts', import.meta.url).href;
    const storageUrl = new URL('../../src/always-on/runtime/AlwaysOnProjectStorageProvider.ts', import.meta.url).href;
    const script = `
      import { mkdir, writeFile, readFile } from 'node:fs/promises';
      import { join } from 'node:path';
      import { createAlwaysOnRuntime } from ${JSON.stringify(runtimeUrl)};
      import { defaultAlwaysOnConfig } from ${JSON.stringify(configUrl)};
      import { createNativeAlwaysOnProjectStorageProvider } from ${JSON.stringify(storageUrl)};
      const home = ${JSON.stringify(home)}, projectKey = join(home, 'project'), now = new Date('2026-10-23T00:00:00Z');
      await mkdir(projectKey); await writeFile(join(projectKey, 'source.txt'), 'original');
      const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
      await storage.stateStore.setDormant(now); const before = await readFile(storage.paths.stateFile, 'utf8');
      const original = ${JSON.stringify(mode)} === 'error' ? new Error('original native signal state refusal') : undefined;
      let calls = 0, effects = 0, observed = false, sameReason = false;
      let resolveObserved; const rejection = new Promise(resolve => { resolveObserved = resolve; });
      process.once('unhandledRejection', reason => { observed = true; sameReason = reason === original; resolveObserved(); });
      storage.stateStore.clearDormant = async () => { calls++; throw original; };
      const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
      const runtime = createAlwaysOnRuntime({ config, pilotHome: home, projectKey, now: () => now, skipToolCreation: true,
        alwaysOnStorageProvider: { create: () => storage }, logger: { info() {}, warn() {} } });
      runtime.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
      let timer;
      try {
        await runtime.start(); await writeFile(join(projectKey, 'source.txt'), 'native change');
        await Promise.race([rejection, new Promise(resolve => { timer = setTimeout(resolve, 5000); })]);
      } finally { clearTimeout(timer); await runtime.stop(); }
      console.log('W5_SIGNAL_RESULT ' + JSON.stringify({ mode: ${JSON.stringify(mode)}, calls, effects, observed, sameReason,
        unchanged: before === await readFile(storage.paths.stateFile, 'utf8') }));
    `;
    const child = await promisify(execFile)(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], { timeout: 10000 });
    const line = child.stdout.split('\n').find(line => line.startsWith('W5_SIGNAL_RESULT ')); assert.ok(line);
    const result = JSON.parse(line.slice('W5_SIGNAL_RESULT '.length)); results.push(result);
    assert.equal(result.calls, 1); assert.equal(result.effects, 0); assert.equal(result.unchanged, true);
  }
  t.diagnostic(JSON.stringify(results));
  assert.ok(results.every(result => !(result as { observed: boolean }).observed), 'Original native signal refusal must be handled by its lifecycle owner');
});
