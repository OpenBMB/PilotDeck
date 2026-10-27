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
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function until(predicate: () => boolean) { const end = Date.now() + 4000; while (!predicate()) { assert.ok(Date.now() < end, 'AO watcher evidence timeout'); await new Promise(resolve => setTimeout(resolve, 5)); } }

test('W5 3180 native AO config watcher enables exact manager and drains disable while preserving Cron and durable AO identities', async () => {
  const home: string = await mkdtemp(join(root!, 'automation-ao-watch-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const configPath = join(home, 'pilotdeck.yaml');
  const raw = { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } },
    cron: { timezone: 'UTC', maxConcurrentRuns: 1 }, alwaysOn: { trigger: { tickIntervalMinutes: 60 }, projects: { [projectKey]: { enabled: false } } } };
  await writeFile(configPath, JSON.stringify(raw));
  const native = createNativeAlwaysOnProjectStorageProvider(), storage = native.create({ pilotHome: home, projectKey }), now = new Date();
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original watched plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local',
    rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const beforePlan = await readFile(storage.paths.planIndexFile), beforeState = await readFile(storage.paths.stateFile), beforeCycle = await readFile(storage.paths.cycleIndexFile);
  const configStore = createPilotConfigStoreSync({ env: { PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath } });
  const initial = configStore.getSnapshot(), updates: SubsystemUpdate[] = [], managers: ReturnType<typeof createAlwaysOnManager>[] = [];
  const entered = deferred(), release = deferred(), stopEntered = deferred(), stopRelease = deferred(); let storageCreates = 0, startupReads = 0, stops = 0;
  const automation = new ProjectAutomationBundle({ pilotHome: home, config: initial.config,
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} },
    alwaysOnStorageProvider: { create(input) {
      assert.equal(input.pilotHome, home); assert.equal(input.projectKey, projectKey); storageCreates++;
      const selected = native.create(input), read = selected.stateStore.read.bind(selected.stateStore);
      selected.stateStore.read = async clock => { startupReads++; entered.resolve(); await release.promise; return read(clock); };
      return selected;
    } }, createAlwaysOnManager(options) {
      const manager = createAlwaysOnManager(options), stop = manager.stop.bind(manager); managers.push(manager);
      manager.stop = async () => { stops++; await stop(); stopEntered.resolve(); await stopRelease.promise; };
      return manager;
    } });
  automation.attach({ updateSubsystems: update => updates.push(update), agentGateway: {
    async *submitTurn() { assert.fail('Watcher proof cannot dispatch'); }, async abortTurn() { assert.fail('No active turn'); }, async closeSession() {},
  } });
  const source = readFileSync(new URL('../../src/cli/pilotdeck.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('pilotdeck.ts', source, ts.ScriptTarget.Latest, true);
  const names = new Set(['reloadChain', 'reloadsClosed', 'unsubscribeReload', 'reloadDrain']), selected: ts.Node[] = [], occurrences = new Map<string, number>();
  function visit(node: ts.Node) {
    if (ts.isVariableStatement(node)) {
      for (const declaration of node.declarationList.declarations) if (ts.isIdentifier(declaration.name) && names.has(declaration.name.text)) {
        occurrences.set(declaration.name.text, (occurrences.get(declaration.name.text) ?? 0) + 1); selected.push(node);
      }
    } else if (ts.isExpressionStatement(node) && ts.isBinaryExpression(node.expression) && ts.isIdentifier(node.expression.left)
      && node.expression.left.text === 'stopReloads' && node.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken) selected.push(node);
    else if (ts.isFunctionDeclaration(node) && node.name?.text === 'handleSubsystemReload') selected.push(node);
    ts.forEachChild(node, visit);
  }
  visit(ast); assert.equal(selected.length, 6); for (const name of names) assert.equal(occurrences.get(name), 1);
  selected.sort((a, b) => a.pos - b.pos); const caught: unknown[] = [];
  const code = '(function(){ let stopReloads;\n' + selected.map(node => node.getText(ast)).join('\n') + '\nreturn { stopReloads, drain: () => reloadChain }; })()';
  const subscriber = runInNewContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText,
    { configStore, automation, console: { log() {} }, logCaughtError: (...args: unknown[]) => caught.push(args),
      withMainCleanup: async (body: () => unknown, cleanup: () => unknown) => { try { return await body(); } finally { await cleanup(); } } }) as { stopReloads(): Promise<void>; drain(): Promise<void> };
  let stopWatching: (() => void) | undefined;
  try {
    await automation.start(); const first = updates.at(-1)!; assert.ok(first.cron); assert.ok(first.alwaysOnControl);
    assert.equal(managers.length, 0); assert.equal(storageCreates, 0);
    const { task } = await first.cron.createTask({ projectKey, message: 'Original future Cron task', schedule: { type: 'once', runAt: new Date(Date.now() + 86400000).toISOString() } });
    const cronPaths = resolveCronPaths({ pilotHome: home, projectKey }), beforeTask = await readFile(cronPaths.tasksFile);
    stopWatching = configStore.startWatching({ debounceMs: 5 });
    await writeFile(configPath, JSON.stringify({ ...raw, alwaysOn: { projects: false } }));
    await until(() => configStore.getDiagnostics().some(row => row.code === 'ALWAYS_ON_PROJECTS_INVALID'));
    assert.equal(configStore.getSnapshot(), initial); assert.equal(managers.length, 0); assert.equal(updates.at(-1), first);
    const enabled = { ...raw, alwaysOn: { ...raw.alwaysOn, projects: { [projectKey]: { enabled: true } } } };
    await writeFile(configPath, JSON.stringify(enabled)); await entered.promise;
    assert.equal(configStore.getSnapshot().version, initial.version + 1); assert.equal(managers.length, 1); assert.equal(storageCreates, 1); assert.equal(startupReads, 1);
    const during = updates.at(-1)!; assert.equal(during.cron, first.cron); assert.notEqual(during.alwaysOnControl, managers[0]); assert.ok(during.alwaysOnControl);
    assert.equal((await during.alwaysOnControl.rerunPlan({ projectKey, planId: 'missing' })).error?.code, 'not_configured');
    let enableDrained = false; const enabling = subscriber.drain().then(() => { enableDrained = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(enableDrained, false);
    release.resolve(); await enabling;
    assert.equal(updates.at(-1)?.alwaysOnControl, managers[0]); assert.equal(updates.at(-1)?.cron, first.cron);
    assert.equal((await managers[0].rerunPlan({ projectKey, planId: 'missing' })).error?.code, 'plan_not_found');
    await writeFile(configPath, JSON.stringify(raw)); await stopEntered.promise;
    const disabled = updates.at(-1)!; assert.equal(disabled.cron, first.cron); assert.ok(disabled.alwaysOnControl); assert.notEqual(disabled.alwaysOnControl, managers[0]);
    assert.equal(configStore.getSnapshot().version, initial.version + 2);
    assert.equal((await managers[0].rerunPlan({ projectKey, planId: 'missing' })).error?.code, 'not_ready');
    assert.equal((await disabled.alwaysOnControl.rerunPlan({ projectKey, planId: 'missing' })).error?.code, 'not_configured');
    const abort = await disabled.alwaysOnControl.abortRun({ projectKey, sessionKey: 'original-session' });
    assert.equal(abort.error?.code, 'not_configured'); assert.equal(abort.sessionKey, 'original-session'); assert.equal(abort.aborted, false);
    let stoppedReloads = false; const draining = subscriber.stopReloads().then(() => { stoppedReloads = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stoppedReloads, false);
    stopRelease.resolve(); await draining; assert.equal(stops, 1); assert.equal(caught.length, 0);
    assert.equal(updates.at(-1)?.cron, first.cron); assert.notEqual(updates.at(-1)?.alwaysOnControl, managers[0]);
    assert.equal((await first.cron.listTasks({ projectKey })).tasks[0]?.taskId, task.taskId);
    for (const [file, bytes] of [[cronPaths.tasksFile, beforeTask], [storage.paths.planIndexFile, beforePlan], [storage.paths.stateFile, beforeState], [storage.paths.cycleIndexFile, beforeCycle]] as const)
      assert.deepEqual(await readFile(file), bytes);
    const count = updates.length; await writeFile(configPath, JSON.stringify(enabled));
    await until(() => configStore.getSnapshot().version === initial.version + 3); await subscriber.drain();
    assert.equal(managers.length, 1); assert.equal(storageCreates, 1); assert.equal(updates.length, count);
    await automation.stop(); assert.equal(updates.at(-1)?.cron, undefined); assert.equal(updates.at(-1)?.alwaysOnControl, undefined);
  } finally {
    stopWatching?.(); release.resolve(); stopRelease.resolve(); await subscriber.stopReloads(); await automation.stop().catch(() => undefined);
    await Promise.all(managers.map(manager => manager.stop().catch(() => undefined)));
  }
});
