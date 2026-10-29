import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import {InProcessGateway} from '../../src/gateway/client/InProcessGateway.ts';
import {SessionRouter} from '../../src/gateway/SessionRouter.ts';
import {GatewayUserDialogChannel} from '../../src/gateway/user-dialog/GatewayUserDialogChannel.ts';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../src/gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '../../src/gateway/client/RemoteGateway.ts';
import {createWebChatRequestOwner} from '../../ui/server/services/webChatRequestOwner.js';
import * as bridge from '../../ui/server/pilotdeck-bridge.js';

async function fixture(kind) {
  const sessionKey = `web:dialog-${kind}`;
  const gateway = new InProcessGateway(new SessionRouter({idleSweepIntervalMs: 0,
    createSession: () => assert.fail('dialog commands must not create another session')}));
  const controller = new AbortController();
  let publish;
  const published = new Promise(resolve => {publish = resolve;});
  const events = [];
  const channel = new GatewayUserDialogChannel({sessionKey, projectKey: '/original-project',
    bus: gateway.getUserDialogBus(), emit(event) {events.push(event); if (event.type === 'user_dialog_request') publish(event);}});
  const input = {toolCallId: 'original-tool', toolName: `request_user_${kind}`, prompt: 'Original prompt', signal: controller.signal};
  const answer = kind === 'input' ? channel.requestInput({...input, placeholder: 'original placeholder', allowEmpty: true})
    : kind === 'select' ? channel.requestSelect({...input, choices: [{value: 'original', label: 'Original'}], defaultValue: 'original'})
    : kind === 'confirm' ? channel.requestConfirm({...input, defaultValue: false, confirmLabel: 'Proceed', cancelLabel: 'Cancel'})
    : channel.requestForm({...input, schema: {type: 'object', properties: {value: {type: 'string'}}, required: ['value']}});
  const event = await published;
  const command = (type, fields = {}) => bridge.userDialogCommandViaGateway({type, sessionId: sessionKey,
    projectKey: '/original-project', requestId: event.requestId, ...fields}, {getGateway: async () => gateway});
  return {sessionKey, gateway, controller, events, event, answer, command};
}

for (const kind of ['input', 'select', 'confirm', 'form']) {
  test(`W8 batch1 user dialog ${kind} keeps original wait lease and owner handoff`, async () => {
    const f = await fixture(kind);
    try {
      const before = structuredClone(f.event);
      const frames = bridge.gatewayEventToFrames(f.event, f.sessionKey, 'pilotdeck');
      assert.equal(frames.length, 1, 'generic dialog must not disappear at Web projection');
      assert.equal(frames[0].type, 'user-dialog-request');
      assert.equal(frames[0].kind, undefined, 'generic dialog is not transcript or permission data');
      assert.deepEqual(frames[0].request, f.event);
      assert.equal(frames[0].request.wait.operationId, 'original-tool');
      const delivered = [];
      bridge.createAlwaysOnTurnEventForwarder((session, frame) => delivered.push(frame))('always-on:turn-event',
        {sessionKey: f.sessionKey, channelKey: 'web', event: f.event});
      assert.deepEqual(delivered.find(x => x.type === 'user-dialog-request').request, f.event);
      const listed = await f.command('user-dialog-list');
      assert.equal(listed.dialogs.length, 1);
      assert.deepEqual(listed.dialogs[0].wait, f.event.wait);
      const claim = await f.command('user-dialog-claim', {ttlMs: 1000});
      assert.equal(claim.claimed, true);
      assert.equal((await f.command('user-dialog-claim')).reason, 'claimed');
      assert.equal((await f.command('user-dialog-list')).dialogs[0].lease.leaseId, undefined);
      const value = kind === 'confirm' ? false : kind === 'form' ? {value: 'original'} : 'original';
      const fields = {wait: f.event.wait, leaseId: claim.leaseId, result: {behavior: 'answered', value}};
      await assert.rejects(f.command('user-dialog-respond', {...fields, wait: {...f.event.wait, generation: 'stale'}}),
        {code: 'USER_DIALOG_IDENTITY_MISMATCH'});
      await assert.rejects(f.command('user-dialog-respond', {...fields, leaseId: 'stale'}), {code: 'USER_DIALOG_LEASE_REQUIRED'});
      assert.equal((await f.command('user-dialog-release', {leaseId: 'stale'})).released, false);
      assert.equal((await f.command('user-dialog-release', {leaseId: claim.leaseId})).released, true);
      const renewed = await f.command('user-dialog-claim');
      fields.leaseId = renewed.leaseId;
      const receipt = await f.command('user-dialog-respond', fields);
      assert.equal(receipt.delivered, true);
      assert.equal(receipt.confirmation.waitId, f.event.requestId);
      assert.equal(receipt.confirmation.generation, f.event.wait.generation);
      assert.equal(receipt.confirmation.handoff, 'confirmed');
      assert.equal(receipt.confirmation.consumption, 'unavailable');
      assert.deepEqual(await f.answer, {type: 'answered', value});
      assert.deepEqual(await f.command('user-dialog-respond', fields), receipt);
      assert.deepEqual((await f.command('user-dialog-list')).dialogs, []);
      assert.deepEqual(f.event, before);
      fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, `user-dialog-${kind}.json`), JSON.stringify({
        event: f.event, frames, listed, claim, receipt,
        limits: 'Original channel/bus/Gateway methods with actual waiting Promise;controlled Web/AlwaysOn sinks,no renderer or full submitTurn.',
      }, null, 2));
    } finally {f.controller.abort(); await f.answer; await f.gateway.disposeAsync();}
  });
}

