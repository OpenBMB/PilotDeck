import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';

test('W5 enumerates original B execution-world ports and public tool definitions without executing them', async () => {
  const root = join(process.env.W5_ARTIFACT_ROOT!, 'deeper-inventory'); mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1, agent: { model: 'fixture/none' },
    router: { enabled: false, stats: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { none: {} } } } } }));
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1' } });
  try {
    await local.ready;
    const runtime = local.registry.resolve(root), world = runtime.executionWorld;
    const graph = local.getModuleAssemblySnapshot();
    const objects = new Map<object, number>();
    const inspect = (name: string, value: object, selectedVia: string) => {
      assert.ok(value && typeof value === 'object', name);
      if (!objects.has(value)) objects.set(value, objects.size + 1);
      const bindings = graph.bindings.filter(binding => binding.value === value);
      return { name, selectedVia, objectIdentity: objects.get(value), constructor: value.constructor.name,
        bindings: bindings.map(binding => binding.record.instanceId),
        owners: bindings.flatMap(binding => graph.ownership?.filter(edge => edge.member === binding.record).map(edge => edge.owner.instanceId) ?? []) };
    };
    const names = ['fs', 'subprocess', 'shell', 'detachedShell', 'attachmentDelivery', 'planStorage',
      'executionWorkspace', 'codeRuntime', 'executionTransport', 'executeCodeSandbox', 'backgroundTasks'] as const;
    const ports = names.map(name => inspect(`executionWorld.${name}`, world[name], 'actual registry-selected executionWorld public property'));
    ports.push(inspect('executionWorld.executeCodeSandbox.port', world.executeCodeSandbox.port, 'actual selected sandbox descriptor.port'));
    if (world.network) ports.push(inspect('executionWorld.network', world.network, 'actual selected optional public property'));
    if (world.contextStorage) for (const name of ['fileHistoryFs', 'instructionStorage', 'toolResultSpill'] as const) {
      ports.push(inspect(`executionWorld.contextStorage.${name}`, world.contextStorage[name], 'actual selected optional contextStorage public property'));
    }
    const definitions = runtime.tools.listAll(); assert.ok(definitions.length > 0);
    const tools = definitions.map(tool => {
      assert.equal(runtime.tools.listAll().find(item => item.name === tool.name), tool);
      return inspect(`tools.${tool.name}`, tool, 'original public ToolRegistry.listAll, repeated exact definition identity');
    });
    const output = { ports, tools, distinctObservedObjects: objects.size,
      missingPortBindings: ports.filter(row => row.bindings.length === 0).map(row => row.name),
      missingToolDefinitionBindings: tools.filter(row => row.bindings.length === 0).map(row => row.name),
      enumerationOnly: true, ownershipAccepted: false,
      limits: 'No tool/provider execution, MCP runtime acquisition, session creation or private-field introspection. Tool definitions are executable metadata; independent lifecycle-owner status is not inferred.' };
    writeFileSync(join(root, 'observations.json'), JSON.stringify(output, null, 2));
    console.log(JSON.stringify({ ports: ports.length, tools: tools.length, missingPorts: output.missingPortBindings.length,
      missingToolDefinitions: output.missingToolDefinitionBindings.length, ownershipAccepted: false }));
  } finally { await local.dispose(); }
});
