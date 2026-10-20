import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createLocalGateway} from '../../../../src/cli/createLocalGateway.ts';
import {startGatewayServer} from '../../../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../../../src/gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '../../../../src/gateway/client/RemoteGateway.ts';
import {getPilotProjectChatDir} from '../../../../src/pilot/paths.ts';
import {readTranscript} from '../../../../src/session/transcript/TranscriptReader.ts';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {createPilotDeckClient} from '../../../../packages/sdk/src/client.ts';

const [root, oldRunId] = process.argv.slice(2);
assert(root?.includes('/b-gateway-plugin-startup-'), 'Use the temporary parent-owned root only.');
assert(['version-drift', 'entry-delete', 'accepted-kill', 'state-counter'].includes(oldRunId));
const sessionKey = 'b-plugin-startup', marker = join(root, 'plugin-marks.jsonl');
const transcript = join(getPilotProjectChatDir(root, root), sessionKey + '.jsonl');
const before = await readFile(transcript, 'utf8'), beforeMarks = await readFile(marker, 'utf8');
const report = {pid: process.pid, oldRunId, transport: [], sidecars: []};
const local = createLocalGateway({projectRoot: root, pilotHome: root,
  env: {...process.env, PILOTDECK_STORAGE_ROOT: join(root, 'invocations'), PILOTDECK_AGENT_LOOP_TRANSPORT: 'stdio'},
  nativeArchiveAuthorizer: {authorize() {}},
  sessionTitleProviderFactory: () => ({providerId: 'b-plugin-no-title', generate: async () => null}),
  agentLoopTransportObserver: {observe: event => {
    report.transport.push(structuredClone(event));
    if (event.type === 'handshake_completed') report.sidecars.push(...execFileSync('ps', ['-axo', 'pid=,ppid=,command='], {encoding: 'utf8'})
      .split('\n').map(line => line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
      .filter(match => Number(match[2]) === process.pid && match[3].includes('pilotdeck-agent-loop-sidecar')).map(match => Number(match[1])));
  }}});
let server, client, sdk, querySdk;
try {
  server = await startGatewayServer({gateway: local.gateway, port: 0, token: 'b-plugin-cold'});
  client = new GatewayWsClient({url: server.wsUrl, token: server.token, clientName: 'web'});
  await client.connect();
  const gateway = new RemoteGateway(client), context = {sessionKey, projectKey: root};
  report.oldRunBefore = await gateway.runGet({...context, runId: oldRunId});
  report.oldEventsBefore = await gateway.runEvents({...context, runId: oldRunId});
  report.queryUnchanged = before === await readFile(transcript, 'utf8');
  if (process.argv.includes('--sdk')) {
    sdk = createPilotDeckClient({gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root});
    querySdk = async runId => {
      const reference = {sessionId: sessionKey, runId, projectKey: root};
      const result = {get: await sdk.runs.get(reference), observe: await sdk.runs.observe(reference)};
      try {result.result = await sdk.runs.result(reference);}
      catch (error) {result.resultError = {name: error.name, code: error.code, message: error.message};}
      return result;
    };
    report.sdkOldBefore = await querySdk(oldRunId);
    report.sdkQueryUnchanged = before === await readFile(transcript, 'utf8')
      && beforeMarks === await readFile(marker, 'utf8') && report.transport.length === 0;
    assert(report.sdkQueryUnchanged);
    assert.equal(report.sdkOldBefore.get.state, report.oldRunBefore.state);
    assert.deepEqual(report.sdkOldBefore.observe.events, report.oldEventsBefore.events);
  }
  report.retryEvents = [];
  for await (const event of gateway.submitTurn({...context, channelKey: 'web', runId: oldRunId,
    message: 'Stop at the selected startup plugin.', canPrompt: false, mode: 'default'})) report.retryEvents.push(event);
  report.retry = {transcriptUnchanged: before === await readFile(transcript, 'utf8'),
    marksUnchanged: beforeMarks === await readFile(marker, 'utf8'), transport: structuredClone(report.transport)};
  assert(report.queryUnchanged && report.retry.transcriptUnchanged && report.retry.marksUnchanged);
  assert.deepEqual(report.retry.transport, []);
  assert.deepEqual(report.retryEvents, report.oldEventsBefore.events.map(row => row.event));
  report.events = [];
  for await (const event of gateway.submitTurn({...context, channelKey: 'web', runId: oldRunId + '-cold',
    message: 'Stop at the cold restored startup plugin.', canPrompt: false, mode: 'default'})) report.events.push(event);
  report.run = await gateway.runGet({...context, runId: oldRunId + '-cold'});
  report.durableEvents = await gateway.runEvents({...context, runId: oldRunId + '-cold'});
  report.oldRunAfter = await gateway.runGet({...context, runId: oldRunId});
  report.oldEventsAfter = await gateway.runEvents({...context, runId: oldRunId});
  if (sdk) {
    const snapshot = await readFile(transcript, 'utf8'), marks = await readFile(marker, 'utf8'), count = report.transport.length;
    report.sdkOldAfter = await querySdk(oldRunId);
    report.sdkNew = await querySdk(oldRunId + '-cold');
    report.sdkAfterUnchanged = snapshot === await readFile(transcript, 'utf8')
      && marks === await readFile(marker, 'utf8') && count === report.transport.length;
    assert(report.sdkAfterUnchanged);
    assert.deepEqual(report.sdkOldAfter, report.sdkOldBefore);
    assert.equal(report.sdkNew.get.state, report.run.state);
    assert.deepEqual(report.sdkNew.observe.events, report.durableEvents.events);
  }
  const after = await readFile(transcript, 'utf8'), history = await readTranscript(transcript);
  const replay = replayTranscriptEntries(history.entries);
  new SessionRuntime().restore(history.entries); new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
  report.entries = history.entries;
  report.validation = {domain: 'accepted', context: 'accepted', pairing: 'accepted', readDiagnostics: history.diagnostics, replayDiagnostics: replay.diagnostics};
  report.prefixUnchanged = after.startsWith(before);
  report.addedEntries = history.entries.slice(before.trim().split('\n').length);
  const ledger = new SessionAgentLoopOperationLedger({sessionId: sessionKey, restoredEntries: history.entries,
    transcript: {recordSessionEvent() {throw Error('read-only');}}});
  report.operations = history.entries.filter(entry => entry.type === 'agent_loop_operation_started')
    .map(entry => ({operationId: entry.operationId, requestId: entry.requestId, binding: entry.binding, recovery: ledger.recover(entry)}));
  assert(report.prefixUnchanged);
  assert.deepEqual(report.oldRunAfter, report.oldRunBefore); assert.deepEqual(report.oldEventsAfter, report.oldEventsBefore);
  assert.equal(report.operations.length, 3);
  if (oldRunId === 'state-counter') assert.equal(report.operations[0].recovery.resolution.outcome, 'completed');
  else assert.equal(report.operations[0].recovery.state, 'result_unknown');
  assert.equal(report.operations[2].recovery.resolution.outcome, 'completed');
  assert.notEqual(report.operations[1].binding.moduleInstanceId, report.operations[2].binding.moduleInstanceId);
  assert.notEqual(report.operations[1].binding.connectionGeneration, report.operations[2].binding.connectionGeneration);
  assert.equal(report.run.result.finishReason, 'completed');
  assert.deepEqual(report.events, report.durableEvents.events.map(row => row.event));
  report.marks = (await readFile(marker, 'utf8')).slice(beforeMarks.length).trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
  assert.deepEqual(report.marks.map(row => row.type), ['import', 'create', 'hook', ...(process.argv.includes('--real-state') ? ['request'] : []), 'finish', 'snapshot', 'dispose']);
  report.checks = 'passed';
} catch (error) {report.error = {message: error.message, stack: error.stack}; process.exitCode = 1;}
finally {
  sdk?.close(); client?.close(); if (server) await server.close(); await local.dispose();
  report.resourcesAfterDispose = report.sidecars.map(pid => {try {process.kill(pid, 0); return {pid, alive: true};} catch (error) {if (error.code !== 'ESRCH') throw error; return {pid, alive: false};}});
  assert(report.resourcesAfterDispose.every(row => !row.alive));
  console.log('B_PLUGIN_COLD ' + JSON.stringify(report));
}