test('W8 batch1 user dialog original Web command preserves rejected receipt and native cancellation', async () => {
  const f = await fixture('input');
  try {
    const file = fs.readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
    const ast = ts.createSourceFile('index.js', file, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const source = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'handleChatConnection').getText(ast);
    const callbacks = new Map(), frames = [], watched = [];
    const ws = {on(name, callback) {callbacks.set(name, callback);}};
    const context = vm.createContext({console: {log() {}, error() {}}, connectedClients: new Set(),
      webSocketSends: {isDisposed: false}, webChatRequests: createWebChatRequestOwner(),
      WebSocketWriter: class {send(frame) {frames.push(frame);}}, broadcastChatFrame() {}, normalizeSessionId: x => x,
      sessionWatchRegistry: {watch(session) {watched.push(session);}},
      userDialogCommandViaGateway: data => bridge.userDialogCommandViaGateway(data, {getGateway: async () => f.gateway}),
      createNormalizedMessage: fields => fields, logUiServerCatch() {},
    });
    vm.runInContext(source + '\nglobalThis.connect = handleChatConnection;', context);
    context.connect(ws, {user: {id: 'original-user'}});
    const send = fields => callbacks.get('message')(JSON.stringify({sessionId: f.sessionKey, projectKey: '/original-project',
      requestId: f.event.requestId, ...fields}));
    await send({type: 'user-dialog-list'});
    assert.equal(frames.at(-1)?.type, 'user-dialog-list-result');
    assert.equal(frames.at(-1).result.dialogs[0].requestId, f.event.requestId);
    await send({type: 'user-dialog-respond', wait: {...f.event.wait, generation: 'stale'}, result: {behavior: 'answered', value: 'value'}});
    assert.equal(frames.at(-1).error.code, 'USER_DIALOG_IDENTITY_MISMATCH');
    assert.equal(f.gateway.getUserDialogBus().pendingCount(f.sessionKey), 1);
    f.controller.abort();
    assert.deepEqual(await f.answer, {type: 'cancelled', reason: 'aborted'});
    const cancelled = f.events.find(e => e.type === 'user_dialog_cancelled');
    assert.deepEqual(bridge.gatewayEventToFrames(cancelled, f.sessionKey, 'pilotdeck')[0].cancellation, cancelled);
    await send({type: 'user-dialog-respond', wait: f.event.wait, result: {behavior: 'answered', value: 'value'}});
    assert.equal(frames.at(-1).result.delivered, false);
    assert.equal(frames.some(x => ['complete', 'permission_cancelled'].includes(x.kind)), false);
  } finally {f.controller.abort(); await f.answer; await f.gateway.disposeAsync();}
});

