import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { createProjectSessionDataPlane } from '../../src/session/storage/ProjectSessionDataPlane.js';
import { sessionModuleAssembly, sessionModuleAssemblySnapshot } from '../../src/session/storage/SessionModuleAssembly.js';
import type { ModuleAssemblyRecord } from '../../src/composition/moduleAssembly.js';

test('W5 K root owns exact observed original producers, their dependency and published wrappers', async () => {
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'k-observed-'));
  const pilotHome = join(root, 'home'); await mkdir(pilotHome);
  const config = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models: { test: {} }\n';
  await writeFile(join(root, 'pilotdeck.yaml'), config);
  await writeFile(join(pilotHome, 'pilotdeck.yaml'), config);
  let operations = 0, reads = 0, recoveries = 0;
  const dependency = { read() { operations++; assert.fail('Composition must not acquire dependency'); } };
  const lifecycle = { activate: 'select', ready: 'selected', stopAccepting: 'original host', drain: 'original operation',
    dispose: 'original owner', rollback: 'original error' };
  const describe = (moduleId: string, port: object, methods: string[], dependencies: ModuleAssemblyRecord[] = []) => sessionModuleAssembly({
    moduleId, scope: { kind: 'project', id: root }, implementationId: moduleId, owner: 'W5OriginalSelectedOwner',
    port, requiredMethods: methods, state: [], entities: [], lifecycle, dependencies,
    requires: dependencies.map(record => ({ providerId: record.instanceId, port: record.provides[0]!.port,
      version: '1', methods: ['read'] })),
  });
  const dependencyRecord = describe('W5KDependency', dependency, ['read']);
  const fork = { async fork(): Promise<never> { operations++; assert.fail('No fork during selection'); },
    getModuleAssemblySnapshot() { assert.equal(this, fork); reads++; return forkSource; } };
  const replacement = { async prepare() { operations++; assert.fail('No replacement prepare'); },
    async finalize() { operations++; assert.fail('No replacement finalize'); },
    recover() { assert.equal(this, replacement); recoveries++; return { committed: 0, rolledBack: 0, cleaned: 0, skipped: 0, failures: [] }; },
    getModuleAssemblySnapshot() { assert.equal(this, replacement); reads++; return replacementSource; } };
  const forkRecord = describe('W5KOriginalFork', fork, ['fork'], [dependencyRecord]);
  const replacementRecord = describe('W5KOriginalReplacement', replacement, ['prepare', 'finalize', 'recover'], [dependencyRecord]);
  const forkSource = sessionModuleAssemblySnapshot([dependencyRecord, forkRecord], [
    { value: dependency, record: dependencyRecord }, { value: fork, record: forkRecord },
  ]);
  const replacementSource = sessionModuleAssemblySnapshot([dependencyRecord, replacementRecord], [
    { value: dependency, record: dependencyRecord }, { value: replacement, record: replacementRecord },
  ]);
  const plane = createProjectSessionDataPlane({ projectId: root, fork, replacement, observation: new RuntimeObservation() });
  const original = plane.getModuleAssemblySnapshot!();
  const originalBytes = JSON.stringify(original.records);
  assert.notEqual(plane.fork, fork); assert.notEqual(plane.replacement, replacement);
  assert.deepEqual([reads, operations], [2, 0]);
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome, sessionDataPlane: plane,
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1' } });
  try {
    await local.ready;
    const graph = local.getRootModuleAssemblySnapshot();
    const facade = graph.bindings.find(binding => binding.value === local.gateway)!.record;
    for (const binding of original.bindings) {
      assert.equal(graph.bindings.filter(item => item.record === binding.record && item.value === binding.value).length, 1);
      const owners = graph.ownership!.filter(relation => relation.member === binding.record);
      assert.equal(owners.length, 1); assert.equal(owners[0]!.owner, facade);
    }
    for (const [value, record] of [[dependency, dependencyRecord], [fork, forkRecord], [replacement, replacementRecord]] as const) {
      assert.ok(graph.bindings.some(binding => binding.value === value && binding.record === record));
    }
    for (const [name, value] of [['fork', plane.fork], ['replacement', plane.replacement]] as const) {
      assert.ok(graph.bindings.some(binding => binding.record.moduleId === `session.data-plane.${name}` && binding.value === value));
    }
    const visiting = new Set<ModuleAssemblyRecord>(), reached = new Set<ModuleAssemblyRecord>();
    const visit = (record: ModuleAssemblyRecord) => {
      assert.ok(!visiting.has(record), 'No mixed ownership/dependency cycle');
      if (reached.has(record)) return;
      visiting.add(record);
      for (const edge of record.requires) {
        const provider = graph.records.find(item => item.instanceId === edge.providerId); assert.ok(provider); visit(provider);
      }
      for (const relation of graph.ownership ?? []) if (relation.owner === record) {
        assert.ok(graph.records.includes(relation.member)); visit(relation.member);
      }
      visiting.delete(record); reached.add(record);
    };
    visit(facade);
    for (const binding of original.bindings) assert.ok(reached.has(binding.record));
    assert.equal(graph.records.filter(record => record === dependencyRecord).length, 1);
    assert.equal(local.getRootModuleAssemblySnapshot(), graph);
    assert.equal(JSON.stringify(original.records), originalBytes);
    assert.deepEqual([reads, operations], [2, 0]);
    assert.equal(recoveries, 1, 'Original selected replacement owns Gateway startup recovery');
    await writeFile(join(root, 'inventory.json'), JSON.stringify({ originalRecords: original.records, rootRecords: graph.records,
      ownership: graph.ownership, originalBindings: original.bindings.map(binding => binding.record.instanceId),
      reads, operations, recoveries, fullGraphAccepted: false, boundary: 'Exact observed originals and published wrappers at local root; one controlled startup recovery; no business writes or physical release claim' }, null, 2));
  } finally { await local.dispose(); }
});
