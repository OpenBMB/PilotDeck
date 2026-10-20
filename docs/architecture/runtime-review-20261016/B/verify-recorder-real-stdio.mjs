import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseModelConfig} from '../../../../src/model/config/parseModelConfig.ts';
import {ModelInvocationProviderRegistry, createNativeModelInvocationProvider} from '../../../../src/model/providers/ModelInvocationProviderRegistry.ts';
import {createRegistryRouterModelInvocationPort} from '../../../../src/router/provider/RouterModelInvocationPort.ts';
import {createRouterRuntime} from '../../../../src/router/RouterRuntime.ts';
import {createRouterModelInvokerPort} from '../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts';
import {JsonlInvocationLogSink} from '../../../../src/storage/invocationStorage.ts';
import {createAgentSessionWithStorage} from '../../../../src/agent/session/createAgentSession.ts';
import {createAgentProjectSessionStorage} from '../../../../src/session/storage/ProjectSessionStorage.ts';
import {createAgentLoopSidecarRuntimeFactory} from '../../../../src/agent/modules/transport/agentLoopSidecarClient.ts';
import {createStdioAgentLoopSidecarConnectionFactory} from '../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts';
import {CommitResultUnknownError, commitTranscript} from '../../../../src/agent/runtime/context/CommitReceipt.ts';
import {ToolRegistry} from '../../../../src/tool/registry/ToolRegistry.ts';
import {createBashTool} from '../../../../src/tool/builtin/bash.ts';
import {createDefaultPermissionContext} from '../../../../src/permission/index.ts';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {SessionRouter} from '../../../../src/gateway/SessionRouter.ts';
import {InProcessGateway} from '../../../../src/gateway/client/InProcessGateway.ts';
import {FileRunRegistry} from '../../../../src/gateway/run/RunRegistry.ts';
import {startGatewayServer} from '../../../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../../../src/gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '../../../../src/gateway/client/RemoteGateway.ts';
import {createPilotDeckClient} from '../../../../packages/sdk/src/client.ts';

const gatewayMode = process.argv.includes('--gateway');
const doubleResult = process.argv.includes('--double-result');
const beforeSecondSave = process.argv.includes('--before-second-save');
const resumeSamePath = process.argv.includes('--resume-same-path');
const killSidecarAfterResults = process.argv.includes('--kill-sidecar-after-results');
const controlProbe = process.argv.includes('--terminal-controls');
const restartControls = process.argv.includes('--restart-controls');
const recoverReceipts = process.argv.includes('--recover-receipts');
const projectionSaveUnknown = process.argv.includes('--projection-save-unknown');
const sameWriterReceipt = process.argv.includes('--same-writer-receipt');
const duplicateResults = process.argv.includes('--duplicate-results');
if (duplicateResults) assert.ok(gatewayMode && !doubleResult && !recoverReceipts && !controlProbe && !resumeSamePath,
  '--duplicate-results requires single-result --gateway without receipt/controls/resume modes');
if (sameWriterReceipt) assert.ok(projectionSaveUnknown && !resumeSamePath, '--same-writer-receipt requires --projection-save-unknown without resume');
if (projectionSaveUnknown) assert.ok(recoverReceipts && gatewayMode && !doubleResult, '--projection-save-unknown requires --gateway --recover-receipts');
if (recoverReceipts) assert.ok(gatewayMode && !doubleResult && (!controlProbe || projectionSaveUnknown), '--recover-receipts requires single-result --gateway; terminal controls require projection unknown mode');
if (restartControls) assert.ok(controlProbe, '--restart-controls requires --terminal-controls');
if (controlProbe) assert.ok(gatewayMode && !doubleResult && !resumeSamePath, '--terminal-controls requires --gateway without double result/resume');
if (killSidecarAfterResults) assert.ok(beforeSecondSave, '--kill-sidecar-after-results requires --before-second-save');
if (doubleResult && !gatewayMode) throw Error('--double-result requires --gateway');
if (beforeSecondSave && !doubleResult) throw Error('--before-second-save requires --double-result');
if (resumeSamePath && !beforeSecondSave && !projectionSaveUnknown) throw Error('--resume-same-path requires --before-second-save or --projection-save-unknown');
async function queryGateway(registryPath, input, createSession, run) {
  const router = new SessionRouter({idleSweepIntervalMs: 0, createSession});
  const gateway = new InProcessGateway(router, {runRegistry: new FileRunRegistry(registryPath)});
  let server, client, sdk;
  try {
    server = await startGatewayServer({gateway, host: '127.0.0.1', port: 0, token: 'b-recorder-local'});
    client = new GatewayWsClient({url: server.wsUrl, token: server.token, clientName: 'sdk'});
    await client.connect();
    sdk = createPilotDeckClient({gatewayUrl: server.wsUrl, authToken: server.token, projectKey: input.projectKey});
    return await run(new RemoteGateway(client), sdk);
  } finally {
    sdk?.close(); client?.close(); await server?.close(); gateway.dispose(); await router.shutdown();
  }
}
async function queryRun(remote, sdk, input) {
  const reference = {sessionId: input.sessionKey, runId: input.runId, projectKey: input.projectKey};
  const result = {get: await remote.runGet(input), reattach: await remote.runReattach(input), events: await remote.runEvents(input),
    sdk: {get: await sdk.runs.get(reference), observe: await sdk.runs.observe(reference)}};
  try {result.sdk.result = await sdk.runs.result(reference);}
  catch (error) {result.sdk.resultError = {name: error.name, code: error.code, message: error.message};}
  return result;
}

