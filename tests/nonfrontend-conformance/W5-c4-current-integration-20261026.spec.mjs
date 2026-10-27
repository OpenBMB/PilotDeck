import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { PluginContributionAuthority } from '../../src/cli/PluginContributionAuthority.ts';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.ts';

test('W5 current C4 alternate adapter retains operation fence and original owner after validation cleanup refusal', async () => {
  const root = await fs.mkdtemp(path.join(process.env.W6_OWNER_ARTIFACT, 'w5-c4-failure-'));
  const project = path.join(root, 'project'), home = path.join(root, 'home'), target = path.join(home, 'plugins/held');
  await fs.mkdir(project, { recursive: true }); await fs.mkdir(target, { recursive: true });
  const config = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n';
  for (const dir of [project, home]) await fs.writeFile(path.join(dir, 'pilotdeck.yaml'), config);
  let rebuilt = 0, cleanup = 0, released = 0, reconciled = 0;
  let entered, release;
  const validating = new Promise(done => { entered = done; }), held = new Promise(done => { release = done; });
  const cleanupError = new Error('Original C4 reconstructed resource cleanup refusal');
  const plugin = { name: 'held', path: target, source: 'builtin', manifest: { name: 'held' }, dispose() {},
    async rebuild() {
      rebuilt++;
      return { plugin: { name: 'held', path: target, source: 'builtin', manifest: { name: 'held' },
        dispose() { cleanup++; throw cleanupError; } },
      async validate() { entered(); await held; return false; } };
    } };
  const model = new ChainModel(async function* () { assert.fail('No model'); });
  const local = createLocalGateway({ projectRoot: project, pilotHome: home, builtinPlugins: [plugin],
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: 'false' },
    __testModelFactory: () => model });
  const authority = local.registry.options.pluginContributionAuthority;
  local.registry.options.pluginDeletionCoverage = { seal(binding, runtimes) {
    authority.assertOwnerCoverage(runtimes.map(runtime => runtime.resourcesBundle));
    authority.sealDeletion(binding.pluginPath, binding.operationId);
    return { runtimes, async drain() {}, async reconcile(outcome) { assert.equal(outcome, 'cancelled'); reconciled++; },
      async release() { released++; authority.finishDeletion(binding.pluginPath, binding.operationId); } };
  } };
  const runtime = local.registry.resolve(project), caller = { scope: {} };
  await runtime.pluginRuntime.refresh();
  try {
    const permit = await local.gateway.beginPluginDeletion({ version: 1, operationId: 'w5-c4-failed', pluginName: 'held', pluginPath: target }, caller);
    assert.equal(permit.status, 'permitted');
    const finishing = local.gateway.finishPluginDeletion({ version: 1, operationId: 'w5-c4-failed', permitId: permit.permitId, outcome: 'cancelled' }, caller);
    assert.equal(await Promise.race([validating.then(() => 'validation'), finishing]), 'validation');
    assert.equal(reconciled, 1);
    assert.throws(() => runtime.pluginRuntime.acquireCommandCatalog(), { code: 'result_unknown' });
    await assert.rejects(runtime.pluginRuntime.refresh(), { code: 'result_unknown' });
    release(); const result = await finishing;
    assert.equal(result.status, 'result_unknown');
    assert.equal(rebuilt, 1); assert.equal(cleanup, 1); assert.equal(released, 0);
    assert.throws(() => authority.assertRuntimeAdmission({ owner: runtime.resourcesBundle, runtime: runtime.pluginRuntime,
      projectRoot: project, pilotHome: home, directories: [target] }), { code: 'result_unknown' });
    assert.throws(() => authority.releaseAfterDrain(), { code: 'result_unknown' });
    assert.throws(() => local.registry.resolve(project), /deletion|fenced|unconfirmed/i);
    const repeated = await local.gateway.finishPluginDeletion({ version: 1, operationId: 'w5-c4-failed', permitId: permit.permitId, outcome: 'cancelled' }, caller);
    assert.equal(repeated.status, 'result_unknown'); assert.equal(rebuilt, 1); assert.equal(cleanup, 1);
    await assert.rejects(local.dispose(), /authority|unconfirmed|cleanup|dispose/i);
    assert.equal(model.requests.length, 0);
  } finally { release(); await local.dispose().catch(() => {}); }
});

test('W5 current C4 authority rejects wrong phase and expires async descendants after failure', async () => {
  const root = await fs.mkdtemp(path.join(process.env.W6_OWNER_ARTIFACT, 'w5-c4-phase-'));
  const target = path.join(root, 'target'); await fs.mkdir(target);
  const authority = new PluginContributionAuthority(path.join(root, 'authority.sqlite'));
  authority.claimDirectory(root);
  const owner = {}, runtime = {}, releaseOwner = authority.retainOwner(owner);
  const binding = { owner, runtime, target, operationId: 'original' };
  const admission = { owner, runtime, projectRoot: root, pilotHome: root, directories: [root] };
  authority.sealDeletion(target, binding.operationId);
  try {
    let runLate, late;
    const failure = new Error('Original callback failure');
    await assert.rejects(authority.reconstructCancelled(binding, async () => {
      const context = authority.restoration.getStore();
      assert.equal(context.phase, 'cancelled-reconstruction');
      context.phase = 'wrong-phase';
      assert.throws(() => authority.assertRuntimeAdmission(admission), { code: 'result_unknown' });
      context.phase = 'cancelled-reconstruction'; authority.assertRuntimeAdmission(admission);
      late = new Promise(done => { runLate = done; }).then(() => {
        assert.equal(context.active, false);
        assert.throws(() => authority.assertRuntimeAdmission(admission), { code: 'result_unknown' });
      });
      throw failure;
    }), error => error === failure);
    runLate(); await late;
    assert.throws(() => authority.releaseAfterDrain(), { code: 'result_unknown' });
  } finally { authority.finishDeletion(target, binding.operationId); releaseOwner(); authority.releaseAfterDrain(); }
});
