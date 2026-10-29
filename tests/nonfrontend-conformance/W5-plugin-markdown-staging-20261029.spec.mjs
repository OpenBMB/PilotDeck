import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {PluginRuntime} from '../../src/extension/plugins/runtime/PluginRuntime.js';
import {PluginContributionAuthority} from '../../src/cli/PluginContributionAuthority.js';

async function setup(label) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await fs.mkdtemp(path.join(process.env.W5_ARTIFACT_ROOT, `plugin-markdown-${label}-`));
  const projectRoot = path.join(root, 'project');
  const pilotHome = path.join(root, 'pilot');
  const managed = path.join(projectRoot, '.pilotdeck', 'plugins');
  const pluginPath = path.join(managed, 'native');
  const commands = path.join(pluginPath, 'commands');
  const command = path.join(commands, 'local.md');
  await fs.mkdir(commands, {recursive: true});
  await fs.writeFile(path.join(pluginPath, 'plugin.json'), JSON.stringify({name: 'native', version: '1'}));
  await fs.writeFile(command, 'Original command body');
  const authority = new PluginContributionAuthority(path.join(root, 'authority.sqlite'));
  authority.claimDirectory(managed);
  const host = {};
  const releaseHost = authority.retainOwner(host);
  let runtime;
  runtime = new PluginRuntime({projectRoot, pilotHome, contributionOwner: {assertAdmission(input) {
    assert.equal(input.runtime, runtime);
    authority.assertRuntimeAdmission({...input, owner: host, directories: [managed]});
  }}});
  return {root, runtime, pluginPath, commands, command, async close() {
    await runtime.dispose();
    releaseHost();
    authority.releaseAfterDrain();
  }};
}

async function capture(file) {
  return {bytes: (await fs.readFile(file)).toString('base64'),
    mtimeNs: String((await fs.stat(file, {bigint: true})).mtimeNs)};
}

for (const operation of ['readFile', 'readdir', 'stat']) {
  test(`W5 native PluginRuntime retains active publication when Markdown ${operation} refuses with EIO`, async () => {
    const context = await setup(operation);
    const {runtime, root, command, commands, pluginPath} = context;
    let lease;
    const originalOperation = fs[operation];
    const injectedError = Object.assign(new Error(`native ${operation} refused`), {code: 'EIO'});
    const attempts = [];
    const observations = {operation};
    try {
      await runtime.refresh();
      const original = runtime.snapshot()[0];
      lease = runtime.acquireSessionContributions();
      await fs.writeFile(command, 'Replacement command body');
      const before = await capture(command);
      fs[operation] = async (file, ...args) => {
        if (String(file) === (operation === 'readdir' ? commands : command)) {
          attempts.push(String(file));
          throw injectedError;
        }
        return originalOperation(file, ...args);
      };
      syncBuiltinESMExports();
      let report;
      try { report = await runtime.refreshWithReport(); }
      finally { fs[operation] = originalOperation; syncBuiltinESMExports(); }
      const after = await capture(command);
      observations.refused = {attempts, generation: report.generation, stagedFailures: report.stagedFailures,
        activeSameObject: runtime.snapshot()[0] === original,
        activeCommands: runtime.snapshot()[0].commands.map(entry => entry.content),
        oldLeaseBody: lease.contributions.commands[0].content, before, after};
      await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
      assert.equal(attempts.length, 1);
      assert.equal(report.generation, 1, 'Failed Markdown staging must retain the original generation');
      assert.equal(runtime.snapshot()[0], original);
      assert.deepEqual(report.stagedFailures, [{path: pluginPath, source: 'project', kind: 'plugin'}]);
      assert.deepEqual(report.added, []);
      assert.deepEqual(report.removed, []);
      assert.equal(lease.contributions.commands[0].content, 'Original command body');
      assert.deepEqual(after, before);
      const retried = await runtime.refreshWithReport();
      assert.equal(retried.generation, 2);
      assert.deepEqual(retried.stagedFailures, []);
      const fresh = runtime.acquireCommandCatalog();
      try {
        assert.equal(fresh.contributions.commands[0].content, 'Replacement command body');
        assert.equal(lease.contributions.commands[0].content, 'Original command body');
        observations.retry = {generation: retried.generation, newBody: fresh.contributions.commands[0].content,
          oldBody: lease.contributions.commands[0].content, sourcePreserved: true};
      } finally { await fresh.release(); }
      await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
    } finally {
      fs[operation] = originalOperation;
      syncBuiltinESMExports();
      await lease?.release();
      await context.close();
    }
  });
}

test('W5 native PluginRuntime still accepts missing optional Markdown directories and actual plugin deletion', async () => {
  const context = await setup('missing-control');
  try {
    const first = await context.runtime.refreshWithReport();
    assert.equal(first.generation, 1);
    assert.deepEqual(first.stagedFailures, []);
    assert.equal(first.next[0].skills.length, 0);
    assert.equal(first.next[0].outputStyles.length, 0);
    await fs.rm(context.commands, {recursive: true});
    const missingCommands = await context.runtime.refreshWithReport();
    assert.equal(missingCommands.generation, 2);
    assert.deepEqual(missingCommands.stagedFailures, []);
    assert.deepEqual(missingCommands.next[0].commands, []);
    await fs.rm(context.pluginPath, {recursive: true});
    const deleted = await context.runtime.refreshWithReport();
    assert.equal(deleted.generation, 3);
    assert.deepEqual(deleted.next, []);
    assert.equal(deleted.removed.length, 1);
    assert.deepEqual(deleted.stagedFailures, []);
    await fs.writeFile(path.join(context.root, 'observations.json'), JSON.stringify({
      generations: [first.generation, missingCommands.generation, deleted.generation],
      missingOptionalDirectoriesAccepted: true, deletedPluginRetired: true,
    }, null, 2));
  } finally { await context.close(); }
});
