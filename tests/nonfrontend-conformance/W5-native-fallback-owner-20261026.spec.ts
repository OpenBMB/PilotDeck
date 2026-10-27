import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { AlwaysOnControlPort } from '../../src/always-on/protocol/AlwaysOnControlPort.js';

test('W5 actual native fallback remains bound through admitted apply drain and releases after original stop', async () => {
  const home = await mkdtemp('/private/tmp/w5-native-fallback-owner-');
  const projectKey = `${home}/project`; await mkdir(projectKey);
  const native = createNativeAlwaysOnProjectStorageProvider();
  const storage = native.create({ pilotHome: home, projectKey });
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  const originalGet = storage.cycleStore.getRecord.bind(storage.cycleStore);
  storage.cycleStore.getRecord = async id => { enter(); await held; return originalGet(id); };
  const bundle = new ProjectAutomationBundle({ config: {}, pilotHome: home,
    alwaysOnStorageProvider: { create: () => storage } });
  let published: AlwaysOnControlPort | undefined;
  bundle.attach({ agentGateway: { async *submitTurn() { assert.fail('No missing-cycle turn'); },
    async abortTurn() { assert.fail('No abort'); }, async closeSession() { assert.fail('No session'); } },
    updateSubsystems(update) { published = update.alwaysOnControl; } });
  let pending: Promise<unknown> | undefined, stopped: Promise<void> | undefined;
  try {
    await bundle.start(); assert.ok(published);
    const control = published;
    const before = bundle.getModuleAssemblySnapshot();
    const owner = before.bindings.find(binding => binding.value === bundle)!.record;
    const fallback = before.bindings.find(binding => binding.value === control)!.record;
    assert.ok(before.ownership?.some(relation => relation.owner === owner && relation.member === fallback));
    const frozen = JSON.stringify({ records: before.records, ownership: before.ownership });
    pending = control.applyCycle({ projectKey, projectName: 'fixture', workCycleId: 'missing' });
    await entered;
    const selected = bundle.getModuleAssemblySnapshot();
    for (const binding of storage.moduleAssembly!.bindings) {
      assert.ok(selected.bindings.some(item => item.value === binding.value && item.record === binding.record));
      assert.ok(selected.ownership?.some(relation => relation.owner === owner && relation.member === binding.record));
    }
    let settled = false;
    stopped = bundle.stop(); void stopped.then(() => { settled = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(settled, false);
    assert.equal(published, undefined);
    assert.ok(bundle.getModuleAssemblySnapshot().records.includes(fallback));
    assert.equal(JSON.stringify({ records: before.records, ownership: before.ownership }), frozen);
    release();
    const result = await pending as { error?: { code: string } };
    assert.equal(result.error?.code, 'cycle_not_found');
    await stopped;
    assert.equal(bundle.getModuleAssemblySnapshot().records.includes(fallback), false);
    assert.ok(before.records.includes(fallback));
    await assert.rejects(control.applyCycle({ projectKey, projectName: 'fixture', workCycleId: 'missing' }), /draining or stopped/);
  } finally {
    release(); await Promise.allSettled([pending, stopped]); await bundle.stop();
    await rm(home, { recursive: true, force: true });
  }
});
