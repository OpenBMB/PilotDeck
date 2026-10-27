import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks, createRequire } from 'node:module';
import test from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.ts';
import { WebSocketServer } from 'ws';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.ts';

const home = process.env.HOME;
assert.ok(home.startsWith(process.env.W8_DELETE_ROOT));
const wire = process.env.W8_DELETE_WIRE === '1';
let wireGateway;
let wireServer;
const wireCalls = [];
if (wire) {
  wireServer = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  wireServer.on('connection', socket => new GatewayWsConnection({
    onMessage: handler => socket.on('message', data => handler(data.toString())),
    onClose: handler => socket.on('close', handler),
    sendText: message => socket.send(message), close: (code, reason) => socket.close(code, reason),
  }, { token: 'w8-private-delete', serverVersion: 'local-source', gateway: {
    describeServer: () => wireGateway.describeServer(),
    beginPluginDeletion: (input, caller) => { wireCalls.push(input); return wireGateway.beginPluginDeletion(input, caller); },
    finishPluginDeletion: (input, caller) => wireGateway.finishPluginDeletion(input, caller),
  } }));
  await new Promise(resolve => wireServer.once('listening', resolve));
  process.env.PILOTDECK_GATEWAY_URL = `ws://127.0.0.1:${wireServer.address().port}`;
  process.env.PILOTDECK_GATEWAY_TOKEN_PATH = path.join(home, 'private-token');
  fs.writeFileSync(process.env.PILOTDECK_GATEWAY_TOKEN_PATH, 'w8-private-delete');
  test.after(async () => {
    for (const socket of wireServer.clients) socket.terminate();
    await new Promise(resolve => wireServer.close(resolve));
  });
}
if (!wire) registerHooks({ load(url, context, nextLoad) {
  if (url.endsWith('/ui/server/pilotdeck-bridge.js')) return { format: 'module', shortCircuit: true,
    source: 'export async function getPilotDeckGateway() { return globalThis.__w8DeleteGateway(); }' };
  return nextLoad(url, context);
} });
const router = (await import('../../ui/server/routes/plugins.js')).default;
const express = createRequire(new URL('../../ui/package.json', import.meta.url))('express');
const app = express();
app.use('/plugins', router);
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
test.after(() => new Promise(resolve => server.close(resolve)));
const fixtures = path.join(home, '.pilotdeck/plugins');
fs.mkdirSync(fixtures, { recursive: true });
const configFile = path.join(home, '.pilotdeck/plugins.json');
fs.writeFileSync(configFile, JSON.stringify({}));
async function remove(name) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/plugins/${name}`, { method: 'DELETE' });
  return { status: response.status, body: await response.json() };
}
function plugin(name) {
  const directory = path.join(fixtures, name);
  fs.mkdirSync(path.join(directory, 'commands'), { recursive: true });
  fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify({ name, displayName: name, entry: 'index.js' }));
  fs.writeFileSync(path.join(directory, 'plugin.json'), JSON.stringify({ name, version: '1' }));
  fs.writeFileSync(path.join(directory, 'commands/held.md'), '---\ndescription: Held command\n---\nOriginal retained command');
  return directory;
}
for (const published of [false]) test(`DELETE preserves actual held Gateway session/catalog contributions published=${published}`, async () => {
  const root = path.join(process.env.W8_DELETE_ROOT, published ? 'published' : 'deferred');
  const name = published ? 'heldpublished' : 'helddeferred';
  const directory = plugin(name);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
  // The Gateway owns the same physical directory selected by Web's loader.
  fs.mkdirSync(path.join(root, '.pilotdeck'), { recursive: true });
  fs.symlinkSync(fixtures, path.join(root, '.pilotdeck/plugins'));
  const model = new ChainModel(async function* () { assert.fail('DELETE must not call model'); });
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: String(published) },
    __testModelFactory: () => model });
  let session, catalog, runtimeUse, releaseRuntime;
  let disposals = 0;
  const calls = [];
  try {
    await local.ready;
    const old = local.registry.resolve(root);
    await old.pluginRuntime.refresh();
    session = old.pluginRuntime.acquireSessionContributions();
    catalog = old.pluginRuntime.acquireCommandCatalog();
    const loaded = old.pluginRuntime.snapshot().find(p => p.name === name);
    assert.ok(loaded, 'real Gateway loads the selected plugin');
    loaded.dispose = async () => { disposals++; };
    const held = new Promise(resolve => { releaseRuntime = resolve; });
    runtimeUse = local.registry.withPublicModelRuntime(old, undefined, () => held);
    let ownerResult;
    if (wire) wireGateway = { describeServer: () => local.gateway.describeServer(), beginPluginDeletion: async (input, caller) => {
      calls.push(input);
      assert.equal(fs.existsSync(directory), true);
      ownerResult = await local.gateway.beginPluginDeletion(input, caller);
      return ownerResult;
    }, finishPluginDeletion: () => assert.fail('Unknown begin must never finish') };
    globalThis.__w8DeleteGateway = async () => ({ beginPluginDeletion: async input => {
      calls.push(input);
      assert.equal(fs.existsSync(directory), true, 'Gateway invoked before file deletion');
      ownerResult = await local.gateway.beginPluginDeletion(input);
      return ownerResult;
    }, finishPluginDeletion: () => assert.fail('Unknown begin must never finish') });
    const before = fs.readFileSync(configFile, 'utf8');
    const result = await remove(name);
    assert.equal(result.status, 503, JSON.stringify(result));
    assert.equal(result.body.success, false);
    assert.equal(result.body.code, 'result_unknown');
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], { version: 1, operationId: calls[0].operationId, pluginName: name,
      pluginPath: fs.realpathSync(directory) });
    assert.match(calls[0].operationId, /^[a-zA-Z0-9_-]+$/);
    if (wire) assert.deepEqual(wireCalls, calls, 'actual bridge sends the unchanged request on wire');
    assert.equal(ownerResult.status, 'result_unknown');
    assert.match(ownerResult.reason, /unconfirmed|unavailable/);
    assert.deepEqual(result.body.deletion, { status: 'deferred', filesPreserved: true, filesDeleted: false });
    assert.equal(fs.readFileSync(configFile, 'utf8'), before);
    assert.equal(fs.readFileSync(path.join(directory, 'plugin.json'), 'utf8'), JSON.stringify({ name, version: '1' }));
    assert.match(session.contributions.commands.find(c => c.namespace === name).content, /Original retained command/);
    assert.match(catalog.contributions.commands.find(c => c.namespace === name).content, /Original retained command/);
    assert.equal(disposals, 0);
    releaseRuntime();
    const releases = [session.release(), catalog.release()];
    session = catalog = undefined;
    await Promise.all([...releases, runtimeUse]);
    assert.equal(disposals, 0, 'Unknown coverage does not withdraw the active original plugin');
    assert.equal(model.requests.length, 0);
    console.log('W8_DELETE_DRAIN ' + JSON.stringify({ published, result, calls, disposals, modelRequests: 0, filesPreserved: fs.existsSync(directory) }));
  } finally {
    releaseRuntime?.();
    await Promise.allSettled([session?.release(), catalog?.release()]);
    await runtimeUse;
    await local.dispose();
    await nextTurn();
  }
});

