import assert from 'node:assert/strict';
import test from 'node:test';
import { collectModuleAssemblyAssociations, combineModuleAssemblyAssociations,
  readModuleAssemblyAssociation, validateModuleAssemblyAssociation, type ModuleAssemblyAssociation } from '../../src/cli/ModuleAssemblyAssociation.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { SessionPlanTodoBundle } from '../../src/cli/SessionPlanTodoBundle.js';
import { domainModuleAssembly } from '../../src/agent/runtime/DomainModuleAssembly.js';

function declaration(value: object, name: string, methods: string[]): ModuleAssemblyAssociation {
  const records = domainModuleAssembly({ moduleId: name, implementation: value,
    scope: { kind: 'operation', id: name }, methods, dependencies: [], state: [], entities: [],
    lifecycle: { activate: 'fixture', ready: 'fixture', stopAccepting: 'fixture', drain: 'fixture', dispose: 'fixture', rollback: 'fixture' } });
  return { records, bindings: [{ value, record: records[0]! }] };
}

const gateway = { async *submitTurn() {}, async abortTurn() {}, async closeSession() {} };

test('producer reader retains original this, values and records without calling lifecycle methods', () => {
  let reads = 0, lifecycle = 0;
  const value = { start() { lifecycle++; }, getModuleAssemblySnapshot() {
    assert.equal(this, value); reads++; return snapshot;
  } };
  const snapshot = declaration(value, 'ReceiverFixture', ['start']);
  const collected = collectModuleAssemblyAssociations([value, value, {}]);
  assert.equal(reads, 1);
  assert.equal(lifecycle, 0);
  assert.equal(collected.bindings[0]!.value, value);
  assert.equal(collected.records[0], snapshot.records[0]);
  assert.equal(readModuleAssemblyAssociation({}), undefined);
  assert.throws(() => readModuleAssemblyAssociation({ getModuleAssemblySnapshot: true }), /must be a function/);
  assert.throws(() => validateModuleAssemblyAssociation({ records: snapshot.records,
    bindings: [{ value, record: { ...snapshot.records[0]! } }] }), /exact producer record/);
});

test('ownership snapshots preserve original relation identity and reject missing endpoints or cycles', () => {
  const a = declaration({}, 'OwnerFixture', []), b = declaration({}, 'MemberFixture', []);
  const relation = Object.freeze({ owner: a.records[0]!, member: b.records[0]! });
  const result = combineModuleAssemblyAssociations([a, b, { records: [], bindings: [], ownership: [relation] }]);
  assert.equal(result.ownership![0], relation);
  assert.ok(Object.isFrozen(result.ownership));
  assert.throws(() => combineModuleAssemblyAssociations([a, { records: [], bindings: [], ownership: [relation] }]), /exact selected producer records/);
  assert.throws(() => combineModuleAssemblyAssociations([result, { records: [], bindings: [],
    ownership: [{ owner: relation.member, member: relation.owner }] }]), /Cyclic module ownership/);
  const other = declaration({}, 'OtherOwnerFixture', []);
  assert.throws(() => combineModuleAssemblyAssociations([result, other, { records: [], bindings: [],
    ownership: [{ owner: other.records[0]!, member: relation.member }] }]), /conflicting selected owners/);
  const dependent = { ...a.records[0]!, requires: [{ providerId: b.records[0]!.instanceId,
    port: b.records[0]!.provides[0]!.port, version: b.records[0]!.provides[0]!.version, methods: [] }] };
  assert.throws(() => validateModuleAssemblyAssociation({ records: [dependent, b.records[0]!], bindings: [],
    ownership: [{ owner: b.records[0]!, member: dependent }] }), /Cyclic module ownership/);
});

test('supplied session metadata missing exact native writer and projection refuses before composition', () => {
  let effects = 0;
  const transcript = { recordSessionEvent() { effects++; } };
  const projections = { snapshot() { effects++; } };
  const storage = { transcript, projections, getModuleAssemblySnapshot: () => ({ records: [], bindings: [] }) };
  assert.throws(() => new SessionPlanTodoBundle({ sessionKey: 'receiver', projectRoot: '/fixture',
    storage: storage as never, planStorage: { ensureDirectory() { effects++; }, readText() { effects++; return ''; } } }).compose(), /original AgentTranscriptWriter producer binding/);
  assert.equal(effects, 0);
  const wrong = declaration({ recordSessionEvent() {} }, 'AgentTranscriptWriter', ['recordSessionEvent']);
  storage.getModuleAssemblySnapshot = () => wrong as never;
  assert.throws(() => new SessionPlanTodoBundle({ sessionKey: 'receiver', projectRoot: '/fixture',
    storage: storage as never, planStorage: {} as never }).compose(), /original AgentTranscriptWriter producer binding/);
  assert.equal(effects, 0);
});

