import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createAgentSession} from '../../../../src/agent/session/createAgentSession.ts';
import {createAgentLoopSidecarRuntimeFactory} from '../../../../src/agent/modules/transport/agentLoopSidecarClient.ts';
import {createStdioAgentLoopSidecarConnectionFactory} from '../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts';
import {JsonlTranscriptWriter} from '../../../../src/session/transcript/JsonlTranscriptWriter.ts';
import {readTranscript} from '../../../../src/session/transcript/TranscriptReader.ts';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {createDefaultPermissionContext} from '../../../../src/permission/index.ts';

const root = await mkdtemp(join(tmpdir(), 'b-model-startup-'));
const capabilitySuite = process.argv.includes('--capability-suite');
const report = {pid: process.pid, root, boundary: 'Native Session/source default stdio; explicit runtime factory input fault injection or configured identity mismatch; local HTTP tripwire, no real provider success control', cases: [], http: []};
if (capabilitySuite) report.boundary = 'Native Session/client/stdio connection and original server configured through options; temporary entry with advertised capability variants and original factory tripwire; not default CLI configuration';
const errorValue = error => ({name: error.name, message: error.message, code: error.code, stack: error.stack});
const server = createServer((request, response) => {
  report.http.push({url: request.url, method: request.method});
  response.writeHead(500, {'content-type': 'application/json'}); response.end('{"error":{"message":"B_STARTUP_TRIPWIRE"}}');
});
let failure;
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  for (const mode of capabilitySuite ? ['execute-disabled', 'batch-only', 'plugins-v1'] : ['missing-model', 'missing-execution', 'identity-mismatch']) {
    const item = {mode, wire: [], events: [], connections: 0, modelCalls: [], sidecarPids: []}; report.cases.push(item);
    const config = {provider: 'audit', model: 'startup-tripwire', cwd: root, maxOutputTokens: 64,
      permissionMode: 'default', permissionContext: createDefaultPermissionContext({cwd: root, canPrompt: false})};
    const model = {async prepare(input) {item.modelCalls.push('prepare'); return {request: input.request, provider: 'audit', model: 'startup-tripwire'};},
      async *stream() {item.modelCalls.push('stream'); await fetch(`http://127.0.0.1:${server.address().port}/v1/chat/completions`); throw Error('B_STARTUP_TRIPWIRE');}};
    let entry = fileURLToPath(new URL('../../../../src/cli/pilotdeck-agent-loop-sidecar.ts', import.meta.url));
    const factoryMarker = join(root, mode + '-factory.jsonl');
    if (capabilitySuite) {
      entry = join(root, mode + '-sidecar.mjs');
      const capabilities = {capabilitiesVersion: '1', runtimeObservation: 1, runtimeCommitReceipts: 1,
        agentLoopPlugins: mode === 'plugins-v1' ? 1 : 2, methods: [
          {name: 'execute', enabled: mode !== 'execute-disabled', profiles: [mode === 'batch-only' ? 'batch' : 'streaming'],
            cancel: true, resumeSupport: 'none', retry: 'retry_after_status'},
          {name: 'cancel', enabled: true}, {name: 'status', enabled: true}, {name: 'resume', enabled: false}, {name: 'ack', enabled: false}]};
      item.advertisedCapabilities = capabilities;
      await writeFile(entry, `import {AgentLoopSidecarServer} from ${JSON.stringify(new URL('../../../../src/agent/modules/transport/agentLoopSidecarServer.ts', import.meta.url).href)};
import original from ${JSON.stringify(new URL('../../../../src/cli/pilotdeck-agent-loop-default-factory.ts', import.meta.url).href)};
import {appendFileSync} from 'node:fs';
const factory = input => {appendFileSync(${JSON.stringify(factoryMarker)}, JSON.stringify({pid: process.pid, operationId: input.request.operationId}) + '\\n'); return original(input);};
await new AgentLoopSidecarServer(factory, {capabilities: ${JSON.stringify(capabilities)}}).serve();
`, {flag: 'wx'});
    }
    const stdio = createStdioAgentLoopSidecarConnectionFactory({command: process.execPath,
      args: ['--import', 'tsx', entry],
      cwd: process.cwd(), env: {...process.env, PILOTDECK_AGENT_LOOP_FACTORY: '', PILOTDECK_AGENT_LOOP_TCP_PORT: ''}});
    const nativeFactory = createAgentLoopSidecarRuntimeFactory({expectedModuleId: mode === 'identity-mismatch' ? 'b-required-other-implementation' : undefined,
      connect: async input => {
        item.connections++; const connection = await stdio(input);
        const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,command='], {encoding: 'utf8'}).split('\n');
        item.sidecarPids = rows.map(row => row.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/)).filter(row => row && Number(row[2]) === process.pid
          && row[3].includes(entry)).map(row => Number(row[1]));
        return {send(message) {item.wire.push({direction: 'send', message: structuredClone(message)}); return connection.send(message);},
          async *receive() {for await (const message of connection.receive()) {item.wire.push({direction: 'receive', message: structuredClone(message)}); yield message;}},
          close: reason => connection.close(reason)};
      }});
    const factory = input => {
      item.originalModelPresent = !!input.sidecarModules.model;
      const modules = {...input.sidecarModules};
      if (mode === 'missing-model') delete modules.model;
      if (mode === 'missing-execution') modules.model = {...modules.model, execution: undefined};
      return nativeFactory({...input, sidecarModules: modules});
    };
    const writer = new JsonlTranscriptWriter({path: join(root, mode + '.jsonl')});
    let session;
    try {
      session = createAgentSession({sessionId: 'b-startup-' + mode, config, transcript: writer, collectFileArtifacts: false,
        agentLoopFactory: factory, dependencies: {ports: {model, toolExecution: {list: () => [], executeAll: async () => {throw Error('unexpected tools');}}},
          tools: {registry: {list: () => []}, scheduler: {executeAll: async () => {throw Error('unexpected tools');}}}}});
      for await (const event of session.submit({type: 'text', text: 'Model startup rejection probe.'}, {turnId: 'startup-' + mode})) item.events.push(event);
    } catch (error) {item.error = errorValue(error);}
    finally {await session?.dispose(); await writer.close();}
    if (capabilitySuite) {
      try {item.factoryMarkers = (await readFile(factoryMarker, 'utf8')).split('\n').filter(Boolean).map(JSON.parse);}
      catch (error) {if (error.code !== 'ENOENT') throw error; item.factoryMarkers = [];}
      assert.deepEqual(item.factoryMarkers, []);
      const response = item.wire.find(row => row.message.payload?.methods)?.message;
      assert.deepEqual(response.payload, item.advertisedCapabilities);
      assert.equal(item.sidecarPids.length, 1);
    }
    item.disk = await readTranscript(join(root, mode + '.jsonl'));
    try {
      new SessionRuntime().restore(item.disk.entries);
      const replay = replayTranscriptEntries(item.disk.entries); new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
      item.formalRestore = 'accepted';
    } catch (error) {item.restoreError = errorValue(error);}
    const started = item.disk.entries.find(entry => entry.type === 'agent_loop_operation_started');
    if (started) {
      const ledger = new SessionAgentLoopOperationLedger({sessionId: started.sessionId, transcript: {}, restoredEntries: item.disk.entries});
      item.recovery = ledger.recover(started);
    }
    for (const pid of item.sidecarPids) assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
    assert.equal(item.originalModelPresent, true);
    assert.deepEqual(item.modelCalls, []);
    assert.equal(item.wire.filter(row => row.message.method === 'execute').length, 0);
    assert.equal(item.wire.filter(row => row.message.method === 'module_call').length, 0);
    assert.equal(item.connections, capabilitySuite || mode === 'identity-mismatch' ? 1 : 0);
  }
  assert.deepEqual(report.http, []); report.passed = true;
} catch (error) {failure = error; report.failure = errorValue(error);}
finally {
  await new Promise(resolve => server.close(resolve));
  await rm(root, {recursive: true, force: true}); report.tempRemoved = true;
  const output = new URL('./artifacts/' + (capabilitySuite ? 'model-startup-capabilities.json' : 'model-startup.json'), import.meta.url);
  await writeFile(output, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
  console.log(JSON.stringify({output: output.pathname, pid: report.pid, passed: report.passed, failure: report.failure}));
}
if (failure) throw failure;
