import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { AlwaysOnControlPort } from '../../src/always-on/protocol/AlwaysOnControlPort.js';
import type { ModuleAssemblyAssociation } from '../../src/cli/ModuleAssemblyAssociation.js';

function graph(snapshot: ModuleAssemblyAssociation, root: object) {
  const owner = snapshot.bindings.find(binding => binding.value === root)!.record;
  const reached = new Set<string>(), visiting = new Set<string>();
  const visit = (id: string) => {
    assert.ok(!visiting.has(id), 'No mixed dependency/ownership cycle');
    if (reached.has(id)) return;
    visiting.add(id);
    const record = snapshot.records.find(record => record.instanceId === id)!;
    assert.ok(record);
    for (const edge of record.requires) visit(edge.providerId);
    for (const relation of snapshot.ownership ?? []) if (relation.owner === record) visit(relation.member.instanceId);
    visiting.delete(id); reached.add(id);
  };
  visit(owner.instanceId);
  for (const binding of snapshot.bindings.filter(binding => !binding.record.owner.startsWith('borrowed;'))) {
    assert.ok(reached.has(binding.record.instanceId), `Original selected ${binding.record.moduleId} is reachable`);
  }
  const owners = new Map<object, object>();
  for (const relation of snapshot.ownership ?? []) {
    assert.ok(snapshot.records.includes(relation.owner) && snapshot.records.includes(relation.member));
    assert.ok(!owners.has(relation.member) || owners.get(relation.member) === relation.owner);
    owners.set(relation.member, relation.owner);
  }
}

for (const outcome of ['success', 'failure'] as const) {
  test(`native fallback ${outcome} retains every actual storage record through original drain`, async () => {
    const home = `${process.env.W6_ARTIFACT_ROOT}/fallback-${outcome}`, projectKey = `${home}/project`;
    await mkdir(projectKey, { recursive: true });
    const native = createNativeAlwaysOnProjectStorageProvider(), storage = native.create({ pilotHome: home, projectKey });
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
    const failure = new Error('Original selected native cycle read failed');
    const original = storage.cycleStore.getRecord.bind(storage.cycleStore);
    storage.cycleStore.getRecord = async id => { enter(); await held; if (outcome === 'failure') throw failure; return original(id); };
    const bundle = new ProjectAutomationBundle({ config: {}, pilotHome: home, alwaysOnStorageProvider: { create: () => storage } });
    let published: AlwaysOnControlPort | undefined;
    bundle.attach({ agentGateway: { async *submitTurn() { assert.fail('No model'); }, async abortTurn() {}, async closeSession() {} },
      updateSubsystems(update) { published = update.alwaysOnControl; } });
    await bundle.start();
    const control = published!, initial = bundle.getModuleAssemblySnapshot();
    const before = JSON.stringify({ records: initial.records, ownership: initial.ownership });
    const apply = control.applyCycle({ projectKey, projectName: 'graph', workCycleId: 'missing' });
    void apply.catch(() => {});
    await entered;
    const active = bundle.getModuleAssemblySnapshot(); graph(active, bundle);
    for (const binding of storage.moduleAssembly!.bindings) assert.ok(active.bindings.some(selected => selected.value === binding.value && selected.record === binding.record));
    const stop = bundle.stop(); void stop.catch(() => {});
    let settled = false; void stop.then(() => { settled = true; }, () => { settled = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(settled, false); assert.equal(published, undefined);
    const draining = bundle.getModuleAssemblySnapshot(); graph(draining, bundle);
    for (const record of active.records) assert.ok(draining.records.includes(record));
    release();
    if (outcome === 'failure') {
      await assert.rejects(apply, error => error === failure);
      await assert.rejects(stop, error => error instanceof AggregateError && error.errors.includes(failure));
      const failed = bundle.getModuleAssemblySnapshot(); graph(failed, bundle);
      for (const record of active.records) assert.ok(failed.records.includes(record), 'Failure cannot drop original owner');
    } else {
      assert.equal((await apply).error?.code, 'cycle_not_found'); await stop;
      assert.ok(!bundle.getModuleAssemblySnapshot().bindings.some(binding => binding.value === control));
    }
    assert.equal(bundle.stop(), stop);
    assert.equal(JSON.stringify({ records: initial.records, ownership: initial.ownership }), before);
    await assert.rejects(control.applyCycle({ projectKey, projectName: 'graph', workCycleId: 'missing' }), /draining or stopped/);
  });
}
