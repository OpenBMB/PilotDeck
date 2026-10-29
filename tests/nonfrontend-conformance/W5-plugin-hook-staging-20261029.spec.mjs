import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {PluginRuntime} from '../../src/extension/plugins/runtime/PluginRuntime.js';
import {PluginContributionAuthority} from '../../src/cli/PluginContributionAuthority.js';

const hooks = prompt => ({SessionStart: [{hooks: [{type: 'prompt', prompt}]}]});

async function setup(label, explicit = false) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await fs.mkdtemp(path.join(process.env.W5_ARTIFACT_ROOT, `plugin-hook-${label}-`));
  const projectRoot = path.join(root, 'project');
  const pilotHome = path.join(root, 'pilot');
  const managed = path.join(projectRoot, '.pilotdeck', 'plugins');
  const pluginPath = path.join(managed, 'native');
  const hookFile = path.join(pluginPath, 'hooks', 'hooks.json');
  const manifest = path.join(pluginPath, 'plugin.json');
  await fs.mkdir(path.dirname(hookFile), {recursive: true});
  await fs.writeFile(manifest, JSON.stringify({name: 'native', ...(explicit ? {hooks: 'hooks/hooks.json'} : {})}));
  await fs.writeFile(hookFile, JSON.stringify(hooks('Original hook prompt')));
  const authority = new PluginContributionAuthority(path.join(root, 'authority.sqlite'));
  authority.claimDirectory(managed);
  const owner = {};
  const releaseOwner = authority.retainOwner(owner);
  let runtime;
  runtime = new PluginRuntime({projectRoot, pilotHome, contributionOwner: {assertAdmission(input) {
    assert.equal(input.runtime, runtime);
    authority.assertRuntimeAdmission({...input, owner, directories: [managed]});
  }}});
  return {root, runtime, pluginPath, hookFile, manifest,
    async close() { await runtime.dispose(); releaseOwner(); authority.releaseAfterDrain(); }};
}

async function capture(file) {
  try { return {exists: true, bytes: (await fs.readFile(file)).toString('base64'),
    mtimeNs: String((await fs.stat(file, {bigint: true})).mtimeNs)}; }
  catch (error) { if (error.code === 'ENOENT') return {exists: false}; throw error; }
}

for (const scene of ['malformed-default', 'read-eio-default', 'missing-explicit']) {
  test(`W5 native PluginRuntime retains active hooks on ${scene} staging failure`, async () => {
    const context = await setup(scene, scene === 'missing-explicit');
    const {runtime, root, hookFile, pluginPath} = context;
    const originalRead = fs.readFile;
    const refusal = Object.assign(new Error('Original hook read refused'), {code: 'EIO'});
    let lease;
    try {
      await runtime.refresh();
      const original = runtime.snapshot()[0];
      lease = runtime.acquireSessionContributions();
      assert.equal(lease.contributions.hooks.SessionStart[0].hooks[0].prompt, 'Original hook prompt');
      if (scene === 'malformed-default') await fs.writeFile(hookFile, '{broken hooks');
      if (scene === 'missing-explicit') await fs.unlink(hookFile);
      const before = {hooks: await capture(hookFile), manifest: await capture(context.manifest)};
      let injections = 0;
      if (scene === 'read-eio-default') {
        fs.readFile = async (file, ...args) => {
          if (String(file) === hookFile) { injections++; throw refusal; }
          return originalRead(file, ...args);
        };
        syncBuiltinESMExports();
      }
      let report;
      try { report = await runtime.refreshWithReport(); }
      finally { fs.readFile = originalRead; syncBuiltinESMExports(); }
      const after = {hooks: await capture(hookFile), manifest: await capture(context.manifest)};
      const observations = {scene, injections, refused: {generation: report.generation,
        sameObject: runtime.snapshot()[0] === original, stagedFailures: report.stagedFailures,
        activeHooks: runtime.snapshot()[0].hooksConfig ?? null, oldLeaseHooks: lease.contributions.hooks,
        before, after}};
      await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
      assert.equal(report.generation, 1, 'Hook load refusal must retain original generation');
      assert.equal(runtime.snapshot()[0], original);
      assert.deepEqual(report.stagedFailures, [{path: pluginPath, source: 'project', kind: 'plugin'}]);
      assert.deepEqual(report.added, []);
      assert.deepEqual(report.removed, []);
      assert.deepEqual(after, before);
      if (scene === 'read-eio-default') assert.equal(injections, 1);
      assert.equal(lease.contributions.hooks.SessionStart[0].hooks[0].prompt, 'Original hook prompt');
      await fs.writeFile(hookFile, JSON.stringify(hooks('Replacement hook prompt')));
      const retried = await runtime.refreshWithReport();
      assert.equal(retried.generation, 2);
      assert.deepEqual(retried.stagedFailures, []);
      const fresh = runtime.acquireSessionContributions();
      try {
        assert.equal(fresh.contributions.hooks.SessionStart[0].hooks[0].prompt, 'Replacement hook prompt');
        assert.equal(lease.contributions.hooks.SessionStart[0].hooks[0].prompt, 'Original hook prompt');
        observations.retry = {generation: retried.generation,
          freshPrompt: fresh.contributions.hooks.SessionStart[0].hooks[0].prompt,
          oldPrompt: lease.contributions.hooks.SessionStart[0].hooks[0].prompt};
      } finally { await fresh.release(); }
      await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
    } finally {
      fs.readFile = originalRead;
      syncBuiltinESMExports();
      await lease?.release();
      await context.close();
    }
  });
}

test('W5 native PluginRuntime permits absent optional hook file and inline hook declarations', async () => {
  const context = await setup('optional-inline-control');
  try {
    await fs.unlink(context.hookFile);
    const optional = await context.runtime.refreshWithReport();
    assert.equal(optional.generation, 1);
    assert.deepEqual(optional.stagedFailures, []);
    assert.equal(optional.next[0].hooksConfig, undefined);
    await fs.writeFile(context.manifest, JSON.stringify({name: 'native', hooks: hooks('Inline hook prompt')}));
    const inline = await context.runtime.refreshWithReport();
    assert.equal(inline.generation, 2);
    assert.deepEqual(inline.stagedFailures, []);
    const lease = context.runtime.acquireSessionContributions();
    try { assert.equal(lease.contributions.hooks.SessionStart[0].hooks[0].prompt, 'Inline hook prompt'); }
    finally { await lease.release(); }
    await fs.writeFile(path.join(context.root, 'observations.json'), JSON.stringify({
      optionalMissingAccepted: true, inlinePrompt: inline.next[0].hooksConfig.SessionStart[0].hooks[0].prompt,
      generations: [optional.generation, inline.generation],
    }, null, 2));
  } finally { await context.close(); }
});
