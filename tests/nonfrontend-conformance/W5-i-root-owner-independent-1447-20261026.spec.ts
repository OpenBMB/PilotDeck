import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createProjectSessionDataPlane } from '../../src/session/storage/ProjectSessionDataPlane.js';
import { createProjectSessionReadSideBundle } from '../../src/session/history/ProjectSessionReadSideBundle.js';
import type { ModuleAssemblyAssociation } from '../../src/cli/ModuleAssemblyAssociation.js';

test('W5 I root and automation retain independently captured actual producer objects with unique membership', async () => {
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'i-root-')), pilotHome = join(root, 'home'); await mkdir(pilotHome);
  const config = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models: { test: {} }\n';
  await writeFile(join(root, 'pilotdeck.yaml'), config); await writeFile(join(pilotHome, 'pilotdeck.yaml'), config);
  const dataPlane = createProjectSessionDataPlane({ projectId: root }), readSide = createProjectSessionReadSideBundle();
  const originalData = dataPlane.getModuleAssemblySnapshot!(), originalReadSide = readSide.getModuleAssemblySnapshot();
  const actual = [dataPlane.persistence, dataPlane.catalog, dataPlane.fork, dataPlane.replacement, dataPlane.search];
  for (const value of actual) assert.ok(originalData.bindings.some(binding => binding.value === value), 'Independently captured actual data-plane object');
  const automation = new ProjectAutomationBundle({ config: {}, pilotHome, sessionCatalog: readSide.catalog, sessionTranscriptReader: readSide.transcriptReader });
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome, sessionDataPlane: dataPlane, ...automation.getInitialGatewayOptions(), env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1' } });
  try {
    await local.ready; const before = local.getRootModuleAssemblySnapshot(), frozen = JSON.stringify({ records: before.records, ownership: before.ownership });
    const facade = before.bindings.find(binding => binding.value === local.gateway)!.record;
    for (const binding of originalData.bindings) {
      assert.ok(before.bindings.some(item => item.value === binding.value && item.record === binding.record));
      assert.equal(before.ownership?.filter(relation => relation.member === binding.record).length, 1);
      assert.ok(before.ownership?.some(relation => relation.owner === facade && relation.member === binding.record));
    }
    automation.attach({ agentGateway: local.gateway, moduleAssembly: before, updateSubsystems: local.updateSubsystems });
    await automation.start(); const snapshot = local.getModuleAssemblySnapshot();
    const owner = snapshot.bindings.find(binding => binding.value === automation)!.record;
    for (const value of [readSide.catalog, readSide.transcriptReader]) {
      const original = originalReadSide.bindings.find(binding => binding.value === value)!;
      assert.ok(original); assert.ok(snapshot.bindings.some(item => item.value === value && item.record === original.record));
      assert.equal(snapshot.ownership?.filter(relation => relation.member === original.record).length, 1);
      assert.ok(snapshot.ownership?.some(relation => relation.owner === owner && relation.member === original.record));
    }
    const validateGraph = (graph: ModuleAssemblyAssociation) => {
      const visiting = new Set<object>(), seen = new Set<object>(), owners = new Map<object, object>();
      for (const relation of graph.ownership ?? []) {
        assert.ok(graph.records.includes(relation.owner) && graph.records.includes(relation.member));
        assert.equal(owners.has(relation.member), false); owners.set(relation.member, relation.owner);
      }
      const visit = (record: typeof graph.records[number]) => {
        assert.ok(!visiting.has(record)); if (seen.has(record)) return; visiting.add(record);
        for (const edge of record.requires) { const target = graph.records.find(item => item.instanceId === edge.providerId); assert.ok(target); visit(target); }
        for (const relation of graph.ownership ?? []) if (relation.owner === record) visit(relation.member);
        visiting.delete(record); seen.add(record);
      };
      visit(facade); visit(owner);
      for (const binding of [...originalData.bindings, ...originalReadSide.bindings]) assert.ok(seen.has(binding.record));
    };
    validateGraph(snapshot); await automation.stop(); validateGraph(local.getModuleAssemblySnapshot());
    assert.equal(JSON.stringify({ records: before.records, ownership: before.ownership }), frozen); assert.equal(local.getRootModuleAssemblySnapshot(), before);
    await writeFile(join(root, 'independent-inventory.json'), JSON.stringify({ actualDataPlaneObjects: actual.length, originalDataRecords: originalData.records, originalReadSideRecords: originalReadSide.records,
      rootOwnership: before.ownership, selectedOwnership: snapshot.ownership, fullGraphAccepted: false }, null, 2));
  } finally { await automation.stop(); await local.dispose(); }
});
