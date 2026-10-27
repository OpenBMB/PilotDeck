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
import { createCronManager, type CronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function until(predicate: () => boolean) { const end = Date.now() + 4000; while (!predicate()) { assert.ok(Date.now() < end, 'Watcher evidence timeout'); await new Promise(resolve => setTimeout(resolve, 5)); } }

test('W5 3110 native config watcher and original CLI subscriber drain native automation replacement before stop', async () => {
  const home: string = await mkdtemp(join(root!, 'automation-config-watch-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const configPath = join(home, 'pilotdeck.yaml');
  const raw = { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } },
    cron: { timezone: 'UTC', maxConcurrentRuns: 1 }, alwaysOn: { projects: { [projectKey]: { enabled: false } } } };
  await writeFile(configPath, JSON.stringify(raw));
  const configStore = createPilotConfigStoreSync({ env: { PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath } });
  const initial = configStore.getSnapshot(), updates: SubsystemUpdate[] = [], managers: CronManager[] = [];
  const entered = deferred(), release = deferred(); let migrations = 0;
  const native = createNativeCronProjectStorageProvider();
  const automation = new ProjectAutomationBundle({ pilotHome: home, config: initial.config,
    cronLogger: { info() {}, warn() {} }, cronStorageProvider: { ...native, async migrateLegacy(input) {
      migrations++; if (migrations === 2) { entered.resolve(); await release.promise; } return native.migrateLegacy(input);
    } }, createCronManager(options) { const manager = createCronManager(options); managers.push(manager); return manager; } });
  automation.attach({ updateSubsystems: update => updates.push(update), agentGateway: {
    async *submitTurn() { assert.fail('Future task cannot dispatch'); }, async abortTurn() { assert.fail('No active task'); }, async closeSession() {},
  } });
  const source = readFileSync(new URL('../../src/cli/pilotdeck.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('pilotdeck.ts', source, ts.ScriptTarget.Latest, true);
  const names = new Set(['reloadChain', 'reloadsClosed', 'unsubscribeReload', 'reloadDrain']); const selected: ts.Node[] = [];
  const occurrences = new Map<string, number>();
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
  const code = '(function(){ let stopReloads;\n' + selected.map(node => node.getText(ast)).join('\n')
    + '\nreturn { stopReloads, drain: () => reloadChain }; })()';
  const subscriber = runInNewContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText,
    { configStore, automation, console: { log() {} }, logCaughtError: (...args: unknown[]) => caught.push(args),
      withMainCleanup: async (body: () => unknown, cleanup: () => unknown) => { try { return await body(); } finally { await cleanup(); } } }) as { stopReloads(): Promise<void>; drain(): Promise<void> };
  let stopWatching: (() => void) | undefined;
  try {
    await automation.start(); const first = updates.at(-1)?.cron; assert.ok(first);
    const { task } = await first.createTask({ projectKey, message: 'Original watch task', schedule: { type: 'once', runAt: new Date(Date.now() + 86400000).toISOString() } });
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), before = JSON.parse(await readFile(paths.tasksFile, 'utf8'));
    stopWatching = configStore.startWatching({ debounceMs: 5 });
    await writeFile(configPath, JSON.stringify({ ...raw, cron: [] }));
    await until(() => configStore.getDiagnostics().some(row => row.code === 'CRON_CONFIG_INVALID'));
    assert.equal(configStore.getSnapshot(), initial); assert.equal(managers.length, 1); assert.equal(updates.at(-1)?.cron, first);
    await writeFile(configPath, JSON.stringify({ ...raw, cron: { timezone: 'Asia/Shanghai', maxConcurrentRuns: 2 } }));
    await entered.promise; assert.equal(managers.length, 2); assert.equal(updates.at(-1)?.cron, undefined);
    await assert.rejects(first.listTasks({ projectKey }), /draining/);
    const next = configStore.getSnapshot(); assert.equal(next.version, initial.version + 1); assert.equal(next.config.cron?.timezone, 'Asia/Shanghai');
    let drained = false; const draining = subscriber.stopReloads().then(() => { drained = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false);
    release.resolve(); await draining; assert.equal(caught.length, 0);
    const replacement = updates.at(-1)?.cron; assert.equal(replacement, managers[1]); assert.ok(replacement);
    assert.equal((await replacement.listTasks({ projectKey })).tasks[0]?.taskId, task.taskId);
    assert.deepEqual(JSON.parse(await readFile(paths.tasksFile, 'utf8')), before);
    const created = await replacement.createTask({ projectKey, message: 'Uses watched timezone', schedule: { type: 'cron', expression: '0 9 * * *' } });
    assert.equal(created.task.timezone, 'Asia/Shanghai');
    await automation.stop(); assert.equal(updates.at(-1)?.cron, undefined);
    await writeFile(configPath, JSON.stringify({ ...raw, cron: { timezone: 'UTC', maxConcurrentRuns: 3 } }));
    await until(() => configStore.getSnapshot().config.cron?.maxConcurrentRuns === 3);
    await subscriber.drain(); assert.equal(managers.length, 2); assert.equal(updates.at(-1)?.cron, undefined);
  } finally {
    stopWatching?.(); release.resolve(); await subscriber.stopReloads(); await automation.stop().catch(() => undefined);
    await Promise.all(managers.map(manager => manager.stop().catch(() => undefined)));
  }
});
