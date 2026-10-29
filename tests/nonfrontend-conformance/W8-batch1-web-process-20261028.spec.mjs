import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import WebSocket from 'ws';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {InProcessGateway} from '../../src/gateway/client/InProcessGateway.ts';
import {SessionRouter} from '../../src/gateway/SessionRouter.ts';
import {createGatewayPermissionHook} from '../../src/gateway/permission/createGatewayPermissionHook.ts';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, description) {
  const deadline = Date.now() + 7000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(30);
  }
  throw new Error(`Timed out: ${description}`);
}
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const close = server => new Promise(resolve => server.close(resolve));
function gate() {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};}

test('W8 batch1 launched Web Knowledge HTTP shutdown closes connected original route', async () => {
  const root = path.join(process.env.W8_ARTIFACT_ROOT, 'web-knowledge-http-process');
  fs.mkdirSync(root);
  const entered = gate(), upstreamClosed = gate(), clientClosed = gate(), timeline = [];
  let hold = false, child, ended, outcome, failure, stdout = '', stderr = '', request, modelRequests = 0;
  const catalog = {api_protocol: 'knowledge-core/v1', modules: {spaces: false}, operations: {}};
  const knowledge = http.createServer((req, res) => {
    assert.equal(req.url, '/api/km/config');
    if (!hold) {res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(catalog)); return;}
    timeline.push('upstream-admitted'); entered.resolve();
    res.once('close', () => {timeline.push('upstream-close'); upstreamClosed.resolve();});
  });
  await listen(knowledge);
  const gateway = new InProcessGateway(new SessionRouter({idleSweepIntervalMs: 0,
    createSession() {throw new Error('No agent session allowed in Knowledge HTTP fixture');}}));
  const runtime = await startGatewayServer({gateway, host: '127.0.0.1', port: 0, token: 'w8-knowledge-http-local-only'});
  const trap = http.createServer((_req, res) => {modelRequests++; res.writeHead(503); res.end();});
  await listen(trap);
  const reservation = net.createServer(); await listen(reservation);
  const port = reservation.address().port; await close(reservation);
  const configPath = path.join(root, 'config.json'), tokenPath = path.join(root, 'token');
  fs.writeFileSync(tokenPath, runtime.token);
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1, agent: {model: 'ollama/w8-no-call'},
    model: {providers: {ollama: {protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: {'w8-no-call': {}}}}},
    memory: {enabled: false}, telemetry: {enabled: false}, cron: {enabled: false}, alwaysOn: {enabled: false}, adapters: {},
    modules: {knowledge: {enabled: true, contract: 'knowledge-core/v1',
      endpoint: `http://127.0.0.1:${knowledge.address().port}`, pilotDeckUserId: '1'}}}));
  const env = {...process.env, PILOTDECK_CONFIG_PATH: configPath, DATABASE_PATH: path.join(root, 'auth.db'),
    HOST: '127.0.0.1', SERVER_PORT: String(port), PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_RUNTIME_SUPERVISED: '1',
    PILOTDECK_DISABLE_LOCAL_AUTH: '1', PILOTDECK_RUNTIME_CHECK_TEST_MODE: '1', PILOTDECK_TEST_NODE_VERSION: '22.23.1',
    PILOTDECK_GATEWAY_URL: runtime.wsUrl, PILOTDECK_GATEWAY_TOKEN_PATH: tokenPath};
  if (process.versions.node.startsWith('22.')) {
    delete env.PILOTDECK_RUNTIME_CHECK_TEST_MODE;
    delete env.PILOTDECK_TEST_NODE_VERSION;
  }
  const base = `http://127.0.0.1:${port}`;
  try {
    let published = false;
    child = spawn(process.execPath, ['--import', 'tsx', 'server/index.js'], {
      cwd: fileURLToPath(new URL('../../ui', import.meta.url)), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    child.on('message', message => {if (message?.type === 'pilotdeck:configuration-state') published = true;});
    child.stdout.on('data', bytes => {stdout += bytes;}); child.stderr.on('data', bytes => {stderr += bytes;});
    ended = new Promise(resolve => child.once('close', (code, signal) => {
      outcome = {code, signal}; timeline.push({type: 'web-close', outcome}); resolve(outcome);
    }));
    await until(async () => {
      assert.equal(child.exitCode, null, stderr);
      try {return (await (await fetch(base + '/health', {signal: AbortSignal.timeout(300)})).json()).status === 'ok' && published;} catch {return false;}
    }, 'actual Web Knowledge host ready');
    const normal = await fetch(base + '/api/modules/knowledge/core/configuration');
    assert.equal(normal.status, 200, await (normal.status === 200 ? Promise.resolve('ok') : normal.text()));
    assert.deepEqual(await normal.json(), catalog);
    hold = true;
    request = http.get(base + '/api/modules/knowledge/core/configuration');
    request.on('error', () => {});
    request.once('close', () => {timeline.push('client-close'); clientClosed.resolve();});
    await entered.promise;
    assert.equal(request.destroyed, false);
    timeline.push('sigterm-client-connected'); child.kill('SIGTERM');
    await Promise.race([upstreamClosed.promise, ended, delay(7000)]);
    assert(timeline.includes('upstream-close'), 'actual shutdown must abort original upstream HTTP connection');
    await until(() => outcome !== undefined, 'actual Web exits without fixture client disconnect');
    assert.deepEqual(await ended, {code: 0, signal: null});
    await clientClosed.promise;
    assert.equal(modelRequests, 0);
    await assert.rejects(fetch(base + '/health', {signal: AbortSignal.timeout(300)}));
    const rebound = net.createServer(); await listenAtPort(rebound, port); await close(rebound);
    timeline.push('port-rebound');
  } catch (error) {failure = error.stack; throw error;}
  finally {
    request?.destroy();
    if (child && child.exitCode === null && child.signalCode === null) {child.kill('SIGKILL'); await ended;}
    await runtime.close(); await gateway.disposeAsync(); await close(trap);
    await new Promise(resolve => {knowledge.close(resolve); knowledge.closeAllConnections();});
    fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({timeline, outcome, modelRequests,
      runtime: {actual: process.version, versionCheckTestMode: env.PILOTDECK_RUNTIME_CHECK_TEST_MODE === '1',
        advertisedTestVersion: env.PILOTDECK_TEST_NODE_VERSION ?? null},
      scope: 'Actual Web process and original mounted Knowledge route, real local HTTP upstream. Upstream socket-close only, not remote producer-finally acknowledgement.',
      failure: failure ?? null}, null, 2));
  }
});

