import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import type { SubsystemUpdate } from '../../src/cli/createLocalGateway.js';
import { createPilotConfigStoreSync } from '../../src/pilot/config/PilotConfigStore.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const root = process.env.W5_ARTIFACT_ROOT;
assert.ok(root);
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
};

test('W5 watcher startup refusal keeps accepted config distinct from effective generation and unchanged reload does not retry activation', async () => {
  const home = await mkdtemp(join(root!, 'watcher-start-refusal-'));
  const project = join(home, 'original'), addedProject = join(home, 'added');
  await mkdir(project); await mkdir(addedProject);
  const configPath = join(home, 'pilotdeck.yaml');
  const raw = { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } },
    cron: { timezone: 'UTC', maxConcurrentRuns: 1 },
    alwaysOn: { trigger: { tickIntervalMinutes: 60 }, projects: { [project]: { enabled: true } } } };
  await writeFile(configPath, JSON.stringify(raw));
  const native = createNativeAlwaysOnProjectStorageProvider();
  const originalStorage = native.create({ pilotHome: home, projectKey: project });
  await originalStorage.stateStore.setActiveWorkCycleId('original-cycle', new Date());
  const beforeState = await readFile(originalStorage.paths.stateFile);
  const configStore = createPilotConfigStoreSync({ env: { PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath } });
  const initial = configStore.getSnapshot();
  const entered = deferred(), release = deferred();
  const failure = new Error('original added-project startup read refused');
  const managers: ReturnType<typeof createAlwaysOnManager>[] = [], updates: SubsystemUpdate[] = [];
  const creates: string[] = [], stops: number[] = [];
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: initial.config,
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} },
    alwaysOnStorageProvider: { create(input) {
      creates.push(input.projectKey);
      const storage = native.create(input);
      if (input.projectKey === addedProject) storage.stateStore.read = async () => {
        entered.resolve(); await release.promise; throw failure;
      };
      return storage;
    } },
    createAlwaysOnManager(options) {
      const manager = createAlwaysOnManager(options), index = managers.length;
      const stop = manager.stop.bind(manager);
      manager.stop = async () => { stops.push(index); return stop(); };
      managers.push(manager); return manager;
    } });
  bundle.attach({ updateSubsystems: update => updates.push(update), agentGateway: {
    async *submitTurn() { assert.fail('Config activation must not submit a business turn'); },
    async abortTurn() { assert.fail('No active business turn'); }, async closeSession() {},
  } });

  const source = readFileSync(new URL('../../src/cli/pilotdeck.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('pilotdeck.ts', source, ts.ScriptTarget.Latest, true);
  const names = new Set(['reloadChain', 'reloadsClosed', 'unsubscribeReload', 'reloadDrain']);
  const selected: ts.Node[] = [], occurrences = new Map<string, number>();
  function visit(node: ts.Node): void {
    if (ts.isVariableStatement(node)) {
      for (const declaration of node.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && names.has(declaration.name.text)) {
          occurrences.set(declaration.name.text, (occurrences.get(declaration.name.text) ?? 0) + 1);
          selected.push(node);
        }
      }
    } else if (ts.isExpressionStatement(node) && ts.isBinaryExpression(node.expression)
      && ts.isIdentifier(node.expression.left) && node.expression.left.text === 'stopReloads'
      && node.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken) selected.push(node);
    else if (ts.isFunctionDeclaration(node) && node.name?.text === 'handleSubsystemReload') selected.push(node);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.equal(selected.length, 6);
  for (const name of names) assert.equal(occurrences.get(name), 1);
  selected.sort((a, b) => a.pos - b.pos);
  const caught: unknown[][] = [], messages: unknown[][] = [];
  const code = '(function(){ let stopReloads;\n' + selected.map(node => node.getText(ast)).join('\n')
    + '\nreturn { stopReloads, drain: () => reloadChain }; })()';
  const subscriber = runInNewContext(ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText, { configStore, automation: bundle, console: { log: (...args: unknown[]) => messages.push(args) },
    logCaughtError: (...args: unknown[]) => caught.push(args),
    withMainCleanup: async (body: () => unknown, cleanup: () => unknown) => {
      try { return await body(); } finally { await cleanup(); }
    } }) as { stopReloads(): Promise<void>; drain(): Promise<void> };
  let stopWatching: (() => void) | undefined;
  try {
    await bundle.start();
    const first = updates.at(-1)!;
    assert.equal(first.alwaysOnControl, managers[0]); assert.ok(first.cron);
    stopWatching = configStore.startWatching({ debounceMs: 5 });
    await writeFile(configPath, JSON.stringify({ ...raw, alwaysOn: { ...raw.alwaysOn,
      projects: { ...raw.alwaysOn.projects, [addedProject]: { enabled: true } } } }));
    await entered.promise;
    stopWatching(); stopWatching = undefined;
    const accepted = configStore.getSnapshot();
    assert.equal(accepted.version, initial.version + 1);
    assert.equal(accepted.config.alwaysOn?.projects[addedProject]?.enabled, true);
    assert.equal(configStore.getDiagnostics().length, 0);
    assert.equal(managers.length, 2);
    assert.equal(updates.at(-1)?.cron, first.cron);
    assert.notEqual(updates.at(-1)?.alwaysOnControl, managers[0]);
    assert.notEqual(updates.at(-1)?.alwaysOnControl, managers[1]);
    assert.equal((await updates.at(-1)!.alwaysOnControl!.rerunPlan({ projectKey: project, planId: 'missing' })).error?.code, 'not_configured');
    let drained = false;
    const draining = subscriber.drain().then(() => { drained = true; });
    await new Promise(done => setImmediate(done));
    assert.equal(drained, false); assert.equal(caught.length, 0); assert.equal(messages.length, 0);
    release.resolve(); await draining;
    assert.equal(caught.length, 1);
    const logged = caught[0]![1];
    assert.ok(logged instanceof AggregateError);
    assert.match(logged.message, /previous generation was restored/);
    assert.deepEqual(logged.errors, [failure]);
    assert.equal(messages.length, 0);
    assert.equal(configStore.getSnapshot(), accepted);
    assert.equal(configStore.getDiagnostics().length, 0);
    assert.equal(managers.length, 3);
    const restored = updates.at(-1)!;
    assert.equal(restored.cron, first.cron); assert.equal(restored.alwaysOnControl, managers[2]);
    for (const manager of managers.slice(0, 2)) {
      assert.equal((await manager.rerunPlan({ projectKey: project, planId: 'missing' })).error?.code, 'not_ready');
    }
    assert.equal((await managers[2]!.rerunPlan({ projectKey: project, planId: 'missing' })).error?.code, 'plan_not_found');
    assert.equal((await managers[2]!.rerunPlan({ projectKey: addedProject, planId: 'missing' })).error?.code, 'project_not_found');
    assert.deepEqual(creates, [project, project, addedProject, project]);
    assert.ok(stops.includes(0)); assert.ok(stops.includes(1));
    assert.ok((await readFile(originalStorage.paths.stateFile)).equals(beforeState));
    const publications = updates.length;
    const unchanged = await configStore.reload('explicit unchanged activation retry');
    await subscriber.drain();
    assert.equal(unchanged.version, accepted.version + 1);
    assert.equal(unchanged.config.alwaysOn?.projects[addedProject]?.enabled, true);
    assert.equal(managers.length, 3); assert.equal(updates.length, publications);
    assert.equal(caught.length, 1); assert.equal(messages.length, 0);
    assert.equal(updates.at(-1)?.alwaysOnControl, managers[2]);

    await writeFile(configPath, JSON.stringify(raw));
    const corrected = await configStore.reload('explicit changed config after startup refusal');
    await subscriber.drain();
    assert.equal(corrected.version, unchanged.version + 1);
    assert.equal(corrected.config.alwaysOn?.projects[addedProject], undefined);
    assert.equal(managers.length, 4); assert.equal(updates.at(-1)?.alwaysOnControl, managers[3]);
    assert.equal(updates.at(-1)?.cron, first.cron);
    assert.equal((await managers[2]!.rerunPlan({ projectKey: project, planId: 'missing' })).error?.code, 'not_ready');
    assert.equal((await managers[3]!.rerunPlan({ projectKey: project, planId: 'missing' })).error?.code, 'plan_not_found');
    assert.equal((await managers[3]!.rerunPlan({ projectKey: addedProject, planId: 'missing' })).error?.code, 'project_not_found');
    assert.equal(caught.length, 1); assert.equal(messages.length, 1);
    assert.match(String(messages[0]![0]), /Subsystem hot-reload complete: always-on=started/);
    assert.ok((await readFile(originalStorage.paths.stateFile)).equals(beforeState));
    console.log(JSON.stringify({ acceptedVersion: accepted.version, acceptedProjects: Object.keys(accepted.config.alwaysOn!.projects),
      effectiveProjects: [project], restoredManager: 2, originalErrorRetained: logged.errors[0] === failure,
      completionLogsAfterRefusal: 0, unchangedReloadVersion: unchanged.version, unchangedReloadStarts: 0,
      changedReloadVersion: corrected.version, successfulReplacementManager: 3,
      completionLogs: messages.length, caughtReloads: caught.length, nativeStatePreserved: true }));
  } finally {
    stopWatching?.(); release.resolve(); await subscriber.stopReloads();
    await bundle.stop(); await Promise.all(managers.map(manager => manager.stop()));
  }
});