test('W8 batch1 user dialog traverses actual Gateway RPC and preserves recovered terminal records', async () => {
  const f = await fixture('input');
  // A supplied recovery port is explicit: no new turn or durable storage is
  // inferred from the RPC carrying an original terminal DTO/receipt.
  const recovered = {type: 'user_dialog_terminated', request: structuredClone(f.event),
    reason: 'gateway_restarted', terminatedAt: '2026-10-28T00:00:00.000Z', recovery: 'next_turn_context'};
  const calls = [];
  const methods = ['listUserDialogs', 'claimUserDialog', 'releaseUserDialog', 'respondUserDialog'];
  const gateway = Object.fromEntries(methods.map(method => [method, input => {
    calls.push({method, input});
    if (input.sessionKey === 'web:recovered-dialog') {
      if (method === 'listUserDialogs') return {dialogs: [recovered]};
      if (method === 'respondUserDialog') return {delivered: true, recovered: true, reason: 'gateway_restarted',
        confirmation: {id: 'original-confirmation', waitId: f.event.requestId, generation: f.event.wait.generation,
          accepted: true, level: 'durable-context', handoff: 'confirmed', consumption: 'unavailable'}};
    }
    return f.gateway[method](input);
  }]));
  const runtime = await startGatewayServer({host: '127.0.0.1', port: 0, token: 'w8-dialog-local-only',
    gateway: {...gateway, describeServer: () => ({}), disconnectInteraction: async () => ({preserveTurn: true})}});
  const client = new GatewayWsClient({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
  try {
    await client.connect();
    const remote = new RemoteGateway(client);
    const command = data => bridge.userDialogCommandViaGateway(data, {getGateway: async () => remote});
    const base = {sessionId: f.sessionKey, projectKey: '/original-project', requestId: f.event.requestId};
    assert.deepEqual((await command({...base, type: 'user-dialog-list'})).dialogs[0].wait, f.event.wait);
    const claimed = await command({...base, type: 'user-dialog-claim'});
    assert.equal(claimed.claimed, true);
    const receipt = await command({...base, type: 'user-dialog-respond', wait: f.event.wait,
      leaseId: claimed.leaseId, result: {behavior: 'answered', value: 'RPC answer'}});
    assert.equal(receipt.confirmation.generation, f.event.wait.generation);
    assert.deepEqual(await f.answer, {type: 'answered', value: 'RPC answer'});
    const terminal = await command({...base, sessionId: 'web:recovered-dialog', type: 'user-dialog-list'});
    assert.deepEqual(terminal.dialogs, [recovered]);
    const recoveryReceipt = await command({...base, sessionId: 'web:recovered-dialog', type: 'user-dialog-respond',
      wait: f.event.wait, result: {behavior: 'answered', value: 'later context'}});
    assert.equal(recoveryReceipt.recovered, true);
    assert.equal(recoveryReceipt.confirmation.level, 'durable-context');
    assert.equal(recoveryReceipt.confirmation.consumption, 'unavailable');
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'user-dialog-rpc.json'), JSON.stringify({calls, terminal, recoveryReceipt,
      limits: 'Actual GatewayServer/GatewayWsClient/RemoteGateway RPC;live commands bind actual original bus/channel. Recovery DTO/receipt supplied by controlled port;no durable journal write or next-turn consumption proof.',
    }, null, 2));
  } finally {client.close(); await runtime.close(); f.controller.abort(); await f.answer; await f.gateway.disposeAsync();}
});