test('W8 batch1 launched Web native terminal shutdown waits physical child cleanup', async () => {
  const root = path.join(process.env.W8_ARTIFACT_ROOT, 'web-native-terminal-process');
  fs.mkdirSync(root);
  const timeline = [], frames = [];
  const entered = path.join(root, 'cleanup-entered'), release = path.join(root, 'cleanup-release');
  let child, ended, socket, nativePid, stdout = '', stderr = '', outcome, failure, modelRequests = 0;
  const gateway = new InProcessGateway(new SessionRouter({idleSweepIntervalMs: 0,
    createSession() {throw new Error('No agent session allowed in native terminal fixture');}}));
  const runtime = await startGatewayServer({gateway, host: '127.0.0.1', port: 0, token: 'w8-native-terminal-local-only'});
  const trap = http.createServer((_request, response) => {modelRequests++; response.writeHead(503); response.end();});
  await listen(trap);
  const reservation = net.createServer(); await listen(reservation);
  const port = reservation.address().port; await close(reservation);
  const configPath = path.join(root, 'config.json'), tokenPath = path.join(root, 'token');
  fs.writeFileSync(tokenPath, runtime.token);
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1, agent: {model: 'ollama/w8-no-call'},
    model: {providers: {ollama: {protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: {'w8-no-call': {}}}}},
    memory: {enabled: false}, telemetry: {enabled: false}, cron: {enabled: false}, alwaysOn: {enabled: false}, adapters: {}}));
  const env = {...process.env, PILOTDECK_CONFIG_PATH: configPath, DATABASE_PATH: path.join(root, 'auth.db'),
    HOST: '127.0.0.1', SERVER_PORT: String(port), PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_RUNTIME_SUPERVISED: '1',
    PILOTDECK_DISABLE_LOCAL_AUTH: '1', PILOTDECK_RUNTIME_CHECK_TEST_MODE: '1', PILOTDECK_TEST_NODE_VERSION: '22.23.1',
    PILOTDECK_GATEWAY_URL: runtime.wsUrl, PILOTDECK_GATEWAY_TOKEN_PATH: tokenPath};
  const base = `http://127.0.0.1:${port}`;
  try {
    let published = false;
    child = spawn(process.execPath, ['--import', 'tsx', 'server/index.js'], {
      cwd: fileURLToPath(new URL('../../ui', import.meta.url)), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    child.on('message', message => {if (message?.type === 'pilotdeck:configuration-state') published = true;});
    child.stdout.on('data', bytes => {stdout += bytes;}); child.stderr.on('data', bytes => {stderr += bytes;});
    ended = new Promise(resolve => child.once('close', (code, signal) => {
      outcome = {code, signal}; timeline.push({type: 'web-close', outcome}); resolve(outcome);
    }));
    await until(async () => {
      assert.equal(child.exitCode, null, stderr);
      try {return (await (await fetch(base + '/health', {signal: AbortSignal.timeout(300)})).json()).status === 'ok' && published;} catch {return false;}
    }, 'actual Web terminal host ready');
    socket = new WebSocket(`ws://127.0.0.1:${port}/shell`);
    socket.on('error', () => {});
    await new Promise((resolve, reject) => {socket.once('open', resolve); socket.once('error', reject);});
    socket.on('message', bytes => frames.push(JSON.parse(bytes.toString())));
    const nativeScript = `const fs=require('node:fs');process.on('SIGHUP',()=>{fs.writeFileSync(${JSON.stringify(entered)},String(process.pid));});process.stdout.write('W8_NATIVE_PID='+process.pid+'\\n');setInterval(()=>{if(fs.existsSync(${JSON.stringify(release)}))process.exit(0);},20);`;
    const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
    const initialCommand = 'exec ' + quote(process.execPath) + ' -e ' + quote(nativeScript);
    socket.send(JSON.stringify({type: 'init', provider: 'plain-shell', isPlainShell: true,
      initialCommand, projectPath: root, sessionId: 'w8-native-terminal'}));
    await until(() => {
      const match = frames.filter(frame => frame.type === 'output').map(frame => frame.data).join('').match(/W8_NATIVE_PID=(\d+)/);
      if (match) nativePid = Number(match[1]);
      return nativePid !== undefined;
    }, 'native PTY child PID output through actual shell WebSocket');
    process.kill(nativePid, 0); timeline.push({type: 'native-ready', pid: nativePid});
    const socketClosed = new Promise(resolve => socket.once('close', (code, reason) => resolve({code, reason: reason.toString()})));
    child.kill('SIGTERM');
    await until(() => fs.existsSync(entered), 'original Web shutdown sends native PTY SIGHUP');
    assert.equal(Number(fs.readFileSync(entered, 'utf8')), nativePid);
    const heldAt = Date.now();
    await Promise.race([ended, delay(7000)]);
    process.kill(nativePid, 0);
    assert.equal(outcome, undefined, 'actual Web must wait while the original native PTY is still alive');
    timeline.push({type: 'held-native-cleanup', pid: nativePid, webAlive: true, nativeAlive: true,
      heldMs: Date.now() - heldAt});
    fs.writeFileSync(release, 'release');
    await until(() => outcome !== undefined, 'actual Web exits after native cleanup release');
    assert.deepEqual(await ended, {code: 0, signal: null});
    assert.throws(() => process.kill(nativePid, 0), {code: 'ESRCH'});
    assert.deepEqual(await socketClosed, {code: 1001, reason: 'Server shutting down'});
    await assert.rejects(fetch(base + '/health', {signal: AbortSignal.timeout(300)}));
    const rebound = net.createServer(); await listenAtPort(rebound, port); await close(rebound);
    assert.equal(modelRequests, 0);
    timeline.push({type: 'released-native-cleanup', nativeAbsent: true, webOutcome: outcome, portRebound: true});
  } catch (error) {failure = error.stack; throw error;}
  finally {
    fs.writeFileSync(release, 'cleanup');
    socket?.terminate();
    if (nativePid) {try {process.kill(nativePid, 'SIGKILL');} catch {}}
    if (child && child.exitCode === null && child.signalCode === null) {child.kill('SIGKILL'); await ended;}
    fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
    await runtime.close(); await gateway.disposeAsync(); await close(trap);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({timeline, frames, nativePid, modelRequests,
      runtime: {actual: process.version, versionCheckTestMode: true, advertisedTestVersion: env.PILOTDECK_TEST_NODE_VERSION},
      failure: failure ?? null}, null, 2));
  }
});

