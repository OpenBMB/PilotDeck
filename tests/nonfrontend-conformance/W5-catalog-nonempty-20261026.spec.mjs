import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { GatewayCommandCatalogBundle } from '../../src/cli/GatewayCommandCatalogBundle.ts';
import { listCommands } from '../../src/gateway/dialog/commands.ts';

function gate() { let release; const promise = new Promise(done => { release = done; }); return { promise, release }; }

test('W5 nonempty catalog retains exact original names and revision until each original request releases', async t => {
  const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
  const project = path.join(root, 'project'); fs.mkdirSync(project, { recursive: true });
  const entered = [gate(), gate()], held = [gate(), gate()], leases = [], snapshots = [
    { generation: 3, commands: [{ name: 'demo:alpha', description: 'Original alpha', namespace: 'demo' }] },
    { generation: 4, commands: [{ name: 'demo:beta', description: 'Replacement beta', namespace: 'demo' }] },
  ];
  let request = 0;
  const bundle = new GatewayCommandCatalogBundle({ pilotHome: root, resolveProjectKey: async value => value,
    resolveRuntime: () => ({ pluginRuntime: { async refresh() {}, acquireCommandCatalog() {
      const index = request++; const snapshot = snapshots[index]; assert.ok(snapshot);
      const release = async () => { leases[index].released = true; };
      leases[index] = { snapshot, released: false, release }; entered[index].release();
      return { contributions: snapshot, release };
    } } }), providers: { listCommands } });
  const pending = [];
  const first = bundle.commandsList({ projectKey: project, query: 'demo:', limit: 100 }); pending.push(first);
  await entered[0].promise;
  assert.deepEqual(leases[0].snapshot.commands.map(command => command.name), ['demo:alpha']);
  const second = bundle.commandsList({ projectKey: project, query: 'demo:', limit: 100 }); pending.push(second);
  await entered[1].promise;
  assert.equal(leases[0].released, false);
  assert.deepEqual(leases[1].snapshot.commands.map(command => command.name), ['demo:beta']);
  assert.ok(leases[1].snapshot.generation > leases[0].snapshot.generation);
  held[0].release();
  const firstResult = await first;
  assert.deepEqual(firstResult.custom.map(command => command.name), ['/demo:alpha']);
  assert.equal(firstResult.custom[0].namespace, 'demo');
  assert.equal(firstResult.custom[0].description, 'Original alpha');
  assert.equal(leases[0].released, true);
  held[1].release();
  const secondResult = await second;
  assert.deepEqual(secondResult.custom.map(command => command.name), ['/demo:beta']);
  assert.equal(secondResult.custom[0].description, 'Replacement beta');
  assert.equal(leases[1].released, true);
  fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({ original: leases[0].snapshot, replacement: leases[1].snapshot, firstResult, secondResult }, null, 2));
  t.diagnostic(JSON.stringify({ originalRevision: 3, replacementRevision: 4, originalNames: ['demo:alpha'], replacementNames: ['demo:beta'] }));
  await Promise.allSettled(pending);
});