if (process.argv.includes('--reader')) {
  const storageConfig = JSON.parse(process.env.B_RECORDER_STORAGE);
  const storage = createAgentProjectSessionStorage(storageConfig);
  try {
    const restored = await storage.restore();
    new SessionRuntime().restore(restored.entries);
    const replay = replayTranscriptEntries(restored.entries);
    let projectionError;
    try {new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);}
    catch (error) {
      if (process.env.B_RECORDER_DIAGNOSE_PAIRING !== '1') throw error;
      projectionError = {name: error.name, message: error.message};
    }
    const start = restored.entries.find(entry => entry.type === 'agent_loop_operation_started');
    const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: storage.transcript, restoredEntries: restored.entries});
    let receiptRecovery;
    if (process.env.B_RECORDER_RECOVER_RECEIPTS === '1') {
      const projection = restored.entries.find(entry => entry.type === 'tool_result_message');
      assert.ok(projection?.runtimeCommit);
      const saved = projection.runtimeCommit;
      const beforeRaw = await readFile(storage.transcriptPath, 'utf8');
      const effectsPath = join(storageConfig.projectRoot, 'effects.log'), registryPath = join(storageConfig.projectRoot, 'registry.json');
      const beforeEffects = await readFile(effectsPath, 'utf8'), beforeRegistry = await readFile(registryPath, 'utf8');
      let saveCalls = 0;
      const save = async () => {saveCalls++; throw Error('saved tool projection must not be appended again');};
      const first = await commitTranscript(storage.transcript, saved.operationId, saved.input, save);
      const repeated = await commitTranscript(storage.transcript, saved.operationId, saved.input, save);
      const conflict = {...structuredClone(saved.input), auditConflict: true};
      await assert.rejects(commitTranscript(storage.transcript, saved.operationId, conflict, save), /Commit operation payload conflict/);
      const fresh = createAgentProjectSessionStorage(storageConfig);
      let freshReceipt;
      try {
        await fresh.restore();
        await assert.rejects(commitTranscript(fresh.transcript, saved.operationId, conflict, save), /Commit operation payload conflict/);
      } finally {await fresh.dispose();}
      const other = createAgentProjectSessionStorage(storageConfig);
      try {await other.restore(); freshReceipt = await commitTranscript(other.transcript, saved.operationId, saved.input, save);}
      finally {await other.dispose();}
      assert.deepEqual(first, repeated); assert.deepEqual(first, freshReceipt); assert.equal(saveCalls, 0);
      assert.equal(beforeRaw, await readFile(storage.transcriptPath, 'utf8'));
      assert.equal(beforeEffects, await readFile(effectsPath, 'utf8')); assert.equal(beforeRegistry, await readFile(registryPath, 'utf8'));
      receiptRecovery = {entryId: projection.entryId, saved, first, repeated, freshReceipt, saveCalls,
        sameWriterConflictRejected: true, freshWriterConflictRejected: true, transcriptUnchanged: true, effectsUnchanged: true, registryUnchanged: true};
    }
    const logs = [];
    async function scan(path) {
      for (const entry of await readdir(path, {withFileTypes: true})) {
        const full = join(path, entry.name);
        if (entry.isDirectory()) await scan(full);
        else if (entry.name === 'invocations.jsonl') logs.push(...(await readFile(full, 'utf8')).split('\n').filter(Boolean).map(JSON.parse));
      }
    }
    await scan(process.env.B_RECORDER_LOGS);
    let cold;
    if (process.env.B_RECORDER_GATEWAY_INPUT) {
      const input = JSON.parse(process.env.B_RECORDER_GATEWAY_INPUT);
      const before = await readFile(storage.transcriptPath, 'utf8');
      const effectsBefore = await readFile(join(input.projectKey, 'effects.log'), 'utf8');
      let creations = 0;
      cold = await queryGateway(join(input.projectKey, 'registry.json'), input, () => {
        creations++; throw Error('old-run replay must not create a Session');
      }, async (remote, sdk) => {
        const beforeQuery = await queryRun(remote, sdk, input), replayEvents = [];
        for await (const event of remote.submitTurn(input)) replayEvents.push(event);
        return {beforeQuery, replayEvents, afterQuery: await queryRun(remote, sdk, input)};
      });
      cold.creations = creations;
      cold.transcriptUnchanged = before === await readFile(storage.transcriptPath, 'utf8');
      cold.effectsUnchanged = effectsBefore === await readFile(join(input.projectKey, 'effects.log'), 'utf8');
      assert.equal(creations, 0); assert.ok(cold.transcriptUnchanged && cold.effectsUnchanged);
    }
    await writeFile(process.env.B_RECORDER_READER_OUTPUT, JSON.stringify({pid: process.pid, ...restored, replay,
      recovery: ledger.recover(start), logs, cold, projectionError, receiptRecovery}), {flag: 'wx'});
  } finally {await storage.dispose();}
  process.exit(0);
}

