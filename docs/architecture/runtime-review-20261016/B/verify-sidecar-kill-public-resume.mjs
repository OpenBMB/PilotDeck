import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {resumeAgentSession} from '../../../../src/session/resume/resumeAgentSession.ts';
import {createAgentProjectSessionStorage} from '../../../../src/session/storage/ProjectSessionStorage.ts';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {createAgentLoopSidecarRuntimeFactory} from '../../../../src/agent/modules/transport/agentLoopSidecarClient.ts';
import {createStdioAgentLoopSidecarConnectionFactory} from '../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts';
import {ToolRegistry} from '../../../../src/tool/registry/ToolRegistry.ts';
import {createBashTool} from '../../../../src/tool/builtin/bash.ts';
import {createDefaultPermissionContext} from '../../../../src/permission/index.ts';
import {createRouterRuntime} from '../../../../src/router/RouterRuntime.ts';
import {parseModelConfig} from '../../../../src/model/config/parseModelConfig.ts';
import {ModelInvocationProviderRegistry, createNativeModelInvocationProvider} from '../../../../src/model/providers/ModelInvocationProviderRegistry.ts';
import {createRegistryRouterModelInvocationPort} from '../../../../src/router/provider/RouterModelInvocationPort.ts';
import {createRouterModelInvokerPort} from '../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts';
import {JsonlInvocationLogSink} from '../../../../src/storage/invocationStorage.ts';

const realProvider = process.argv.includes('--real-provider');
const followup = process.argv.includes('--followup');
const samePath = process.argv.includes('--same-path');
if (followup) assert.ok(realProvider, '--followup requires --real-provider');
if (samePath) assert.ok(realProvider && followup && process.env.B_KILL_RESUME_SAME_PATH,
  '--same-path requires --real-provider --followup and original storage input');
const failure = error => ({name: error.name, code: error.code, message: error.message});
async function inspect(storageConfig, logsRoot) {
  const storage = createAgentProjectSessionStorage(storageConfig);
  try {
    const disk = await storage.restore(); new SessionRuntime().restore(disk.entries);
    const replay = replayTranscriptEntries(disk.entries);
    let projectionError;
    try {new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);} catch (error) {projectionError = failure(error);}
    const starts = disk.entries.filter(entry => entry.type === 'agent_loop_operation_started');
    const ledger = new SessionAgentLoopOperationLedger({sessionId: storageConfig.sessionId, transcript: storage.transcript, restoredEntries: disk.entries});
    const logs = [];
    if (logsRoot) {
      async function scan(path) {
        for (const entry of await readdir(path, {withFileTypes: true})) {
          const full = join(path, entry.name);
          if (entry.isDirectory()) await scan(full);
          else if (entry.name === 'invocations.jsonl') logs.push(...(await readFile(full, 'utf8')).split('\n').filter(Boolean).map(JSON.parse));
        }
      }
      await scan(logsRoot);
    }
    return {pid: process.pid, ...disk, replay, projectionError, logs,
      recoveries: starts.map(start => ({start, recovery: ledger.recover(start)}))};
  } finally {await storage.dispose();}
}
if (process.argv.includes('--reader')) {
  const input = JSON.parse(process.env.B_KILL_RESUME_READER);
  await writeFile(input.output, JSON.stringify(await inspect(input.storageConfig, input.logsRoot)), {flag: 'wx'});
  process.exit(0);
}
const samePathInput = samePath ? JSON.parse(await readFile(process.env.B_KILL_RESUME_SAME_PATH, 'utf8')) : undefined;
const sourceLocation = samePath ? samePathInput.sourcePath : new URL('./artifacts/recorder-result-sidecar-kill-v2.json', import.meta.url);
const source = JSON.parse(await readFile(sourceLocation, 'utf8'));
assert.equal(source.passed, true);
const original = source.cases[0];
const root = await mkdtemp(join(tmpdir(), 'b-kill-public-resume-'));
const report = {pid: process.pid, root, source: 'recorder-result-sidecar-kill-v2.json', wire: [], sidecars: [], attempts: [],
  counters: {prepare: 0, stream: 0, tools: 0}, http: [], preparations: [],
  boundary: 'exact exported original JSONL imported into fresh temporary native storage; public resume/default stdio; guarded model and tools, no real provider/new effect/original-path recovery or unknown reconciliation'};
if (realProvider) report.boundary = 'exact exported original JSONL imported into fresh temporary native storage; public resume/default stdio/native Router/real Qwen with tool_choice none; tools guarded; no original-path recovery, real tool retry or old unknown reconciliation';
if (samePath) {
  report.source = samePathInput.sourcePath;
  report.boundary = 'independent process public resume on original native storage path after original Session/writer/stdio close following child SIGKILL; effects and Registry retained; real Qwen followup with guarded tools; no transcript import, host crash or old unknown reconciliation';
}
const storageConfig = samePath ? samePathInput.storageConfig
  : {projectRoot: join(root, 'project'), pilotHome: root, sessionId: original.disk.entries[0].sessionId};