for (const shutdownOnly of [false, true, 'cancel-only']) {
test(shutdownOnly === 'cancel-only' ? 'W8 batch1 launched Web HTTP cancellation boundary retains remote cleanup counterexample'
  : shutdownOnly ? 'W8 batch1 launched Web live HTTP shutdown cancels admitted remote stream'
  : 'W8 batch1 launched Web HTTP shutdown joins original remote stream finally', async () => {
  const root = path.join(process.env.W8_ARTIFACT_ROOT, shutdownOnly ? 'web-live-http-process' : 'web-http-process');
  fs.mkdirSync(root);
  const entered = gate(), cleaning = gate(), release = gate(), finished = gate();
  const calls = [], principals = [], timeline = [];
  let finalized = false, cleaningEntered = false, modelRequests = 0, child, ended, stdout = '', stderr = '', failure;
  let reader;
  const abort = new AbortController();
  const gateway = new InProcessGateway(new SessionRouter({idleSweepIntervalMs: 0,
    createSession() {throw new Error('No agent session is allowed in HTTP-only fixture');}}));
  const runtime = await startGatewayServer({gateway, host: '127.0.0.1', port: 0,
    token: 'w8-http-process-local-only', publicHostCapabilities: principal => {
      principals.push(principal);
      return {operations: ['model_stream'], async call(operation, input, {signal}) {
        calls.push({operation, input});
        return {status: 200, headers: {'content-type': 'application/x-ndjson', 'x-request-id': 'process-original-request',
          'x-pilotdeck-model-id': 'process-original-model', 'x-pilotdeck-provider-id': 'process-original-provider'},
          body: (async function* () {
            try {
              yield {type: 'original', count: 0, complete: false};
              entered.resolve();
              if (!signal.aborted) await new Promise(resolve => signal.addEventListener('abort', resolve, {once: true}));
              timeline.push({type: 'original-upstream-abort'});
            } finally {
              cleaningEntered = true; cleaning.resolve(); timeline.push({type: 'original-finally-enter'});
              await release.promise;
              finalized = true; timeline.push({type: 'original-finally-complete'}); finished.resolve();
            }
          })()};
      }};
    }});
  const trap = http.createServer((_request, response) => {modelRequests++; response.writeHead(503); response.end();});
  await listen(trap);
  const reservation = net.createServer(); await listen(reservation);
  const port = reservation.address().port; await close(reservation);
  const configPath = path.join(root, 'config.json'), tokenPath = path.join(root, 'token');
  fs.writeFileSync(tokenPath, runtime.token);
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1, agent: {model: 'ollama/w8-no-call'},
    model: {providers: {ollama: {protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: {'w8-no-call': {}}}}},
    memory: {enabled: false}, telemetry: {enabled: false}, cron: {enabled: false}, alwaysOn: {enabled: false}, adapters: {},
    webui: {staffdeckCopy: {enabled: true, contract: 'staffdeck.enterprise-copy/v1', pilotDeckUserId: '1',
      tenantId: 'tenant', actorUserId: 'actor', targetAgentId: 'target'}}}));
  const env = {...process.env, PILOTDECK_CONFIG_PATH: configPath, DATABASE_PATH: path.join(root, 'auth.db'),
    HOST: '127.0.0.1', SERVER_PORT: String(port), PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_RUNTIME_SUPERVISED: '1',
    PILOTDECK_DISABLE_LOCAL_AUTH: '1', PILOTDECK_RUNTIME_CHECK_TEST_MODE: '1', PILOTDECK_TEST_NODE_VERSION: '22.23.1',
    PILOTDECK_GATEWAY_URL: runtime.wsUrl, PILOTDECK_GATEWAY_TOKEN_PATH: tokenPath};
  const base = `http://127.0.0.1:${port}`;
  try {
    let configurationPublished = false;
    child = spawn(process.execPath, ['--import', 'tsx', 'server/index.js'], {
      cwd: fileURLToPath(new URL('../../ui', import.meta.url)), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    child.on('message', message => {if (message?.type === 'pilotdeck:configuration-state') configurationPublished = true;});
    child.stdout.on('data', bytes => {stdout += bytes;}); child.stderr.on('data', bytes => {stderr += bytes;});
    let outcome;
    ended = new Promise(resolve => child.once('close', (code, signal) => {
      outcome = {code, signal}; timeline.push({type: 'web-process-close', outcome, originalFinallyComplete: finalized}); resolve(outcome);
    }));
    await until(async () => {
      assert.equal(child.exitCode, null, `Web exited before health: ${stderr}`);
      try {return (await (await fetch(base + '/health', {signal: AbortSignal.timeout(300)})).json()).status === 'ok' && configurationPublished;} catch {return false;}
    }, 'actual Web ready with configuration publication');
    const user = await (await fetch(base + '/api/auth/user')).json();
    assert.equal(String(user.user.id), '1');
    const response = await fetch(base + '/api/modules/host-capabilities/callback', {method: 'POST',
      headers: {'content-type': 'application/json'}, signal: abort.signal,
      body: JSON.stringify({operation: 'model_stream', input: {hold: true}})});
    assert.equal(response.status, 200, await (response.status === 200 ? Promise.resolve('ok') : response.text()));
    assert.equal(response.headers.get('x-request-id'), 'process-original-request');
    assert.equal(response.headers.get('x-pilotdeck-model-id'), 'process-original-model');
    assert.equal(response.headers.get('x-pilotdeck-provider-id'), 'process-original-provider');
    reader = response.body.getReader();
    assert.equal(new TextDecoder().decode((await reader.read()).value), '{"type":"original","count":0,"complete":false}\n');
    await entered.promise;
    let cancelledByShutdown;
    if (shutdownOnly) {
      timeline.push({type: 'sigterm-with-client-connected', originalFinallyComplete: finalized});
      child.kill('SIGTERM');
      const shutdownObservationStarted = Date.now();
      await Promise.race([cleaning.promise, ended, delay(7000)]);
      cancelledByShutdown = cleaningEntered;
      const listenerProbe = await new Promise(resolve => {
        const socket = net.connect(port, '127.0.0.1');
        socket.once('connect', () => {socket.destroy(); resolve('CONNECTED');});
        socket.once('error', error => resolve(error.code));
      });
      timeline.push({type: 'shutdown-before-fixture-abort', cancelledByShutdown,
        shutdownObservationMs: Date.now() - shutdownObservationStarted, listenerProbe,
        clientAborted: abort.signal.aborted, outcome: outcome ?? null,
        exitCode: child.exitCode, signalCode: child.signalCode, originalFinallyComplete: finalized});
      abort.abort(); await cleaning.promise;
      timeline.push({type: 'fixture-client-abort-completed'});
    } else {
      abort.abort(); await cleaning.promise;
    }
    assert.equal(finalized, false);
    if (!shutdownOnly) {
      timeline.push({type: 'sigterm', originalFinallyComplete: finalized}); child.kill('SIGTERM');
    }
    const heldObservationStarted = Date.now();
    await Promise.race([ended, delay(7000)]);
    const exitedWhileHeld = outcome !== undefined;
    timeline.push({type: 'held-finally-observation', exitedWhileHeld, outcome: outcome ?? null,
      heldObservationMs: Date.now() - heldObservationStarted,
      exitCode: child.exitCode, signalCode: child.signalCode, originalFinallyComplete: finalized});
    release.resolve(); await finished.promise;
    await until(() => outcome !== undefined, 'actual Web exits after explicit original finally release');
    assert.deepEqual(await ended, {code: 0, signal: null});
    await assert.rejects(fetch(base + '/health', {signal: AbortSignal.timeout(300)}));
    const rebound = net.createServer(); await listenAtPort(rebound, port); await close(rebound);
    timeline.push({type: 'listener-absent-port-rebound', port});
    assert.deepEqual(calls, [{operation: 'model_stream', input: {hold: true}}]);
    assert.equal(principals.length, 2);
    assert.ok(principals.every(row => row.pilotDeckUserId === '1' && row.tenantId === 'tenant' && row.actorUserId === 'actor' && row.agentId === 'target'));
    assert.equal(modelRequests, 0);
    if (shutdownOnly) assert.equal(cancelledByShutdown, true, 'actual Web shutdown must cancel admitted live remote HTTP work without requiring the client to disconnect');
    if (shutdownOnly === 'cancel-only') {
      assert.equal(exitedWhileHeld, true, 'observation must retain the separate unconfirmed remote cleanup gap');
    } else {
      assert.equal(exitedWhileHeld, false, 'actual Web must not acknowledge shutdown before the admitted original upstream finally completes');
    }
  } catch (error) {failure = error.stack; throw error;}
  finally {
    abort.abort(); release.resolve(); await reader?.cancel().catch(() => {});
    if (child && child.exitCode === null && child.signalCode === null) {child.kill('SIGKILL'); await ended;}
    fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
    await runtime.close(); await gateway.disposeAsync(); await close(trap);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({timeline, calls, principals, modelRequests,
      originalFinallyComplete: finalized, runtime: {actual: process.version, versionCheckTestMode: true,
        advertisedTestVersion: env.PILOTDECK_TEST_NODE_VERSION, sqliteCheckSkipped: false}, failure: failure ?? null}, null, 2));
  }
});
}

