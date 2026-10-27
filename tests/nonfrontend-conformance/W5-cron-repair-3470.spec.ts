import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
test('W5 3470 repaired global Cron history limits follow started ordering while scoped store order stays original', async () => {
  const home = await mkdtemp(join(root!, 'cron-repair-')), projects = [join(home, 'one'), join(home, 'two')];
  const paths = projects.map(projectKey => resolveCronPaths({ pilotHome: home, projectKey }));
  const stores = paths.map(p => new CronTaskStore(p));
  for (const [index, minutes] of [[0, ['30', '10']], [1, ['20']]] as const) for (const minute of minutes) {
    await stores[index].appendRun({ schemaVersion: 1, projectKey: projects[index], runId: minute, taskId: 'task-' + minute,
      sessionKey: 'session-' + minute, startedAt: `2026-10-23T00:${minute}:00.000Z`, outcome: 'completed' });
  }
  const manager = createCronManager({ pilotHome: home, config: defaultCronConfig() });
  try {
    for (const projectKey of projects) await manager.listTasks({ projectKey });
    const snapshot = () => Promise.all(paths.map(async p => ({ bytes: await readFile(p.runHistoryFile, 'utf8'), mtime: (await stat(p.runHistoryFile)).mtimeMs })));
    const before = await snapshot();
    for (const [limit, expected] of [[0, []], [1, ['30']], [2, ['30', '20']], [3, ['30', '20', '10']]] as const) {
      assert.deepEqual((await manager.listTasks({ includeHistory: true, limit })).recentRuns?.map(r => r.runId), expected);
    }
    assert.deepEqual((await manager.listTasks({ projectKey: projects[0], includeHistory: true, limit: 1 })).recentRuns?.map(r => r.runId), ['10']);
    assert.deepEqual((await stores[0].listRuns(2)).map(r => r.runId), ['10', '30']);
    assert.equal((await manager.listTasks()).recentRuns, undefined);
    assert.deepEqual(await snapshot(), before);
  } finally { await manager.stop(); }
});

test('W5 3470 repaired Cron manifests declare every actual public control method', async () => {
  const home = await mkdtemp(join(root!, 'cron-manifest-repair-'));
  const file = 'src/cron/runtime/CronControlPort.ts';
  const ast = ts.createSourceFile(file, await readFile(new URL('../../' + file, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
  const alias = ast.statements.filter(ts.isTypeAliasDeclaration).find(n => n.name.text === 'CronControlPort');
  assert.ok(alias && ts.isTypeLiteralNode(alias.type));
  const controls = alias.type.members.map(m => { assert.ok(ts.isMethodSignature(m)); return m.name.getText(ast); });
  const objects = [createCronManager({ pilotHome: home, config: defaultCronConfig() }),
    createCronRuntime({ pilotHome: home, projectKey: join(home, 'project'), config: defaultCronConfig(), skipToolCreation: true })];
  try {
    for (const object of objects) {
      const owner = object.moduleAssembly.find(r => r.moduleId === 'CronManager' || r.moduleId === 'CronControlPort'); assert.ok(owner);
      const provided = owner.provides.find(p => p.port === owner.moduleId); assert.ok(provided);
      assert.deepEqual(controls.filter(m => !provided.methods.includes(m)), []);
      for (const method of controls) assert.equal(typeof Reflect.get(object, method), 'function');
      assert.ok(Object.isFrozen(provided.methods)); assert.equal(owner.contractVersion, 'host-structural-1');
    }
  } finally { for (const object of objects) await object.stop(); }
});
