import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const load = file => import(pathToFileURL(path.join(process.env.W8_SESSION_CANDIDATE, file)));
const { createProjectSessionDataPlane } = await load('src/session/storage/ProjectSessionDataPlane.ts');
const { RuntimeObservation } = await load('src/agent/runtime/observation/RuntimeObservation.ts');
const { sessionModuleAssembly, sessionModuleAssemblySnapshot } = await load('src/session/storage/SessionModuleAssembly.ts');
const lifecycle = { activate: 'select', ready: 'original ready', stopAccepting: 'caller', drain: 'original', dispose: 'original owner', rollback: 'original value' };
const recordFor = (name, value, methods, dependencies = [], requires = []) => sessionModuleAssembly({
  moduleId: name, scope: { kind: 'project', id: name }, implementationId: name, owner: 'W8-selected-original',
  port: value, requiredMethods: methods, dependencies, requires, state: [], entities: [], lifecycle,
});

for (const name of ['fork', 'replacement']) test(`W8 ${name} retains original dependency identity and publishes exact wrapper without acquisition`, async () => {
  const dependency = { read() {} };
  const dependencyRecord = recordFor(`${name}-dependency`, dependency, ['read']);
  const originalError = { reason: `${name}-original` };
  let reads = 0, calls = 0;
  const methods = name === 'fork' ? ['fork', 'prepareOperation', 'completeOperation', 'queryOperation'] : ['prepare', 'finalize', 'recover'];
  const original = Object.fromEntries(methods.map(method => [method, function () {
    assert.equal(this, original);
    calls++;
    if (method === 'recover') return { outcomes: [], original: dependency };
    if (method === 'queryOperation') return dependency;
    return Promise.reject(originalError);
  }]));
  const record = recordFor(`${name}-producer`, original, methods, [dependencyRecord],
    [{ providerId: dependencyRecord.instanceId, port: dependencyRecord.provides[0].port, version: '1', methods: ['read'] }]);
  const supplied = sessionModuleAssemblySnapshot([dependencyRecord, record], [
    { record: dependencyRecord, value: dependency }, { record, value: original },
  ]);
  original.getModuleAssemblySnapshot = function () { assert.equal(this, original); reads++; return supplied; };
  for (const observed of [false, true]) {
    const beforeReads = reads, beforeCalls = calls;
    const plane = createProjectSessionDataPlane({ projectId: `${name}-${observed}`, [name]: original,
      ...(observed ? { observation: new RuntimeObservation() } : {}) });
    const snapshot = plane.getModuleAssemblySnapshot();
    assert.equal(plane.getModuleAssemblySnapshot(), snapshot);
    assert.equal(reads, beforeReads + 1);
    assert.equal(calls, beforeCalls);
    assert.ok(snapshot.records.includes(record));
    assert.ok(snapshot.records.includes(dependencyRecord));
    assert.ok(snapshot.bindings.some(binding => binding.record === record && binding.value === original));
    assert.ok(snapshot.bindings.some(binding => binding.record === dependencyRecord && binding.value === dependency));
    assert.equal(record.requires[0].providerId, dependencyRecord.instanceId);
    assert.deepEqual(record.requires[0].methods, ['read']);
    const published = snapshot.bindings.find(binding => binding.record.moduleId === `session.data-plane.${name}`);
    assert.equal(published.value, plane[name]);
    assert.equal(plane[name] === original, !observed);
    for (const method of methods) {
      if (method === 'recover') assert.deepEqual(plane[name][method]({}), { outcomes: [], original: dependency });
      else if (method === 'queryOperation') assert.equal(plane[name][method]({}), dependency);
      else await assert.rejects(plane[name][method]({ sourceSessionId: 'source', sessionId: 'session', action: 'commit' }), error => error === originalError);
    }
    assert.equal(calls, beforeCalls + methods.length);
    assert.equal(reads, beforeReads + 1);
    assert.equal(plane.getModuleAssemblySnapshot(), snapshot);
  }
});

test('W8 original fork/replacement malformed metadata refuses before wrapper selection or provider acquisition', () => {
  const modes = ['empty', 'foreign-record', 'foreign-value', 'missing-method', 'nonfunction-reader', 'thrown-reader', 'missing-dependency'];
  for (const observed of [false, true]) for (const name of ['fork', 'replacement']) for (const mode of modes) {
    let calls = 0, reads = 0, creates = 0, wrapperSelections = 0;
    const methods = name === 'fork' ? ['fork'] : ['prepare', 'finalize', 'recover'];
    const original = Object.fromEntries(methods.map(method => [method, () => { calls++; throw Error('delegate must not run'); }]));
    const record = recordFor(`${name}-${mode}`, original, methods);
    const missing = { ...record, requires: [{ providerId: 'absent-original', port: 'absent', version: '1', methods: ['read'] }] };
    const values = {
      empty: { records: [], bindings: [] },
      'foreign-record': { records: [record], bindings: [{ record: structuredClone(record), value: original }] },
      'foreign-value': { records: [record], bindings: [{ record, value: { ...original } }] },
      'missing-method': { records: [record], bindings: [{ record, value: {} }] },
      'missing-dependency': { records: [missing], bindings: [{ record: missing, value: original }] },
    };
    const refusal = { mode, original: true };
    original.getModuleAssemblySnapshot = mode === 'nonfunction-reader' ? 1 : function () {
      assert.equal(this, original); reads++;
      if (mode === 'thrown-reader') throw refusal;
      return values[mode];
    };
    Object.defineProperty(original, 'prepareOperation', { get() { wrapperSelections++; return undefined; } });
    const provider = { create() { creates++; throw Error('provider must not run'); } };
    assert.throws(() => createProjectSessionDataPlane({ projectId: `${name}-${mode}-${observed}`,
      persistenceProvider: provider, [name]: original, ...(observed ? { observation: new RuntimeObservation() } : {}) }),
    error => mode !== 'thrown-reader' || error === refusal, `${name}/${mode}/${observed}`);
    assert.deepEqual([calls, creates, wrapperSelections], [0, 0, 0]);
    assert.equal(reads, mode === 'nonfunction-reader' ? 0 : 1);
  }
});
