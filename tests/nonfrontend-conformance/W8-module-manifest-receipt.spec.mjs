import assert from 'node:assert/strict';
import test from 'node:test';
import { sdkClientAssemblyRecords, sdkServerAssemblyRecords, validateSdkModuleAssembly } from '../../packages/sdk/src/module-assembly.ts';

function transport() {
  return {
    async connect() { return { mode: 'remote' }; },
    async request() { return {}; },
    stream() { return { async *[Symbol.asyncIterator]() {} }; },
    close() {},
  };
}

test('W8 web-host manifest records retain implementation identity and capability declarations', () => {
  const records = sdkClientAssemblyRecords('query', transport(), false);
  const [selectedTransport, query] = records;

  assert.equal(selectedTransport.implementationId, 'host-selected:GatewayTransportClient');
  assert.equal(query.implementationId, 'PilotDeckQueryImpl');
  assert.equal(query.scope.kind, 'process');
  assert.equal(query.scope.id, 'sdk-local');
  assert.deepEqual(query.provides[0], {
    port: 'query', version: '1', methods: ['next', 'result', 'abort', 'close'], capabilities: [],
  });
  assert.deepEqual(query.requires[0], {
    providerId: 'sdk:transport', port: 'gateway-transport', version: '1',
    methods: ['connect', 'request', 'stream', 'close'],
  });
  assert.deepEqual(query.requiredCapabilities, []);
  assert.deepEqual(query.optionalCapabilities, []);
  assert.deepEqual(query.safetyCapabilities, []);
  assert.equal(query.owner, 'query caller');
});

test('W8 manifest validation rejects an unsatisfied safety capability before transport use', () => {
  let calls = 0;
  const selectedTransport = {
    async connect() { calls += 1; return { mode: 'remote' }; },
    async request() { calls += 1; return {}; },
    stream() { calls += 1; return { async *[Symbol.asyncIterator]() {} }; },
    close() { calls += 1; },
  };
  const records = structuredClone(sdkClientAssemblyRecords('query', selectedTransport, true));
  const consumer = {
    ...records[1],
    safetyCapabilities: [{ providerId: 'sdk:transport', port: 'gateway-transport', capability: 'remote-durable-drain' }],
  };
  assert.throws(() => validateSdkModuleAssembly([records[0], consumer]), /Missing required or safety capability/);
  assert.equal(calls, 0);
});

test('W8 hosted manifest records expose their listener capability and caller owner', () => {
  const record = sdkServerAssemblyRecords('mcp')[0];
  assert.equal(record.implementationId, 'PilotDeckMcpServerImpl');
  assert.equal(record.owner, 'MCP server caller');
  assert.deepEqual(record.provides[0].capabilities, ['local-http-listener']);
  assert.equal(record.requiredCapabilities.length, 0);
  assert.equal(record.optionalCapabilities.length, 0);
  assert.equal(record.safetyCapabilities.length, 0);
});
