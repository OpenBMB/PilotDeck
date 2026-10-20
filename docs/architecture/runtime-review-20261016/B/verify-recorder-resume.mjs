import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseModelConfig} from '../../../../src/model/config/parseModelConfig.ts';
import {ModelInvocationProviderRegistry, createNativeModelInvocationProvider} from '../../../../src/model/providers/ModelInvocationProviderRegistry.ts';
import {createRegistryRouterModelInvocationPort} from '../../../../src/router/provider/RouterModelInvocationPort.ts';
import {createRouterRuntime} from '../../../../src/router/RouterRuntime.ts';
import {createRouterModelInvokerPort} from '../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts';
import {JsonlInvocationLogSink} from '../../../../src/storage/invocationStorage.ts';
import {resumeAgentSession} from '../../../../src/session/resume/resumeAgentSession.ts';
import {createAgentProjectSessionStorage} from '../../../../src/session/storage/ProjectSessionStorage.ts';
import {readTranscript} from '../../../../src/session/transcript/TranscriptReader.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {createAgentLoopSidecarRuntimeFactory} from '../../../../src/agent/modules/transport/agentLoopSidecarClient.ts';
import {createStdioAgentLoopSidecarConnectionFactory} from '../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts';
import {ToolRegistry} from '../../../../src/tool/registry/ToolRegistry.ts';
import {createBashTool} from '../../../../src/tool/builtin/bash.ts';
import {createDefaultPermissionContext} from '../../../../src/permission/index.ts';
import {SessionRouter} from '../../../../src/gateway/SessionRouter.ts';
import {InProcessGateway} from '../../../../src/gateway/client/InProcessGateway.ts';
import {FileRunRegistry} from '../../../../src/gateway/run/RunRegistry.ts';
import {startGatewayServer} from '../../../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../../../src/gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '../../../../src/gateway/client/RemoteGateway.ts';
import {createPilotDeckClient} from '../../../../packages/sdk/src/client.ts';

const partialResults = process.argv.includes('--partial-results');
const samePath = process.argv.includes('--same-path');
const resubmit = process.argv.includes('--resubmit');
const gatewayStart = process.argv.includes('--gateway-start');
if (gatewayStart) assert.ok(resubmit, '--gateway-start requires --resubmit');
if (resubmit) assert.ok(samePath, '--resubmit requires --same-path');
if (samePath) assert.ok(process.env.B_RECORDER_RESUME_SAME_PATH, 'same-path input required');
if (process.argv.includes('--reader')) {
  const storage = createAgentProjectSessionStorage(JSON.parse(process.env.B_RECORDER_RESUME_STORAGE));
  try {
    const disk = await storage.restore(); new SessionRuntime().restore(disk.entries);
    const replay = replayTranscriptEntries(disk.entries);
    new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
    const starts = disk.entries.filter(entry => entry.type === 'agent_loop_operation_started');
    const ledger = new SessionAgentLoopOperationLedger({sessionId: starts[0].sessionId, transcript: storage.transcript, restoredEntries: disk.entries});
    let logs;
    if (process.env.B_RECORDER_RESUME_LOGS) {
      logs = [];
      async function scan(path) {
        for (const entry of await readdir(path, {withFileTypes: true})) {
          const full = join(path, entry.name);
          if (entry.isDirectory()) await scan(full);
          else if (entry.name === 'invocations.jsonl') logs.push(...(await readFile(full, 'utf8')).split('\n').filter(Boolean).map(JSON.parse));
        }
      }
      await scan(process.env.B_RECORDER_RESUME_LOGS);
    }
    await writeFile(process.env.B_RECORDER_RESUME_READER_OUTPUT, JSON.stringify({pid: process.pid, ...disk, replay, logs,
      recoveries: starts.map(start => ({start, recovery: ledger.recover(start)}))}), {flag: 'wx'});
  } finally {await storage.dispose();}
  process.exit(0);
}
const samePathInput = samePath ? JSON.parse(await readFile(process.env.B_RECORDER_RESUME_SAME_PATH, 'utf8')) : undefined;
const sourceUrl = samePath ? pathToFileURL(samePathInput.sourcePath)
  : new URL('./artifacts/' + (partialResults ? 'recorder-real-before-save-gateway.json' : 'recorder-real-gateway-v2.json'), import.meta.url);
