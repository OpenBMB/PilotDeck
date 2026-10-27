import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { ChildProcess } from 'node:child_process';
import net from 'node:net';
import { WebSocketServer } from 'ws';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.ts';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.ts';
import identities from '../../ui/server/utils/processIdentity.cjs';

const mode = process.argv[2];
const root = process.env.W8_NATIVE_SCENE;
assert.ok(root && process.env.HOME.startsWith(root) && process.env.PILOT_HOME.startsWith(root));
const pilotHome = process.env.PILOT_HOME;
const project = path.join(root, 'project');
const directory = path.join(pilotHome, 'plugins/demo');
const configPath = path.join(pilotHome, 'plugins.json');
fs.mkdirSync(path.join(directory, 'commands'), { recursive: true });
fs.mkdirSync(project, { recursive: true });
fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify({ name: 'demo', displayName: 'Demo', entry: 'index.js', server: 'server.mjs' }));
fs.writeFileSync(path.join(directory, 'plugin.json'), JSON.stringify({ name: 'demo', version: '1' }));
fs.writeFileSync(path.join(directory, 'commands/held.md'), '---\ndescription: Held\n---\nOriginal held command');
const configBefore = JSON.stringify({ demo: { enabled: true }, other: { enabled: false } });
fs.writeFileSync(configPath, configBefore);
fs.writeFileSync(path.join(directory, 'server.mjs'), `import http from 'node:http';import fs from 'node:fs';
const server=http.createServer((req,res)=>res.end('original-native-delete'));
process.on('SIGTERM',()=>server.close(()=>{fs.appendFileSync(${JSON.stringify(path.join(root, 'exit-marker'))},'exit\\n');process.exit(0)}));
fs.writeFileSync(${JSON.stringify(path.join(root, 'plugin.pid'))},String(process.pid));
server.listen(0,'127.0.0.1',()=>console.log(JSON.stringify({ready:true,port:server.address().port})));`);
fs.writeFileSync(path.join(project, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
// Mismatch remains a real provider refusal; the project still discovers the original plugin.
fs.mkdirSync(path.join(project, '.pilotdeck'), { recursive: true });
fs.symlinkSync(path.join(pilotHome, 'plugins'), path.join(project, '.pilotdeck/plugins'));
const model = new ChainModel(async function* () { assert.fail('No model inference authorized'); });
const gatewayHome = mode === 'root-mismatch' ? path.join(root, 'foreign-home') : pilotHome;
fs.mkdirSync(gatewayHome, { recursive: true });
fs.copyFileSync(path.join(project, 'pilotdeck.yaml'), path.join(gatewayHome, 'pilotdeck.yaml'));
const local = createLocalGateway({ projectRoot: project, pilotHome: mode === 'root-mismatch' ? path.join(root, 'foreign-home') : pilotHome,
  builtinPlugins: [], env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: 'false' }, __testModelFactory: () => model });
const events = [];
let session, catalog, releaseRuntime, runtimeUse, pluginPid, pluginIdentity, server, wireServer;
let beginSeen, beginResult, finishResult, disposed = 0, lost = false;
let resolveBegin;
const beginStarted = new Promise(resolve => { resolveBegin = resolve; });
const originalKill = ChildProcess.prototype.kill;
const ownerDatabase = path.join(process.env.HOME, '.pilotdeck/plugin-runtime-owner.sqlite');
function query(sql) { const db = new DatabaseSync(ownerDatabase); try { return db.prepare(sql).all(); } finally { db.close(); } }
let cleanupError;
let pluginPort;
try {
  await local.ready;
  const runtime = local.registry.resolve(project);
  await runtime.pluginRuntime.refresh();
  const loaded = runtime.pluginRuntime.snapshot().find(plugin => plugin.name === 'demo');
  assert.ok(loaded, 'Actual PluginRuntime discovers original target');
  const originalDispose = loaded.dispose;
  loaded.dispose = async () => { disposed++; await originalDispose?.call(loaded); };
  if (mode === 'held-success') {
    session = runtime.pluginRuntime.acquireSessionContributions();
    catalog = runtime.pluginRuntime.acquireCommandCatalog();
    const held = new Promise(resolve => { releaseRuntime = resolve; });
    runtimeUse = local.registry.withPublicModelRuntime(runtime, undefined, () => held);
  }
  wireServer = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  wireServer.on('connection', socket => {
    const requests = new Map();
    new GatewayWsConnection({
      onMessage: handler => socket.on('message', data => {
        const frame = JSON.parse(data.toString());
        if (frame.type === 'request') requests.set(frame.id, frame.method);
        handler(data.toString());
      }),
      onClose: handler => socket.on('close', handler),
      sendText: text => {
        const frame = JSON.parse(text);
        if (mode === 'lost-finish-ack' && frame.type === 'response' && requests.get(frame.id) === 'finish_plugin_deletion') {
          lost = true; socket.terminate(); return;
        }
        socket.send(text);
      }, close: (code, reason) => socket.close(code, reason),
    }, { token: 'private-native-delete', serverVersion: 'source', gateway: {
      describeServer: () => local.gateway.describeServer(),
      async beginPluginDeletion(input, caller) {
        beginSeen = input;
        assert.equal(Object.hasOwn(input, 'ownerToken'), false);
        const rows = query('SELECT value FROM owner WHERE id=1');
        assert.equal(rows.length, 1);
        const prepared = JSON.parse(rows[0].value).deletion;
        assert.equal(prepared.operationId, input.operationId);
        assert.equal(prepared.stage, 'prepared');
        assert.equal(prepared.managedRoot, fs.realpathSync(path.join(pilotHome, 'plugins')));
        if (mode === 'stale-participant') {
          const db = new DatabaseSync(ownerDatabase);
          const owner = JSON.parse(db.prepare('SELECT value FROM owner WHERE id=1').get().value);
          owner.deletion.version = 0;
          db.prepare('UPDATE owner SET value=? WHERE id=1').run(JSON.stringify(owner)); db.close();
        }
        events.push('begin'); resolveBegin();
        beginResult = await local.gateway.beginPluginDeletion(input, caller);
        events.push('begin-' + beginResult.status);
        if (beginResult.status === 'permitted' && mode === 'config-failure') fs.writeFileSync(configPath, '{broken');
        return beginResult;
      },
      async finishPluginDeletion(input, caller) {
        events.push('finish');
        const completed = JSON.parse(query('SELECT value FROM owner WHERE id=1')[0].value).deletion;
        assert.equal(completed.stage, 'deleted'); assert.equal(completed.outcome, 'deleted');
        assert.equal(completed.subprocessStopped, true);
        finishResult = await local.gateway.finishPluginDeletion(input, caller);
        return finishResult;
      },
    } });
  });
  await new Promise(resolve => wireServer.once('listening', resolve));
  process.env.PILOTDECK_GATEWAY_URL = `ws://127.0.0.1:${wireServer.address().port}`;
  process.env.PILOTDECK_GATEWAY_TOKEN_PATH = path.join(root, 'gateway-token');
  fs.writeFileSync(process.env.PILOTDECK_GATEWAY_TOKEN_PATH, 'private-native-delete');
  const router = (await import('../../ui/server/routes/plugins.js')).default;
  const { withPluginRuntimeOperation } = await import('../../ui/server/utils/plugin-runtime-owner.js');
  const { startPluginServer } = await import('../../ui/server/utils/plugin-process-manager.js');
  const port = await withPluginRuntimeOperation('demo', () => startPluginServer('demo', directory, 'server.mjs'));
  pluginPort = port;
  assert.equal(await (await fetch(`http://127.0.0.1:${port}`)).text(), 'original-native-delete');
  pluginPid = Number(fs.readFileSync(path.join(root, 'plugin.pid'), 'utf8'));
  pluginIdentity = identities.getProcessIdentity(pluginPid);
  assert.equal(pluginIdentity.parent, process.pid);
  if (mode === 'stop-rejection') ChildProcess.prototype.kill = function(signal) {
    if (this.pid === pluginPid && signal === 'SIGTERM') throw new Error('Explicit original ChildProcess SIGTERM rejection');
    return originalKill.call(this, signal);
  };
  const express = createRequire(new URL('../../ui/package.json', import.meta.url))('express');
  const app = express(); app.use('/plugins', router);
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const pending = fetch(`http://127.0.0.1:${server.address().port}/plugins/demo`, { method: 'DELETE', signal: AbortSignal.timeout(25000) });
  await Promise.race([beginStarted, pending.then(async response => { throw Error('HTTP returned before begin: ' + JSON.stringify(await response.clone().json())); })]);
  if (mode === 'held-success') {
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.equal(beginResult, undefined); assert.equal(disposed, 0);
    assert.equal(fs.existsSync(directory), true); assert.equal(fs.readFileSync(configPath, 'utf8'), configBefore);
    assert.equal(await (await fetch(`http://127.0.0.1:${port}`)).text(), 'original-native-delete');
    assert.match(session.contributions.commands.find(command => command.namespace === 'demo').content, /Original held/);
    releaseRuntime(); await Promise.all([session.release(), catalog.release(), runtimeUse]);
    session = catalog = undefined;
  }
  const response = await pending; const body = await response.json();
  const success = ['success', 'held-success'].includes(mode);
  assert.equal(response.status, success ? 200 : 503, JSON.stringify(body));
  assert.equal(body.success, success);
  assert.equal(model.requests.length, 0);
  const owner = JSON.parse(query('SELECT value FROM owner WHERE id=1')[0].value);
  const expectedStage = success ? 'released' : mode === 'lost-finish-ack' ? 'gateway_released'
    : mode === 'config-failure' ? 'mutating' : 'prepared';
  assert.equal(owner.deletion.stage, expectedStage);
  assert.equal(owner.state, success ? 'active' : 'result_unknown');
  assert.equal(query("SELECT name FROM sqlite_master WHERE type='table' AND name='deletion_participants'").length, 0);
  const authorityDb = new DatabaseSync(path.join(process.env.HOME, '.pilotdeck/plugin-contribution-authority.sqlite'));
  const durableFences = authorityDb.prepare('SELECT target FROM deletion_fences').all().length; authorityDb.close();
  assert.equal(durableFences, ['config-failure', 'stop-rejection'].includes(mode) ? 1 : 0);
  if (success || mode === 'lost-finish-ack') {
    assert.equal(beginResult.status, 'permitted'); assert.equal(finishResult.status, 'released');
    assert.equal(fs.existsSync(directory), false);
    assert.deepEqual(JSON.parse(fs.readFileSync(configPath, 'utf8')), { other: { enabled: false } });
    assert.equal(disposed, 1); assert.equal(lost, mode === 'lost-finish-ack');
    await assert.rejects(fetch(`http://127.0.0.1:${port}`, { signal: AbortSignal.timeout(1000) }));
  } else {
    assert.equal(body.code, 'result_unknown'); assert.equal(events.includes('finish'), false);
    if (mode !== 'config-failure') { assert.equal(fs.existsSync(directory), true); assert.equal(fs.readFileSync(configPath, 'utf8'), configBefore); }
  }
  if (success) assert.ok(local.registry.resolve(project), 'Confirmed finish reopens real runtime admission');
  if (!success) await assert.rejects(withPluginRuntimeOperation('other', async () => {}), /unconfirmed/);
  const safe = { mode, status: response.status, begin: beginResult?.status, finish: finishResult?.status,
    events, disposed, lostAck: lost, modelRequests: 0, pluginPid, pluginIdentity, filesPresent: fs.existsSync(directory),
    ownerStage: owner.deletion.stage, ownerState: owner.state, durableFences, secondParticipantTable: false };
  fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(safe, null, 2));
} finally {
  ChildProcess.prototype.kill = originalKill;
  releaseRuntime?.(); await Promise.allSettled([session?.release(), catalog?.release(), runtimeUse]);
  for (const socket of wireServer?.clients ?? []) socket.terminate();
  if (wireServer) await new Promise(resolve => wireServer.close(resolve));
  if (server) await new Promise(resolve => server.close(resolve));
  const { stopAllPlugins } = await import('../../ui/server/utils/plugin-process-manager.js');
  try { await stopAllPlugins(); } catch (error) { cleanupError = error.message; }
  if (pluginIdentity && identities.sameProcess(pluginIdentity, identities.getProcessIdentity(pluginPid))) {
    process.kill(pluginPid, 'SIGTERM');
    for (let turn = 0; turn < 100 && identities.sameProcess(pluginIdentity, identities.getProcessIdentity(pluginPid)); turn++) await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal(identities.sameProcess(pluginIdentity, identities.getProcessIdentity(pluginPid)), false, 'Original task subprocess must be absent after cleanup');
  if (pluginPort) {
    await assert.rejects(fetch(`http://127.0.0.1:${pluginPort}`, { signal: AbortSignal.timeout(1000) }));
    const rebound = net.createServer();
    await new Promise((resolve, reject) => { rebound.once('error', reject); rebound.listen(pluginPort, '127.0.0.1', resolve); });
    await new Promise(resolve => rebound.close(resolve));
    assert.equal(fs.readFileSync(path.join(root, 'exit-marker'), 'utf8').trim().split('\n').length, 1);
  }
  try { await local.dispose(); } catch (error) { cleanupError = [cleanupError, error.message].filter(Boolean).join('; '); }
  fs.writeFileSync(path.join(root, 'cleanup.json'), JSON.stringify({ cleanupError: cleanupError ?? null, pluginAbsent: true,
    pluginExitMarkerOnce: Boolean(pluginPort), httpUnavailableTcpRebound: Boolean(pluginPort),
    explicitSignalFallbackAllowed: mode === 'stop-rejection' }, null, 2));
}
