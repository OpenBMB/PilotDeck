import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const candidate = process.env.W6_CANDIDATE_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, file.replace(/\.js$/, '.ts'))));
const {ChainModel, createChainFixture, gate, toolResponse} = await load('tests/sdk/E-phase2-chain-fixture.js');
const {createGatewayTurnExecution} = await load('src/agent/runtime/GatewayTurnExecution.js');
const {AgentSessionEventRecorder} = await load('src/agent/session/AgentSessionEventRecorder.js');
const {readAgentProjectSessionPersistence} = await load('src/session/storage/ProjectSessionStorage.js');
const entered = gate(), release = gate();
const original = AgentSessionEventRecorder.prototype.recordPermissionCompleted;
let held = false, completions = 0;
AgentSessionEventRecorder.prototype.recordPermissionCompleted = async function(...args) {
  completions++;
  if (!held) { held = true; entered.resolve(); await release.promise; }
  return original.apply(this, args);
};
let requestTool = true;
const model = new ChainModel(async function* () {
  if (requestTool) { requestTool = false; yield* toolResponse('write_file', {file_path: 'must-not-exist.txt', content: 'denied'}); }
  else { yield {type: 'text_delta', text: 'Permission denied.'}; yield {type: 'message_end', finishReason: 'stop'}; }
});
const fixture = await createChainFixture('W6-stale-permission', model);
const sessionKey = 'W6:stale-permission';
const runs = [], events = [];
const binding1 = {connectionId: 'old-connection', generation: 1};
const binding2 = {connectionId: 'replacement-connection', generation: 2};
const start = (binding, id) => {
  const requested = gate(); let request;
  const run = createGatewayTurnExecution({gateway: fixture.local.gateway,
    input: {sessionKey, projectKey: fixture.root, workspaceCwd: fixture.root, channelKey: 'test',
      runId: id, message: 'Request denied file write', mode: 'default', canPrompt: true, interactionBinding: binding},
    onEvent(event) { events.push({run: id, type: event.type}); if (event.type === 'permission_request') { request = structuredClone(event); requested.resolve(); } },
  });
  runs.push(run);
  return {run, async waiting() {
    await Promise.race([requested.promise, run.finished.then(result => { throw new Error('Finished before permission: ' + JSON.stringify(result)); })]);
    assert(request); return request;
  }};
};
try {
  await fixture.local.ready;
  const first = start(binding1, 'stale-permission-old');
  const old = await first.waiting();
  const denied = await fixture.local.gateway.permissionDecide({sessionKey, requestId: old.requestId,
    decision: 'deny', remember: false, interactionBinding: binding1});
  assert.deepEqual(denied, {delivered: true});
  await entered.promise;
  assert.equal(fixture.effects.writes, 0);
  let closed = false;
  const closing = fixture.local.gateway.closeSession({sessionKey, reason: 'replacement'}).then(() => { closed = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(closed, false, 'Original session close must await admitted permission persistence');
  release.resolve();
  await closing; await first.run.finished;
  assert.equal(completions, 1);
  assert.equal(fixture.effects.writes, 0);
  const before = await readAgentProjectSessionPersistence({projectRoot: fixture.root, pilotHome: fixture.pilotHome, sessionId: sessionKey});
  const oldCompleted = before.entries.filter(entry => entry.type === 'permission_completed');
  assert.equal(oldCompleted.length, 1);
  requestTool = true;
  const next = start(binding2, 'stale-permission-replacement');
  const current = await next.waiting();
  assert.notEqual(current.requestId, old.requestId);
  const staleOriginal = await fixture.local.gateway.permissionDecide({sessionKey, requestId: old.requestId,
    decision: 'allow', remember: false, interactionBinding: binding1});
  const staleForCurrent = await fixture.local.gateway.permissionDecide({sessionKey, requestId: current.requestId,
    decision: 'allow', remember: false, interactionBinding: binding1});
  assert.deepEqual(staleOriginal, {delivered: false});
  assert.deepEqual(staleForCurrent, {delivered: false});
  const staleDisconnect = fixture.local.gateway.disconnectInteraction({sessionKey, binding: binding1});
  assert.equal(staleDisconnect.disconnected, false);
  const disconnect = fixture.local.gateway.disconnectInteraction({sessionKey, binding: binding2});
  assert.deepEqual(disconnect, {disconnected: true, preserveTurn: true});
  assert.equal((await fixture.local.gateway.listPermissions({sessionKey})).requests.length, 1);
  const binding3 = {connectionId: 'reconnected', generation: 3};
  const reconnected = fixture.local.gateway.reconnectInteraction({sessionKey, previousBinding: binding2, nextBinding: binding3});
  assert.equal(reconnected.outcome, 'reconnected');
  assert.deepEqual(await fixture.local.gateway.permissionDecide({sessionKey, requestId: current.requestId,
    decision: 'deny', remember: false, interactionBinding: binding3}), {delivered: true});
  await next.run.finished;
  await fixture.local.gateway.closeSession({sessionKey, reason: 'complete'});
  assert.equal((await fixture.local.gateway.listPermissions({sessionKey})).requests.length, 0);
  assert.equal(fixture.effects.writes, 0);
  assert.equal(completions, 2);
  const after = await readAgentProjectSessionPersistence({projectRoot: fixture.root, pilotHome: fixture.pilotHome, sessionId: sessionKey});
  const completed = after.entries.filter(entry => entry.type === 'permission_completed');
  assert.equal(completed.length, 2);
  assert.equal(new Set(completed.map(entry => entry.entryId)).size, 2);
  for (const workspace of fixture.workspaces) await assert.rejects(fs.access(path.join(workspace, 'must-not-exist.txt')), {code: 'ENOENT'});
  const observation = {candidate: '3b053e5824f8d22fef7b367c14c34bb3c1901ad6', originalClause: 'permission/LIFE/remaining',
    actualLocalGateway: true, model: 'controlled ChainModel; no real provider', executionWorld: 'original fixture native Node execution provider',
    delayedOriginalPermissionCompletion: true, closeWaited: true, oldCompletedBeforeReplacement: oldCompleted.length,
    staleOriginal, staleForCurrent, staleDisconnect, disconnect, reconnectedOutcome: reconnected.outcome,
    permissionCompletions: completed.map(entry => ({entryId: entry.entryId, type: entry.type, sessionId: entry.sessionId})),
    writes: fixture.effects.writes, executionDisposalsBeforeFinalFixtureClose: fixture.effects.disposals,
    events, providerRequests: 0, syntheticPermissionBusRegistration: false, sourcePatch: false,
    faultInjection: 'Test delays original recorder method in process; original method still persists authoritative event once.'};
  await fs.writeFile(path.join(process.env.W6_ARTIFACT_ROOT, 'observations.json'), JSON.stringify(observation, null, 2) + '\n');
  console.log(JSON.stringify(observation));
} finally {
  release.resolve();
  AgentSessionEventRecorder.prototype.recordPermissionCompleted = original;
  for (const run of runs) await run.dispose();
  await fixture.dispose();
}
