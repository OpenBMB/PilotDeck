import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {InProcessGateway} from '../../src/gateway/client/InProcessGateway.ts';
import {SessionRouter} from '../../src/gateway/SessionRouter.ts';
import {createGatewayPermissionHook} from '../../src/gateway/permission/createGatewayPermissionHook.ts';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';

function gate() {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};}

test('W8 batch1 permission drain cancels original waiting hook and joins exact stream cleanup', async () => {
  const controller = new AbortController(), requested = gate(), inFinally = gate(), releaseFinally = gate(), setup = gate();
  const sessionKey = 'web:w8-permission-drain', runId = 'original-permission-run';
  const permissionRules = [], aborts = [], frames = [];
  const refusalStarted = gate(), releaseRefusal = gate(), cancellationRefusal = new Error('original cancellation refused');
  let permissionResult, finalized = false, lateSubmissions = 0, nativeAborts = 0;
  let gateway;
  const session = {sessionId: sessionKey, snapshot: () => ({messages: []}),
    abort() {nativeAborts++; controller.abort('original-native-abort');},
    async *submit(_input, options = {}) {
      const turnId = options.turnId;
      try {
        yield {type: 'input_accepted', sessionId: sessionKey, turnId, messages: []};
        const hook = createGatewayPermissionHook({sessionKey, bus: gateway.getPermissionBus(), permissionRules,
          emit(event) {const delivered = gateway.emitForSession(sessionKey, event); requested.resolve(event); return delivered;}});
        permissionResult = await hook({hookInput: {hookEventName: 'PermissionRequest', toolName: 'original-tool', toolCallId: 'original-tool-call', toolInput: {count: 0}}, signal: controller.signal});
        yield {type: 'turn_completed', sessionId: sessionKey, turnId, result: {type: 'aborted', stopReason: 'aborted_tools', usage: {},
          permissionDenials: [], turns: 1, startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:01.000Z'}};
      } finally {inFinally.resolve(); await releaseFinally.promise; finalized = true;}
    },
  };
  const router = new SessionRouter({idleSweepIntervalMs: 0, createSession: () => session});
  gateway = new InProcessGateway(router);
  const originalAbort = gateway.abortTurn.bind(gateway);
  const abortRequested = gate();
  gateway.abortTurn = async input => {aborts.push(input); abortRequested.resolve(); return originalAbort(input);};
  const runtime = await startGatewayServer({host: '127.0.0.1', port: 0, token: 'w8-permission-local-only', gateway});
  process.env.PILOTDECK_GATEWAY_URL = runtime.wsUrl;
  const tokenFile = path.join(process.env.TMPDIR, 'permission-owned-token');
  fs.writeFileSync(tokenFile, runtime.token);
  process.env.PILOTDECK_GATEWAY_TOKEN_PATH = tokenFile;
  const {getPilotDeckGateway, runChatViaGateway, disposeGatewayChatOperations} = await import('../../ui/server/pilotdeck-bridge.js');
  const remote = await getPilotDeckGateway();
  let disconnected = false;
  remote.onDisconnect(() => {disconnected = true;});
  const running = runChatViaGateway('Original permission-blocked turn', {sessionId: sessionKey, runId, projectPath: process.env.TMPDIR},
    {send: frame => frames.push(frame)}, 'pilotdeck');
  const late = runChatViaGateway('Setup admitted before stop', {sessionId: 'web:w8-late-setup', runId: 'late-setup-run', projectPath: process.env.TMPDIR},
    {send() {}}, 'pilotdeck', {getGateway: async () => {await setup.promise; return {async *submitTurn() {lateSubmissions++; yield {type: 'turn_completed', finishReason: 'completed', usage: {}};}};}});
  const refusal = runChatViaGateway('Original refusing cancellation', {sessionId: 'web:w8-refusing-run', runId: 'original-refusing-run', projectPath: process.env.TMPDIR},
    {send() {}}, 'pilotdeck', {getGateway: async () => ({
      abortTurn(input) {assert.equal(input.runId, 'original-refusing-run'); throw cancellationRefusal;},
      async *submitTurn() {refusalStarted.resolve(); await releaseRefusal.promise; yield {type: 'turn_completed', finishReason: 'completed', usage: {}};},
    })});
  let draining;
  try {
    const request = await requested.promise;
    await refusalStarted.promise;
    assert.equal(gateway.getPermissionBus().hasPending(sessionKey, request.requestId), true);
    let settled = false;
    draining = disposeGatewayChatOperations();
    assert.equal(disposeGatewayChatOperations(), draining);
    draining.then(() => {settled = true;}, () => {settled = true;});
    await abortRequested.promise;
    assert.deepEqual(aborts, [{sessionKey, runId, reason: 'web_shutdown'}], 'shutdown must cancel the exact original owned run');
    await inFinally.promise;
    assert.equal(controller.signal.aborted, true);
    assert.equal(permissionResult.specific.decision.behavior, 'deny');
    assert.equal(gateway.getPermissionBus().hasPending(sessionKey, request.requestId), false);
    assert.equal(permissionRules.length, 0);
    assert.equal(finalized, false); assert.equal(settled, false, 'abort request is not stream cleanup confirmation');
    assert.equal(disconnected, false, 'original owned client must remain connected during admitted cleanup');
    setup.resolve(); await late;
    assert.equal(lateSubmissions, 0, 'late setup cannot submit a new upstream turn after stop');
    await assert.rejects(runChatViaGateway('late', {}, {send() {}}, 'pilotdeck', {getGateway() {assert.fail('late admission cannot connect');}}), /shutting down/);
    releaseFinally.resolve();
    const result = await running;
    await new Promise(setImmediate);
    assert.equal(settled, false, 'cancellation refusal cannot skip another admitted stream');
    releaseRefusal.resolve(); await refusal;
    await assert.rejects(draining, error => error instanceof AggregateError && error.errors.includes(cancellationRefusal));
    assert.equal(disconnected, true, 'Web must join physical close before original server teardown');
    assert.equal(result.sawTurnCompleted, true); assert.equal(finalized, true); assert.equal(nativeAborts, 1);
    assert.equal(frames.filter(frame => frame.kind === 'complete').length, 1);
    assert.equal(frames.find(frame => frame.kind === 'complete').aborted, true);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'permission-drain.json'), JSON.stringify({request,permissionResult,aborts,frames,result,finalized,nativeAborts,lateSubmissions,disconnected,
      limits: 'Actual original Web connectWithRetry/cache/transport owner,GatewayServer/GatewayWsClient/RemoteGateway loopback plus original Gateway/SessionRouter/AgentHandle/native permission hook/bus;AgentSession controlled,not real tool/provider/full server or exact upstream cleanup confirmation. Refusal fixture holds local drain while original finally is released;no claim remote completion waits upstream finally.'}, null, 2));
  } finally {
    controller.abort(); setup.resolve(); releaseFinally.resolve(); releaseRefusal.resolve();
    await Promise.allSettled([running, late, refusal, draining]);
    await runtime.close();
    await gateway.disposeAsync();
  }
});
