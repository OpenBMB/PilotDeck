import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createLocalGateway} from '../../../../src/cli/createLocalGateway.ts';
import {startGatewayServer} from '../../../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../../../src/gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '../../../../src/gateway/client/RemoteGateway.ts';
import {getPilotProjectChatDir} from '../../../../src/pilot/paths.ts';
import {sanitizeSessionIdForPath} from '../../../../src/session/storage/ProjectSessionStorage.ts';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const root = process.argv[2];
assert(root?.includes('/b-permission-dispose-'), 'Run only with the temporary root owned by the parent probe.');
const sessionKey = 'web:b-permission-dispose', oldRunId = 'b-permission-dispose';
const path = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
const raw = () => readFile(path, 'utf8');
const parse = text => text.trim().split('\n').map(line => JSON.parse(line));
const before = await raw();
const original = parse(before);
const report = {pid: process.pid, originalEntries: original.length, tools: [], transport: [], phases: []};
async function receipts(directory) {
  const values = {};
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) Object.assign(values, await receipts(path));
    else if (entry.name === 'invocations.jsonl') values[path] = await readFile(path, 'utf8');
  }
  return values;
}
const beforeReceipts = await receipts(root);
const local = createLocalGateway({projectRoot: root, pilotHome: root,
  env: {...process.env, PILOTDECK_STORAGE_ROOT: join(root, 'invocations'), PILOTDECK_AGENT_LOOP_TRANSPORT: 'stdio'},
  interactionProfile: 'interactive', nativeArchiveAuthorizer: {authorize() {}},
  sessionTitleProviderFactory: () => ({providerId: 'b-audit-no-title', generate: async () => null}),
  agentLoopTransportObserver: {observe: fact => report.transport.push(structuredClone(fact))},
  extraTools: [{name: 'audit_tool', kind: 'custom', title: 'Audit Tool', description: 'Audit tool.', alwaysLoad: true,
    inputSchema: {type: 'object', properties: {}}, isReadOnly: () => false, isConcurrencySafe: () => false,
    execute: async input => {report.tools.push(input); return {content: [{type: 'text', text: 'unexpected execution'}]};}}]});
const server = await startGatewayServer({gateway: local.gateway, port: 0, token: 'b-recovery'});
const client = new GatewayWsClient({url: server.wsUrl, token: server.token, clientName: 'web'});
try {
  await client.connect();
  const gateway = new RemoteGateway(client), context = {sessionKey, projectKey: root};
  report.oldRunBefore = await gateway.runGet({...context, runId: oldRunId});
  report.oldEventsBefore = await gateway.runEvents({...context, runId: oldRunId});
  report.pendingBefore = await gateway.listPermissions(context);
  report.queryUnchanged = before === await raw();
  async function phase(label, runId, message, includeSdkConfig = true) {
    const previous = await raw(), transportIndex = report.transport.length;
    const events = [];
    let error;
    try {
      for await (const event of gateway.submitTurn({...context, runId, channelKey: 'web', message,
        mode: 'default', basePermissionMode: 'default', canPrompt: true, allowedTools: ['audit_tool'],
        ...(includeSdkConfig ? {sdkSessionConfig: {promptSuggestions: false}} : {})})) events.push(event);
    } catch (caught) {error = caught.message;}
    const after = await raw();
    const previousEntries = parse(previous), entries = parse(after);
    report.phases.push({label, runId, includeSdkConfig, events, error, run: await gateway.runGet({...context, runId}),
      pending: await gateway.listPermissions(context), transcriptUnchanged: previous === after,
      prefixUnchanged: after.startsWith(previous), addedEntries: entries.slice(previousEntries.length),
      transport: report.transport.slice(transportIndex)});
  }
  await phase('changed-material-control', oldRunId, 'Use audit_tool exactly once now, then report the result.');
  await phase('exact-original-retry', oldRunId, 'Use audit_tool exactly once now, then report the result.', false);
  await phase('cold-new', oldRunId + '-cold-new', 'Do not use tools. Reply with B_PERMISSION_COLD_OK.');
  await phase('cold-again', oldRunId + '-cold-again', 'Do not use tools. Reply with B_PERMISSION_COLD_AGAIN_OK.');
  report.oldRunAfter = await gateway.runGet({...context, runId: oldRunId});
  report.oldEventsAfter = await gateway.runEvents({...context, runId: oldRunId});
  report.afterEntries = parse(await raw());
  report.originalPrefixUnchanged = (await raw()).startsWith(before);
  report.originalEntriesUnchanged = JSON.stringify(report.afterEntries.slice(0, original.length)) === JSON.stringify(original);
  report.receiptsUnchanged = JSON.stringify(await receipts(root)) === JSON.stringify(beforeReceipts);
  const errors = {};
  const check = (name, fn) => {try {fn(); return 'accepted';} catch (error) {errors[name] = error.message; return 'rejected';}};
  const replay = replayTranscriptEntries(report.afterEntries);
  report.validation = {domain: check('domain', () => new SessionRuntime().restore(report.afterEntries)),
    context: check('context', () => new ContextStore(replay.messages)),
    pairing: check('pairing', () => validateCompletedToolProjection(replay.messages)), replayDiagnostics: replay.diagnostics, errors};
  const start = original.find(entry => entry.type === 'agent_loop_operation_started');
  const ledger = new SessionAgentLoopOperationLedger({sessionId: sessionKey, restoredEntries: report.afterEntries,
    transcript: {recordSessionEvent() {throw Error('read-only ledger');}}});
  report.oldLedger = ledger.recover(start);
  report.operations = report.afterEntries.filter(entry => entry.type === 'agent_loop_operation_started').map(entry => {
    const recovered = ledger.recover(entry);
    return {operationId: entry.operationId, requestId: entry.requestId, binding: entry.binding,
      state: recovered.state, resolution: recovered.resolution, unknown: recovered.unknown};
  });
  assert.equal(report.queryUnchanged, true);
  assert.equal(report.pendingBefore.requests.length, 0);
  assert.equal(report.phases[0].transcriptUnchanged, true);
  assert.equal(report.phases[0].events[0].code, 'conflict');
  assert.equal(report.phases[1].transcriptUnchanged, true);
  assert.deepEqual(report.phases[1].events, report.oldEventsBefore.events.map(value => value.event));
  assert.equal(report.phases[1].transport.length, 0);
  assert.deepEqual(report.oldRunAfter, report.oldRunBefore);
  assert.deepEqual(report.oldEventsAfter, report.oldEventsBefore);
  assert.equal(report.originalPrefixUnchanged, true);
  assert.equal(report.originalEntriesUnchanged, true);
  assert.equal(report.receiptsUnchanged, true);
  assert.equal(report.tools.length, 0);
  assert.equal(report.operations[0].state, 'terminal');
  assert.equal(report.operations[0].resolution.outcome, 'cancelled');
  assert(report.operations.slice(1).every(operation => operation.state === 'result_unknown'
    && operation.unknown.code === 'TRANSPORT_INTERRUPTED'));
  for (const phase of report.phases.slice(2)) {
    assert(phase.events.some(event => event.type === 'error' && event.code === 'agent_invalid_state'
      && event.message.includes('Unpaired tool result:')));
    assert.equal(phase.pending.requests.length, 0);
  }
  report.checks = 'passed';
} finally {
  client.close();
  await server.close();
  await local.dispose();
  report.disposed = true;
  console.log('B_PERMISSION_RECOVERY ' + JSON.stringify(report));
}
