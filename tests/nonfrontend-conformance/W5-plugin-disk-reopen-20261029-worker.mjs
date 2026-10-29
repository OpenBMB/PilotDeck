import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {PluginRuntime} from '../../src/extension/plugins/runtime/PluginRuntime.js';
import {PluginContributionAuthority} from '../../src/cli/PluginContributionAuthority.js';

const [mode, root] = process.argv.slice(2);
const projectRoot = path.join(root, 'project');
const pilotHome = path.join(root, 'pilot');
const managed = path.join(projectRoot, '.pilotdeck', 'plugins');
const pluginPath = path.join(managed, 'native');
const manifest = path.join(pluginPath, 'plugin.json');
const command = path.join(pluginPath, 'commands', 'local.md');
const observation = {mode, pid: process.pid, events: []};
const replies = [];
process.on('message', value => replies.splice(0).forEach(resolve => resolve(value)));
const waitMessage = () => new Promise(resolve => replies.push(resolve));
const send = value => new Promise((resolve, reject) => process.send(value, error => error ? reject(error) : resolve()));
const artifact = path.join(root, `${mode}-observations.json`);
const authority = new PluginContributionAuthority(path.join(root, 'authority.sqlite'));
authority.claimDirectory(managed);
const owner = {};
const releaseOwner = authority.retainOwner(owner);
let runtime;
runtime = new PluginRuntime({projectRoot, pilotHome, contributionOwner: {assertAdmission(input) {
  assert.equal(input.runtime, runtime);
  assert.equal(input.projectRoot, projectRoot);
  assert.equal(input.pilotHome, pilotHome);
  authority.assertRuntimeAdmission({...input, owner, directories: [managed]});
}}});
const leases = [];
const read = async file => ({bytes: (await fs.readFile(file)).toString('base64'),
  mtimeNs: String((await fs.stat(file, {bigint: true})).mtimeNs)});
try {
  observation.initialGeneration = runtime.generation;
  assert.equal(runtime.generation, 0);
  assert.deepEqual(runtime.snapshot(), []);
  const report = await runtime.refreshWithReport();
  if (mode === 'old') {
    assert.equal(report.generation, 1);
    const original = runtime.acquireSessionContributions();
    leases.push(original);
    const originalBody = original.contributions.commands[0].content;
    assert.match(originalBody, /Original command body/);
    await fs.writeFile(command, '---\ndescription: Later command\n---\nLater command body');
    await fs.writeFile(manifest, JSON.stringify({name: 'native', version: 'package-v2'}));
    const replacement = await runtime.refreshWithReport();
    assert.equal(replacement.generation, 2);
    const current = runtime.acquireCommandCatalog();
    leases.push(current);
    assert.match(current.contributions.commands[0].content, /Later command body/);
    assert.equal(original.contributions.commands[0].content, originalBody);
    const published = runtime.snapshot()[0];
    await fs.writeFile(manifest, '{invalid native manifest');
    const before = {manifest: await read(manifest), command: await read(command)};
    const refused = await runtime.refreshWithReport();
    assert.equal(refused.generation, 2);
    assert.deepEqual(refused.stagedFailures, [{path: pluginPath, source: 'project', kind: 'plugin'}]);
    assert.equal(refused.next[0], published);
    assert.deepEqual(refused.added, []);
    assert.deepEqual(refused.removed, []);
    assert.equal(runtime.snapshot()[0].manifest.version, 'package-v2');
    assert.equal(original.contributions.commands[0].content, originalBody);
    assert.deepEqual({manifest: await read(manifest), command: await read(command)}, before);
    let drained = false;
    const stopping = runtime.dispose().then(() => { drained = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(runtime.lifecycleState, 'draining');
    assert.equal(drained, false);
    assert.throws(() => runtime.acquireSessionContributions(), /draining/);
    observation.held = {generation: runtime.generation, originalGeneration: original.generation,
      currentGeneration: current.generation, originalBody, currentBody: current.contributions.commands[0].content,
      activeVersion: published.manifest.version, stagedFailures: refused.stagedFailures,
      lifecycleState: runtime.lifecycleState, drained, sourceBytesAndNsMtimePreserved: true};
    await fs.writeFile(artifact, JSON.stringify(observation, null, 2));
    const permission = waitMessage();
    await send({type: 'held', observation});
    assert.equal((await permission).type, 'release');
    await original.release();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(drained, false);
    await current.release();
    await stopping;
    assert.equal(runtime.lifecycleState, 'disposed');
    observation.events.push('original-session-release', 'current-catalog-release', 'dispose-confirmed');
  } else if (mode === 'malformed') {
    assert.equal(report.generation, 1);
    assert.deepEqual(report.previous, []);
    assert.deepEqual(report.next, []);
    assert.deepEqual(report.stagedFailures, [{path: pluginPath, source: 'project', kind: 'plugin'}]);
    observation.reopened = {generation: runtime.generation, loaded: runtime.describeLoadedPlugins(),
      stagedFailures: report.stagedFailures};
    await runtime.dispose();
    assert.equal(runtime.lifecycleState, 'disposed');
    observation.events.push('dispose-without-old-leases');
  } else {
    assert.equal(mode, 'corrected');
    assert.equal(report.generation, 1);
    assert.deepEqual(report.previous, []);
    assert.deepEqual(report.stagedFailures, []);
    const lease = runtime.acquireSessionContributions();
    leases.push(lease);
    assert.equal(lease.generation, 1);
    assert.match(lease.contributions.commands[0].content, /Cold corrected body/);
    assert.equal(runtime.snapshot()[0].manifest.version, 'package-v3');
    assert.equal(runtime.snapshot()[0].dispose, undefined);
    assert.equal(runtime.snapshot()[0].rebuild, undefined);
    observation.reopened = {generation: runtime.generation, loaded: runtime.describeLoadedPlugins(),
      body: lease.contributions.commands[0].content, diskProvidesExecutableDispose: false};
    await lease.release();
    await runtime.dispose();
    assert.equal(runtime.lifecycleState, 'disposed');
    observation.events.push('fresh-lease-release', 'dispose-confirmed');
  }
  observation.finalGeneration = runtime.generation;
  observation.finalState = runtime.lifecycleState;
  await fs.writeFile(artifact, JSON.stringify(observation, null, 2));
  await send({type: 'complete', observation});
} catch (error) {
  observation.failure = error.stack ?? String(error);
  await fs.writeFile(artifact, JSON.stringify(observation, null, 2));
  throw error;
} finally {
  await Promise.allSettled(leases.map(lease => lease.release()));
  await runtime.dispose();
  releaseOwner();
  authority.releaseAfterDrain();
  process.disconnect();
}