function listenAtPort(server, port) {
  return new Promise((resolve, reject) => {server.once('error', reject); server.listen(port, '127.0.0.1', resolve);});
}

const mixedResources = process.env.W8_MIXED_RESOURCES === '1';
test(mixedResources ? 'W8 batch1 launched Web mixed resources drain independently before restart'
  : 'W8 batch1 launched Web process retires browser and Gateway sockets across restart', async () => {
  const root = path.join(process.env.W8_ARTIFACT_ROOT, mixedResources ? 'web-mixed-resources' : 'web-process');
  fs.mkdirSync(root);
  const timeline = [], peers = new Set(), sockets = new Set(), browsers = new Set();
  const frameSets = new Map(), requested = gate(), inFinally = gate(), releaseFinally = gate();
  const controller = new AbortController(), permissionRules = [], aborts = [];
  const sessionKey = 'web:w8-process-permission', runId = 'w8-process-original-run';
  let gateway, permissionResult, finalized = false, nativeAborts = 0;
  const session = {sessionId: sessionKey, snapshot: () => ({messages: []}),
    abort() {nativeAborts++; controller.abort('original-native-abort');},
    async *submit(_input, options = {}) {
      const turnId = options.turnId;
      try {
        yield {type: 'input_accepted', sessionId: sessionKey, turnId, messages: []};
        const hook = createGatewayPermissionHook({sessionKey, bus: gateway.getPermissionBus(), permissionRules,
          emit(event) {const delivered = gateway.emitForSession(sessionKey, event); requested.resolve(event); return delivered;}});
        permissionResult = await hook({hookInput: {hookEventName: 'PermissionRequest', toolName: 'original-tool',
          toolCallId: 'original-process-tool', toolInput: {count: 0}}, signal: controller.signal});
        yield {type: 'turn_completed', sessionId: sessionKey, turnId, result: {type: 'aborted', stopReason: 'aborted_tools', usage: {},
          permissionDenials: [], turns: 1, startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:01.000Z'}};
      } finally {inFinally.resolve(); await releaseFinally.promise; finalized = true;}
    },
  };
  gateway = new InProcessGateway(new SessionRouter({idleSweepIntervalMs: 0, createSession: () => session}));
  const originalAbort = gateway.abortTurn.bind(gateway);
  gateway.abortTurn = async input => {aborts.push(input); return originalAbort(input);};
  let modelRequests = 0, child, ended, stdout = '', stderr = '';
  let nativeSocket, nativePid, knowledgeRequest, holdKnowledge = false;
  const nativeFrames = [], knowledgeEntered = gate(), knowledgeClosed = gate();
  const nativeEntered = path.join(root, 'native-cleanup-entered'), nativeRelease = path.join(root, 'native-cleanup-release');
  const catalog = {api_protocol: 'knowledge-core/v1', modules: {spaces: false}, operations: {}};
  const knowledge = mixedResources ? http.createServer((req, res) => {
    assert.equal(req.url, '/api/km/config');
    if (!holdKnowledge) {res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(catalog)); return;}
    timeline.push({type: 'knowledge-admitted'}); knowledgeEntered.resolve();
    res.once('close', () => {timeline.push({type: 'knowledge-upstream-close'}); knowledgeClosed.resolve();});
  }) : undefined;
  if (knowledge) await listen(knowledge);
  const trap = http.createServer((_request, response) => {modelRequests++; response.writeHead(503); response.end();});
  await listen(trap);
  const runtime = await startGatewayServer({gateway, host: '127.0.0.1', port: 0, token: 'w8-process-local-only'});
  const gatewayPort = Number(new URL(runtime.url).port);
  const proxy = net.createServer(socket => {
    const upstream = net.connect(gatewayPort, '127.0.0.1');
    peers.add(socket); sockets.add(socket); sockets.add(upstream);
    timeline.push({type: 'gateway-peer-open'});
    socket.pipe(upstream); upstream.pipe(socket);
    socket.on('error', () => upstream.destroy()); upstream.on('error', () => socket.destroy());
    socket.once('close', () => {peers.delete(socket); sockets.delete(socket); upstream.destroy(); timeline.push({type: 'gateway-peer-close'});});
    upstream.once('close', () => {sockets.delete(upstream); socket.destroy();});
  });
  await listen(proxy);
  const reservation = net.createServer(); await listen(reservation);
  const port = reservation.address().port; await close(reservation);
  const configPath = path.join(root, 'config.json'), tokenPath = path.join(root, 'token');
  fs.writeFileSync(tokenPath, runtime.token);
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1, agent: {model: 'ollama/w8-no-call'},
    model: {providers: {ollama: {protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: {'w8-no-call': {}}}}},
    memory: {enabled: false}, telemetry: {enabled: false}, cron: {enabled: false}, alwaysOn: {enabled: false}, adapters: {},
    ...(knowledge ? {modules: {knowledge: {enabled: true, contract: 'knowledge-core/v1',
      endpoint: `http://127.0.0.1:${knowledge.address().port}`, pilotDeckUserId: '1'}}} : {})}));
  const env = {...process.env, PILOTDECK_CONFIG_PATH: configPath, DATABASE_PATH: path.join(root, 'auth.db'),
    HOST: '127.0.0.1', SERVER_PORT: String(port), PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_RUNTIME_SUPERVISED: '1',
    PILOTDECK_RUNTIME_CHECK_TEST_MODE: '1', PILOTDECK_TEST_NODE_VERSION: '22.23.1',
    PILOTDECK_GATEWAY_URL: `ws://127.0.0.1:${proxy.address().port}/ws`, PILOTDECK_GATEWAY_TOKEN_PATH: tokenPath};
  if (mixedResources) {
    assert.equal(process.version, 'v22.23.1');
    env.PILOTDECK_DISABLE_LOCAL_AUTH = '1';
    delete env.PILOTDECK_RUNTIME_CHECK_TEST_MODE; delete env.PILOTDECK_TEST_NODE_VERSION;
  }
  const base = `http://127.0.0.1:${port}`;
  const connectBrowser = async () => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    browsers.add(socket);
    socket.on('error', () => {});
    await new Promise((resolve, reject) => {socket.once('open', resolve); socket.once('error', reject);});
    const frames = [];
    frameSets.set(socket, frames);
    socket.on('message', bytes => frames.push(JSON.parse(bytes.toString())));
    socket.send(JSON.stringify({type: 'get-session-activity'}));
    await until(() => frames.some(frame => frame.type === 'session-activity-snapshot'), 'actual browser activity reply');
    return socket;
  };
  let failure;
  try {
    let previousInstance;
    for (const phase of ['initial', 'restart']) {
      stdout = ''; stderr = '';
      let configurationPublished = false;
      child = spawn(process.execPath, ['--import', 'tsx', 'server/index.js'], {
        cwd: fileURLToPath(new URL('../../ui', import.meta.url)), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      });
      child.on('message', message => {if (message?.type === 'pilotdeck:configuration-state') configurationPublished = true;});
      child.stdout.on('data', bytes => {stdout += bytes;}); child.stderr.on('data', bytes => {stderr += bytes;});
      ended = new Promise(resolve => child.once('close', (code, signal) => resolve({code, signal})));
      let health;
      await until(async () => {
        assert.equal(child.exitCode, null, `Web exited before health: ${stderr}`);
        try {health = await (await fetch(base + '/health', {signal: AbortSignal.timeout(300)})).json();} catch {}
        return health?.status === 'ok' && configurationPublished;
      }, 'actual Web ready and post-watcher configuration publication');
      assert.equal(health.pid, child.pid);
      assert.notEqual(health.instanceId, previousInstance); previousInstance = health.instanceId;
      await until(() => peers.size === 1 && stdout.includes('[pilotdeck-bridge] connected'), 'actual Web Gateway connection');
      const first = await connectBrowser();
      let permissionRequest;
      if (phase === 'initial') {
        first.send(JSON.stringify({type: 'pilotdeck-command', command: 'Original permission waiting turn',
          options: {sessionId: sessionKey, runId, projectPath: process.env.TMPDIR}}));
        permissionRequest = await requested.promise;
        await until(() => frameSets.get(first).some(frame => frame.kind === 'permission_request' && frame.requestId === permissionRequest.requestId), 'original permission frame delivered through actual Web');
        assert.equal(gateway.getPermissionBus().hasPending(sessionKey, permissionRequest.requestId), true);
      }
      const firstClosed = new Promise(resolve => first.once('close', resolve)); first.close(); await firstClosed;
      const replacement = await connectBrowser();
      const replacementClosed = new Promise(resolve => replacement.once('close', (code, reason) => resolve({code, reason: reason.toString()})));
      let nativeClosed, knowledgeClientClosed;
      if (mixedResources && phase === 'initial') {
        assert.deepEqual(await (await fetch(base + '/api/modules/knowledge/core/configuration')).json(), catalog);
        nativeSocket = new WebSocket(`ws://127.0.0.1:${port}/shell`);
        nativeSocket.on('error', () => {});
        await new Promise((resolve, reject) => {nativeSocket.once('open', resolve); nativeSocket.once('error', reject);});
        nativeSocket.on('message', bytes => nativeFrames.push(JSON.parse(bytes.toString())));
        const script = `const fs=require('node:fs');process.on('SIGHUP',()=>fs.writeFileSync(${JSON.stringify(nativeEntered)},String(process.pid)));process.stdout.write('W8_MIXED_PID='+process.pid+'\\n');setInterval(()=>{if(fs.existsSync(${JSON.stringify(nativeRelease)}))process.exit(0);},20);`;
        const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
        nativeSocket.send(JSON.stringify({type: 'init', provider: 'plain-shell', isPlainShell: true,
          initialCommand: 'exec ' + quote(process.execPath) + ' -e ' + quote(script), projectPath: root, sessionId: 'w8-mixed-native'}));
        await until(() => {
          const match = nativeFrames.filter(frame => frame.type === 'output').map(frame => frame.data).join('').match(/W8_MIXED_PID=(\d+)/);
          if (match) nativePid = Number(match[1]);
          return nativePid !== undefined;
        }, 'mixed original native child ready');
        nativeClosed = new Promise(resolve => nativeSocket.once('close', (code, reason) => resolve({code, reason: reason.toString()})));
        holdKnowledge = true;
        knowledgeRequest = http.get(base + '/api/modules/knowledge/core/configuration');
        knowledgeRequest.on('error', () => {});
        knowledgeClientClosed = new Promise(resolve => knowledgeRequest.once('close', resolve));
        await knowledgeEntered.promise;
        assert.equal(knowledgeRequest.destroyed, false); process.kill(nativePid, 0);
        timeline.push({type: 'mixed-all-admitted', permissionPending: true, nativePid, knowledgeClientConnected: true});
      }
      child.kill('SIGTERM');
      const watchdog = setTimeout(() => child.kill('SIGKILL'), mixedResources ? 20000 : 7000);
      let outcome;
      try {
        if (phase === 'initial') {
        await inFinally.promise;
        assert.deepEqual(aborts, [{sessionKey, runId, reason: 'web_shutdown'}]);
        assert.equal(controller.signal.aborted, true);
        assert.equal(permissionResult.specific.decision.behavior, 'deny');
        assert.equal(gateway.getPermissionBus().hasPending(sessionKey, permissionRequest.requestId), false);
        assert.equal(permissionRules.length, 0); assert.equal(nativeAborts, 1);
        assert.equal(finalized, false);
        await delay(mixedResources ? 3500 : 100);
        assert.equal(child.exitCode, null, 'actual Web process must remain alive while admitted original stream cleanup is held');
        assert.equal(child.signalCode, null);
        assert.equal(peers.size, 1, 'shared Gateway transport must remain available through held original stream cleanup');
        if (mixedResources) {
          await knowledgeClosed.promise; await knowledgeClientClosed;
          process.kill(nativePid, 0);
          timeline.push({type: 'mixed-http-cancelled-chat-held', webAlive: true, nativeAlive: true, finalized});
        }
        timeline.push({type: 'active-permission-held-cleanup', permissionRequest, permissionResult, aborts,
          nativeAborts, processAliveWhileOriginalFinallyHeld: true, gatewayPeers: peers.size, originalFinallyComplete: finalized,
          submittedFrames: frameSets.get(first), replacementFrames: frameSets.get(replacement)});
        releaseFinally.resolve();
        await until(() => finalized, 'explicitly released original upstream finally');
        if (mixedResources) {
          await until(() => fs.existsSync(nativeEntered), 'mixed shutdown reaches original terminal SIGHUP');
          assert.equal(Number(fs.readFileSync(nativeEntered, 'utf8')), nativePid);
          await delay(3500); process.kill(nativePid, 0);
          assert.equal(child.exitCode, null); assert.equal(child.signalCode, null);
          timeline.push({type: 'mixed-chat-released-native-held', finalized, webAlive: true, nativeAlive: true});
          fs.writeFileSync(nativeRelease, 'release');
        }
        }
        outcome = await ended;
      } finally {clearTimeout(watchdog);}
      fs.writeFileSync(path.join(root, `${phase}.stdout.log`), stdout); fs.writeFileSync(path.join(root, `${phase}.stderr.log`), stderr);
      assert.deepEqual(outcome, {code: 0, signal: null});
      if (mixedResources && phase === 'initial') {
        assert.throws(() => process.kill(nativePid, 0), {code: 'ESRCH'});
        assert.deepEqual(await nativeClosed, {code: 1001, reason: 'Server shutting down'});
        holdKnowledge = false;
      }
      if (phase === 'initial') {
        timeline.push({type: 'active-permission-released-cleanup', originalFinallyComplete: finalized, outcome});
      }
      assert.deepEqual(await replacementClosed, {code: 1001, reason: 'Server shutting down'});
      await until(() => peers.size === 0, 'Web-owned Gateway peer closed before Gateway teardown');
      await assert.rejects(fetch(base + '/health', {signal: AbortSignal.timeout(300)}));
      const rebound = net.createServer(); await new Promise((resolve, reject) => {rebound.once('error', reject); rebound.listen(port, '127.0.0.1', resolve);}); await close(rebound);
      timeline.push({phase, health, outcome, browserClosed: true, gatewayPeers: peers.size, tcpRebound: true});
    }
    assert.equal(modelRequests, 0);
  } catch (error) {failure = error.stack; throw error;}
  finally {
    controller.abort(); releaseFinally.resolve();
    if (mixedResources) fs.writeFileSync(nativeRelease, 'cleanup');
    knowledgeRequest?.destroy(); nativeSocket?.terminate();
    if (nativePid) {try {process.kill(nativePid, 'SIGKILL');} catch {}}
    for (const socket of browsers) socket.terminate();
    if (child && child.exitCode === null && child.signalCode === null) {child.kill('SIGKILL'); await ended;}
    fs.writeFileSync(path.join(root, 'last.stdout.log'), stdout); fs.writeFileSync(path.join(root, 'last.stderr.log'), stderr);
    for (const socket of sockets) socket.destroy();
    await close(proxy); await runtime.close(); await gateway.disposeAsync(); await close(trap);
    if (knowledge) await new Promise(resolve => {knowledge.close(resolve); knowledge.closeAllConnections();});
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({timeline, modelRequests, nativePid, nativeFrames,
      runtime: {actual: process.version, versionCheckTestMode: env.PILOTDECK_RUNTIME_CHECK_TEST_MODE === '1', advertisedTestVersion: env.PILOTDECK_TEST_NODE_VERSION ?? null, sqliteCheckSkipped: false},
      failure: failure ?? null}, null, 2));
  }
});
