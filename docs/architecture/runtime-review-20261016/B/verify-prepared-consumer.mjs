import assert from 'node:assert/strict';
import {spawn, execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseModelConfig} from '../../../../src/model/config/parseModelConfig.ts';
import {ModelInvocationProviderRegistry, createNativeModelInvocationProvider} from '../../../../src/model/providers/ModelInvocationProviderRegistry.ts';
import {createRegistryRouterModelInvocationPort} from '../../../../src/router/provider/RouterModelInvocationPort.ts';
import {createRouterRuntime} from '../../../../src/router/RouterRuntime.ts';
import {createRouterModelInvokerPort} from '../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts';
import {JsonlInvocationLogSink} from '../../../../src/storage/invocationStorage.ts';
import {createHostModelInvokerPort} from '../../../../src/agent/modules/llm/hostModelInvokerPort.ts';
import {createSidecarModuleComposition} from '../../../../src/agent/modules/transport/sidecarHostModulePorts.ts';
import {createSidecarDefaultModuleDispatcher} from '../../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts';
import {HostSteerCommit} from '../../../../src/agent/modules/steer/HostSteerCommit.ts';
import {HostToolCheckpoint} from '../../../../src/agent/modules/checkpoint/hostToolCheckpoint.ts';
import {createDefaultPermissionContext} from '../../../../src/permission/index.ts';
import {AgentLoop} from '../../../../src/agent/loop/AgentLoop.ts';
import {createSidecarAgentTurnCapabilities} from '../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import {JsonlTranscriptWriter} from '../../../../src/session/transcript/JsonlTranscriptWriter.ts';
import {InMemoryTranscriptWriter} from '../../../../src/session/transcript/InMemoryTranscriptWriter.ts';
import {readTranscript} from '../../../../src/session/transcript/TranscriptReader.ts';
import {commitTranscript} from '../../../../src/agent/runtime/context/CommitReceipt.ts';
import {RuntimeObservation} from '../../../../src/agent/runtime/observation/RuntimeObservation.ts';
import {JsonlRuntimeTraceSink, queryRuntimeTrace} from '../../../../src/agent/runtime/observation/TraceStore.ts';
import {createAgentSession} from '../../../../src/agent/session/createAgentSession.ts';
import {resumeAgentSession} from '../../../../src/session/resume/resumeAgentSession.ts';
import {createAgentProjectSessionStorage} from '../../../../src/session/storage/ProjectSessionStorage.ts';
import {createAgentLoopSidecarRuntimeFactory} from '../../../../src/agent/modules/transport/agentLoopSidecarClient.ts';
import {createStdioAgentLoopSidecarConnectionFactory} from '../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';

const here = dirname(fileURLToPath(import.meta.url));
const loopClose = process.argv.includes('--loop-close');
const traceClose = process.argv.includes('--trace');
const sessionStdio = process.argv.includes('--session-stdio');
const consumerProbe = process.argv.includes('--consumer-probe');
const noCancel = process.argv.includes('--no-cancel');
const sessionDispose = process.argv.includes('--session-dispose');
const resumeDispose = process.argv.includes('--resume-dispose');
const postDispose = process.argv.includes('--post-dispose');
const memoryTranscript = process.argv.includes('--memory-transcript');
const replacePrepared = process.argv.includes('--replace-prepared');
const unregisterPrepared = process.argv.includes('--unregister-prepared');
if (unregisterPrepared && !replacePrepared) throw Error('--unregister-prepared requires --replace-prepared');
const retireActive = process.argv.includes('--retire-active');
const retireFailure = process.argv.includes('--retire-failure');
if (retireFailure && !retireActive) throw Error('--retire-failure requires --retire-active');
if (retireActive && (!sessionStdio || !noCancel || sessionDispose || replacePrepared)) throw Error('--retire-active requires --session-stdio --no-cancel without disposal/prepared replacement');
if (replacePrepared && (!sessionStdio || !noCancel || sessionDispose)) throw Error('--replace-prepared requires --session-stdio --no-cancel without --session-dispose');
if (memoryTranscript && !postDispose) throw Error('--memory-transcript requires --post-dispose');
if (postDispose && !sessionDispose) throw Error('--post-dispose requires --session-dispose');
if (resumeDispose && (!sessionStdio || !noCancel || sessionDispose)) throw Error('--resume-dispose requires --session-stdio --no-cancel without --session-dispose');
if (sessionDispose && (!sessionStdio || noCancel)) throw Error('--session-dispose requires --session-stdio and cancellation mode');
if (noCancel && (!sessionStdio || !consumerProbe)) throw Error('--no-cancel requires --session-stdio --consumer-probe');
if (consumerProbe && !sessionStdio) throw Error('--consumer-probe requires --session-stdio');
if (traceClose && !loopClose && !sessionStdio && !process.argv.includes('--reader')) throw Error('--trace requires --loop-close or --session-stdio');
if (process.argv.includes('--reader')) {
  const pending = [];
  async function scan(path) {
    const records = [];
    for (const entry of await readdir(path, {withFileTypes: true})) {
      const full = join(path, entry.name);
      if (entry.isDirectory()) records.push(...await scan(full));
      else if (entry.isFile() && entry.name === 'invocations.jsonl') {
        for (const line of (await readFile(full, 'utf8')).split('\n').filter(Boolean)) records.push(JSON.parse(line));
      } else if (entry.isFile() && path.split('/').includes('.pending')) pending.push({path: full, body: await readFile(full, 'utf8')});
    }
    return records;
  }
  const records = await scan(process.env.B_PREPARED_LOGS);
  const transcripts = process.env.B_PREPARED_TRANSCRIPTS
    ? await Promise.all((process.env.B_PREPARED_SESSION_STDIO ? [process.env.B_PREPARED_SESSION_VARIANT ?? 'stdio-abort'] : ['close', 'abort']).map(async variant => {
      const disk = await readTranscript(process.env.B_PREPARED_TRANSCRIPT_PATH ?? join(process.env.B_PREPARED_TRANSCRIPTS, variant + '.jsonl'));
      if (!process.env.B_PREPARED_SESSION_STDIO) return {variant, ...disk};
      new SessionRuntime().restore(disk.entries);
      const replay = replayTranscriptEntries(disk.entries);
      new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
      const started = disk.entries.find(entry => entry.type === 'agent_loop_operation_started');
      const ledger = new SessionAgentLoopOperationLedger({sessionId: started.sessionId, transcript: {}, restoredEntries: disk.entries});
      return {variant, ...disk, replay, recovery: ledger.recover(started), formalRestore: 'accepted'};
    }))
    : undefined;
  const traces = [];
  for (const scope of JSON.parse(process.env.B_PREPARED_TRACE_SCOPES ?? '[]')) {
    const config = JSON.parse(process.env.B_PREPARED_TRACE_CONFIG);
    const {logicalCallId, ...turn} = scope;
    const turnQuery = await queryRuntimeTrace(config, turn);
    const modelQuery = await queryRuntimeTrace(config, {...turn, modelCall: logicalCallId});
    const mutation = turnQuery.records.find(record => record.name === 'operation.applied');
    const snapshot = mutation?.data.snapshot;
    const messageId = snapshot?.messages?.at(-1)?.messageId;
    const messageQuery = messageId ? await queryRuntimeTrace(config, {...turn, messageId}) : undefined;
    traces.push({scope, turnQuery, modelQuery, messageId, messageQuery});
  }
  const output = JSON.stringify({pid: process.pid, records, pending, transcripts, traces});
  if (process.env.B_PREPARED_READER_OUTPUT) await writeFile(process.env.B_PREPARED_READER_OUTPUT, output, {flag: 'wx'});
  else await new Promise((resolve, reject) => process.stdout.write(output + '\n', error => error ? reject(error) : resolve()));
  process.exit(0);
}

