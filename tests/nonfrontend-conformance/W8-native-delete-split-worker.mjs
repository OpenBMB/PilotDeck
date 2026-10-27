import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fork, ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import net from 'node:net';
import identities from '../../ui/server/utils/processIdentity.cjs';

const mode = process.argv[2];
const cancelled = mode.startsWith('cancelled');
const root = process.env.W8_NATIVE_SCENE;
assert.ok(root && process.env.HOME.startsWith(root) && process.env.PILOT_HOME.startsWith(root));
const checkpoints = [];
let cancellation;
process.on('message', message => {
  if (message?.command === 'cancel-scene') {
    cancellation = new Error(message.reason);
    checkpoint('scene-bound-exceeded', { reason: message.reason });
  }
});
function checkpoint(stage, detail = {}) {
  checkpoints.push({ stage, at: new Date().toISOString(), ...detail });
  fs.writeFileSync(path.join(root, 'worker-checkpoints.json'), JSON.stringify(checkpoints, null, 2));
}
const pilotHome = process.env.PILOT_HOME;
const directory = path.join(pilotHome, 'plugins/demo');
const project = path.join(root, 'project');
const configPath = path.join(pilotHome, 'plugins.json');
fs.mkdirSync(path.join(directory, 'commands'), { recursive: true });
fs.mkdirSync(path.join(project, '.pilotdeck'), { recursive: true });
fs.symlinkSync(path.join(pilotHome, 'plugins'), path.join(project, '.pilotdeck/plugins'));
fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify({ name: 'demo', displayName: 'Demo', entry: 'index.js', server: 'server.mjs' }));
fs.writeFileSync(path.join(directory, 'plugin.json'), JSON.stringify({ name: 'demo', version: '1' }));
fs.writeFileSync(path.join(directory, 'commands/held.md'), '---\ndescription: Held\n---\nOriginal split command');
const configBefore = JSON.stringify({ demo: { enabled: true }, other: { enabled: false } });
fs.writeFileSync(configPath, configBefore);
fs.writeFileSync(path.join(directory, 'server.mjs'), `import http from 'node:http';import fs from 'node:fs';
const server=http.createServer((req,res)=>res.end('original-split-delete'));
process.on('SIGTERM',async()=>{if(${cancelled}){fs.writeFileSync(${JSON.stringify(path.join(root, 'stopping'))},'1');while(!fs.existsSync(${JSON.stringify(path.join(root, 'allow-stop'))}))await new Promise(r=>setTimeout(r,10));}server.close(()=>{fs.appendFileSync(${JSON.stringify(path.join(root, 'exit-marker'))},'exit\\n');process.exit(0)})});
fs.writeFileSync(${JSON.stringify(path.join(root, 'plugin.pid'))},String(process.pid));
server.listen(0,'127.0.0.1',()=>console.log(JSON.stringify({ready:true,port:server.address().port})));`);
const configuration = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n';
fs.writeFileSync(path.join(project, 'pilotdeck.yaml'), configuration);
fs.writeFileSync(path.join(pilotHome, 'pilotdeck.yaml'), configuration);
const child = fork(new URL('./W8-native-delete-gateway-worker.mjs', import.meta.url), [mode],
  { execArgv: ['--import', 'tsx'], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
child.stdout.pipe(fs.createWriteStream(path.join(root, 'gateway.stdout.log')));
child.stderr.pipe(fs.createWriteStream(path.join(root, 'gateway.stderr.log')));
const messages = [];
child.on('message', message => { messages.push(message); checkpoint('gateway-message', message); });
const exited = new Promise(resolve => child.once('exit', (code, signal) => { checkpoint('gateway-exit', { code, signal }); resolve({ code, signal }); }));
async function wait(event) {
  for (let turn = 0; turn < 1500; turn++) {
    if (cancellation) throw cancellation;
    const message = messages.find(item => item.event === event);
    if (message) return message;
    assert.equal(child.exitCode, null, `Gateway exited before ${event}`);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw Error(`Gateway IPC timeout: ${event}`);
}
let server, pluginPid, pluginIdentity, pluginPort, wirePort;
let cleanupError, signalFallback = false;
const originalKill = ChildProcess.prototype.kill;
const refused = ['root-mismatch', 'stale-participant'].includes(mode);
const incomplete = ['config-failure', 'stop-rejection', 'cancelled-rebuild-failure'].includes(mode);
try {
  const ready = await wait('ready'); wirePort = ready.port;
  const gatewayIdentity = identities.getProcessIdentity(child.pid);
  assert.notEqual(child.pid, process.pid); assert.equal(gatewayIdentity.parent, process.pid);
  process.env.PILOTDECK_GATEWAY_URL = `ws://127.0.0.1:${wirePort}`;
  process.env.PILOTDECK_GATEWAY_TOKEN_PATH = path.join(root, 'gateway-token');
  fs.writeFileSync(process.env.PILOTDECK_GATEWAY_TOKEN_PATH, 'private-native-delete-split');
  const { withPluginRuntimeOperation } = await import('../../ui/server/utils/plugin-runtime-owner.js');
  const { startPluginServer } = await import('../../ui/server/utils/plugin-process-manager.js');
  pluginPort = await withPluginRuntimeOperation('demo', () => startPluginServer('demo', directory, 'server.mjs'));
  pluginPid = Number(fs.readFileSync(path.join(root, 'plugin.pid'), 'utf8'));
  pluginIdentity = identities.getProcessIdentity(pluginPid);
  checkpoint('plugin-ready', { pluginPid, pluginPort });
  assert.equal(pluginIdentity.parent, process.pid);
  if (mode === 'stop-rejection') ChildProcess.prototype.kill = function(signal) {
    if (this.pid === pluginPid && signal === 'SIGTERM') throw Error('Explicit original ChildProcess SIGTERM rejection');
    return originalKill.call(this, signal);
  };
  const express = createRequire(new URL('../../ui/package.json', import.meta.url))('express');
  const app = express(); app.use('/plugins', (await import('../../ui/server/routes/plugins.js')).default);
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const controller = new AbortController();
  const pending = fetch(`http://127.0.0.1:${server.address().port}/plugins/demo`, { method: 'DELETE', signal: controller.signal });
  // Observe rejection immediately when the real HTTP client disconnects.
  pending.catch(() => {});
  await Promise.race([wait('begin'), pending.then(async response => {
    if (!messages.some(message => message.event === 'begin')) throw Error('HTTP returned before begin: ' + JSON.stringify(await response.clone().json()));
  })]);
  if (mode === 'held-success') {
    await new Promise(resolve => setTimeout(resolve, 150));
    child.send({ command: 'inspect' }); const held = await wait('inspect');
    assert.equal(held.disposed, 0); assert.equal(held.begin, undefined);
    assert.match(held.heldCommand, /Original split command/);
    assert.equal(fs.existsSync(directory), true); assert.equal(fs.readFileSync(configPath, 'utf8'), configBefore);
    assert.equal(await (await fetch(`http://127.0.0.1:${pluginPort}`)).text(), 'original-split-delete');
    child.send({ command: 'release' }); await wait('released');
  }
  if (cancelled) {
    for (let turn = 0; !fs.existsSync(path.join(root, 'stopping')); turn++) {
      assert.ok(turn < 1000, 'Original stop boundary not reached');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    controller.abort(); await assert.rejects(pending, { name: 'AbortError' });
    await new Promise(resolve => setTimeout(resolve, 50));
    fs.writeFileSync(path.join(root, 'allow-stop'), '1');
    await wait('finish');
    for (let turn = 0; turn < 1000; turn++) {
      const db = new DatabaseSync(path.join(process.env.HOME, '.pilotdeck/plugin-runtime-owner.sqlite'));
      const owner = JSON.parse(db.prepare('SELECT value FROM owner WHERE id=1').get().value); db.close();
      if (owner.deletion.stage === 'released' || owner.state === 'result_unknown') break;
      assert.ok(turn < 999, 'Web completion not observed');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }
  const response = cancelled ? null : await pending; const body = cancelled ? null : await response.json();
  const success = ['success', 'held-success'].includes(mode);
  if (!cancelled) { assert.equal(response.status, success ? 200 : 503, JSON.stringify(body)); assert.equal(body.success, success); }
  const preserved = refused || mode === 'stop-rejection' || cancelled;
  assert.equal(fs.existsSync(directory), preserved);
  if (preserved) {
    assert.equal(fs.readFileSync(configPath, 'utf8'), configBefore);
    if (!cancelled) assert.equal(await (await fetch(`http://127.0.0.1:${pluginPort}`)).text(), 'original-split-delete');
  } else if (mode === 'config-failure') assert.equal(fs.readFileSync(configPath, 'utf8'), '{broken');
  else assert.deepEqual(JSON.parse(fs.readFileSync(configPath, 'utf8')), { other: { enabled: false } });
  const db = new DatabaseSync(path.join(process.env.HOME, '.pilotdeck/plugin-runtime-owner.sqlite'));
  const owner = JSON.parse(db.prepare('SELECT value FROM owner WHERE id=1').get().value); db.close();
  const completed = success || mode === 'cancelled';
  const expectedStage = completed ? 'released' : mode === 'lost-finish-ack' ? 'gateway_released'
    : mode === 'config-failure' ? 'mutating' : cancelled ? 'cancelled' : 'prepared';
  assert.equal(owner.identity.pid, process.pid); assert.equal(owner.state, completed ? 'active' : 'result_unknown');
  assert.equal(owner.deletion.stage, expectedStage);
  if (!completed) {
    if (body) assert.equal(body.code, 'result_unknown');
    await assert.rejects(withPluginRuntimeOperation('other', async () => {}), /unconfirmed/);
  }
  const authority = new DatabaseSync(path.join(process.env.HOME, '.pilotdeck/plugin-contribution-authority.sqlite'));
  const durableFences = authority.prepare('SELECT target FROM deletion_fences').all().length; authority.close();
  assert.equal(durableFences, incomplete ? 1 : 0);
  fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({ mode, status: response?.status ?? 'CLIENT_DISCONNECTED_NO_HTTP_RECEIPT',
    webPid: process.pid, gatewayIdentity, pluginIdentity, ownerStage: owner.deletion.stage, ownerState: owner.state,
    filesAbsent: !preserved, configurationKeyAbsent: !preserved && mode !== 'config-failure', durableFences }, null, 2));
} finally {
  checkpoint('cleanup-start');
  cancellation = undefined;
  const cleanupFailures = [];
  const settleCleanup = async (stage, action) => {
    try { return await action(); }
    catch (error) { cleanupFailures.push(error); checkpoint(stage + '-failed', { error: error.stack }); }
  };
  ChildProcess.prototype.kill = originalKill;
  // A failed observation must not skip another original owner's cleanup.
  // Release only the fixture's held SIGTERM gate; this is not plugin kill fallback.
  if (cancelled) fs.writeFileSync(path.join(root, 'allow-stop'), '1');
  if (server) await settleCleanup('http-close', () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  checkpoint('http-closed');
  try { await (await import('../../ui/server/utils/plugin-process-manager.js')).stopAllPlugins(); }
  catch (error) { cleanupError = error.message; if (mode !== 'stop-rejection') cleanupFailures.push(error); }
  if (pluginIdentity && identities.sameProcess(pluginIdentity, identities.getProcessIdentity(pluginPid))) {
    assert.equal(mode, 'stop-rejection', 'Only explicit stop rejection permits cleanup signal fallback');
    signalFallback = true; process.kill(pluginPid, 'SIGTERM');
    for (let turn = 0; turn < 100 && identities.sameProcess(pluginIdentity, identities.getProcessIdentity(pluginPid)); turn++) {
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
  checkpoint('plugins-stopped');
  if (child.connected) await settleCleanup('gateway-shutdown', async () => {
    child.send({ command: 'shutdown' }); checkpoint('shutdown-sent'); await wait('shutdown');
  });
  checkpoint('shutdown-acknowledged');
  const exit = await settleCleanup('gateway-exit', () => Promise.race([exited,
    new Promise((_, reject) => setTimeout(() => reject(Error('Gateway retained a handle')), 10000).unref())]));
  if (cleanupFailures.length) throw new AggregateError(cleanupFailures, 'Original owner cleanup did not confirm');
  assert.deepEqual(exit, { code: 0, signal: null });
  checkpoint('gateway-natural-exit');
  assert.equal(identities.sameProcess(pluginIdentity, identities.getProcessIdentity(pluginPid)), false);
  for (const port of [pluginPort, wirePort].filter(Boolean)) {
    const rebound = net.createServer();
    await new Promise((resolve, reject) => { rebound.once('error', reject); rebound.listen(port, '127.0.0.1', resolve); });
    await new Promise(resolve => rebound.close(resolve));
  }
  assert.equal(fs.readFileSync(path.join(root, 'exit-marker'), 'utf8').trim().split('\n').length, 1);
  const gateway = JSON.parse(fs.readFileSync(path.join(root, 'gateway-observations.json'), 'utf8'));
  assert.equal(gateway.disposed, 1); assert.equal(gateway.modelRequests, 0);
  if (refused) {
    assert.equal(gateway.disposedBeforeCleanup, 0); assert.equal(gateway.begin, 'result_unknown');
    assert.equal(gateway.finish, undefined);
  } else if (incomplete) {
    assert.equal(gateway.disposedBeforeCleanup, 1); assert.equal(gateway.begin, 'permitted');
    assert.equal(gateway.finish, cancelled ? 'result_unknown' : undefined); assert.match(gateway.cleanupError, /authority|unconfirmed/i);
  } else {
    assert.equal(gateway.disposedBeforeCleanup, 1); assert.equal(gateway.begin, 'permitted');
    assert.equal(gateway.finish, 'released'); assert.equal(gateway.admissionRestored, true);
  }
  assert.equal(Boolean(gateway.lostAck), mode === 'lost-finish-ack');
  assert.equal(signalFallback, mode === 'stop-rejection');
  fs.writeFileSync(path.join(root, 'cleanup.json'), JSON.stringify({ gatewayExit: exit, pluginAbsent: true,
    pluginExitOnce: true, pluginAndGatewayPortsRebound: true, modelRequests: 0,
    webCleanupError: cleanupError ?? null, gatewayCleanupError: gateway.cleanupError ?? null, signalFallback }, null, 2));
  checkpoint('cleanup-complete', { resources: process.getActiveResourcesInfo() });
  process.removeAllListeners('message');
  if (process.connected) process.disconnect();
}
