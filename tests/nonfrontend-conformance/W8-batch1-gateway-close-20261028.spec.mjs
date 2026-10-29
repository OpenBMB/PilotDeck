import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import test from 'node:test';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';

function gate() {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};}

test('W8 batch1 Gateway close observes failed authenticated setup TCP retirement before server teardown', async () => {
  const {createWebGatewayTransportOwner} = await import('../../ui/server/services/webGatewayTransportOwner.js');
  const owner = createWebGatewayTransportOwner(), opened = gate(), closed = gate();
  const sockets = new Set();
  let calls = 0, peerClosed = false;
  const runtime = await startGatewayServer({gateway: {describeServer() {calls++; return {};}}, host: '127.0.0.1', port: 0, token: 'w8-auth-refusal-local-only'});
  const port = Number(new URL(runtime.url).port);
  const proxy = net.createServer(socket => {
    const upstream = net.connect(port, '127.0.0.1');
    sockets.add(socket); sockets.add(upstream); opened.resolve();
    socket.pipe(upstream); upstream.pipe(socket);
    socket.on('error', () => upstream.destroy()); upstream.on('error', () => socket.destroy());
    socket.once('close', () => {peerClosed = true; sockets.delete(socket); upstream.destroy(); closed.resolve();});
    upstream.once('close', () => {sockets.delete(upstream); socket.destroy();});
  });
  await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve));
  try {
    const connecting = owner.connect({url: `ws://127.0.0.1:${proxy.address().port}/ws`, token: 'wrong-token', clientName: 'web'});
    const rejected = assert.rejects(connecting, /closed during hello|WebSocket closed/);
    await opened.promise; await rejected; await owner.disposeAsync();
    await closed.promise;
    assert.equal(peerClosed, true); assert.equal(calls, 0);
    await assert.rejects(owner.connect({url: runtime.wsUrl, token: runtime.token}), /shutting down/);
    assert.equal((await (await fetch(runtime.url + '/health')).json()).ok, true, 'Gateway remains alive after failed client peer retires');
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'failed-gateway-setup.json'), JSON.stringify({
      failedHelloRejected: true, actualPeerClosedBeforeGatewayTeardown: peerClosed, ownerDisposed: true, gatewayStillHealthy: true,
      calls, limit: 'Actual local authentication-refusal peer closure only;not every DNS/open/timeout/TLS failure or proof that owner dispose universally awaits failed setup physical close.'}, null, 2));
  } finally {
    for (const socket of sockets) socket.destroy();
    await owner.disposeAsync(); await new Promise(resolve => proxy.close(resolve)); await runtime.close();
  }
});

test('W8 batch1 Gateway close owns successful and late public client connections', async () => {
  const {createWebGatewayTransportOwner} = await import('../../ui/server/services/webGatewayTransportOwner.js');
  const owner = createWebGatewayTransportOwner();
  const runtime = await startGatewayServer({gateway: {describeServer: () => ({})}, host: '127.0.0.1', port: 0, token: 'w8-owned-local-only'});
  let disconnected = false, replacedDisconnected = false;
  try {
    await assert.rejects(owner.connect({url: runtime.wsUrl, token: 'wrong-token', clientName: 'web'}));
    const replaced = await owner.connect({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
    replaced.onDisconnect(() => {replacedDisconnected = true;});
    const gateway = await owner.connect({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
    gateway.onDisconnect(() => {disconnected = true;});
    assert.deepEqual(await gateway.describeServer(), {});
    const stopping = owner.disposeAsync();
    assert.equal(owner.disposeAsync(), stopping);
    await stopping;
    assert.equal(disconnected, true, 'must observe physical client close before server teardown');
    assert.equal(replacedDisconnected, true, 'a replacement cannot orphan an earlier owned connection');
    await assert.rejects(owner.connect({url: runtime.wsUrl, token: runtime.token}), /shutting down/);
    const lateOwner = createWebGatewayTransportOwner();
    const late = lateOwner.connect({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
    const lateStopped = lateOwner.disposeAsync();
    await assert.rejects(late, /shutting down/);
    await lateStopped;
  } finally {await owner.disposeAsync(); await runtime.close();}
});

test('W8 batch1 Gateway close follows admitted stream drain even after cancellation refusal', async () => {
  const runtime = await startGatewayServer({gateway: {describeServer: () => ({})}, host: '127.0.0.1', port: 0, token: 'w8-bridge-owned-local-only'});
  process.env.PILOTDECK_GATEWAY_URL = runtime.wsUrl;
  const tokenFile = path.join(process.env.TMPDIR, 'gateway-owned-token');
  fs.writeFileSync(tokenFile, runtime.token);
  process.env.PILOTDECK_GATEWAY_TOKEN_PATH = tokenFile;
  const {getPilotDeckGateway, runChatViaGateway, disposeGatewayChatOperations} = await import('../../ui/server/pilotdeck-bridge.js');
  const started = gate(), release = gate(), externalDrain = gate(), failure = new Error('original abort refusal');
  let running, draining, disconnected = false;
  try {
    const gateway = await getPilotDeckGateway();
    gateway.onDisconnect(() => {disconnected = true;});
    running = runChatViaGateway('held', {sessionId: 'web:w8-owned-close', projectPath: process.env.TMPDIR}, {send() {}}, 'pilotdeck', {getGateway: async () => ({
      abortTurn() {throw failure;},
      async *submitTurn() {started.resolve(); await release.promise; yield {type: 'turn_completed', finishReason: 'completed', usage: {}};},
    })});
    await started.promise;
    draining = disposeGatewayChatOperations({beforeTransportClose: externalDrain.promise});
    draining.catch(() => {});
    await new Promise(setImmediate);
    assert.equal(disconnected, false, 'admitted stream must finish before transport closes');
    release.resolve(); await running;
    assert.deepEqual(await gateway.describeServer(), {}, 'shared RPC must remain usable until outer owners finish');
    assert.equal(disconnected, false, 'HTTP and outer chat owners must finish before transport close');
    externalDrain.resolve();
    await assert.rejects(draining, error => error instanceof AggregateError && error.errors.includes(failure));
    assert.equal(disconnected, true, 'cancellation rejection must still join physical close');
    await assert.rejects(getPilotDeckGateway(), /shutting down/, 'retired cached Gateway must not be returned');
  } finally {release.resolve(); externalDrain.resolve(); await Promise.allSettled([running, draining]); await runtime.close();}
});
