import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.ts';
import { withPluginRuntimeOperation } from '../../ui/server/utils/plugin-runtime-owner.js';
import { createPluginDeletionParticipant } from '../../ui/server/utils/plugin-deletion-participant.js';

test('actual Web file and config mutation followed by native reconciliation refusal retains fence without repeated delete', async () => {
  const home = process.env.PILOT_HOME, project = join(process.env.W5_ARTIFACT_ROOT, 'project');
  const target = join(home, 'plugins/demo'), configPath = join(home, 'plugins.json');
  await mkdir(target, { recursive: true }); await mkdir(project);
  await writeFile(join(target, 'manifest.json'), JSON.stringify({ name: 'demo', displayName: 'Demo', entry: 'index.js' }));
  await writeFile(join(target, 'plugin.json'), JSON.stringify({ name: 'demo', version: '1' }));
  await writeFile(configPath, JSON.stringify({ demo: { enabled: true }, other: { enabled: false } }));
  const config = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\ntelemetry: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n';
  await writeFile(join(home, 'pilotdeck.yaml'), config); await writeFile(join(project, 'pilotdeck.yaml'), config);
  const model = new ChainModel(async function* () { assert.fail('No model allowed'); });
  const local = createLocalGateway({ projectRoot: project, pilotHome: home, builtinPlugins: [],
    env: { ...process.env, STAFFDECK_PROJECT_BINDING_ENABLED: 'false' }, __testModelFactory: () => model });
  let commits = 0;
  try {
    await local.ready;
    const runtime = local.registry.resolve(project); await runtime.pluginRuntime.refresh();
    await withPluginRuntimeOperation('demo', async () => {
      const participant = createPluginDeletionParticipant('demo', 'original-reconcile');
      assert.ok(participant);
      const caller = { scope: {} };
      const permit = await local.gateway.beginPluginDeletion({ version: 1, operationId: 'original-reconcile', pluginName: 'demo', pluginPath: target }, caller);
      assert.equal(permit.status, 'permitted');
      await participant.stop(); participant.commit(); commits++; participant.confirm();
      assert.equal(existsSync(target), false);
      assert.deepEqual(JSON.parse(await readFile(configPath, 'utf8')), { other: { enabled: false } });
      await writeFile(configPath, JSON.stringify({ demo: { enabled: false }, other: { enabled: false } }));
      const input = { version: 1, operationId: 'original-reconcile', permitId: permit.permitId, outcome: 'deleted' };
      const result = await local.gateway.finishPluginDeletion(input, caller);
      assert.equal(result.status, 'result_unknown');
      assert.throws(() => local.registry.resolve(project), /deletion|fenced|unconfirmed/i);
      assert.equal((await local.gateway.finishPluginDeletion(input, caller)).status, 'result_unknown');
      assert.equal(commits, 1); assert.equal(existsSync(target), false);
      assert.deepEqual(JSON.parse(await readFile(configPath, 'utf8')), { demo: { enabled: false }, other: { enabled: false } });
    });
    assert.equal(model.requests.length, 0);
    await assert.rejects(local.dispose(), /authority|unconfirmed/i);
  } finally { await local.dispose().catch(() => {}); }
});