const source = JSON.parse(await readFile(sourceUrl, 'utf8'));
assert.equal(source.passed, true);
const report = {pid: process.pid, source: sourceUrl.pathname, cases: [], children: [],
  boundary: 'exact exported original Gateway JSONL imported into fresh temporary native storage; public resumeAgentSession/default source stdio/real Qwen new turn; old turn admission retry; no original-path recovery, original tool rerun, Gateway new turn or unknown arbitration'};
if (samePath) report.boundary = 'independent process public resumeAgentSession on original native storage path after Session/writer/stdio close; real Qwen new turn; original effects/Registry retained; no host crash, original tool rerun, Gateway new turn or unknown arbitration';
if (resubmit) report.boundary = 'independent original-path public Session resume after isolated host crash; explicit new turn resubmits original task with two exact allowed Bash commands; real provider and native tools; not autonomous old-operation retry or owner reconciliation';
const root = await mkdtemp(join(tmpdir(), 'b-recorder-resume-')); report.root = root;
const children = [];
function start(command, args, options) {
  const child = spawn(command, args, options), record = {child, stderr: ''};
  record.exit = new Promise((resolve, reject) => {
    child.once('error', reject); child.once('exit', (code, signal) => {record.done = {code, signal}; resolve(record.done);});
  });
  child.stderr?.on('data', chunk => {record.stderr += chunk;}); children.push(record); return record;
}
async function stop(record) {
  if (record.done) return; record.child.kill('SIGTERM');
  const timer = setTimeout(() => record.child.kill('SIGKILL'), 3000);
  try {await record.exit;} finally {clearTimeout(timer);}
}
let failure;
try {
  const listener = createServer(); await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port; await new Promise(resolve => listener.close(resolve));
  const ssh = start('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
    '-N', '-L', `127.0.0.1:${port}:127.0.0.1:8000`, 'jinan40'], {stdio: ['ignore', 'ignore', 'pipe']});
  const url = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {if ((await fetch(url + '/models', {signal: AbortSignal.timeout(2000)})).ok) {ready = true; break;}} catch {}
    assert.equal(ssh.done, undefined, ssh.stderr); await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, 'provider unavailable');
  for (const original of source.cases) {
    const item = {variant: original.variant, http: [], wire: [], preparations: [], sidecars: [], events: [], toolExecutions: 0,
      ...(resubmit ? {executions: [], permissions: []} : {})};
    report.cases.push(item);
    const projectRoot = samePath ? samePathInput.storageConfig.projectRoot : join(root, original.variant);
    const storageConfig = samePath ? samePathInput.storageConfig : {projectRoot, pilotHome: root, sessionId: original.disk.entries[0].sessionId};
    const storage = createAgentProjectSessionStorage(storageConfig);
    if (samePath) {
      item.storageConfig = storageConfig; item.transcriptPath = storage.transcriptPath;
      item.effectsBefore = await readFile(join(projectRoot, 'effects.log'), 'utf8');
      item.registryBefore = await readFile(join(projectRoot, 'registry.json'), 'utf8');
    } else {
      await mkdir(dirname(storage.transcriptPath), {recursive: true});
      await writeFile(storage.transcriptPath, original.rawTranscript, {flag: 'wx'});
    }
    const modelName = 'Qwen3.5-27B';
    const modelConfig = parseModelConfig({providers: {audit: {protocol: 'openai', url, apiKey: 'not-used', timeoutMs: 45000,
      retry: {requestMaxRetries: 0, streamMaxRetries: 0}, extraBody: {chat_template_kwargs: {enable_thinking: false}, ...(resubmit ? {parallel_tool_calls: true} : {})},
      models: {[modelName]: {capabilities: {supportsStreaming: true}}}}}});
    const registry = new ModelInvocationProviderRegistry();
    registry.register(createNativeModelInvocationProvider(modelConfig.providers.audit, {fetch: async (target, init) => {
      const response = await fetch(target, init); item.http.push({status: response.status, body: JSON.parse(init.body)}); return response;
    }}));
    const router = createRouterRuntime({enabled: true, scenarios: {default: {id: 'audit/' + modelName, provider: 'audit', model: modelName}},
      fallback: {default: [], maxFallbacks: 0}, transientRetry: {enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0},
      zeroUsageRetry: {enabled: false, maxAttempts: 1}, stats: {enabled: false}}, {modelInvoker: createRegistryRouterModelInvocationPort(registry)});
    const logsRoot = join(projectRoot, samePath ? 'resume-logs' : 'logs');
    const sink = new JsonlInvocationLogSink({root: logsRoot});
    const native = createRouterModelInvokerPort(router, {workspaceId: 'b-recorder-resume', invocationLogSink: sink});
    const model = {...native, async prepare(input) {
      assert.ok(item.preparations.length < (resubmit ? 2 : 1), 'bounded restored model calls');
      const hasResult = input.request.messages.some(message => message.content.some(block => block.type === 'tool_result'));
      const prepared = await native.prepare({...input, request: {...input.request,
        toolChoice: resubmit && !hasResult ? 'auto' : 'none', maxOutputTokens: resubmit ? 256 : 64,
        ...(resubmit && hasResult ? {tools: undefined} : {})}});
      item.preparations.push({invocationId: input.context.invocationId, request: structuredClone(prepared.request)}); return prepared;
    }};
    const tools = new ToolRegistry(), bash = createBashTool();
    const commands = [1, 2].map(index => `echo B_RECORDER_${index} >> effects.log`);
    tools.register({...bash, ...(resubmit ? {async checkPermissions(input) {
      assert.ok(commands.includes(input.command), 'only exact resubmit commands allowed');
      item.permissions.push(structuredClone(input));
      return {type: 'allow', reason: {type: 'tool', toolName: 'bash', message: 'Audit exact command in original temporary workspace'}};
    }} : {}), async execute(input, context) {
      item.toolExecutions++;
      if (!resubmit) throw Error('resume must not execute original or new tools');
      assert.ok(commands.includes(input.command), 'only exact resubmit commands allowed');
      assert.ok(item.toolExecutions <= 2, 'bounded two resubmitted effects');
      item.executions.push({input: structuredClone(input), toolCallId: context.currentToolCallId});
      return bash.execute(input, context);
    }});
    const stdio = createStdioAgentLoopSidecarConnectionFactory({command: process.execPath,
      args: ['--import', 'tsx', fileURLToPath(new URL('../../../../src/cli/pilotdeck-agent-loop-sidecar.ts', import.meta.url))],
      cwd: process.cwd(), env: {...process.env, PILOTDECK_AGENT_LOOP_FACTORY: '', PILOTDECK_AGENT_LOOP_TCP_PORT: ''}});
    const factory = createAgentLoopSidecarRuntimeFactory({connect: async input => {
      const connection = await stdio(input), row = {pid: connection.child.pid}; item.sidecars.push(row);
      row.exitPromise = new Promise(resolve => connection.child.once('exit', (code, signal) => {row.exit = {code, signal}; resolve();}));
      return {send(message) {item.wire.push({direction: 'send', message: structuredClone(message)}); return connection.send(message);},
        async *receive() {for await (const message of connection.receive()) {item.wire.push({direction: 'receive', message: structuredClone(message)}); yield message;}},
        close: reason => connection.close(reason)};
    }});
    const resumed = await resumeAgentSession({sessionId: storageConfig.sessionId, storage, collectFileArtifacts: false, agentLoopFactory: factory,
      config: {agentLoop: {preset: 'legacy'}, provider: 'audit', model: modelName, cwd: projectRoot, maxOutputTokens: resubmit ? 256 : 64,
        permissionMode: 'default', permissionContext: createDefaultPermissionContext({cwd: projectRoot, canPrompt: false})},
      dependencies: {router, tools: {registry: tools}, ports: {model}}});
    try {
      item.diagnostics = resumed.diagnostics; item.snapshot = resumed.session.snapshot();
      item.importedRaw = await readFile(storage.transcriptPath, 'utf8');
      assert.equal(item.importedRaw, original.rawTranscript);
      const oldStart = original.disk.entries.find(entry => entry.type === 'agent_loop_operation_started');
      item.retryEvents = [];
      try {
        for await (const event of resumed.session.submit({type: 'text', text: original.gatewayInput.message},
          {turnId: oldStart.turnId, execution: {runId: oldStart.runId, operationId: oldStart.operationId}})) item.retryEvents.push(event);
      } catch (error) {item.retryError = {name: error.name, code: error.code, message: error.message};}
      item.afterRetry = {disk: await readTranscript(storage.transcriptPath), http: item.http.length, wire: item.wire.length,
        preparations: item.preparations.length, toolExecutions: item.toolExecutions};
      assert.equal(item.retryError?.code, 'duplicate_turn_start');
      assert.equal(item.afterRetry.http, 0); assert.equal(item.afterRetry.wire, 0);
      item.newInput = resubmit ? original.gatewayInput.message : 'Reply only B_RECORDER_RESUME_OK. Do not call tools.';
      if (gatewayStart) {
        item.gatewayInput = {sessionKey: storageConfig.sessionId, projectKey: projectRoot, runId: 'b-recorder-resumed-new',
          channelKey: 'test', message: item.newInput, timeoutMs: 30000, canPrompt: false, canElicit: false};
        let creations = 0;
        const sessionSubmit = resumed.session.submit.bind(resumed.session);
        resumed.session.submit = async function* (input, options) {
          for await (const event of sessionSubmit(input, {...options, invocationLogSink: sink})) {item.events.push(structuredClone(event)); yield event;}
        };
        const sessionRouter = new SessionRouter({idleSweepIntervalMs: 0, createSession() {creations++; return resumed.handle;}});
        const gateway = new InProcessGateway(sessionRouter, {runRegistry: new FileRunRegistry(join(projectRoot, 'registry.json'))});
        let server, client, sdk;
        try {
          server = await startGatewayServer({gateway, host: '127.0.0.1', port: 0, token: 'b-recorder-resume'});
          client = new GatewayWsClient({url: server.wsUrl, token: server.token, clientName: 'sdk'}); await client.connect();
          sdk = createPilotDeckClient({gatewayUrl: server.wsUrl, authToken: server.token, projectKey: projectRoot});
          const remote = new RemoteGateway(client), reference = {sessionId: storageConfig.sessionId, runId: item.gatewayInput.runId, projectKey: projectRoot};
          async function query() {
            const result = {get: await remote.runGet(item.gatewayInput), reattach: await remote.runReattach(item.gatewayInput),
              events: await remote.runEvents(item.gatewayInput), sdk: {get: await sdk.runs.get(reference), observe: await sdk.runs.observe(reference)}};
            try {result.sdk.result = await sdk.runs.result(reference);}
            catch (error) {result.sdk.resultError = {name: error.name, code: error.code, message: error.message};}
            return result;
          }
          const run = sdk.runs.start({sessionId: storageConfig.sessionId, runId: item.gatewayInput.runId,
            input: {type: 'text', text: item.newInput}, options: {channelKey: 'test', timeoutMs: 30000}});
          item.gateway = {sdkEvents: []};
          for await (const event of run.events()) item.gateway.sdkEvents.push(event);
          const result = await run.result();
          item.gateway.sdkResult = {...result, ...(result.error ? {error: {name: result.error.name, code: result.error.code, message: result.error.message}} : {})};
          item.gateway.first = await query();
          const before = await readFile(storage.transcriptPath, 'utf8'), effects = await readFile(join(projectRoot, 'effects.log'), 'utf8');
          item.gateway.beforeCounts = {http: item.http.length, tools: item.toolExecutions};
          item.gateway.replay = [];
          for await (const event of remote.submitTurn(item.gatewayInput)) item.gateway.replay.push(event);
          item.gateway.after = await query();
          item.gateway.afterCounts = {http: item.http.length, tools: item.toolExecutions};
          item.gateway.transcriptUnchanged = before === await readFile(storage.transcriptPath, 'utf8');
          item.gateway.effectsUnchanged = effects === await readFile(join(projectRoot, 'effects.log'), 'utf8');
          item.gateway.creations = creations;
        } finally {
          sdk?.close(); client?.close(); await server?.close(); gateway.dispose(); await sessionRouter.shutdown();
        }
      } else {
        for await (const event of resumed.session.submit({type: 'text', text: item.newInput},
          {turnId: 'b-recorder-resumed-new', invocationLogSink: sink})) item.events.push(event);
      }
      item.finalRaw = await readFile(storage.transcriptPath, 'utf8');
      assert.ok(item.finalRaw.startsWith(original.rawTranscript));
      assert.equal(item.http.length, resubmit ? 2 : 1); assert.equal(item.toolExecutions, resubmit ? 2 : 0);
    } finally {
      await resumed.session.dispose(); await resumed.handle.dispose('b-recorder-resume-cleanup');
      await storage.dispose(); await registry.dispose();
      for (const row of item.sidecars) {await row.exitPromise; delete row.exitPromise;}
    }
    if (samePath) {
      item.effectsAfter = await readFile(join(projectRoot, 'effects.log'), 'utf8');
      item.registryAfter = await readFile(join(projectRoot, 'registry.json'), 'utf8');
      assert.equal(item.effectsAfter, resubmit ? item.effectsBefore + 'B_RECORDER_1\nB_RECORDER_2\n' : item.effectsBefore);
      if (!gatewayStart) assert.equal(item.registryAfter, item.registryBefore);
    }
    const output = join(projectRoot, samePath ? 'resume-reader.json' : 'reader.json');
    const reader = start(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--reader'],
      {stdio: ['ignore', 'ignore', 'pipe'], env: {...process.env, B_RECORDER_RESUME_STORAGE: JSON.stringify(storageConfig), B_RECORDER_RESUME_READER_OUTPUT: output,
        ...(partialResults || samePath ? {B_RECORDER_RESUME_LOGS: logsRoot} : {})}});
    await reader.exit; assert.equal(reader.done.code, 0, reader.stderr); item.disk = JSON.parse(await readFile(output, 'utf8'));
  }
  report.passed = true;
} catch (error) {failure = error; report.error = {name: error.name, message: error.message, stack: error.stack};}
finally {
  for (const record of children.reverse()) {await stop(record); report.children.push({pid: record.child.pid, ...record.done, stderr: record.stderr});}
  await rm(root, {recursive: true, force: true}); report.cleaned = true;
  const destination = samePath ? samePathInput.outputPath : new URL('./artifacts/' + (process.env.B_RECORDER_RESUME_ARTIFACT ?? (partialResults ? 'recorder-partial-native-resume.json' : 'recorder-native-resume.json')), import.meta.url);
  await writeFile(destination, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
}
console.log(JSON.stringify({pid: report.pid, passed: report.passed, cases: report.cases.map(item => ({variant: item.variant,
  retry: item.retryError?.code, http: item.http.length, tools: item.toolExecutions, entries: item.disk?.entries.length})), error: report.error}));
if (failure) throw failure;
