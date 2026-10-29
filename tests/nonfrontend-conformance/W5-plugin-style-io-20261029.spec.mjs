import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {PluginRuntime} from '../../src/extension/plugins/runtime/PluginRuntime.js';
import {PluginContributionAuthority} from '../../src/cli/PluginContributionAuthority.js';

async function setup(label) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await fs.mkdtemp(path.join(process.env.W5_ARTIFACT_ROOT, `plugin-style-${label}-`));
  const projectRoot = path.join(root, 'project');
  const pilotHome = path.join(root, 'pilot');
  const managed = path.join(projectRoot, '.pilotdeck', 'plugins');
  const pluginPath = path.join(managed, 'native');
  const styles = path.join(pluginPath, 'output-styles');
  const style = path.join(styles, 'concise.md');
  const command = path.join(pluginPath, 'commands', 'keep.md');
  const manifest = path.join(pluginPath, 'plugin.json');
  await fs.mkdir(styles, {recursive: true});
  await fs.mkdir(path.dirname(command), {recursive: true});
  await fs.writeFile(manifest, JSON.stringify({name: 'native'}));
  await fs.writeFile(style, 'Original style');
  await fs.writeFile(command, 'Original command');
  const authority = new PluginContributionAuthority(path.join(root, 'authority.sqlite'));
  authority.claimDirectory(managed);
  const owner = {};
  const releaseOwner = authority.retainOwner(owner);
  let runtime;
  runtime = new PluginRuntime({projectRoot, pilotHome, contributionOwner: {assertAdmission(input) {
    assert.equal(input.runtime, runtime);
    authority.assertRuntimeAdmission({...input, owner, directories: [managed]});
  }}});
  return {root, runtime, pluginPath, styles, style, command, manifest,
    async close() { await runtime.dispose(); releaseOwner(); authority.releaseAfterDrain(); }};
}

async function capture(files) {
  return Promise.all(files.map(async file => ({file, bytes: (await fs.readFile(file)).toString('base64'),
    mtimeNs: String((await fs.stat(file, {bigint: true})).mtimeNs)})));
}

for (const scene of [
  {name: 'style-read', operation: 'readFile', target: 'style'},
  {name: 'manifest-read', operation: 'readFile', target: 'manifest'},
  {name: 'style-directory', operation: 'readdir', target: 'styles'},
]) {
  test(`W5 native style-only reload refuses ${scene.name} EIO without clearing published style`, async () => {
    const context = await setup(scene.name);
    const {runtime, root} = context;
    const originalOperation = fs[scene.operation];
    const refusal = Object.assign(new Error(`Original ${scene.name} read refused`), {code: 'EIO'});
    let lease;
    try {
      await runtime.refresh();
      const original = runtime.snapshot()[0];
      lease = runtime.acquireSessionContributions();
      await fs.writeFile(context.style, 'Replacement style');
      await fs.writeFile(context.command, 'Changed disk command');
      const before = await capture([context.style, context.manifest, context.command]);
      let injections = 0;
      fs[scene.operation] = async (file, ...args) => {
        if (String(file) === context[scene.target]) { injections++; throw refusal; }
        return originalOperation(file, ...args);
      };
      syncBuiltinESMExports();
      let report, failure;
      try { report = await runtime.reloadOutputStyles(); } catch (error) { failure = error; }
      finally { fs[scene.operation] = originalOperation; syncBuiltinESMExports(); }
      const after = await capture([context.style, context.manifest, context.command]);
      const observations = {scene, injections, refused: {error: failure ? {code: failure.code,
        originalIdentity: failure === refusal} : null, report: report ?? null, styles: runtime.listOutputStyles(),
        generation: runtime.generation, samePluginObject: runtime.snapshot()[0] === original,
        commands: runtime.getAllCommands(), leaseCommands: lease.contributions.commands, before, after}};
      await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
      assert.equal(injections, 1);
      assert.equal(failure, refusal, 'Style I/O failure must reject with original error before publication');
      assert.equal(runtime.getOutputStyle('native:concise').content, 'Original style');
      assert.equal(runtime.generation, 1);
      assert.equal(runtime.snapshot()[0], original);
      assert.equal(runtime.getAllCommands()[0].content, 'Original command');
      assert.equal(lease.contributions.commands[0].content, 'Original command');
      assert.deepEqual(after, before);
      const retry = await runtime.reloadOutputStyles();
      assert.deepEqual(retry, {changed: ['native:concise']});
      assert.equal(runtime.getOutputStyle('native:concise').content, 'Replacement style');
      assert.equal(runtime.generation, 1);
      assert.equal(runtime.snapshot()[0], original);
      assert.equal(runtime.getAllCommands()[0].content, 'Original command');
      observations.retry = {report: retry, style: runtime.getOutputStyle('native:concise').content,
        generation: runtime.generation, command: runtime.getAllCommands()[0].content};
      await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
    } finally {
      fs[scene.operation] = originalOperation;
      syncBuiltinESMExports();
      await lease?.release();
      await context.close();
    }
  });
}

test('W5 native style-only reload retains malformed omission and actual style removal behavior', async () => {
  const context = await setup('malformed-removal-control');
  try {
    await context.runtime.refresh();
    await fs.writeFile(context.manifest, '{broken manifest');
    assert.deepEqual(await context.runtime.reloadOutputStyles(), {changed: ['native:concise']});
    assert.deepEqual(context.runtime.listOutputStyles(), []);
    assert.equal(context.runtime.getAllCommands()[0].content, 'Original command');
    await fs.writeFile(context.manifest, JSON.stringify({name: 'native'}));
    assert.deepEqual(await context.runtime.reloadOutputStyles(), {changed: ['native:concise']});
    await fs.unlink(context.style);
    assert.deepEqual(await context.runtime.reloadOutputStyles(), {changed: ['native:concise']});
    assert.deepEqual(context.runtime.listOutputStyles(), []);
    assert.equal(context.runtime.generation, 1);
    assert.equal(context.runtime.getAllCommands()[0].content, 'Original command');
    await fs.writeFile(path.join(context.root, 'observations.json'), JSON.stringify({
      malformedOmitted: true, actualRemovedStyleOmitted: true, generation: context.runtime.generation,
      command: context.runtime.getAllCommands()[0].content,
    }, null, 2));
  } finally { await context.close(); }
});
