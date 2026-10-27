import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1590 plugin output style reload honors original disabled builtin selection', async () => {
  const home = await mkdtemp(join(root!, 'plugin-disabled-style-'));
  const disabled: PilotDeckLoadedPlugin = { name: 'disabled', path: join(home, 'absent-disabled'), source: 'builtin',
    manifest: { name: 'disabled', version: '1' }, outputStyles: [{ name: 'disabled:style', path: '/fixture/style.md',
      content: 'Disabled style must not publish', frontmatter: {}, isSkill: false }] };
  const runtime = new PluginRuntime({ projectRoot: join(home, 'project'), pilotHome: join(home, 'pilot'),
    builtinPlugins: [disabled], builtinPluginsEnabled: { disabled: false } });
  try {
    await runtime.refresh(); assert.deepEqual(runtime.snapshot(), []); assert.deepEqual(runtime.listOutputStyles(), []);
    const generation = runtime.generation; const result = await runtime.reloadOutputStyles();
    console.log(JSON.stringify({ mode: 'disabled-builtin-style', changed: result.changed, styles: runtime.listOutputStyles().map(style => style.name), generation: runtime.generation }));
    assert.equal(runtime.generation, generation); assert.deepEqual(runtime.snapshot(), []);
    assert.equal(runtime.getOutputStyle('disabled:style'), undefined, 'Style-only reload must retain disabled builtin configuration');
  } finally { await runtime.dispose(); }
});

test('W5 1590 plugin dispose drains admitted native style reload and fences later style publication', async () => {
  const home = await mkdtemp(join(root!, 'plugin-style-drain-'));
  const projectRoot = join(home, 'project'), pilotHome = join(home, 'pilot');
  const plugin = join(projectRoot, '.pilotdeck', 'plugins', 'style-plugin'), style = join(plugin, 'output-styles', 'local.md');
  await mkdir(join(plugin, 'output-styles'), { recursive: true });
  await writeFile(join(plugin, 'plugin.json'), JSON.stringify({ name: 'style-plugin', version: '1' }));
  await writeFile(style, 'Original style');
  const runtime = new PluginRuntime({ projectRoot, pilotHome }); await runtime.refresh();
  await writeFile(style, 'Later style');
  const nativeRead = fs.promises.readFile; let enter!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
  let reads = 0;
  fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
    if (String(args[0]) === style) { reads++; enter(); await held; }
    return nativeRead(...args);
  }) as typeof fs.promises.readFile; syncBuiltinESMExports();
  let reload: Promise<{ changed: string[] }> | undefined, disposal: Promise<void> | undefined;
  try {
    reload = runtime.reloadOutputStyles(); await entered;
    let disposed = false; disposal = runtime.dispose().then(() => { disposed = true; });
    for (let turn = 0; turn < 5; turn++) await new Promise(resolve => setImmediate(resolve));
    const premature = disposed;
    release(); await reload; await disposal;
    const late = await runtime.reloadOutputStyles().then(() => ({ refused: false }), () => ({ refused: true }));
    console.log(JSON.stringify({ mode: 'style-reload-dispose', disposeSettledBeforeReload: premature,
      state: runtime.lifecycleState, styles: runtime.listOutputStyles().map(value => value.content), lateRefused: late.refused, reads }));
    assert.equal(await readFile(style, 'utf8'), 'Later style');
    assert.equal(premature, false, 'Plugin owner disposal must await admitted style refresh');
    assert.equal(late.refused, true, 'Disposed runtime must refuse style refresh');
  } finally {
    release(); await Promise.allSettled([reload, disposal].filter(value => !!value));
    fs.promises.readFile = nativeRead; syncBuiltinESMExports(); await runtime.dispose();
  }
});

test('W5 1680 plugin same-stack disposal drains both admitted style reloads after one native read refusal', async () => {
  const home = await mkdtemp(join(root!, 'plugin-multiple-style-drain-'));
  const projectRoot = join(home, 'project'), pilotHome = join(home, 'pilot');
  const plugin = join(projectRoot, '.pilotdeck', 'plugins', 'styles'), style = join(plugin, 'output-styles', 'local.md');
  await mkdir(join(plugin, 'output-styles'), { recursive: true });
  await writeFile(join(plugin, 'plugin.json'), JSON.stringify({ name: 'styles', version: '1' }));
  await writeFile(style, 'Original style');
  const runtime = new PluginRuntime({ projectRoot, pilotHome }); await runtime.refresh();
  const nativeRead = fs.promises.readFile; let reads = 0, enter!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  let releaseFirst!: () => void, releaseSecond!: () => void;
  const firstGate = new Promise<void>(resolve => { releaseFirst = resolve; });
  const secondGate = new Promise<void>(resolve => { releaseSecond = resolve; });
  fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
    if (String(args[0]) === style) {
      const index = ++reads; if (reads === 2) enter();
      await (index === 1 ? firstGate : secondGate);
      if (index === 1) throw new Error('Original first native style read refused');
    }
    return nativeRead(...args);
  }) as typeof fs.promises.readFile; syncBuiltinESMExports();
  const first = runtime.reloadOutputStyles(), second = runtime.reloadOutputStyles();
  const disposal = runtime.dispose(); assert.equal(runtime.dispose(), disposal);
  let disposed = false; void disposal.then(() => { disposed = true; });
  try {
    await entered; await assert.rejects(runtime.reloadOutputStyles(), /draining/);
    assert.equal(reads, 2); assert.equal(disposed, false);
    releaseFirst(); await first;
    await new Promise(resolve => setImmediate(resolve)); assert.equal(disposed, false);
    releaseSecond(); await second; await disposal;
    assert.equal(runtime.lifecycleState, 'disposed'); assert.equal(reads, 2);
    const styles = runtime.listOutputStyles(); await assert.rejects(runtime.reloadOutputStyles(), /draining/);
    assert.deepEqual(runtime.listOutputStyles(), styles); assert.equal(reads, 2);
  } finally {
    releaseFirst(); releaseSecond(); await Promise.allSettled([first, second, disposal]);
    fs.promises.readFile = nativeRead; syncBuiltinESMExports(); await runtime.dispose();
  }
});