const root = await mkdtemp(join(tmpdir(), 'b-prepared-consumer-'));
const report = {pid: process.pid, root, cases: [], children: [],
  boundary: 'public host port to native dispatcher/Router/provider; no AgentLoop, sidecar transport, Context or session recovery'};
const children = [];
function start(command, args, options) {
  const child = spawn(command, args, options), record = {child, stderr: '', stdout: '', done: undefined};
  record.exit = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => {record.done = {code, signal}; resolve(record.done);});
  });
  child.stdout?.on('data', data => {record.stdout += data;});
  child.stderr?.on('data', data => {record.stderr += data;});
  children.push(record);
  return record;
}
async function stop(record) {
  if (record.done) return;
  record.child.kill('SIGTERM');
  const timer = setTimeout(() => record.child.kill('SIGKILL'), 3000);
  try {await record.exit;} finally {clearTimeout(timer);}
}
const describeError = error => ({name: error.name, message: error.message, code: error.code});
let failure;
try {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const portNumber = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const ssh = start('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
    '-N', '-L', `127.0.0.1:${portNumber}:127.0.0.1:8000`, 'jinan40'], {stdio: ['ignore', 'ignore', 'pipe']});
  const url = `http://127.0.0.1:${portNumber}/v1`;
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {if ((await fetch(url + '/models', {signal: AbortSignal.timeout(2000)})).ok) {ready = true; break;}} catch {}
    assert.equal(ssh.done, undefined, ssh.stderr);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, 'provider unavailable');
  const modelName = 'Qwen3.5-27B';
  const modelConfig = parseModelConfig({providers: {audit: {protocol: 'openai', url, apiKey: 'not-used', timeoutMs: 45000,
    retry: {requestMaxRetries: 0, streamMaxRetries: 0}, extraBody: {chat_template_kwargs: {enable_thinking: false}},
    models: {[modelName]: {capabilities: {supportsStreaming: true}}}}}});
  const storage = {root: join(root, 'logs')}, sink = new JsonlInvocationLogSink(storage);
  const traceScopes = [];
  let sessionTranscriptPath;
  if (loopClose) report.boundary = 'production AgentLoop/host port/native dispatcher/Router/provider; controlled delegate finally gate; no sidecar transport or session recovery';
  if (sessionStdio) report.boundary = 'native AgentSession/default source stdio CLI/default factory/Router/Qwen; abort after client receives first text delta; passive frames; no Gateway or recovery execution';
  if (consumerProbe) report.boundary += '; temporary factory delegates original callModule and Loop generator with synchronous observation markers; timing may differ from baseline';
  if (noCancel) report.boundary = report.boundary.replace('abort after client receives first text delta', 'normal completion without cancellation');
  if (sessionDispose) report.boundary = report.boundary.replace('abort after client receives first text delta', 'call original Session.dispose after client receives first text delta while continuing original submit');
  if (resumeDispose) report.boundary += '; public resume from exact exported dispose JSONL into a new temporary native storage; old turn retry then new turn; not original-path recovery';
  if (memoryTranscript) report.boundary += '; native InMemoryTranscriptWriter, exported snapshots are audit copies and not durable persistence; same Session post-dispose admission';
  if (replacePrepared) report.boundary += '; replace native registry generation after first original prepare, await retired before returning prepared; follow-up new turn; controlled host port wrapper, not automatic reload';
  if (unregisterPrepared) report.boundary += '; unregister instead of replace after prepare, re-register only after first turn ends; original failed turn and fresh successful turn kept separate';
  if (retireActive) report.boundary += '; replace after first consumer text delta and await original registry.dispose while old provider continuation is gated; explicit registry owner action, not project shutdown';
  if (retireFailure) report.boundary += '; old provider dispose callback deliberately rejects, retired rejection observed immediately; second registry.dispose checked after rejection';
  for (const variant of sessionStdio ? [resumeDispose ? 'stdio-resume-dispose' : sessionDispose ? 'stdio-dispose' : noCancel ? 'stdio-normal' : 'stdio-abort'] : loopClose ? ['close', 'abort'] : ['original', 'spread', 'clone']) {
    const item = {variant, calls: [], http: [], events: []};
    report.cases.push(item);
    const registry = new ModelInvocationProviderRegistry();
    let releaseRetiring, retiredPromise;
    const retiringGate = new Promise(resolve => {releaseRetiring = resolve;});
    const provider = tag => {
      const nativeProvider = createNativeModelInvocationProvider(modelConfig.providers.audit, {fetch: async (url, init) => {
        const body = JSON.parse(init.body), response = await fetch(url, init);
        item.http.push({status: response.status, body, ...(replacePrepared || retireActive ? {tag} : {})}); return response;
      }});
      return replacePrepared || retireActive ? {...nativeProvider, async *stream(request, options) {
        item.generation.used.push({tag, generation: registry.getProviderGeneration('audit')});
        let held = false;
        for await (const event of nativeProvider.stream(request, options)) {
          yield event;
          if (retireActive && tag === 'old' && !held && event.type === 'text_delta') {
            held = true; item.generation.gateEntered = true;
            await retiringGate; item.generation.gateReleased = true;
          }
        }
      }, dispose() {
        item.generation.disposed.push(tag);
        if (retireFailure && tag === 'old') throw Object.assign(Error('B_OLD_PROVIDER_DISPOSE_FAILED'), {code: 'B_OLD_PROVIDER_DISPOSE_FAILED'});
      }} : nativeProvider;
    };
    if (replacePrepared || retireActive) item.generation = {used: [], disposed: [], preparations: []};
    const registration = registry.register(provider('old'));
    if (replacePrepared || retireActive) item.generation.oldGeneration = registration.generation;
    const router = createRouterRuntime({enabled: true, scenarios: {default: {id: 'audit/' + modelName, provider: 'audit', model: modelName}},
      fallback: {default: [], maxFallbacks: 0}, transientRetry: {enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0},
      zeroUsageRetry: {enabled: false, maxAttempts: 1}, stats: {enabled: false}},
    {modelInvoker: createRegistryRouterModelInvocationPort(registry)});
    const context = {workspaceId: 'b-prepared', sessionId: 'b-prepared-session', turnId: 'prepared-' + variant,
      runId: 'prepared-run-' + variant, invocationId: 'prepared-call-' + variant, invocationLogSink: sink};
    item.logicalCallId = context.invocationId;
    const config = {provider: 'audit', model: modelName, cwd: root, maxOutputTokens: 64, permissionMode: 'default',
      permissionContext: createDefaultPermissionContext({cwd: root, canPrompt: false})};
    if (sessionStdio) {
      const native = createRouterModelInvokerPort(router, {workspaceId: context.workspaceId});
      item.settlements = []; item.wire = []; item.sidecarPids = [];
      const model = {...native, ...(replacePrepared ? {async prepare(input) {
        const prepared = await native.prepare(input);
        const row = {turnId: input.context.turnId, generation: registry.getProviderGeneration('audit'),
          before: structuredClone(prepared)};
        item.generation.preparations.push(row);
        if (item.generation.preparations.length === 1) {
          if (unregisterPrepared) {
            row.unregistered = await registry.unregister('audit');
          } else {
            const replacement = registry.replace(provider('new'));
            await replacement.retired;
            item.generation.newGeneration = replacement.registration.generation;
          }
          row.afterRetired = {disposed: [...item.generation.disposed], http: item.http.length,
            used: structuredClone(item.generation.used), generation: registry.getProviderGeneration('audit')};
        }
        row.after = structuredClone(prepared);
        return prepared;
      }} : {}), stream(input) {
        if (!input.prepared.request.tools?.length) input.prepared.request = {...input.prepared.request, tools: undefined};
        if (item.postDispose) item.postDispose.logicalCallId = input.context.invocationId;
        else item.logicalCallId = input.context.invocationId;
        return native.stream(input);
      }, async settleInvocation(input) {
        const accounting = await native.settleInvocation(input); item.settlements.push(accounting); return accounting;
      }};
      const traceScope = {workspaceId: context.workspaceId, sessionId: context.sessionId, turnId: context.turnId};
      const traceSink = new JsonlRuntimeTraceSink(storage, traceScope, 'snapshot', 20000);
      const observation = new RuntimeObservation({sessionId: context.sessionId, turnId: context.turnId, runId: context.runId}, traceSink);
      const markerPath = join(root, 'consumer.jsonl'), factoryPath = join(root, 'consumer-factory.mjs');
      if (consumerProbe) {
        const originalFactory = new URL('../../../../src/cli/pilotdeck-agent-loop-default-factory.ts', import.meta.url).href;
        await writeFile(factoryPath, `import original from ${JSON.stringify(originalFactory)};
import {appendFileSync} from 'node:fs';
let sequence = 0;
const mark = value => appendFileSync(${JSON.stringify(markerPath)}, JSON.stringify({sequence: ++sequence, pid: process.pid, ...value}) + '\\n');
export default async input => {
  const execution = await original({...input, callModule: async call => {
    const identity = {module: call.module, operation: call.payload?.operation, payload: call.payload};
    mark({kind: 'call.start', ...identity, aborted: input.abortSignal.aborted});
    try {
      const result = await input.callModule(call);
      mark({kind: 'call.return', ...identity, aborted: input.abortSignal.aborted, result});
      return result;
    } catch (error) {
      mark({kind: 'call.reject', ...identity, aborted: input.abortSignal.aborted,
        error: {name: error.name, message: error.message, code: error.code}});
      throw error;
    }
  }});
  const run = execution.loop.run;
  execution.loop.run = async function* (...args) {
    try {
      const result = yield* run.apply(this, args);
      mark({kind: 'loop.return', aborted: input.abortSignal.aborted, result});
      return result;
    } catch (error) {
      mark({kind: 'loop.reject', aborted: input.abortSignal.aborted,
        error: {name: error.name, message: error.message, code: error.code}});
      throw error;
    } finally {mark({kind: 'loop.finally', aborted: input.abortSignal.aborted});}
  };
  return execution;
};
`, {flag: 'wx'});
      }
      const stdio = createStdioAgentLoopSidecarConnectionFactory({command: process.execPath,
        args: ['--import', 'tsx', fileURLToPath(new URL('../../../../src/cli/pilotdeck-agent-loop-sidecar.ts', import.meta.url))],
        cwd: process.cwd(), env: {...process.env, PILOTDECK_AGENT_LOOP_FACTORY: consumerProbe ? factoryPath : '', PILOTDECK_AGENT_LOOP_TCP_PORT: ''}});
      const factory = createAgentLoopSidecarRuntimeFactory({connect: async input => {
        const connection = await stdio(input);
        const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,command='], {encoding: 'utf8'}).split('\n');
        const found = rows.map(row => row.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/)).filter(row => row && Number(row[2]) === process.pid
          && row[3].includes('pilotdeck-agent-loop-sidecar.ts')).map(row => ({pid: Number(row[1]), command: row[3]}));
        assert.equal(found.length, 1);
        item.sidecarPids.push(...found);
        return {send(message) {item.wire.push({direction: 'send', message: structuredClone(message)}); return connection.send(message);},
          async *receive() {for await (const message of connection.receive()) {item.wire.push({direction: 'receive', message: structuredClone(message)}); yield message;}},
          close: reason => connection.close(reason)};
      }});
      let sessionStorage, original, resumed;
      if (resumeDispose) {
        original = JSON.parse(await readFile(join(here, 'artifacts', 'prepared-session-stdio-dispose.json'), 'utf8'));
        sessionStorage = createAgentProjectSessionStorage({projectRoot: root, pilotHome: root, sessionId: context.sessionId});
        await mkdir(dirname(sessionStorage.transcriptPath), {recursive: true});
        await writeFile(sessionStorage.transcriptPath, original.cases[0].rawTranscript, {flag: 'wx'});
        item.importedTranscript = original.cases[0].rawTranscript;
        item.originalStart = original.disk.transcripts[0].entries.find(entry => entry.type === 'agent_loop_operation_started');
      }
      sessionTranscriptPath = sessionStorage?.transcriptPath ?? join(root, variant + '.jsonl');
      const writer = memoryTranscript ? new InMemoryTranscriptWriter()
        : sessionStorage?.transcript ?? new JsonlTranscriptWriter({path: sessionTranscriptPath});
      const snapshotTranscript = () => memoryTranscript
        ? Promise.resolve(writer.entries.map(entry => JSON.stringify(entry)).join('\n') + '\n')
        : readFile(sessionTranscriptPath, 'utf8');
      const sessionOptions = {sessionId: context.sessionId, config, collectFileArtifacts: false,
        agentLoopFactory: factory, dependencies: {router, ports: {model,
          toolExecution: {list: () => [], executeAll: async () => {throw Error('unexpected tools');}}},
          tools: {registry: {list: () => []}, scheduler: {executeAll: async () => {throw Error('unexpected tools');}}}}};
      const session = resumeDispose ? (resumed = await resumeAgentSession({...sessionOptions, storage: sessionStorage})).session
        : createAgentSession({...sessionOptions, transcript: writer});
      if (resumeDispose) {
        item.resumeDiagnostics = resumed.diagnostics; item.retryEvents = [];
        const before = await readTranscript(sessionTranscriptPath);
        item.retryBefore = {entries: before.entries.length, http: item.http.length, wire: item.wire.length};
        try {
          for await (const event of session.submit({type: 'text', text: 'Reply only B_PREPARED_CONSUMER_OK.'},
            {turnId: item.originalStart.turnId})) item.retryEvents.push(event);
        } catch (error) {item.retryError = describeError(error);}
        const after = await readTranscript(sessionTranscriptPath);
        item.retryAfter = {entries: after.entries.length, http: item.http.length, wire: item.wire.length,
          appended: after.entries.slice(before.entries.length)};
        assert.equal(item.retryError?.code, 'duplicate_turn_start');
        assert.equal(item.http.length, 0); assert.equal(item.wire.length, 0);
      }
      let disposePromise;
      const disposeSnapshot = () => ({events: item.events.length, terminalEvents: item.events.filter(event => event.type === 'turn_completed').length,
        submitEnded: item.submitEnded === true, sidecar: item.sidecarPids.map(child => {
          try {process.kill(child.pid, 0); return {pid: child.pid, alive: true};}
          catch (error) {if (error.code !== 'ESRCH') throw error; return {pid: child.pid, alive: false};}
        })});
      try {
        for await (const event of session.submit({type: 'text', text: 'Reply only B_PREPARED_CONSUMER_OK.'},
          {turnId: context.turnId, observation, invocationLogSink: sink, execution: {workspaceId: context.workspaceId}})) {
          item.events.push(event);
          if (retireActive && !item.registryClose && event.type === 'model_event' && event.event.type === 'text_delta') {
            item.registryClose = {retiredDone: false};
            const replacement = registry.replace(provider('new'));
            item.generation.newGeneration = replacement.registration.generation;
            retiredPromise = replacement.retired.then(() => {item.registryClose.retiredDone = true;}, error => {
              item.registryClose.retiredError = describeError(error);
            });
            let deadline;
            try {
              await Promise.race([registry.dispose(), new Promise((_, reject) => {
                deadline = setTimeout(() => reject(Error('registry.dispose waited old continuation')), 5000);
              })]);
              item.registryClose.returned = {retiredDone: item.registryClose.retiredDone,
                disposed: [...item.generation.disposed], events: item.events.length,
                terminalEvents: item.events.filter(row => row.type === 'turn_completed').length,
                transcript: await readTranscript(sessionTranscriptPath),
                sidecarAlive: item.sidecarPids.map(child => {try {process.kill(child.pid, 0); return true;} catch {return false;}})};
              try {registry.acquire('audit');} catch (error) {item.registryClose.newAdmissionError = describeError(error);}
            } finally {clearTimeout(deadline); releaseRetiring();}
          }
          if (!noCancel && !item.abortRequested && event.type === 'model_event' && event.event.type === 'text_delta') {
            item.abortRequested = true;
            if (sessionDispose) {
              item.disposeStarted = disposeSnapshot();
              disposePromise = session.dispose().then(() => {item.disposeReturned = disposeSnapshot();},
                error => {item.disposeError = describeError(error);});
            } else session.abort('B_STDIO_FIRST_DELTA_ABORT');
          }
        }
        item.submitEnded = true;
        assert.equal(item.abortRequested, noCancel ? undefined : true);
        assert.equal(item.http.length, unregisterPrepared ? 0 : 1);
        if (!unregisterPrepared) assert.equal(item.http[0].status, 200);
        assert.equal(item.events.filter(event => event.type === 'turn_completed').length, 1);
        if (replacePrepared) {
          if (unregisterPrepared) {
            item.generation.beforeReregister = {events: structuredClone(item.events),
              wire: item.wire.length, http: item.http.length, transcript: await readTranscript(sessionTranscriptPath)};
            item.generation.newGeneration = registry.register(provider('new')).generation;
          }
          const followup = item.replacementFollowup = {events: []};
          const followScope = {...traceScope, turnId: 'prepared-generation-followup'};
          const followSink = new JsonlRuntimeTraceSink(storage, followScope, 'snapshot', 20000);
          const followObservation = new RuntimeObservation({...followScope, runId: 'prepared-generation-followup'}, followSink);
          try {
            for await (const event of session.submit({type: 'text', text: 'Reply only B_PREPARED_CONSUMER_OK.'},
              {turnId: followScope.turnId, observation: followObservation, invocationLogSink: sink,
                execution: {workspaceId: context.workspaceId}})) followup.events.push(event);
          } finally {await followSink.flush();}
          traceScopes.push({...followScope, logicalCallId: item.logicalCallId});
          item.logicalCallId = item.settlements[0].invocationId;
        }
      } catch (error) {
        if (!sessionDispose) throw error;
        item.submitError = describeError(error);
      } finally {
        releaseRetiring();
        await retiredPromise;
        if (retireFailure) {
          try {await registry.dispose(); item.registryClose.secondDispose = 'fulfilled';}
          catch (error) {item.registryClose.secondDisposeError = describeError(error);}
        }
        await disposePromise;
        if (postDispose) {
          item.postDispose = {events: [], before: {wire: item.wire.length, http: item.http.length,
            rawTranscript: await snapshotTranscript()}};
          try {
            for await (const event of session.submit({type: 'text', text: 'B_POST_DISPOSE_NEW_INPUT'},
              {turnId: 'prepared-post-dispose-new'})) item.postDispose.events.push(event);
          } catch (error) {item.postDispose.error = describeError(error);}
          item.postDispose.after = {wire: item.wire.length, http: item.http.length,
            rawTranscript: await snapshotTranscript()};
        }
        await session.dispose(); await writer.close?.(); await traceSink.flush(); await router.shutdown(); await registry.dispose();
        if (memoryTranscript) await writeFile(sessionTranscriptPath, await snapshotTranscript(), {flag: 'wx'});
        if (consumerProbe) item.consumerMarkers = (await readFile(markerPath, 'utf8')).split('\n').filter(Boolean).map(JSON.parse);
        if (sessionDispose) item.rawTranscript = await readFile(join(root, variant + '.jsonl'), 'utf8');
        if (resumeDispose) {
          item.rawTranscript = await readFile(sessionTranscriptPath, 'utf8');
          assert.ok(item.rawTranscript.startsWith(item.importedTranscript));
          await resumed.handle.dispose('b-resume-probe-cleanup'); await sessionStorage.dispose();
        }
      }
      traceScopes.push({...traceScope, logicalCallId: item.logicalCallId});
      for (const child of item.sidecarPids) assert.throws(() => process.kill(child.pid, 0), {code: 'ESRCH'});
      continue;
    }
    const controller = new AbortController();
    let releaseCleanup;
    const cleanupGate = new Promise(resolve => {releaseCleanup = resolve;});
    const native = createRouterModelInvokerPort(router, {workspaceId: context.workspaceId});
    const delegate = loopClose ? {...native, async *stream(input) {
      if (!input.prepared.request.tools?.length) input.prepared.request = {...input.prepared.request, tools: undefined};
      let sawText = false;
      try {for await (const event of native.stream(input)) {if (event.type === 'text_delta') sawText = true; yield event;}}
      finally {item.cleanupEntered = true; if (sawText) await cleanupGate; item.cleanupReleased = true;}
    }} : native;
    const dispatcher = createSidecarDefaultModuleDispatcher({config,
      input: {turn: {sessionId: context.sessionId, turnId: context.turnId, messages: []},
        execution: {workspaceId: context.workspaceId, abortSignal: controller.signal}, host: {invocationLogSink: sink}},
      steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
      capabilityResultObserver: {onCapabilityResults: async () => {}}, planTodoHandler: async () => ({}),
      modules: createSidecarModuleComposition({model: delegate,
        routing: {materializeRequest: (prepared, request) => router.materializeRequest(prepared.opaque, request)},
        toolExecution: {list: () => [], executeAll: async () => []}})});
    try {
      const port = createHostModelInvokerPort(async call => {
        const row = {operation: call.payload.operation, preparationId: call.payload.preparationId};
        item.calls.push(row);
        try {
          const payload = await dispatcher.handlers.model({...call, kind: 'request', messageId: call.requestId, method: 'module_call'});
          row.ok = true;
          return {kind: 'response', messageId: 'response-' + call.requestId, inReplyTo: call.requestId, ok: true, payload};
        } catch (error) {row.error = describeError(error); throw error;}
      }, {methods: dispatcher.manifest.hostModules.model.methods});
      const request = {provider: 'audit', model: modelName, maxOutputTokens: 64,
        messages: [{role: 'user', content: [{type: 'text', text: 'Reply only B_PREPARED_CONSUMER_OK.'}]}]};
      if (loopClose) {
        const writer = new JsonlTranscriptWriter({path: join(root, variant + '.jsonl')});
        const traceScope = {workspaceId: context.workspaceId, sessionId: context.sessionId, turnId: context.turnId};
        const traceSink = traceClose ? new JsonlRuntimeTraceSink(storage, traceScope, 'snapshot', 20000) : undefined;
        const observation = traceSink ? new RuntimeObservation({sessionId: context.sessionId, turnId: context.turnId, runId: context.runId}, traceSink) : undefined;
        const releaseProducer = observation?.retainProducer();
        let lastInput;
        item.loopSettlements = [];
        item.receipts = [];
        const loopPort = {...port, async *stream(input) {lastInput = input; yield* port.stream(input);},
          async settleInvocation(input) {
            const accounting = await port.settleInvocation(input);
            item.loopSettlements.push(accounting); return accounting;
          }};
        const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {ports: {model: loopPort,
          toolExecution: {list: () => [], executeAll: async () => {throw Error('unexpected tools');}}},
          context: {prepareForModel: async input => ({messages: input.messages, tools: input.tools,
            systemPromptParts: [], diagnostics: [], boundaries: []})}}));
        const stream = loop.run({turn: {sessionId: context.sessionId, turnId: context.turnId, messages: request.messages},
          execution: {workspaceId: context.workspaceId, identity: {runId: context.runId}, abortSignal: controller.signal},
          host: {invocationLogSink: sink, observation, persistence: {commitMessage: async (message, operationId) => {
            const receipt = await commitTranscript(writer, operationId, message,
              () => writer.recordDurableMessage(context.sessionId, context.turnId, message));
            item.receipts.push(receipt); return receipt;
          }}}});
        let ending;
        try {
          for (;;) {
            const next = await stream.next(); assert.equal(next.done, false, 'loop ended before text delta');
            item.events.push(next.value);
            if (next.value.type === 'model_event' && next.value.event.type === 'text_delta') break;
          }
          item.logicalCallId = lastInput.context.invocationId;
          if (traceClose) traceScopes.push({...traceScope, logicalCallId: item.logicalCallId});
          let finished = false;
          if (variant === 'abort') controller.abort('B_LOOP_MODEL_ABORT');
          ending = (async () => {
            if (variant === 'close') return await stream.return();
            for (;;) {const next = await stream.next(); if (next.done) return next.value; item.events.push(next.value);}
          })().then(value => {finished = true; return value;});
          const deadline = Date.now() + 10000;
          while (!item.cleanupEntered && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
          assert.equal(item.cleanupEntered, true); assert.equal(finished, false);
          item.held = {cleanupEntered: item.cleanupEntered, finished, loopSettlements: item.loopSettlements.length};
          try {await port.settleInvocation(lastInput);} catch (error) {item.held.settleError = describeError(error);}
          assert.match(item.held.settleError.message, /must be closed/);
          releaseCleanup();
          item.ending = await ending;
          item.accounting = await port.settleInvocation(lastInput);
          item.retryAccounting = await port.settleInvocation(lastInput);
          assert.deepEqual(item.accounting, item.retryAccounting);
          assert.equal(item.accounting.attempts.length, 1);
          assert.equal(item.accounting.attempts[0].status, 'cancelled');
          assert.equal(item.http.length, 1); assert.equal(item.http[0].status, 200);
          if (variant === 'close') {
            assert.equal(item.loopSettlements.length, 1);
            assert.equal(item.events.some(event => event.type === 'turn_completed'), false);
          } else {
            assert.equal(item.loopSettlements.length, 1);
            assert.deepEqual(item.loopSettlements[0], item.accounting);
            assert.equal(item.events.filter(event => event.type === 'turn_completed' && event.result.type === 'aborted').length, 1);
          }
        } finally {
          releaseCleanup(); await ending?.catch(() => {}); await stream.return().catch(() => {}); await writer.close();
          releaseProducer?.(); await traceSink?.flush();
        }
        item.transcript = await readTranscript(join(root, variant + '.jsonl'));
        if (variant === 'close') {
          assert.equal(item.transcript.entries.length, 0);
          assert.deepEqual(item.transcript.diagnostics.map(diagnostic => diagnostic.code), ['transcript_missing']);
        } else assert.deepEqual(item.transcript.diagnostics, []);
        continue;
      }
      const original = await port.prepare({request, context});
      const prepared = variant === 'original' ? original : variant === 'spread' ? {...original} : structuredClone(original);
      item.symbolsBeforeStream = Object.getOwnPropertySymbols(prepared).length;
      try {item.materialized = await port.materializePreparedRequest(prepared, request);}
      catch (error) {item.materializeError = describeError(error);}
      try {for await (const event of port.stream({prepared, context})) item.events.push(event);}
      catch (error) {item.streamError = describeError(error);}
      item.symbolsAfterStream = Object.getOwnPropertySymbols(prepared).length;
      try {
        item.accounting = await port.settleInvocation({prepared, context});
        item.retryAccounting = await port.settleInvocation({prepared, context});
      } catch (error) {item.settleError = describeError(error);}
      const prepareId = item.calls[0].preparationId;
      const streamId = item.calls.find(call => call.operation === 'stream_next').preparationId;
      if (variant === 'clone') {
        assert.equal(item.symbolsBeforeStream, 0); assert.equal(item.symbolsAfterStream, 1);
        assert.notEqual(streamId, prepareId); assert.equal(item.http.length, 0);
        assert.match(item.streamError.message, /Unknown sidecar model preparation/);
        assert.match(item.settleError.message, /Unknown model settlement/);
      } else {
        assert.equal(item.symbolsBeforeStream, 1); assert.equal(streamId, prepareId);
        assert.equal(item.http.length, 1); assert.equal(item.http[0].status, 200);
        assert.ok(item.events.some(event => event.type === 'message_end'));
        assert.equal(item.streamError, undefined); assert.equal(item.settleError, undefined);
        assert.equal(item.accounting.invocationId, context.invocationId);
        assert.equal(item.accounting.attempts.length, 1); assert.equal(item.accounting.attempts[0].status, 'completed');
        assert.deepEqual(item.retryAccounting, item.accounting);
      }
      if (variant === 'original') {assert.equal(item.materializeError, undefined); assert.deepEqual(item.materialized.messages, request.messages);}
      else {
        assert.equal(item.materializeError.message, 'Prepared invocation is not bound to a host model request.');
        assert.equal(item.calls.filter(call => call.operation === 'materialize_prepared_request').length, 0);
      }
    } finally {releaseCleanup(); await dispatcher.dispose(); await router.shutdown(); await registry.dispose();}
  }
  const readerOutput = join(root, 'reader-output.json');
  const reader = start(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--reader'],
    {env: {...process.env, B_PREPARED_LOGS: storage.root, B_PREPARED_READER_OUTPUT: readerOutput, ...(loopClose || sessionStdio ? {B_PREPARED_TRANSCRIPTS: root} : {}),
      ...(sessionStdio ? {B_PREPARED_SESSION_STDIO: '1', B_PREPARED_SESSION_VARIANT: report.cases[0].variant} : {}),
      ...(sessionTranscriptPath ? {B_PREPARED_TRANSCRIPT_PATH: sessionTranscriptPath} : {}),
      ...(traceClose || sessionStdio ? {B_PREPARED_TRACE_CONFIG: JSON.stringify(storage), B_PREPARED_TRACE_SCOPES: JSON.stringify(traceScopes)} : {})}, stdio: ['ignore', 'pipe', 'pipe']});
  const timer = setTimeout(() => reader.child.kill('SIGKILL'), 15000);
  let exit;
  try {exit = await reader.exit;} finally {clearTimeout(timer);}
  assert.equal(exit.code, 0, reader.stderr);
  report.disk = JSON.parse(await readFile(readerOutput, 'utf8'));
  assert.notEqual(report.disk.pid, process.pid);
  if (!loopClose && !sessionStdio) assert.equal(report.disk.records.length, 2);
  for (const item of report.cases) {
    const logs = report.disk.records.filter(log => log.logicalCallId === item.logicalCallId);
    if (sessionStdio) {
      item.providerLogCount = logs.length;
      const transcript = report.disk.transcripts[0]; assert.deepEqual(transcript.diagnostics, []);
      assert.equal(transcript.formalRestore, 'accepted');
      if (replacePrepared) {
        assert.deepEqual(item.generation.used.map(row => row.tag), unregisterPrepared ? ['new'] : ['new', 'new']);
        assert.deepEqual(item.generation.disposed, ['old', 'new']);
        assert.deepEqual(item.generation.preparations[0].before, item.generation.preparations[0].after);
        assert.equal(item.generation.preparations[0].afterRetired.http, 0);
        assert.equal(item.http.length, unregisterPrepared ? 1 : 2);
        assert.equal(report.disk.records.length, unregisterPrepared ? 1 : 2);
        assert.equal(report.disk.pending.length, 0);
        assert.equal(item.replacementFollowup.events.find(event => event.type === 'turn_completed').result.type, 'success');
        continue;
      }
      if (retireActive) {
        assert.equal(item.registryClose.returned.retiredDone, false);
        assert.deepEqual(item.registryClose.returned.disposed, ['new']);
        assert.equal(item.registryClose.returned.terminalEvents, 0);
        assert.equal(item.registryClose.retiredDone, !retireFailure);
        if (retireFailure) {
          assert.equal(item.registryClose.retiredError.code, 'B_OLD_PROVIDER_DISPOSE_FAILED');
          assert.equal(item.registryClose.secondDispose, 'fulfilled');
        }
        assert.deepEqual(item.generation.disposed, ['new', 'old']);
        assert.deepEqual(item.generation.used.map(row => row.tag), ['old']);
      }
      item.recovery = resumeDispose ? new SessionAgentLoopOperationLedger({sessionId: transcript.entries[0].sessionId, transcript: {}, restoredEntries: transcript.entries})
        .recover(transcript.entries.find(entry => entry.type === 'agent_loop_operation_started' && entry.turnId === 'prepared-stdio-resume-dispose')) : transcript.recovery;
      if (resumeDispose) {item.oldRecovery = transcript.recovery; assert.deepEqual(item.oldRecovery, {state: 'incomplete'});}
      if (sessionDispose) {
        if (memoryTranscript) {
          assert.equal(item.submitError, undefined); assert.equal(item.postDispose.error, undefined);
          assert.equal(item.disposeReturned.submitEnded, false);
          assert.equal(item.disposeReturned.terminalEvents, 0);
          assert.equal(item.recovery.state, 'terminal');
          assert.equal(item.recovery.resolution.outcome, 'cancelled');
          assert.equal(item.postDispose.after.http - item.postDispose.before.http, 1);
          assert.equal(item.wire.filter(row => row.message.method === 'execute').length, 2);
          assert.equal(item.postDispose.events.find(event => event.type === 'turn_completed').result.type, 'success');
          continue;
        }
        assert.equal(item.recovery.state, 'incomplete');
        assert.equal(item.disposeError, undefined);
        assert.equal(item.disposeReturned.submitEnded, false);
        assert.equal(item.disposeReturned.terminalEvents, 0);
        assert.equal(item.submitError.message, 'Transcript writer is closed; commit was not persisted');
        assert.equal(transcript.entries.filter(entry => entry.type === 'turn_result' || entry.type === 'agent_loop_operation_terminal').length, 0);
        assert.equal(logs.length, 0); assert.equal(report.disk.pending.length, 1);
        const final = item.wire.find(row => row.message.final).message;
        assert.equal(final.outcome, 'cancelled');
        assert.equal(final.payload.result.type, 'aborted');
        continue;
      }
      assert.equal(item.recovery.state, 'terminal');
      assert.equal(item.recovery.resolution.outcome, noCancel ? 'completed' : 'cancelled');
      assert.equal(item.recovery.resolution.result.type, noCancel ? 'success' : 'aborted');
      if (!noCancel) assert.equal(item.recovery.resolution.result.finalMessage, undefined);
      assert.equal(transcript.entries.filter(entry => entry.type === 'assistant_message').length, noCancel ? 1 : 0);
      assert.equal(logs.length, noCancel ? 1 : 0); assert.equal(report.disk.pending.length, noCancel ? 0 : 1);
      const providerRecord = noCancel ? logs[0] : JSON.parse(report.disk.pending[0].body);
      assert.deepEqual(JSON.parse(providerRecord.requestBody), item.http[0].body);
      if (noCancel) {assert.equal(providerRecord.outcome, 'success'); assert.equal(providerRecord.responseComplete, true);}
      const trace = report.disk.traces[0];
      for (const query of [trace.turnQuery, trace.modelQuery, ...(noCancel ? [trace.messageQuery] : [])]) {
        assert.equal(query.completeness, 'complete'); assert.equal(query.reconstructable, noCancel);
        assert.deepEqual(query.reasons, noCancel ? [] : ['provider_log_reference_missing']);
        assert.equal(new Set(query.records.map(record => record.producerId)).size, 2);
      }
      const settle = item.wire.find(row => row.message.payload?.operation === 'settle_invocation').message;
      const reply = item.wire.find(row => row.message.inReplyTo === settle.messageId).message;
      assert.equal(reply.ok, true); assert.deepEqual(reply.payload.accounting, item.settlements[0]);
      const final = item.wire.find(row => row.message.final).message;
      assert.equal(final.outcome, noCancel ? 'completed' : 'cancelled');
      const projectedResult = structuredClone(final.payload.result);
      if (noCancel) projectedResult.finalMessage.metadata.moduleId = 'pilotdeck-agent-loop';
      assert.deepEqual(projectedResult, item.recovery.resolution.result);
      if (noCancel) {
        assert.equal(item.wire.filter(row => row.message.method === 'cancel').length, 0);
        assert.equal(item.settlements.length, 1);
        const assistant = transcript.entries.find(entry => entry.type === 'assistant_message');
        assert.deepEqual(assistant.message, final.payload.result.finalMessage);
        assert.equal(final.payload.result.finalMessage.content.map(block => block.text ?? '').join(''), 'B_PREPARED_CONSUMER_OK');
        const mutation = trace.turnQuery.records.find(record => record.name === 'operation.applied');
        assert.equal(mutation.data.receipt.commitReceiptId, assistant.runtimeCommit.receiptId);
      }
      if (consumerProbe) {
        assert.ok(item.consumerMarkers.length > 0);
        assert.equal(new Set(item.consumerMarkers.map(row => row.pid)).size, 1);
        assert.equal(item.consumerMarkers[0].pid, item.sidecarPids[0].pid);
        const settleMarkers = item.consumerMarkers.filter(row => row.operation === 'settle_invocation');
        assert.deepEqual(settleMarkers.map(row => row.kind), ['call.start', noCancel ? 'call.return' : 'call.reject']);
        for (const row of settleMarkers) {
          assert.equal(row.aborted, !noCancel);
          assert.equal(row.payload.preparationId, settle.payload.preparationId);
          assert.equal(row.payload.context.invocationId, item.logicalCallId);
        }
        if (noCancel) assert.deepEqual(settleMarkers[1].result.payload.accounting, item.settlements[0]);
        else assert.equal(settleMarkers[1].error.name, 'SidecarAbortError');
        const closeMarkers = item.consumerMarkers.filter(row => row.operation === 'close_stream');
        assert.deepEqual(closeMarkers.map(row => row.kind), noCancel ? [] : ['call.start', 'call.reject']);
        if (!noCancel) assert.equal(closeMarkers[1].error.name, 'SidecarAbortError');
        const loopReturn = item.consumerMarkers.filter(row => row.kind === 'loop.return');
        assert.equal(loopReturn.length, 1);
        assert.deepEqual(loopReturn[0].result.result, final.payload.result);
        assert.equal(item.consumerMarkers.filter(row => row.kind === 'loop.finally').length, 1);
      }
      continue;
    }
    if (loopClose) {
      item.providerLogCount = logs.length;
      assert.equal(logs.length, 0);
      const pending = report.disk.pending.map(record => JSON.parse(record.body)).filter(record => record.logicalCallId === item.logicalCallId);
      assert.equal(pending.length, 1);
      assert.equal(pending[0].responseComplete, false);
      assert.equal(pending[0].responseBody, undefined);
      assert.deepEqual(JSON.parse(pending[0].requestBody), item.http[0].body);
      const transcript = report.disk.transcripts.find(record => record.variant === item.variant);
      assert.deepEqual(transcript.entries, item.transcript.entries);
      if (item.variant === 'abort') {
        assert.equal(transcript.entries.length, 1);
        assert.equal(transcript.entries[0].runtimeCommit.receiptId, item.receipts[0].receiptId);
        assert.deepEqual(transcript.entries[0].message, item.ending.result.finalMessage);
      }
      if (traceClose) {
        const trace = report.disk.traces.find(trace => trace.scope.logicalCallId === item.logicalCallId);
        for (const query of [trace.turnQuery, trace.modelQuery, trace.messageQuery].filter(Boolean)) {
          assert.equal(query.completeness, 'complete');
          assert.equal(query.reconstructable, false);
          assert.deepEqual(query.reasons, ['provider_log_reference_missing']);
          assert.equal(query.providerLogs.length, 0);
        }
        const provider = trace.turnQuery.records.filter(record => record.name === 'provider.attempt.started');
        assert.equal(provider.length, 1);
        assert.equal(provider[0].data.requestLogId, pending[0].requestLogId);
        assert.equal(provider[0].correlation.requestId, pending[0].requestId);
        assert.equal(provider[0].correlation.attempt, pending[0].attempt);
        const mutations = trace.turnQuery.records.filter(record => record.name === 'operation.applied');
        assert.equal(mutations.length, item.variant === 'abort' ? 1 : 0);
        if (item.variant === 'abort') {
          assert.equal(mutations[0].data.receipt.commitReceiptId, item.receipts[0].receiptId);
          assert.equal(mutations[0].data.receipt.afterRevision, 1);
          assert.deepEqual(trace.modelQuery.records, trace.messageQuery.records);
        }
      }
      continue;
    }
    assert.equal(logs.length, item.variant === 'clone' ? 0 : 1);
    if (logs.length) {
      assert.equal(logs[0].outcome, 'success'); assert.equal(logs[0].httpStatus, 200);
      assert.deepEqual(JSON.parse(logs[0].requestBody), item.http[0].body);
    }
  }
  report.passed = true;
} catch (error) {failure = error; report.failure = {...describeError(error), stack: error.stack};}
finally {
  for (const child of children) await stop(child);
  report.children = children.map(record => ({pid: record.child.pid, exit: record.done}));
  await rm(root, {recursive: true, force: true}); report.tempRemoved = true;
  const output = join(here, 'artifacts', process.env.B_PREPARED_ARTIFACT ?? (resumeDispose ? 'prepared-session-stdio-dispose-resume.json' : sessionDispose ? 'prepared-session-stdio-dispose.json' : noCancel ? 'prepared-session-stdio-consumer-normal.json' : consumerProbe ? 'prepared-session-stdio-consumer.json' : sessionStdio ? 'prepared-session-stdio.json' : traceClose ? 'prepared-loop-close-trace.json' : loopClose ? 'prepared-loop-close.json' : 'prepared-consumer.json'));
  await writeFile(output, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
  console.log(JSON.stringify({output, passed: report.passed ?? false, pid: process.pid, children: report.children, failure: report.failure}));
}
if (failure) throw failure;
