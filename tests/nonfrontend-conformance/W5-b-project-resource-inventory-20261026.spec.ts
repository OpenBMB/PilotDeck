import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';

test('W5 B system ownership gate reaches actual selected project resource objects', async () => {
  const root = join(process.env.W5_ARTIFACT_ROOT!, 'project-inventory'); mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1, agent: { model: 'fixture/none' },
    router: { enabled: false, stats: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { none: {} } } } } }));
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1' } });
  try {
    await local.ready;
    const runtime = local.registry.resolve(root), graph = local.getModuleAssemblySnapshot();
    const facade = graph.bindings.find(binding => binding.value === local.gateway)!.record;
    const reached = new Set<object>();
    const visit = (record: typeof graph.records[number]) => {
      if (reached.has(record)) return; reached.add(record);
      for (const edge of record.requires) {
        const provider = graph.records.find(item => item.instanceId === edge.providerId); assert.ok(provider); visit(provider);
      }
      for (const relation of graph.ownership ?? []) if (relation.owner === record) visit(relation.member);
    };
    visit(facade);
    const names = ['model', 'modelProviders', 'tokenAccounting', 'router', 'routerSessionCustomRouters',
      'pluginRuntime', 'tools', 'mcpProvider', 'executionWorld', 'instructionStorage', 'toolResultSpill', 'lsp'] as const;
    const inventory = names.map(name => {
      const value = runtime[name]; assert.ok(value && typeof value === 'object', name);
      const bindings = graph.bindings.filter(binding => binding.value === value);
      return { name, constructor: value.constructor.name, bindings: bindings.map(binding => binding.record.instanceId),
        reachable: bindings.some(binding => reached.has(binding.record)),
        owners: bindings.map(binding => graph.ownership?.filter(relation => relation.member === binding.record).map(relation => relation.owner.instanceId)) };
    });
    const missing = inventory.filter(row => !row.reachable);
    writeFileSync(join(root, 'observations.json'), JSON.stringify({ inventory, missing: missing.map(row => row.name),
      graphRecords: graph.records, ownership: graph.ownership, actualRegistrySelection: true,
      fullGraphAccepted: false, source: 'Original local.registry.resolve resource object references; no model/provider invocation' }, null, 2));
    assert.deepEqual(missing.map(row => row.name), [], 'Every actual selected project resource must be reachable in the claimed system ownership graph');
  } finally { await local.dispose(); }
});