test('published supplied fallback is retained through its exact owner drain without metadata lifecycle effects', async () => {
  let stops = 0, published: unknown;
  let release!: () => void;
  const drained = new Promise<void>(resolve => { release = resolve; });
  const control = { async applyCycle() { throw new Error('unused'); }, async rerunPlan() { throw new Error('unused'); },
    async abortRun() { throw new Error('unused'); }, stop() { stops++; return drained; }, getModuleAssemblySnapshot() { return metadata; } };
  const metadata = declaration(control, 'SuppliedStandaloneControl', ['applyCycle', 'rerunPlan', 'abortRun', 'stop']);
  const bundle = new ProjectAutomationBundle({ config: {}, pilotHome: process.env.PILOT_HOME!,
    createStandaloneAlwaysOnControl: () => control });
  bundle.attach({ agentGateway: gateway,
    updateSubsystems(update) { published = update.alwaysOnControl; } });
  try {
    await bundle.start();
    assert.equal(published, control);
    const before = bundle.getModuleAssemblySnapshot(), generation = before.bindings.find(binding => binding.value === bundle)!.record;
    assert.ok(before.bindings.some(binding => binding.value === control && binding.record === metadata.records[0]));
    assert.ok(before.ownership?.some(relation => relation.owner === generation && relation.member === metadata.records[0]));
    assert.equal(stops, 0);
    const stop = bundle.stop();
    assert.equal(stops, 1);
    const draining = bundle.getModuleAssemblySnapshot();
    assert.ok(draining.records.includes(metadata.records[0]!));
    release(); await stop;
    assert.equal(published, undefined);
    assert.ok(!bundle.getModuleAssemblySnapshot().records.includes(metadata.records[0]!));
    assert.ok(before.records.includes(metadata.records[0]!));
    await bundle.stop();
    assert.equal(stops, 1);
  } finally { release(); await bundle.stop(); }
});

test('malformed fallback refuses before publication and original rollback drains once', async () => {
  let stops = 0, published = 0;
  const control = { async applyCycle() { throw new Error('unused'); }, async rerunPlan() { throw new Error('unused'); },
    async abortRun() { throw new Error('unused'); }, async stop() { stops++; },
    getModuleAssemblySnapshot() { return declaration({}, 'WrongFallbackIdentity', []); } };
  const bundle = new ProjectAutomationBundle({ config: {}, pilotHome: process.env.PILOT_HOME!, createStandaloneAlwaysOnControl: () => control });
  bundle.attach({ agentGateway: gateway, moduleAssembly: { records: [], bindings: [] },
    updateSubsystems(update) { if (update.alwaysOnControl) published++; } });
  await assert.rejects(bundle.start(), error => error instanceof AggregateError && /fallback identity/.test(String(error.cause)));
  assert.equal(published, 0);
  assert.equal(stops, 1);
  await bundle.stop();
  assert.equal(stops, 1);
});

test('failed original provider cleanup retains the last exact resource owner after provider inventory disappears', async () => {
  const failure = new Error('original provider cleanup failed');
  let stops = 0, removed = false;
  const resource = { read() {} }, selected = declaration(resource, 'FailedCleanupResource', ['read']);
  const provider = { getTools: () => [], bindAgentGateway() {}, async start() {}, async stop() {
    stops++; removed = true; throw failure;
  }, getModuleAssemblySnapshot() { return combineModuleAssemblyAssociations([manager, ...(removed ? [] : [selected])]); } };
  const manager = declaration(provider, 'FailedCleanupManager', ['start', 'stop']);
  const bundle = new ProjectAutomationBundle({ config: { cron: {} as never }, pilotHome: process.env.PILOT_HOME!,
    createCronManager: () => provider as never });
  bundle.attach({ agentGateway: gateway, moduleAssembly: { records: [], bindings: [] }, updateSubsystems() {} });
  await bundle.start();
  const before = bundle.getModuleAssemblySnapshot(), owner = before.bindings.find(binding => binding.value === bundle)!.record;
  const stopping = bundle.stop();
  await assert.rejects(stopping, error => error === failure);
  const after = bundle.getModuleAssemblySnapshot();
  assert.ok(after.bindings.some(binding => binding.value === resource && binding.record === selected.records[0]));
  assert.ok(after.ownership?.some(relation => relation.owner === owner && relation.member === selected.records[0]));
  assert.equal(bundle.stop(), stopping);
  await assert.rejects(bundle.stop(), error => error === failure);
  assert.equal(stops, 1);
});