const storage = createAgentProjectSessionStorage(storageConfig);
report.storageConfig = storageConfig; report.transcriptPath = storage.transcriptPath;
let resumed, reader, readerDone, readerExit, error, ssh, sshDone, sshExit, registry, logsRoot, sink;
try {
  if (samePath) {
    assert.equal(storage.transcriptPath, samePathInput.transcriptPath);
    report.effectsBefore = await readFile(join(storageConfig.projectRoot, 'effects.log'), 'utf8');
    report.registryBefore = await readFile(join(storageConfig.projectRoot, 'registry.json'), 'utf8');
  } else {
    await mkdir(dirname(storage.transcriptPath), {recursive: true});
    await writeFile(storage.transcriptPath, original.rawTranscript, {flag: 'wx'});
  }
  report.initialRaw = await readFile(storage.transcriptPath, 'utf8');
  assert.equal(report.initialRaw, original.rawTranscript);
  const tools = new ToolRegistry();
  tools.register({...createBashTool(), async execute() {report.counters.tools++; throw Error('audit tool guard');}});
  let model = {async prepare() {report.counters.prepare++; throw Error('audit model prepare guard');},
    async *stream() {report.counters.stream++; throw Error('audit model stream guard');}};
  let providerPort = model;
  if (realProvider) {
    const listener = createServer(); await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
    const port = listener.address().port; await new Promise(resolve => listener.close(resolve));
    ssh = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
      '-N', '-L', `127.0.0.1:${port}:127.0.0.1:8000`, 'jinan40'], {stdio: ['ignore', 'ignore', 'pipe']});
    let stderr = '';
    sshExit = new Promise((resolve, reject) => {ssh.once('error', reject); ssh.once('exit', (code, signal) => {sshDone = {code, signal}; resolve();});});
    ssh.stderr.on('data', chunk => {stderr += chunk;}); report.ssh = {pid: ssh.pid};
    const url = `http://127.0.0.1:${port}/v1`; let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      try {if ((await fetch(url + '/models', {signal: AbortSignal.timeout(2000)})).ok) {ready = true; break;}} catch {}
      assert.equal(sshDone, undefined, stderr); await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'provider unavailable');
    const config = parseModelConfig({providers: {audit: {protocol: 'openai', url, apiKey: 'not-used', timeoutMs: 45000,
      retry: {requestMaxRetries: 0, streamMaxRetries: 0}, extraBody: {chat_template_kwargs: {enable_thinking: false}},
      models: {'Qwen3.5-27B': {capabilities: {supportsStreaming: true}}}}}});
    registry = new ModelInvocationProviderRegistry();
    registry.register(createNativeModelInvocationProvider(config.providers.audit, {fetch: async (target, init) => {
      const response = await fetch(target, init); report.http.push({status: response.status, body: JSON.parse(init.body)}); return response;
    }}));
    providerPort = createRegistryRouterModelInvocationPort(registry);
  }
  const router = createRouterRuntime({enabled: true, scenarios: {default: {id: 'audit/Qwen3.5-27B', provider: 'audit', model: 'Qwen3.5-27B'}},
    fallback: {default: [], maxFallbacks: 0}, transientRetry: {enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0},
    zeroUsageRetry: {enabled: false, maxAttempts: 1}, stats: {enabled: false}}, {modelInvoker: providerPort});
  if (realProvider) {
    logsRoot = join(root, 'logs'); await mkdir(logsRoot);
    sink = new JsonlInvocationLogSink({root: logsRoot});
    const native = createRouterModelInvokerPort(router, {workspaceId: 'b-kill-public-resume', invocationLogSink: sink});
    model = {...native, async prepare(input) {
      report.counters.prepare++; assert.ok(report.counters.prepare <= (followup ? 2 : 1), 'bounded restored calls');
      report.preparations.push({invocationId: input.context.invocationId, originalRequest: structuredClone(input.request)});
      const prepared = await native.prepare({...input, request: {...input.request, toolChoice: 'none', maxOutputTokens: 64}});
      report.preparations.at(-1).request = structuredClone(prepared.request); return prepared;
    }, async *stream(input) {report.counters.stream++; yield* native.stream(input);}};
  }
  const stdio = createStdioAgentLoopSidecarConnectionFactory({command: process.execPath,
    args: ['--import', 'tsx', fileURLToPath(new URL('../../../../src/cli/pilotdeck-agent-loop-sidecar.ts', import.meta.url))],
    cwd: process.cwd(), env: {...process.env, PILOTDECK_AGENT_LOOP_FACTORY: '', PILOTDECK_AGENT_LOOP_TCP_PORT: ''}});
  const factory = createAgentLoopSidecarRuntimeFactory({connect: async input => {
    const connection = await stdio(input), row = {pid: connection.child.pid}; report.sidecars.push(row);
    row.exitPromise = new Promise(resolve => connection.child.once('exit', (code, signal) => {row.exit = {code, signal}; resolve();}));
    return {send(message) {report.wire.push({direction: 'send', message: structuredClone(message)}); return connection.send(message);},
      async *receive() {for await (const message of connection.receive()) {report.wire.push({direction: 'receive', message: structuredClone(message)}); yield message;}},
      close: reason => connection.close(reason)};
  }});
  try {
    resumed = await resumeAgentSession({sessionId: storageConfig.sessionId, storage, collectFileArtifacts: false, agentLoopFactory: factory,
      config: {agentLoop: {preset: 'legacy'}, provider: 'audit', model: 'Qwen3.5-27B', cwd: storageConfig.projectRoot, maxOutputTokens: 64,
        permissionMode: 'default', permissionContext: createDefaultPermissionContext({cwd: storageConfig.projectRoot, canPrompt: false})},
      dependencies: {router, tools: {registry: tools}, ports: {model}}});
    report.resumeReturned = true; report.resumeDiagnostics = resumed.diagnostics; report.snapshot = resumed.session.snapshot();
  } catch (caught) {report.resumeError = failure(caught);}
  if (resumed) {
    const old = original.disk.entries.find(entry => entry.type === 'agent_loop_operation_started');
    for (const [turnId, options] of [[old.turnId, {execution: {runId: old.runId, operationId: old.operationId}}], ['b-kill-resume-new', {}],
      ...(followup ? [['b-kill-resume-followup', {}]] : [])]) {
      const attempt = {turnId, before: {wire: report.wire.length, counters: {...report.counters}}, events: []}; report.attempts.push(attempt);
      try {for await (const event of resumed.session.submit({type: 'text', text: 'Reply B_KILL_RESUME_OK without tools.'}, {turnId, ...options, ...(sink ? {invocationLogSink: sink} : {})})) attempt.events.push(event);}
      catch (caught) {attempt.error = failure(caught);}
      attempt.after = {wire: report.wire.length, counters: {...report.counters}};
      attempt.rawAfter = await readFile(storage.transcriptPath, 'utf8');
    }
  }
} catch (caught) {error = caught; report.error = failure(caught);}
finally {
  if (resumed) {await resumed.session.dispose(); await resumed.handle.dispose('audit-kill-public-resume');}
  await storage.dispose();
  await registry?.dispose();
  for (const row of report.sidecars) {await row.exitPromise; delete row.exitPromise;}
  if (ssh && !sshDone) {
    ssh.kill('SIGTERM'); const timer = setTimeout(() => ssh.kill('SIGKILL'), 3000);
    try {await sshExit;} finally {clearTimeout(timer);}
  }
  if (ssh) report.ssh.exit = sshDone;
}
try {
  report.finalRaw = await readFile(storage.transcriptPath, 'utf8');
  if (samePath) {
    report.effectsAfter = await readFile(join(storageConfig.projectRoot, 'effects.log'), 'utf8');
    report.registryAfter = await readFile(join(storageConfig.projectRoot, 'registry.json'), 'utf8');
    assert.equal(report.effectsAfter, report.effectsBefore); assert.equal(report.registryAfter, report.registryBefore);
  }
  const output = join(root, 'reader.json');
  reader = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--reader'],
    {stdio: ['ignore', 'ignore', 'pipe'], env: {...process.env, B_KILL_RESUME_READER: JSON.stringify({storageConfig, output, logsRoot})}});
  let stderr = '';
  readerExit = new Promise((resolve, reject) => {reader.once('error', reject); reader.once('exit', (code, signal) => {readerDone = {code, signal}; resolve();});});
  reader.stderr.on('data', chunk => {stderr += chunk;});
  await readerExit; report.reader = {pid: reader.pid, ...readerDone, stderr};
  assert.equal(readerDone.code, 0, stderr);
  report.disk = JSON.parse(await readFile(output, 'utf8')); report.passed = !error;
} catch (caught) {error ??= caught; report.error = failure(caught);}
finally {
  if (reader && !readerDone) {reader.kill('SIGKILL'); await readerExit;}
  await rm(root, {recursive: true, force: true}); report.cleaned = true;
  const outputLocation = samePath ? samePathInput.outputPath : new URL('./artifacts/' + (followup ? 'sidecar-kill-public-resume-followup.json' : realProvider ? 'sidecar-kill-public-resume-real.json' : 'sidecar-kill-public-resume.json'), import.meta.url);
  await writeFile(outputLocation, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
}
console.log(JSON.stringify({pid: report.pid, passed: report.passed, resumeReturned: report.resumeReturned, resumeError: report.resumeError,
  attempts: report.attempts.map(attempt => ({turnId: attempt.turnId, error: attempt.error, before: attempt.before, after: attempt.after})), entries: report.disk?.entries.length}));
if (error) throw error;
