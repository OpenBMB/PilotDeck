import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.ts';
import { PluginContributionAuthority } from '../../src/cli/PluginContributionAuthority.ts';

test('C4 original retained runtime reconstructs only inside reconciled cancellation', async () => {
  const root = await fs.mkdtemp(path.join(process.env.W6_OWNER_ARTIFACT, 'c4-'));
  const project = path.join(root, 'project'), home = path.join(root, 'home');
  const target = path.join(home, 'plugins', 'held');
  await fs.mkdir(project, { recursive: true }); await fs.mkdir(target, { recursive: true });
  const config = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n';
  for (const dir of [project, home]) await fs.writeFile(path.join(dir, 'pilotdeck.yaml'), config);
  let allocated = 0, disposed = 0, rebuilt = 0;
  let entered, release;
  const validationEntered = new Promise(done => { entered = done; });
  const validation = new Promise(done => { release = done; });
  const plugin = () => ({ name: 'held', path: target, source: 'builtin', manifest: { name: 'held' },
    instance: ++allocated, dispose() { disposed++; },
    async rebuild() { rebuilt++; return { plugin: plugin(), async validate() { entered(); await validation; return true; } }; },
  });
  const model = new ChainModel(async function* () { assert.fail('No model request authorized'); });
  const local = createLocalGateway({ projectRoot: project, pilotHome: home, builtinPlugins: [plugin()],
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: 'false' },
    __testModelFactory: () => model });
  const authority = local.registry.options.pluginContributionAuthority;
  let reconciled = false;
  local.registry.options.pluginDeletionCoverage = { seal(targetBinding, runtimes) {
    authority.assertOwnerCoverage(runtimes.map(runtime => runtime.resourcesBundle));
    authority.sealDeletion(targetBinding.pluginPath, targetBinding.operationId);
    return { runtimes, async drain() {}, async reconcile(outcome) { assert.equal(outcome, 'cancelled'); reconciled = true; },
      async release() { authority.finishDeletion(targetBinding.pluginPath, targetBinding.operationId); } };
  } };
  const runtime = local.registry.resolve(project);
  await runtime.pluginRuntime.refresh();
  const caller = { scope: {} };
  const operationId = 'original-c4';
  try {
    const permit = await local.gateway.beginPluginDeletion({ version: 1, operationId, pluginName: 'held', pluginPath: target }, caller);
    assert.equal(permit.status, 'permitted'); assert.equal(disposed, 1);
    await assert.rejects(runtime.pluginRuntime.refresh(), { code: 'result_unknown' });
    const finishing = local.gateway.finishPluginDeletion({ version: 1, operationId, permitId: permit.permitId, outcome: 'cancelled' }, caller);
    const progress = await Promise.race([validationEntered.then(() => 'validation'), finishing.then(result => result)]);
    assert.equal(progress, 'validation', JSON.stringify(progress));
    assert.equal(reconciled, true); assert.equal(rebuilt, 1);
    assert.throws(() => runtime.pluginRuntime.acquireSessionContributions(), { code: 'result_unknown' });
    await assert.rejects(runtime.pluginRuntime.refresh(), { code: 'result_unknown' });
    release();
    assert.equal((await finishing).status, 'released');
    assert.equal(disposed, 2); assert.equal(allocated, 2);
    await local.dispose(); assert.equal(model.requests.length, 0);
  } finally {
    release();
    await local.dispose().catch(() => {});
  }
});

test('C4 cancellation context binds operation target owner runtime and expires inherited work', async () => {
  const root = await fs.mkdtemp(path.join(process.env.W6_OWNER_ARTIFACT, 'c4-context-'));
  const target = path.join(root, 'held'), other = path.join(root, 'other');
  await fs.mkdir(target); await fs.mkdir(other);
  const authority = new PluginContributionAuthority(path.join(root, 'authority.sqlite'));
  authority.claimDirectory(root);
  const owner = {}, runtime = {}, releaseOwner = authority.retainOwner(owner);
  const input = { owner, runtime, target, operationId: 'original' };
  const admission = { owner, runtime, projectRoot: root, pilotHome: root, directories: [root] };
  authority.sealDeletion(target, input.operationId);
  try {
    for (const changed of [{ operationId: 'wrong' }, { target: other }, { owner: {} }]) {
      await assert.rejects(authority.reconstructCancelled({ ...input, ...changed }, async () => assert.fail('Foreign reconstruction ran')),
        { code: 'result_unknown' });
    }
    let runInherited, inherited;
    await authority.reconstructCancelled(input, async () => {
      authority.assertRuntimeAdmission(admission);
      assert.throws(() => authority.assertRuntimeAdmission({ ...admission, runtime: {} }), { code: 'result_unknown' });
      authority.sealDeletion(other, 'other-operation');
      assert.throws(() => authority.assertRuntimeAdmission(admission), { code: 'result_unknown' });
      authority.finishDeletion(other, 'other-operation');
      inherited = new Promise(done => { runInherited = done; }).then(() => {
        assert.throws(() => authority.assertRuntimeAdmission(admission), { code: 'result_unknown' });
      });
    });
    runInherited(); await inherited;
    assert.throws(() => authority.assertRuntimeAdmission(admission), { code: 'result_unknown' });
    const failure = new Error('Original restoration failure');
    await assert.rejects(authority.reconstructCancelled(input, async () => { throw failure; }), error => error === failure);
    assert.throws(() => authority.assertRuntimeAdmission(admission), { code: 'result_unknown' });
    assert.throws(() => authority.releaseAfterDrain(), { code: 'result_unknown' });
  } finally { authority.finishDeletion(target, input.operationId); releaseOwner(); authority.releaseAfterDrain(); }
});
