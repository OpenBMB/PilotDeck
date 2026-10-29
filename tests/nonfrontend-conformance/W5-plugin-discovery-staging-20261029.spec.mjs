import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {PluginRuntime} from '../../src/extension/plugins/runtime/PluginRuntime.js';
import {PluginContributionAuthority} from '../../src/cli/PluginContributionAuthority.js';

async function setup(label) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await fs.mkdtemp(path.join(process.env.W5_ARTIFACT_ROOT, `plugin-discovery-${label}-`));
  const projectRoot = path.join(root, 'project');
  const pilotHome = path.join(root, 'pilot');
  const managed = path.join(projectRoot, '.pilotdeck');
  const plugins = path.join(managed, 'plugins');
  const skills = path.join(managed, 'skills');
  const pluginPath = path.join(plugins, 'native');
  const skillPath = path.join(skills, 'original-skill');
  const command = path.join(pluginPath, 'commands', 'local.md');
  const skill = path.join(skillPath, 'SKILL.md');
  const manifest = path.join(pluginPath, 'plugin.json');
  await fs.mkdir(path.dirname(command), {recursive: true});
  await fs.mkdir(skillPath, {recursive: true});
  await fs.writeFile(manifest, JSON.stringify({name: 'native', version: '1'}));
  await fs.writeFile(command, 'Original command body');
  await fs.writeFile(skill, '---\nname: original-skill\ndescription: Original skill\n---\nOriginal skill body');
  const authority = new PluginContributionAuthority(path.join(root, 'authority.sqlite'));
  authority.claimDirectory(managed);
  const owner = {};
  const releaseOwner = authority.retainOwner(owner);
  let runtime;
  runtime = new PluginRuntime({projectRoot, pilotHome, contributionOwner: {assertAdmission(input) {
    assert.equal(input.runtime, runtime);
    authority.assertRuntimeAdmission({...input, owner, directories: [managed]});
  }}});
  return {root, runtime, plugins, skills, pluginPath, skillPath, command, skill, manifest,
    async close() { await runtime.dispose(); releaseOwner(); authority.releaseAfterDrain(); }};
}

async function capture(files) {
  return Promise.all(files.map(async file => ({file, bytes: (await fs.readFile(file)).toString('base64'),
    mtimeNs: String((await fs.stat(file, {bigint: true})).mtimeNs)})));
}

const cases = [
  {label: 'plugin-root-readdir', operation: 'readdir', target: 'plugins'},
  {label: 'plugin-entry-stat', operation: 'stat', target: 'pluginPath'},
  {label: 'skill-root-readdir', operation: 'readdir', target: 'skills'},
  {label: 'skill-entry-stat', operation: 'stat', target: 'skillPath'},
  {label: 'skill-entry-readdir', operation: 'readdir', target: 'skillPath'},
];

for (const scene of cases) {
  test(`W5 native PluginRuntime refuses incomplete ${scene.label} discovery without revoking active contributions`, async () => {
    const context = await setup(scene.label);
    const {runtime, root} = context;
    const originalOperation = fs[scene.operation];
    const refusal = Object.assign(new Error(`native ${scene.label} refused`), {code: 'EIO'});
    const observations = {scene};
    let lease;
    try {
      await runtime.refresh();
      const original = runtime.snapshot();
      assert.equal(original.length, 2);
      lease = runtime.acquireSessionContributions();
      const before = await capture([context.command, context.skill, context.manifest]);
      let injections = 0;
      fs[scene.operation] = async (file, ...args) => {
        if (String(file) === context[scene.target]) { injections++; throw refusal; }
        return originalOperation(file, ...args);
      };
      syncBuiltinESMExports();
      let report, failure;
      try { report = await runtime.refreshWithReport(); } catch (error) { failure = error; }
      finally { fs[scene.operation] = originalOperation; syncBuiltinESMExports(); }
      const after = await capture([context.command, context.skill, context.manifest]);
      const active = runtime.snapshot();
      observations.refused = {injections, failure: failure ? {message: failure.message, code: failure.code,
        originalIdentity: failure === refusal} : null, generation: runtime.generation,
        reportedGeneration: report?.generation, stagedFailures: report?.stagedFailures,
        activeNames: active.map(plugin => plugin.name), sameObjects: original.map(plugin => active.includes(plugin)),
        oldLeaseCommand: lease.contributions.commands[0].content,
        oldLeaseSkill: lease.contributions.skills[0].content, before, after};
      await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
      assert.equal(injections, 1);
      assert.equal(failure, refusal, 'Incomplete discovery must refuse refresh with the original filesystem error');
      assert.equal(runtime.generation, 1);
      assert.equal(active.length, original.length);
      for (const plugin of original) assert.ok(active.includes(plugin));
      assert.deepEqual(after, before);
      assert.equal(lease.contributions.commands[0].content, 'Original command body');
      assert.equal(lease.contributions.skills[0].content, 'Original skill body');
      await fs.writeFile(context.command, 'Replacement command body');
      const replacement = await runtime.refreshWithReport();
      assert.equal(replacement.generation, 2);
      assert.deepEqual(replacement.stagedFailures, []);
      const fresh = runtime.acquireCommandCatalog();
      try { assert.equal(fresh.contributions.commands[0].content, 'Replacement command body'); }
      finally { await fresh.release(); }
      assert.equal(lease.contributions.commands[0].content, 'Original command body');
      observations.retry = {generation: runtime.generation, command: runtime.getAllCommands()[0].content,
        oldLeaseCommand: lease.contributions.commands[0].content};
      await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
    } finally {
      fs[scene.operation] = originalOperation;
      syncBuiltinESMExports();
      await lease?.release();
      await context.close();
    }
  });
}

test('W5 native PluginRuntime permits missing discovery roots and actual plugin and skill removal', async () => {
  const context = await setup('missing-control');
  try {
    const first = await context.runtime.refreshWithReport();
    assert.equal(first.next.length, 2);
    await fs.rm(context.pluginPath, {recursive: true});
    await fs.rm(context.skillPath, {recursive: true});
    const removed = await context.runtime.refreshWithReport();
    assert.equal(removed.generation, 2);
    assert.equal(removed.removed.length, 2);
    assert.deepEqual(removed.next, []);
    await fs.rm(context.plugins, {recursive: true});
    await fs.rm(context.skills, {recursive: true});
    const absent = await context.runtime.refreshWithReport();
    assert.equal(absent.generation, 3);
    assert.deepEqual(absent.next, []);
    assert.deepEqual(absent.stagedFailures, []);
    await fs.writeFile(path.join(context.root, 'observations.json'), JSON.stringify({
      generations: [first.generation, removed.generation, absent.generation], removed: removed.removed.map(p => p.name),
      missingRootsAccepted: true, actualDeletionAccepted: true,
    }, null, 2));
  } finally { await context.close(); }
});
