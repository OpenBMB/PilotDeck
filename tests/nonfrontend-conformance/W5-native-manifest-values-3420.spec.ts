import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
async function methods(file: string, name: string) {
  const ast = ts.createSourceFile(file, await readFile(new URL('../../' + file, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
  const aliases = ast.statements.filter(ts.isTypeAliasDeclaration).filter(node => node.name.text === name);
  assert.equal(aliases.length, 1); assert.ok(ts.isTypeLiteralNode(aliases[0].type));
  return aliases[0].type.members.map(member => { assert.ok(ts.isMethodSignature(member)); assert.ok(member.name && ts.isIdentifier(member.name)); return member.name.text; });
}

test('W5 3420 native manager and runtime assembly values expose exact public Port coverage and construction scope', async t => {
  const home = await mkdtemp(join(root!, 'native-manifest-')), projectKey = join(home, 'project');
  const cronMethods = await methods('src/cron/runtime/CronControlPort.ts', 'CronControlPort');
  const aoMethods = await methods('src/always-on/protocol/AlwaysOnControlPort.ts', 'AlwaysOnControlPort');
  const cron = defaultCronConfig(), ao = defaultAlwaysOnConfig();
  const objects = [
    { object: createCronRuntime({ config: cron, pilotHome: home, projectKey: join(projectKey, 'child', '..'), skipToolCreation: true }),
      module: 'CronControlPort', controls: cronMethods, missing: ['listTasks', 'runTaskNow'], scope: 'project' },
    { object: createCronManager({ config: cron, pilotHome: home }), module: 'CronManager', controls: cronMethods,
      missing: ['updateTask', 'deleteTask', 'stopTask', 'runTaskNow'], scope: 'operation' },
    { object: createAlwaysOnRuntime({ config: ao, pilotHome: home, projectKey, skipToolCreation: true }),
      module: 'AlwaysOnControlPort', controls: aoMethods, missing: [], scope: 'project' },
    { object: createAlwaysOnManager({ config: ao, pilotHome: home }), module: 'AlwaysOnManager', controls: aoMethods, missing: [], scope: 'operation' },
    { object: createCronManager({ config: cron, pilotHome: home }), module: 'CronManager', controls: cronMethods,
      missing: ['updateTask', 'deleteTask', 'stopTask', 'runTaskNow'], scope: 'operation' },
    { object: createAlwaysOnManager({ config: ao, pilotHome: home }), module: 'AlwaysOnManager', controls: aoMethods, missing: [], scope: 'operation' },
  ];
  const results = [];
  try {
    for (const item of objects) {
      const record = item.object.moduleAssembly.find(r => r.moduleId === item.module); assert.ok(record);
      assert.equal(record.scope.kind, item.scope); assert.equal(record.contractVersion, 'host-structural-1');
      if (item.scope === 'project') assert.equal(record.scope.id, resolve(projectKey));
      const provided = record.provides.find(p => p.port === item.module); assert.ok(provided);
      assert.deepEqual(item.controls.filter(m => !provided.methods.includes(m)), item.missing);
      for (const method of item.controls) assert.equal(typeof Reflect.get(item.object, method), 'function');
      assert.ok(Object.isFrozen(record)); assert.ok(Object.isFrozen(provided.methods));
      assert.equal(record.owner, item.module); assert.equal(record.instancePolicy, 'single');
      for (const dependency of record.requires) {
        const borrowed = item.object.moduleAssembly.find(r => r.instanceId === dependency.providerId); assert.ok(borrowed);
        assert.deepEqual(borrowed.scope, record.scope); assert.match(borrowed.owner, /original injecting owner/);
      }
      if (item.scope === 'operation') { assert.deepEqual(record.state, []); assert.deepEqual(record.observation.entities, []); assert.equal(record.observation.tracking, 'incomplete'); }
      results.push({ implementation: record.implementationId, scope: record.scope, provided: provided.methods,
        controlMethods: item.controls, missing: item.missing, dependencies: record.requires.map(r => r.port) });
    }
    assert.notEqual(results[1].scope.id, results[4].scope.id); assert.notEqual(results[3].scope.id, results[5].scope.id);
    t.diagnostic(JSON.stringify({ fourClassControlLinks: cronMethods.length * 2 + aoMethods.length * 2,
      firstFourMissingLinks: objects.slice(0, 4).reduce((n, o) => n + o.missing.length, 0), results,
      completeness: 'PARTIAL_CRON_MANIFEST_NOT_ACCEPTED', managersStarted: false }));
  } finally { for (const item of objects) await item.object.stop(); }
});
