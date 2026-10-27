import assert from 'node:assert/strict';
import test from 'node:test';
import { createRuntimeModulePorts } from '../../src/composition/runtimePorts.js';
import type { ExternalModuleBinding, ExternalToolDescriptor } from '../../src/composition/types.js';

test('newly composed tool catalog selects replacements while published descriptors retain optional callback and nested schema', () => {
  const descriptor: ExternalToolDescriptor = { name: 'original', description: 'Original description', kind: 'custom',
    inputSchema: { type: 'object', properties: { marker: { type: 'string', enum: ['original'] } }, required: ['marker'] } };
  const binding: ExternalModuleBinding = { enabled: true, implementationId: 'catalog-controls', contract: 'pilotdeck.tools/v1',
    transport: 'module-http-v2', endpoint: 'http://127.0.0.1:1', manifestPath: '/manifest', callPath: '/call',
    methods: ['execute'], tools: [descriptor] };
  const first = createRuntimeModulePorts({ tools: binding }, 'session').tools!.list()[0]!;
  assert.equal(Object.hasOwn(first, 'requiresUserInteraction'), false);
  assert.equal(first.isReadOnly({}), false);
  assert.equal(first.isConcurrencySafe({}), false);
  assert.notEqual(first.inputSchema, descriptor.inputSchema);
  const caller = descriptor as any;
  caller.name = 'replacement'; caller.description = 'Replacement description';
  caller.readOnly = true; caller.concurrencySafe = true; caller.requiresUserInteraction = false;
  caller.inputSchema.properties.marker.enum[0] = 'replacement';
  caller.inputSchema.required.push('later');
  assert.equal(Object.isFrozen(descriptor), false);
  assert.equal(Object.isFrozen(descriptor.inputSchema), false);
  assert.equal(first.name, 'original');
  assert.equal(first.description, 'Original description');
  assert.equal(first.kind, 'custom');
  assert.equal(Object.hasOwn(first, 'requiresUserInteraction'), false);
  assert.deepEqual(first.inputSchema, { type: 'object', properties: { marker: { type: 'string', enum: ['original'] } }, required: ['marker'] });
  assert.equal(first.isReadOnly({}), false);
  assert.equal(first.isConcurrencySafe({}), false);
  const next = createRuntimeModulePorts({ tools: binding }, 'session').tools!.list()[0]!;
  assert.equal(next.name, 'replacement');
  assert.equal(next.description, 'Replacement description');
  assert.deepEqual(next.inputSchema, descriptor.inputSchema);
  assert.equal(next.isReadOnly({}), true);
  assert.equal(next.isConcurrencySafe({}), true);
  assert.equal(next.requiresUserInteraction!({}), false);
});