const report = {pid: process.pid, cases: [], children: [], boundary: 'real Qwen/native Router, actual Bash/default ToolRuntime and scheduler, native storage/default source stdio; first single result after-write acknowledgement fault; no Gateway/SDK, batch partial save, physical disk fault or owner reconciliation'};
if (gatewayMode) report.boundary = report.boundary.replace('no Gateway/SDK,', 'WebSocket Gateway/RemoteGateway/SDK queries and independent process old-run replay; no');
if (doubleResult) report.boundary = report.boundary.replace('first single result after-write acknowledgement fault', 'second of two same-batch results after-write acknowledgement fault').replace('no batch partial save,', 'no before-write partial save,');
if (beforeSecondSave) report.boundary = report.boundary.replace('second of two same-batch results after-write acknowledgement fault',
  'second of two same-batch results rejected before native save, ordinary error and typed unknown controls').replace('no before-write partial save,', 'injected partial result save; no');
if (killSidecarAfterResults) report.boundary = 'host stays alive; two native Bash effects and domain results saved; audit kills isolated default stdio child with SIGKILL before second result save callback returns; actual EOF, Gateway/SDK and independent cold read; no host crash, physical disk failure or owner reconciliation';
if (killSidecarAfterResults && resumeSamePath) report.boundary += '; independent original-path public resume, first new turn compensation and real Qwen followup, unchanged effects/Registry and independent post-resume old Gateway replay';
if (controlProbe) report.boundary += '; diagnostic holds original final before host delivery, probes same live default sidecar status/resume/ack/status, then delivers unchanged final; not automatic client reconciliation';
if (restartControls) report.boundary += '; after original child/session/writer close, a fresh default CLI receives old identity controls without execute; native transcript/effects/Registry retained';
if (recoverReceipts) report.boundary += '; independent original-path native writer receipt lookup/repeat/conflict controls with save tripwire; not Context repair or owner reconciliation';
if (projectionSaveUnknown) report.boundary = 'real Qwen/native Router/default source stdio/default scheduler/Bash/native storage/Gateway; tool_result_message native append completes before audit throws typed unknown at recordDurableMessage return; independent original-path receipt lookup and conflict controls; not a physical disk fault, Context repair or old owner reconciliation';
if (projectionSaveUnknown && controlProbe) report.boundary += '; diagnostic holds original completed/unknown final, probes same live sidecar status/resume/ack/status, then delivers unchanged final; not automatic client reconciliation';
if (projectionSaveUnknown && resumeSamePath) report.boundary += '; independent public resume on the original storage path, real new-turn HTTP and post-resume independent old Gateway cold query; no transcript import or old-operation settlement';
if (sameWriterReceipt) report.boundary += '; before Gateway shutdown, original writer native query and original commit memo/rejection identity probes without save; cold writer recovery remains separate';
if (duplicateResults) report.boundary = 'real Qwen/default source stdio/native storage/Gateway; audit wraps the actual session default scheduler after composition and delegates original ToolRuntime/Bash exactly once, then returns baseline or same-ID conflicting duplicate before/after the original result; no production patch, default scheduler spontaneous corruption, M16 direct-path acceptance or owner reconciliation';
const root = await mkdtemp(join(tmpdir(), 'b-recorder-real-'));
report.root = root;
const children = [];
function start(command, args, options) {
  const child = spawn(command, args, options), record = {child, stderr: ''};
  record.exit = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => {record.done = {code, signal}; resolve(record.done);});
  });
  child.stderr?.on('data', chunk => {record.stderr += chunk;});
  children.push(record); return record;
}
async function stop(record) {
  if (record.done) return;
  record.child.kill('SIGTERM');
  const timer = setTimeout(() => record.child.kill('SIGKILL'), 3000);
  try {await record.exit;} finally {clearTimeout(timer);}
}
let failure;
try {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const ssh = start('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
    '-N', '-L', `127.0.0.1:${port}:127.0.0.1:8000`, 'jinan40'], {stdio: ['ignore', 'ignore', 'pipe']});
  const url = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {if ((await fetch(url + '/models', {signal: AbortSignal.timeout(2000)})).ok) {ready = true; break;}} catch {}
    assert.equal(ssh.done, undefined, ssh.stderr);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, 'provider unavailable');
  for (const variant of duplicateResults ? ['normal', 'duplicate-first', 'duplicate-last'] : projectionSaveUnknown ? ['normal', 'projection-after-write-unknown'] : killSidecarAfterResults ? ['normal'] : process.env.B_RECORDER_CRASH_WORKER ? [['projected', 'consumed'].includes(process.env.B_RECORDER_CRASH_CUT) ? 'normal' : 'before-write-unknown'] : beforeSecondSave ? ['normal', 'before-write-error', 'before-write-unknown'] : ['normal', 'after-write-unknown']) {
    const projectRoot = join(root, variant); await mkdir(projectRoot);
    const storageConfig = {projectRoot, pilotHome: root, sessionId: 'b-recorder-' + variant};
    const storage = createAgentProjectSessionStorage(storageConfig);
    const item = {variant, http: [], wire: [], events: [], executions: [], permissions: [], preparations: [], sidecars: []};
    report.cases.push(item);
    const command = "printf 'B_RECORDER_ONCE\\n' >> effects.log";
    const commands = doubleResult ? [1, 2].map(index => killSidecarAfterResults || process.env.B_RECORDER_CRASH_CUT === 'consumed'
      ? `echo B_RECORDER_${index} >> effects.log` : `printf 'B_RECORDER_${index}\\n' >> effects.log`) : [command];
    if (doubleResult) item.savedResults = [];
    let writes = 0;
    let projectionFailure;
    let activeConnection;
    async function crashCheckpoint(type) {
      item.storageConfig = storageConfig; item.transcriptPath = storage.transcriptPath;
      item.logsRoot = join(projectRoot, 'logs'); item.resultWrites = writes;
      item.effects = await readFile(join(projectRoot, 'effects.log'), 'utf8');
      item.rawTranscript = await readFile(storage.transcriptPath, 'utf8');
      const checkpointPath = join(root, 'crash-checkpoint.json');
      await writeFile(checkpointPath, JSON.stringify({pid: process.pid, root, item,
        children: children.map(record => ({pid: record.child.pid}))}), {flag: 'wx'});
      process.send({type, checkpointPath});
      await new Promise(() => {});
    }
    const originalRecord = storage.transcript.recordSessionEvent.bind(storage.transcript);
    storage.transcript.recordSessionEvent = async (sid, tid, event) => {
      if (beforeSecondSave && event.type === 'tool_result') {
        item.saveAttempts ??= [];
        item.saveAttempts.push(structuredClone(event));
        if (variant !== 'normal' && writes === 1) {
          if (process.env.B_RECORDER_CRASH_WORKER) {
            await crashCheckpoint('second-result-before-save');
          }
          item.fault = {receiptId: 'b-recorder-before-save', operationId: 'b-recorder-before-result-2',
            owner: 'transcript', confirmation: 'unknown', entries: []};
          if (variant === 'before-write-unknown') throw new CommitResultUnknownError(item.fault);
          throw Error('B recorder rejected second result before native save');
        }
      }
      const result = await originalRecord(sid, tid, event);
      if (event.type === 'tool_result') {
        writes++;
        item.savedResult = structuredClone(event);
        if (doubleResult) item.savedResults.push(structuredClone(event));
        if (killSidecarAfterResults && writes === commands.length) {
          item.sidecarKill = {hostPid: process.pid, childPid: activeConnection.child.pid,
            rawBefore: await readFile(storage.transcriptPath, 'utf8'),
            effectsBefore: await readFile(join(projectRoot, 'effects.log'), 'utf8'),
            wireBefore: structuredClone(item.wire)};
          assert.equal(activeConnection.child.kill('SIGKILL'), true);
          await item.sidecars[0].exitPromise;
          item.sidecarKill.exit = structuredClone(item.sidecars[0].exit);
          item.sidecarKill.rawAfterExit = await readFile(storage.transcriptPath, 'utf8');
        }
        if (variant === 'after-write-unknown' && writes === commands.length) {
          item.fault = {receiptId: 'b-recorder-unknown', operationId: 'b-recorder-result-' + commands.length, owner: 'transcript', confirmation: 'unknown', entries: []};
          throw new CommitResultUnknownError(item.fault);
        }
      }
      return result;
    };
    if (projectionSaveUnknown) {
      const originalMessage = storage.transcript.recordDurableMessage.bind(storage.transcript);
      storage.transcript.recordDurableMessage = async (sid, tid, message) => {
        const result = await originalMessage(sid, tid, message);
        if (variant === 'projection-after-write-unknown' && message.content.some(block => block.type === 'tool_result')) {
          assert.equal(item.projectionFault, undefined, 'one projection acknowledgement fault only');
          const raw = await readFile(storage.transcriptPath, 'utf8');
          const entry = raw.trim().split('\n').map(JSON.parse).findLast(entry => entry.type === 'tool_result_message');
          assert.ok(entry?.runtimeCommit);
          const saved = entry.runtimeCommit;
          const receipt = {receiptId: saved.receiptId, operationId: saved.operationId, owner: saved.owner,
            confirmation: 'unknown', entries: [{entryId: entry.entryId, sequence: entry.sequence, recordKind: entry.type}]};
          item.projectionFault = {entry: structuredClone(entry), rawAtFault: raw, receipt,
            effectsAtFault: await readFile(join(projectRoot, 'effects.log'), 'utf8')};
          projectionFailure = new CommitResultUnknownError(receipt);
          throw projectionFailure;
        }
        return result;
      };
    }
    const tools = new ToolRegistry(), bash = createBashTool();
    tools.register({...bash, async checkPermissions(input) {
      assert.ok(commands.includes(input.command), 'only exact audit commands allowed'); item.permissions.push(structuredClone(input));
      return {type: 'allow', reason: {type: 'tool', toolName: 'bash', message: 'Audit exact command in fresh temporary workspace'}};
    }, async execute(input, context) {
      assert.ok(commands.includes(input.command), 'only exact audit commands allowed'); item.executions.push({input: structuredClone(input), toolCallId: context.currentToolCallId});
      return bash.execute(input, context);
    }});
    const modelName = 'Qwen3.5-27B';
    const config = parseModelConfig({providers: {audit: {protocol: 'openai', url, apiKey: 'not-used', timeoutMs: 45000,
      retry: {requestMaxRetries: 0, streamMaxRetries: 0}, extraBody: {chat_template_kwargs: {enable_thinking: false}, ...(doubleResult ? {parallel_tool_calls: true} : {})},
      models: {[modelName]: {capabilities: {supportsStreaming: true}}}}}});
    const registry = new ModelInvocationProviderRegistry();
    registry.register(createNativeModelInvocationProvider(config.providers.audit, {fetch: async (target, init) => {
      const response = await fetch(target, init); item.http.push({status: response.status, body: JSON.parse(init.body)}); return response;
    }}));
    const router = createRouterRuntime({enabled: true, scenarios: {default: {id: 'audit/' + modelName, provider: 'audit', model: modelName}},
      fallback: {default: [], maxFallbacks: 0}, transientRetry: {enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0},
      zeroUsageRetry: {enabled: false, maxAttempts: 1}, stats: {enabled: false}}, {modelInvoker: createRegistryRouterModelInvocationPort(registry)});
    const logsRoot = join(projectRoot, 'logs');
    const sink = new JsonlInvocationLogSink({root: logsRoot});
    const native = createRouterModelInvokerPort(router, {workspaceId: 'b-recorder', invocationLogSink: sink});
    const model = {...native, async prepare(input) {
      assert.ok(item.preparations.length < 2, 'bounded two real model invocations');
      const hasResult = input.request.messages.some(message => message.content.some(block => block.type === 'tool_result'));
      if (process.env.B_RECORDER_CRASH_WORKER && ['projected', 'consumed'].includes(process.env.B_RECORDER_CRASH_CUT) && hasResult) {
        item.nextPrepareInput = structuredClone(input.request);
        if (process.env.B_RECORDER_CRASH_CUT === 'projected') await crashCheckpoint('projected-results-before-next-prepare');
      }
      const prepared = await native.prepare({...input, request: {...input.request, maxOutputTokens: doubleResult ? 512 : 256,
        ...(doubleResult && hasResult ? {tools: undefined} : {}),
        toolChoice: hasResult ? 'none' : doubleResult ? 'auto' : {type: 'tool', name: 'bash'}}});
      item.preparations.push({invocationId: input.context.invocationId, request: structuredClone(prepared.request)});
      return prepared;
    }, async *stream(input) {
      if (process.env.B_RECORDER_CRASH_WORKER && process.env.B_RECORDER_CRASH_CUT === 'consumed' && item.preparations.length === 2) {
        item.secondProviderEvents = [];
        for await (const event of native.stream(input)) item.secondProviderEvents.push(structuredClone(event));
        await crashCheckpoint('second-provider-complete-before-stream-delivery');
      }
      for await (const event of native.stream(input)) yield event;
    }};
    const stdio = createStdioAgentLoopSidecarConnectionFactory({command: process.execPath,
      args: ['--import', 'tsx', fileURLToPath(new URL('../../../../src/cli/pilotdeck-agent-loop-sidecar.ts', import.meta.url))],
      cwd: process.cwd(), env: {...process.env, PILOTDECK_AGENT_LOOP_FACTORY: '', PILOTDECK_AGENT_LOOP_TCP_PORT: ''}});
    const factory = createAgentLoopSidecarRuntimeFactory({connect: async input => {
      const connection = await stdio(input);
      activeConnection = connection;
      const row = {pid: connection.child.pid}; item.sidecars.push(row);
      row.exitPromise = new Promise(resolve => connection.child.once('exit', (code, signal) => {row.exit = {code, signal}; resolve();}));
      let binding;
      return {send(message) {item.wire.push({direction: 'send', message: structuredClone(message)}); return connection.send(message);},
        async *receive() {
          const iterator = connection.receive()[Symbol.asyncIterator]();
          for (;;) {
            const next = await iterator.next(); if (next.done) return;
            const message = next.value;
            item.wire.push({direction: 'receive', message: structuredClone(message)});
            if (message.moduleInstanceId) binding = {moduleInstanceId: message.moduleInstanceId, connectionGeneration: message.connectionGeneration};
            if (controlProbe && message.final) {
              item.controls = {final: structuredClone(message), beforeRaw: await readFile(storage.transcriptPath, 'utf8'),
                beforeEffects: await readFile(join(projectRoot, 'effects.log'), 'utf8'), exchanges: []};
              for (const [index, method] of ['status', 'resume', 'ack', 'status'].entries()) {
                const request = {kind: 'request', messageId: 'b-terminal-control-' + index, method,
                  ...(method === 'status' ? {requestId: message.requestId} : {streamId: message.streamId, lastAppliedSequence: message.sequence - 1,
                    ...(method === 'resume' ? {previousBinding: binding} : {})})};
                item.wire.push({direction: 'send', message: structuredClone(request)}); await connection.send(request);
                const timer = setTimeout(() => connection.child.kill('SIGKILL'), 5000);
                let response;
                try {const nextControl = await iterator.next(); assert.equal(nextControl.done, false); response = nextControl.value;}
                finally {clearTimeout(timer);}
                item.wire.push({direction: 'receive', message: structuredClone(response)});
                assert.equal(response.inReplyTo, request.messageId);
                item.controls.exchanges.push({request, response});
              }
              item.controls.afterRaw = await readFile(storage.transcriptPath, 'utf8');
              item.controls.afterEffects = await readFile(join(projectRoot, 'effects.log'), 'utf8');
              assert.equal(item.controls.beforeRaw, item.controls.afterRaw);
              assert.equal(item.controls.beforeEffects, item.controls.afterEffects);
            }
            yield message;
          }
        },
        close: reason => connection.close(reason)};
    }});
    const {session, handle} = createAgentSessionWithStorage({sessionId: storageConfig.sessionId, storage, transcript: storage.transcript,
      collectFileArtifacts: false, agentLoopFactory: factory,
      ...(duplicateResults ? {__configure({scope}) {
        const scheduler = scope.services.toolScheduler, original = scheduler.executeAll;
        item.schedulerProbe = {className: scheduler.constructor.name, runtimeClassName: scope.services.toolRuntime.constructor.name, batches: []};
        assert.equal(item.schedulerProbe.className, 'ConcurrentToolScheduler');
        scheduler.executeAll = async function (...args) {
          const results = await original.apply(this, args);
          const conflicting = {...structuredClone(results[0]), content: [{type: 'text', text: 'B_CONFLICTING_DUPLICATE'}],
            data: {...structuredClone(results[0].data), auditDuplicate: true}};
          const returned = variant === 'normal' ? results : variant === 'duplicate-first' ? [conflicting, ...results] : [...results, conflicting];
          item.schedulerProbe.batches.push({calls: structuredClone(args[0]), original: structuredClone(results), returned: structuredClone(returned)});
          return returned;
        };
        return () => {scheduler.executeAll = original;};
      }} : {}),
      config: {agentLoop: {preset: 'legacy'}, provider: 'audit', model: modelName, cwd: projectRoot, maxOutputTokens: 256,
        permissionMode: 'default', permissionContext: createDefaultPermissionContext({cwd: projectRoot, canPrompt: false})},
      dependencies: {router, tools: {registry: tools}, ports: {model}}});
    try {
      try {
      const text = doubleResult
        ? `In your very first response emit exactly two separate bash tool calls together in one batch, first with command ${JSON.stringify(commands[0])}, second with command ${JSON.stringify(commands[1])}. Do not combine commands, change commands, or wait for a result between the two calls. After both tool results, reply B_RECORDER_DONE without any further tool calls even if the tools report errors.`
        : `Call bash exactly once with command ${JSON.stringify(command)}. Do not change the command. After the tool result, reply B_RECORDER_DONE without any further tool calls, even if the tool reports an error.`;
      if (gatewayMode) {
        const originalSubmit = session.submit.bind(session);
        session.submit = async function* (...args) {for await (const event of originalSubmit(...args)) {item.events.push(structuredClone(event)); yield event;}};
        item.gatewayInput = {sessionKey: storageConfig.sessionId, runId: 'b-recorder-gateway-' + variant,
          channelKey: 'test', projectKey: projectRoot, message: text, timeoutMs: 30000};
        let creations = 0;
        item.gateway = await queryGateway(join(projectRoot, 'registry.json'), item.gatewayInput, () => {creations++; return handle;}, async (remote, sdk) => {
          const live = [];
          for await (const event of remote.submitTurn(item.gatewayInput)) live.push(event);
          const first = await queryRun(remote, sdk, item.gatewayInput), before = await readFile(storage.transcriptPath, 'utf8');
          const beforeCounts = {http: item.http.length, wire: item.wire.length, executions: item.executions.length};
          const replay = [];
          for await (const event of remote.submitTurn(item.gatewayInput)) replay.push(event);
          const after = await queryRun(remote, sdk, item.gatewayInput);
          if (sameWriterReceipt) {
            const beforeRaw = await readFile(storage.transcriptPath, 'utf8');
            const effectsPath = join(projectRoot, 'effects.log'), registryPath = join(projectRoot, 'registry.json');
            const effectsBefore = await readFile(effectsPath, 'utf8'), registryBefore = await readFile(registryPath, 'utf8');
            const entries = beforeRaw.trim().split('\n').map(JSON.parse);
            const projection = entries.find(entry => entry.type === 'tool_result_message'), saved = projection.runtimeCommit;
            const ownerQuery = storage.transcript.queryCommitEntries.bind(storage.transcript);
            const nativeEntries = await ownerQuery(saved.operationId);
            let queryCalls = 0, saveCalls = 0;
            storage.transcript.queryCommitEntries = async operationId => {queryCalls++; return ownerQuery(operationId);};
            const save = async () => {saveCalls++; throw Error('original saved projection must not be saved again');};
            const settle = promise => promise.then(receipt => ({receipt}), error => ({error}));
            const projectError = error => error && {name: error.name, code: error.code, message: error.message, receipt: error.receipt};
            try {
              const first = commitTranscript(storage.transcript, saved.operationId, saved.input, save);
              const repeated = commitTranscript(storage.transcript, saved.operationId, structuredClone(saved.input), save);
              const a = await settle(first), b = await settle(repeated);
              assert.equal(first, repeated); assert.equal(saveCalls, 0); assert.equal(queryCalls, 0);
              assert.deepEqual(nativeEntries, [projection]);
              if (variant === 'normal') {assert.equal(a.error, undefined); assert.deepEqual(a.receipt, b.receipt);}
              else {assert.equal(a.error, projectionFailure); assert.equal(b.error, projectionFailure);}
              await assert.rejects(commitTranscript(storage.transcript, saved.operationId,
                {...structuredClone(saved.input), auditConflict: true}, save), /Commit operation payload conflict/);
              const rawAfter = await readFile(storage.transcriptPath, 'utf8');
              const effectsAfter = await readFile(effectsPath, 'utf8'), registryAfter = await readFile(registryPath, 'utf8');
              const afterQuery = await queryRun(remote, sdk, item.gatewayInput);
              assert.equal(rawAfter, beforeRaw); assert.equal(effectsAfter, effectsBefore); assert.equal(registryAfter, registryBefore);
              assert.deepEqual(afterQuery, after);
              item.sameWriterReceipt = {nativeEntries, first: {receipt: a.receipt, error: projectError(a.error)},
                repeated: {receipt: b.receipt, error: projectError(b.error)}, samePromise: first === repeated,
                originalErrorIdentity: variant === 'normal' ? null : a.error === projectionFailure && b.error === projectionFailure,
                queryCalls, saveCalls, conflictRejected: true, rawBefore: beforeRaw, rawAfter,
                effectsBefore, effectsAfter, registryBefore, registryAfter, beforeQuery: after, afterQuery,
                beforeCounts, afterCounts: {http: item.http.length, wire: item.wire.length, executions: item.executions.length}};
            } finally {storage.transcript.queryCommitEntries = ownerQuery;}
          }
          return {live, first, replay, after, beforeCounts,
            afterCounts: {http: item.http.length, wire: item.wire.length, executions: item.executions.length},
            transcriptUnchanged: before === await readFile(storage.transcriptPath, 'utf8')};
        });
        item.gateway.creations = creations;
      } else {
        for await (const event of session.submit({type: 'text', text},
          {turnId: 'b-recorder-turn', invocationLogSink: sink, execution: {workspaceId: 'b-recorder'}})) item.events.push(event);
      }
      } catch (error) {
        if (!beforeSecondSave && !projectionSaveUnknown) throw error;
        item.submitError = {name: error.name, code: error.code, message: error.message, stack: error.stack};
      }
      item.effects = await readFile(join(projectRoot, 'effects.log'), 'utf8');
      item.resultWrites = writes;
      item.rawTranscript = await readFile(storage.transcriptPath, 'utf8');
    } finally {
      await session.dispose(); await storage.dispose(); await registry.dispose();
      for (const row of item.sidecars) {await row.exitPromise; delete row.exitPromise;}
    }
    if (restartControls) {
      const registryPath = join(projectRoot, 'registry.json'), effectsPath = join(projectRoot, 'effects.log');
      const counts = () => ({http: item.http.length, tools: item.executions.length});
      const probe = {originalExit: structuredClone(item.sidecars[0].exit), beforeRaw: await readFile(storage.transcriptPath, 'utf8'),
        beforeEffects: await readFile(effectsPath, 'utf8'), beforeRegistry: await readFile(registryPath, 'utf8'),
        beforeCounts: counts(), exchanges: []};
      item.restartedControls = probe;
      assert.throws(() => process.kill(item.sidecars[0].pid, 0), error => error.code === 'ESRCH');
      const connection = await stdio(); probe.pid = connection.child.pid;
      const exit = new Promise(resolve => connection.child.once('exit', (code, signal) => {probe.exit = {code, signal}; resolve();}));
      const timer = setTimeout(() => connection.child.kill('SIGKILL'), 15000);
      try {
        const iterator = connection.receive()[Symbol.asyncIterator]();
        const final = item.controls.final, oldBinding = item.controls.exchanges[1].request.previousBinding;
        const requests = [
          {method: 'hello', payload: {}}, {method: 'capabilities', payload: {}},
          {method: 'status', requestId: final.requestId},
          {method: 'resume', streamId: final.streamId, previousBinding: oldBinding, lastAppliedSequence: final.sequence},
          {method: 'ack', streamId: final.streamId, lastAppliedSequence: final.sequence},
          {method: 'status', requestId: final.requestId},
        ];
        for (const [index, fields] of requests.entries()) {
          const request = {kind: 'request', messageId: 'b-restarted-control-' + index, ...fields};
          await connection.send(request);
          const next = await iterator.next(); assert.equal(next.done, false);
          probe.exchanges.push({request, response: next.value});
          assert.equal(next.value.inReplyTo, request.messageId);
        }
        probe.afterRaw = await readFile(storage.transcriptPath, 'utf8');
        probe.afterEffects = await readFile(effectsPath, 'utf8'); probe.afterRegistry = await readFile(registryPath, 'utf8');
        probe.afterCounts = counts();
        assert.equal(probe.beforeRaw, probe.afterRaw); assert.equal(probe.beforeEffects, probe.afterEffects);
        assert.equal(probe.beforeRegistry, probe.afterRegistry); assert.deepEqual(probe.beforeCounts, probe.afterCounts);
      } finally {await connection.close('b-restarted-controls'); await exit; clearTimeout(timer);}
      assert.deepEqual(probe.exit, {code: 0, signal: null});
    }
    const output = join(projectRoot, 'reader.json');
    const reader = start(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--reader'],
      {stdio: ['ignore', 'ignore', 'pipe'], env: {...process.env, B_RECORDER_STORAGE: JSON.stringify(storageConfig),
        ...(recoverReceipts ? {B_RECORDER_RECOVER_RECEIPTS: '1'} : {}),
        ...(killSidecarAfterResults ? {B_RECORDER_DIAGNOSE_PAIRING: '1'} : {}),
        ...(gatewayMode ? {B_RECORDER_GATEWAY_INPUT: JSON.stringify(item.gatewayInput)} : {}),
        B_RECORDER_LOGS: logsRoot, B_RECORDER_READER_OUTPUT: output}});
    await reader.exit; assert.equal(reader.done.code, 0, reader.stderr);
    item.disk = JSON.parse(await readFile(output, 'utf8'));
    assert.equal(item.effects, doubleResult ? 'B_RECORDER_1\nB_RECORDER_2\n' : 'B_RECORDER_ONCE\n');
    assert.equal(item.resultWrites, beforeSecondSave && variant !== 'normal' ? 1 : commands.length);
    assert.equal(item.executions.length, commands.length);
    if (beforeSecondSave) assert.ok(item.http.length >= 1 && item.http.length <= 2);
    else assert.equal(item.http.length, projectionSaveUnknown && variant !== 'normal' ? 1 : 2);
    if (doubleResult) {
      const batches = item.wire.filter(row => row.message.module === 'capability' && row.message.payload?.operation === 'execute_batch');
      assert.equal(batches.length, 1); assert.equal(batches[0].message.payload.calls.length, 2);
    }
    assert.deepEqual(item.disk.diagnostics, []);
    if (resumeSamePath) {
      item.storageConfig = storageConfig; item.transcriptPath = storage.transcriptPath;
      const sourcePath = join(projectRoot, 'same-path-source.json'), outputPath = join(projectRoot, 'same-path-output.json');
      await writeFile(sourcePath, JSON.stringify({passed: true, cases: [item]}), {flag: 'wx'});
      const inputPath = join(projectRoot, 'same-path-input.json');
      await writeFile(inputPath, JSON.stringify({sourcePath, outputPath, storageConfig, transcriptPath: storage.transcriptPath}), {flag: 'wx'});
      const resumeScript = killSidecarAfterResults ? './verify-sidecar-kill-public-resume.mjs' : './verify-recorder-resume.mjs';
      const resume = start(process.execPath, ['--import', 'tsx', fileURLToPath(new URL(resumeScript, import.meta.url)), '--same-path',
        ...(killSidecarAfterResults ? ['--real-provider', '--followup'] : [])],
        {stdio: ['ignore', 'ignore', 'pipe'], env: {...process.env,
          [killSidecarAfterResults ? 'B_KILL_RESUME_SAME_PATH' : 'B_RECORDER_RESUME_SAME_PATH']: inputPath}});
      await resume.exit;
      item.samePath = JSON.parse(await readFile(outputPath, 'utf8'));
      assert.equal(resume.done.code, 0, resume.stderr); assert.equal(item.samePath.passed, true);
      let creations = 0;
      const rawBefore = await readFile(storage.transcriptPath, 'utf8');
      item.afterResumeGateway = await queryGateway(join(projectRoot, 'registry.json'), item.gatewayInput, () => {
        creations++; throw Error('old Registry replay after resume must not create Session');
      }, async (remote, sdk) => {
        const before = await queryRun(remote, sdk, item.gatewayInput), replay = [];
        for await (const event of remote.submitTurn(item.gatewayInput)) replay.push(event);
        return {before, replay, after: await queryRun(remote, sdk, item.gatewayInput)};
      });
      item.afterResumeGateway.creations = creations;
      item.afterResumeGateway.transcriptUnchanged = rawBefore === await readFile(storage.transcriptPath, 'utf8');
      assert.deepEqual(item.afterResumeGateway.before, item.gateway.first);
      assert.deepEqual(item.afterResumeGateway.after, item.gateway.first);
      assert.deepEqual(item.afterResumeGateway.replay, item.gateway.live);
      assert.equal(creations, 0); assert.equal(item.afterResumeGateway.transcriptUnchanged, true);
      if (killSidecarAfterResults || projectionSaveUnknown) {
        const afterOutput = join(projectRoot, 'after-resume-reader.json');
        const afterReader = start(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--reader'],
          {stdio: ['ignore', 'ignore', 'pipe'], env: {...process.env, B_RECORDER_STORAGE: JSON.stringify(storageConfig),
            B_RECORDER_GATEWAY_INPUT: JSON.stringify(item.gatewayInput), B_RECORDER_LOGS: logsRoot,
            B_RECORDER_READER_OUTPUT: afterOutput}});
        await afterReader.exit; assert.equal(afterReader.done.code, 0, afterReader.stderr);
        item.afterResumeDisk = JSON.parse(await readFile(afterOutput, 'utf8'));
        // Compare the persisted JSON contract across processes, including SDK error values.
        const serializedFirst = JSON.parse(JSON.stringify(item.gateway.first));
        assert.deepEqual(item.afterResumeDisk.cold.beforeQuery, serializedFirst);
        assert.deepEqual(item.afterResumeDisk.cold.afterQuery, serializedFirst);
        assert.deepEqual(item.afterResumeDisk.cold.replayEvents, item.gateway.live);
        assert.equal(item.afterResumeDisk.cold.creations, 0);
      }
    }
  }
  report.passed = true;
} catch (error) {failure = error; report.error = {name: error.name, message: error.message, stack: error.stack};}
finally {
  for (const record of children.reverse()) {await stop(record); report.children.push({pid: record.child.pid, ...record.done, stderr: record.stderr});}
  await rm(root, {recursive: true, force: true}); report.cleaned = true;
  await writeFile(new URL('./artifacts/' + (process.env.B_RECORDER_ARTIFACT ?? (doubleResult ? 'recorder-real-double-gateway.json' : gatewayMode ? 'recorder-real-gateway.json' : 'recorder-real-stdio.json')), import.meta.url), JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
}
console.log(JSON.stringify({pid: report.pid, passed: report.passed, cases: report.cases.map(item => ({variant: item.variant, http: item.http.length,
  executions: item.executions.length, entries: item.disk?.entries.length, recovery: item.disk?.recovery})), error: report.error}));
if (failure) throw failure;
