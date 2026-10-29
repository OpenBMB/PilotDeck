import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import {PluginRuntime} from '../../src/extension/plugins/runtime/PluginRuntime.ts';
import {PluginContributionAuthority} from '../../src/cli/PluginContributionAuthority.ts';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return {promise, release};
}

async function listener(label) {
  const server = net.createServer(socket => socket.end(label));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.equal(typeof address, 'object');
  let closure;
  return {server, port: address.port, label,
    close() {
      closure ??= new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      return closure;
    }};
}

async function read(port) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({host: '127.0.0.1', port});
    let body = '';
    socket.setTimeout(2000, () => socket.destroy(new Error('loopback read timed out')));
    socket.on('data', chunk => { body += chunk; });
    socket.once('error', reject);
    socket.once('end', () => resolve(body));
  });
}

test('W5 enrolled PluginRuntime deletion and cancellation drain exact native TCP resources through original leases', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await fs.mkdtemp(path.join(process.env.W5_ARTIFACT_ROOT, 'plugin-native-tcp-'));
  const pilotHome = path.join(root, 'pilot');
  const managed = path.join(pilotHome, 'plugins');
  const pluginPath = path.join(managed, 'physical');
  await fs.mkdir(pluginPath, {recursive: true});
  const authority = new PluginContributionAuthority(path.join(root, 'authority.sqlite'));
  authority.claimDirectory(managed);
  const hostOwner = {};
  const releaseHost = authority.retainOwner(hostOwner);
  const resources = [await listener('original'), await listener('unrelated')];
  const entered = gate();
  const closeGate = gate();
  const disposals = [];
  const validations = [];
  let runtime;
  let originalLease;
  let freshLease;
  let releaseOriginal;
  let draining;
  const create = (resource, id) => ({name: 'physical', path: pluginPath, source: 'builtin',
    manifest: {name: 'physical', version: `resource-${id}`},
    async dispose() {
      disposals.push(id);
      if (id === 1) { entered.release(); await closeGate.promise; }
      await resource.close();
    },
    async rebuild() {
      const fresh = await listener('fresh');
      resources.push(fresh);
      return {plugin: create(fresh, 2), async validate() {
        const actual = await read(fresh.port);
        validations.push({id: 2, port: fresh.port, actual});
        return actual === 'fresh';
      }};
    }});
  const original = create(resources[0], 1);
  runtime = new PluginRuntime({projectRoot: root, pilotHome, builtinPlugins: [original],
    contributionOwner: {assertAdmission(input) {
      assert.equal(input.runtime, runtime);
      assert.equal(input.projectRoot, root);
      assert.equal(input.pilotHome, pilotHome);
      authority.assertOwnerCoverage([hostOwner]);
      authority.assertDirectory(managed);
    }}});
  const events = [];
  try {
    await runtime.refresh();
    originalLease = runtime.acquireSessionContributions();
    const owner = runtime.createPluginDeletionOwner({pluginName: original.name, pluginPath});
    let drainConfirmed = false;
    draining = owner.drain().then(() => { drainConfirmed = true; events.push('drain-confirmed'); });
    assert.deepEqual(runtime.snapshot(), []);
    await assert.rejects(runtime.refresh(), /Cannot publish a retired plugin instance/);
    events.push('fenced-builtin-refresh-refused');
    assert.deepEqual(runtime.snapshot(), []);
    assert.equal(await read(resources[0].port), 'original');
    assert.deepEqual(disposals, []);
    releaseOriginal = originalLease.release();
    await entered.promise;
    assert.equal(drainConfirmed, false);
    assert.equal(await read(resources[0].port), 'original');
    assert.equal(await read(resources[1].port), 'unrelated');
    assert.deepEqual(disposals, [1]);
    closeGate.release();
    await releaseOriginal;
    await draining;
    assert.equal(resources[0].server.listening, false);
    await assert.rejects(read(resources[0].port), {code: 'ECONNREFUSED'});
    assert.equal(await read(resources[1].port), 'unrelated');
    await owner.finish('cancelled');
    const fresh = runtime.snapshot()[0];
    assert.notEqual(fresh, original);
    assert.equal(fresh.manifest.version, 'resource-2');
    assert.deepEqual(validations, [{id: 2, port: resources[2].port, actual: 'fresh'}]);
    assert.equal(await read(resources[2].port), 'fresh');
    freshLease = runtime.acquireSessionContributions();
    let shutdownConfirmed = false;
    const stopping = runtime.dispose().then(() => { shutdownConfirmed = true; events.push('shutdown-confirmed'); });
    assert.equal(runtime.dispose(), runtime.dispose());
    assert.throws(() => runtime.acquireSessionContributions(), /draining/);
    assert.equal(shutdownConfirmed, false);
    assert.equal(await read(resources[2].port), 'fresh');
    await freshLease.release();
    await stopping;
    assert.deepEqual(disposals, [1, 2]);
    assert.equal(runtime.lifecycleState, 'disposed');
    assert.equal(resources[2].server.listening, false);
    await assert.rejects(read(resources[2].port), {code: 'ECONNREFUSED'});
    assert.equal(await read(resources[1].port), 'unrelated');
    await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify({pid: process.pid,
      projectRoot: root, pluginPath, ports: resources.map(resource => ({label: resource.label, port: resource.port,
        listening: resource.server.listening})), events, disposals, validations,
      generation: runtime.generation, lifecycle: runtime.lifecycleState,
      boundary: 'Actual Runtime/Registry/authority with native loopback TCP listeners; test-owned resource factories and close acknowledgement gate. No installed plugin, remote resource, cold process or crash claim.'}, null, 2));
  } finally {
    closeGate.release();
    await originalLease?.release();
    await freshLease?.release();
    await releaseOriginal;
    await draining;
    await runtime.dispose();
    await Promise.all(resources.map(resource => resource.close()));
    releaseHost();
    authority.releaseAfterDrain();
    await fs.writeFile(path.join(root, 'cleanup.json'), JSON.stringify({allListenersClosed:
      resources.every(resource => !resource.server.listening), disposals}));
  }
});
