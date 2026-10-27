import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentSessionRuntimeBundle } from '../../src/agent/session/AgentSessionRuntimeBundle.ts';
import { validateModuleAssembly } from '../../src/composition/moduleAssembly.ts';
import { MODULE_SLOT_CONTRACTS } from '../../src/composition/types.ts';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.ts';

test('W6 Session consumer requires exact selected model tools context Port instances without inferred capabilities', async () => {
  const sessionId = 'selected-consumer-session';
  const binding = slot => ({ enabled: true, implementationId: 'selected-' + slot,
    contract: MODULE_SLOT_CONTRACTS[slot], transport: 'module-http-v2', endpoint: 'http://127.0.0.1:1',
    manifestPath: '/manifest', callPath: '/call',
    methods: slot === 'modelProvider' ? ['prepare', 'stream'] : slot === 'tools' ? ['execute'] : ['prepare_for_model'],
    ...(slot === 'tools' ? { tools: [{ name: 'selected_identity', description: 'local selection',
      inputSchema: { type: 'object' }, readOnly: true, concurrencySafe: true }] } : {}) });
  let selected;
  const bundle = new AgentSessionRuntimeBundle({ sessionId,
    config: { provider: 'test', model: 'test', cwd: process.cwd(), permissionMode: 'default',
      permissionContext: { mode: 'default', cwd: process.cwd(), additionalWorkingDirectories: [],
        canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } },
      moduleBindings: { modelProvider: binding('modelProvider'), tools: binding('tools'), context: binding('context') } },
    dependencies: { router: {}, tools: { registry: new ToolRegistry() } },
    onSelectedPortAssembly(records) { selected = records; } });
  const resources = bundle.compose();
  try {
    const records = bundle.moduleAssemblyRecords;
    const consumer = records.find(record => record.instanceId === 'session:external-port-consumer');
    assert.ok(consumer, 'actual Session runtime must declare its selected Port consumption');
    assert.equal(consumer.owner, 'AgentSessionRuntimeBundle');
    assert.deepEqual(consumer.scope, { kind: 'session', id: sessionId });
    assert.deepEqual(consumer.requires, selected.flatMap(record => record.provides.map(port => ({
      providerId: record.instanceId, port: port.port, version: port.version, methods: [...port.methods] }))));
    assert.equal(consumer.requires.length, 3);
    assert.deepEqual(consumer.requiredCapabilities, []);
    assert.deepEqual(consumer.optionalCapabilities, []);
    assert.deepEqual(consumer.safetyCapabilities, []);
    for (const provider of selected) {
      const retained = records.find(record => record.instanceId === provider.instanceId);
      assert.deepEqual(retained, provider);
      assert.deepEqual(retained.requires, [], 'adapter does not depend backwards on its caller');
      assert.ok(retained.provides.every(port => port.capabilities.length === 0));
      assert.ok(records.indexOf(retained) < records.indexOf(consumer));
      assert.throws(() => validateModuleAssembly(records.filter(record => record.instanceId !== provider.instanceId)), /Unsatisfied module dependency/);
    }
    assert.deepEqual(validateModuleAssembly(records), records);
    assert.ok(Object.isFrozen(consumer.requires));
    console.log('W6_SELECTED_CONSUMER_EDGES ' + JSON.stringify({ consumer: consumer.instanceId,
      selected: selected.map(record => ({ instanceId: record.instanceId, moduleId: record.moduleId })),
      requires: consumer.requires, inferredCapabilities: 0, reverseEdges: 0,
      boundary: 'Actual Session composition and actual factory-selected Port metadata;no remote discovery/business invocation/readiness or provider capability authority.' }));
  } finally { await resources.dispose(); }
});