test('W8 batch1 user dialog reconnect uses current list instead of replaying a settled wait', async () => {
  const f = await fixture('input');
  try {
    const receipt = await f.command('user-dialog-respond', {wait: f.event.wait, result: {behavior: 'answered', value: 'original answer'}});
    assert.equal(receipt.delivered, true);
    await f.answer;
    const frames = [];
    await bridge.reconnectBridgeInteraction({gateway: {
      reconnectInteraction: async () => ({outcome: 'reconnected', requests: []}),
      getActiveTurnSnapshot: async () => ({active: true, runId: 'original-run', events: [f.event]}),
    }, state: {sessionKey: f.sessionKey}, previousBinding: {connectionId: 'original-binding', generation: 1},
      writer: {send: frame => frames.push(frame)}, schedulePolling: false});
    assert.equal(frames.some(frame => frame.type === 'user-dialog-request'), false,
      'historical snapshot cannot re-open an already settled original wait');
    assert.deepEqual((await f.command('user-dialog-list')).dialogs, []);
  } finally {f.controller.abort(); await f.answer; await f.gateway.disposeAsync();}
});

test('W8 batch1 user dialog session activity cannot reopen an original settled wait', async () => {
  const f = await fixture('input');
  try {
    const receipt = await f.command('user-dialog-respond', {wait: f.event.wait, result: {behavior: 'answered', value: 'original answer'}});
    assert.equal(receipt.delivered, true);
    await f.answer;
    assert.deepEqual((await f.command('user-dialog-list')).dialogs, []);
    const text = fs.readFileSync(new URL('../../ui/server/pilotdeck-bridge.js', import.meta.url), 'utf8');
    const ast = ts.createSourceFile('bridge.js', text, ts.ScriptTarget.Latest, true);
    const declaration = ast.statements.find(node => node.name?.text === 'getSessionActivityViaGateway');
    const snapshot = {active: true, runId: 'original-run', events: [f.event,
      {type: 'assistant_text_delta', runId: 'original-run', text: 'Original transcript'}]};
    const context = vm.createContext({sessionState: new Map(), console,
      isPilotDeckSessionKey: () => true, ensureGateway: async () => ({getActiveTurnSnapshot: async () => snapshot}),
      reconnectActiveInteractionsAfterGatewayReconnect: async () => {}, gatewayEventToFrames: bridge.gatewayEventToFrames,
      getFallbackSessionActivity: () => assert.fail('valid snapshot must remain authoritative')});
    vm.runInContext(declaration.getText(ast).replace(/^export /, '') + '\nglobalThis.read = getSessionActivityViaGateway;', context);
    const result = await context.read(f.sessionKey);
    assert.equal(result.isProcessing, true);
    assert.equal(result.activeRunId, 'original-run');
    assert.equal(result.activeTurnMessages.some(frame => frame.type === 'user-dialog-request' || frame.type === 'user-dialog-cancelled'), false);
    assert.equal(result.activeTurnMessages.length, 1);
    assert.equal(result.activeTurnMessages[0].content, 'Original transcript');
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'user-dialog-status.json'), JSON.stringify({snapshot, result, receipt,
      originalFunctionBody: true, originalDialogChannel: true, controlledGatewaySnapshot: true}, null, 2));
  } finally {f.controller.abort(); await f.answer; await f.gateway.disposeAsync();}
});

test('W8 batch1 user dialog admitted command joins original bridge shutdown', async () => {
  let finish, entered;
  const held = new Promise(resolve => {finish = resolve;});
  const started = new Promise(resolve => {entered = resolve;});
  const result = {dialogs: []};
  const pending = bridge.userDialogCommandViaGateway({type: 'user-dialog-list', sessionId: 'original-session'}, {
    getGateway: async () => ({listUserDialogs: async () => {entered(); await held; return result;}}),
  });
  await started;
  let settled = false;
  const draining = bridge.disposeGatewayChatOperations();
  draining.then(() => {settled = true;});
  try {
    await new Promise(setImmediate);
    assert.equal(settled, false);
    await assert.rejects(bridge.userDialogCommandViaGateway({type: 'user-dialog-list', sessionId: 'late'}, {
      getGateway() {assert.fail('shutdown must refuse new dialog command');},
    }), {code: 'WEB_SHUTTING_DOWN'});
  } finally {finish();}
  assert.deepEqual(await pending, result);
  await draining;
});
