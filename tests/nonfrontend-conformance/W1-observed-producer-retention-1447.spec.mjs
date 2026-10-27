import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const load = file => import(pathToFileURL(path.join(process.env.W1_SESSION_CANDIDATE, file)));
const { createProjectSessionDataPlane } = await load('src/session/storage/ProjectSessionDataPlane.ts');
const { RuntimeObservation } = await load('src/agent/runtime/observation/RuntimeObservation.ts');
const { sessionModuleAssembly, sessionModuleAssemblySnapshot } = await load('src/session/storage/SessionModuleAssembly.ts');
const lifecycle = { activate: 'select', ready: 'selected', stopAccepting: 'caller', drain: 'original promise',
  dispose: 'original owner', rollback: 'original error' };
const recordFor = (name, value, methods, dependencies = [], requires = []) => sessionModuleAssembly({
  moduleId: name, scope: { kind: 'project', id: name }, implementationId: name, owner: 'OriginalOwner',
  port: value, requiredMethods: methods, dependencies, requires, state: [], entities: [], lifecycle,
});

for (const observed of [false, true]) test(`replacement preserves original dependency records and exact published binding: observation=${observed}`, async () => {
  const dependency = { read() {} }, dependencyRecord = recordFor('ReplacementDependency', dependency, ['read']);
  const originalError = new Error('original replacement refusal');
  let reads = 0, calls = 0;
  const replacement = {
    async prepare() { assert.equal(this, replacement); calls++; throw originalError; },
    async finalize() { assert.equal(this, replacement); calls++; throw originalError; },
    recover() { assert.equal(this, replacement); calls++; return { outcomes: [] }; },
    getModuleAssemblySnapshot() { assert.equal(this, replacement); reads++; return supplied; },
  };
  const record = recordFor('OriginalReplacement', replacement, ['prepare', 'finalize', 'recover'], [dependencyRecord],
    [{ providerId: dependencyRecord.instanceId, port: dependencyRecord.provides[0].port, version: '1', methods: ['read'] }]);
  const supplied = sessionModuleAssemblySnapshot([dependencyRecord, record], [
    { value: dependency, record: dependencyRecord }, { value: replacement, record },
  ]);
  const plane = createProjectSessionDataPlane({ projectId: 'replacement', replacement,
    ...(observed ? { observation: new RuntimeObservation() } : {}) });
  const snapshot = plane.getModuleAssemblySnapshot();
  assert.equal(plane.getModuleAssemblySnapshot(), snapshot);
  assert.deepEqual([reads, calls], [1, 0]);
  for (const original of [record, dependencyRecord]) assert.ok(snapshot.records.includes(original));
  assert.ok(snapshot.bindings.some(binding => binding.record === record && binding.value === replacement));
  assert.ok(snapshot.bindings.some(binding => binding.record === dependencyRecord && binding.value === dependency));
  assert.equal(record.requires[0].providerId, dependencyRecord.instanceId);
  assert.equal(snapshot.bindings.find(binding => binding.record.moduleId === 'session.data-plane.replacement').value, plane.replacement);
  if (observed) assert.notEqual(plane.replacement, replacement);
  else assert.equal(plane.replacement, replacement);
  await assert.rejects(plane.replacement.prepare({ sessionId: 'session' }), error => error === originalError);
  await assert.rejects(plane.replacement.finalize({ sessionId: 'session', action: 'commit' }), error => error === originalError);
  assert.deepEqual(plane.replacement.recover({}), { outcomes: [] });
  assert.deepEqual([reads, calls], [1, 3]);
});

test('fork and replacement reject malformed original metadata before wrapping or delegate calls', () => {
  for (const name of ['fork', 'replacement']) for (const mode of ['empty', 'foreign-record', 'missing-method', 'foreign-value', 'not-function', 'read-error', 'missing-dependency']) {
    let calls = 0, reads = 0;
    const originalError = new Error('original metadata refusal');
    const methods = name === 'fork' ? ['fork'] : ['prepare', 'finalize', 'recover'];
    const value = Object.fromEntries(methods.map(method => [method, () => { calls++; throw new Error('must not invoke delegate'); }]));
    const record = recordFor(`Original-${name}`, value, methods);
    const snapshots = {
      empty: { records: [], bindings: [] },
      'foreign-record': { records: [record], bindings: [{ value, record: structuredClone(record) }] },
      'missing-method': { records: [record], bindings: [{ value: {}, record }] },
      'foreign-value': { records: [record], bindings: [{ value: { ...value }, record }] },
      'missing-dependency': { records: [{ ...record, requires: [{ providerId: 'absent', port: 'Absent', version: '1', methods: [] }] }], bindings: [] },
    };
    value.getModuleAssemblySnapshot = mode === 'not-function' ? 1 : function () {
      assert.equal(this, value); reads++;
      if (mode === 'read-error') throw originalError;
      return snapshots[mode];
    };
    assert.throws(() => createProjectSessionDataPlane({ projectId: `${name}-${mode}`, [name]: value, observation: new RuntimeObservation() }),
      error => mode !== 'read-error' || error === originalError, `${name}/${mode}`);
    assert.equal(calls, 0);
    assert.equal(reads, mode === 'not-function' ? 0 : 1);
  }
});
