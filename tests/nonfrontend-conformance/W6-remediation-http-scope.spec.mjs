import assert from 'node:assert/strict';
import test from 'node:test';
import { validateModuleAssembly } from '../../src/composition/moduleAssembly.ts';

function record(instanceId, changes = {}) {
  return {
    moduleId: 'module-http', instanceId, contract: 'module-http/v2', contractVersion: '2', implementationId: `fixture.${instanceId}`,
    scope: { kind: 'session', id: 'scope-1' }, instancePolicy: 'single', owner: `owner.${instanceId}`,
    provides: [{ port: 'http', version: '2', methods: ['query'], capabilities: ['transport'] }],
    requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], state: [],
    lifecycle: { activate: 'activate', ready: 'ready', stopAccepting: 'stop', drain: 'drain', dispose: 'dispose', rollback: 'rollback' },
    observation: { tracking: 'incomplete', producer: 'fixture', entities: [], queryScope: 'session', gaps: 'controlled scope fixture' },
    ...changes,
  };
}

test('HTTP module assembly rejects invalid scope kind or empty scope id before selection', () => {
  assert.throws(() => validateModuleAssembly([record('invalid-kind', { scope: { kind: 'host', id: 'scope-1' } })]), /Invalid module scope/);
  assert.throws(() => validateModuleAssembly([record('empty-id', { scope: { kind: 'session', id: ' ' } })]), /Invalid module assembly scope\.id/);
});

test('HTTP module assembly enforces single versus parallel scope ownership', () => {
  assert.throws(() => validateModuleAssembly([record('single-a'), record('single-b')]), /Conflicting single module instance/);
  const parallel = validateModuleAssembly([
    record('parallel-a', { instancePolicy: 'parallel' }),
    record('parallel-b', { instancePolicy: 'parallel' }),
  ]);
  assert.deepEqual(parallel.map(item => item.instanceId), ['parallel-a', 'parallel-b']);
});
