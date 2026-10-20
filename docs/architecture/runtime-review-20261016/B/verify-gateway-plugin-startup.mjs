import assert from 'node:assert/strict';
import {spawn, execFileSync} from 'node:child_process';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {writeFileSync, unlinkSync} from 'node:fs';
import {createServer} from 'node:http';
import {mkdtemp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {createServer as createTcpServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const mode = process.argv.find(value => value.startsWith('--case='))?.slice(7);
const driftSuite = process.argv.includes('--drift');
const killSuite = process.argv.includes('--kill');
const coldReopen = process.argv.includes('--cold');
const inspectSdk = process.argv.includes('--sdk');
const inspectState = process.argv.includes('--state');
const realState = process.argv.includes('--real-state');
if (realState && !(inspectState && coldReopen && process.argv.includes('--wire'))) throw new Error('--real-state requires --state --cold --wire');
const inspectUpgrade = process.argv.includes('--upgrade');
const sdkStart = process.argv.includes('--sdk-start');
const lateDispose = process.argv.includes('--late-dispose');
const withholdCreate = process.argv.includes('--withhold-create');
const ignoreTerm = process.argv.includes('--ignore-term');
const descendant = process.argv.includes('--descendant');
if (descendant && !withholdCreate) throw new Error('--descendant requires --withhold-create');
if (ignoreTerm && !withholdCreate) throw new Error('--ignore-term requires --withhold-create');
if (withholdCreate && !lateDispose) throw new Error('--withhold-create requires --late-dispose');
if (inspectState && !coldReopen) throw new Error('--state requires --cold');
if (inspectSdk && !coldReopen) throw new Error('--sdk requires --cold');
const captureWire = process.argv.includes('--wire');
if (inspectUpgrade && !captureWire) throw new Error('--upgrade requires --wire');
const queryStatus = process.argv.includes('--status');
if (lateDispose && (!captureWire || coldReopen || sdkStart || inspectUpgrade || queryStatus)) throw new Error('--late-dispose requires --wire without other diagnostic modes');
if (sdkStart && (!captureWire || coldReopen || inspectUpgrade || queryStatus)) throw new Error('--sdk-start requires --wire without --cold, --upgrade or --status');
if (queryStatus && !captureWire) throw new Error('--status requires --wire');
if (captureWire && !driftSuite && !killSuite && !coldReopen && !inspectUpgrade && !sdkStart && !lateDispose && !mode) throw new Error('--wire requires a diagnostic mode');
if (killSuite && (!captureWire || queryStatus)) throw new Error('--kill requires --wire without --status');
if (mode) {
  const wire = [], originalSpawn = childProcess.spawn;
  let wireSequence = 0;
  if (captureWire) {
    childProcess.spawn = function(command, args, options) {
      const child = originalSpawn.call(this, command, args, options);
      if (!args?.some(value => String(value).includes('pilotdeck-agent-loop-sidecar'))) return child;
      const observedAt = Date.now();
      const record = (type, extra = {}) => wire.push({sequence: ++wireSequence, pid: child.pid, type,
        ...(withholdCreate ? {elapsedMs: Date.now() - observedAt} : {}), ...extra});
      record('spawn');
      if (withholdCreate) {
        const kill = child.kill;
        child.kill = function(signal) {
          const sent = kill.call(this, signal);
          record('child-kill-call', {signal: signal ?? 'SIGTERM', sent});
          return sent;
        };
      }
      child.once('exit', (code, signal) => record('exit', {code, signal}));
      child.once('error', error => record('process-error', {message: error.message}));
      let statusId, statusPending = false, statusTimer, deferredEnd, killed = false;
      const finishStatus = () => {
        clearTimeout(statusTimer);
        statusPending = false;
        deferredEnd?.();
      };
      for (const [stream, direction] of [[child.stdout, 'from-sidecar'], [child.stdin, 'to-sidecar']]) {
        let buffered = '';
        const observe = chunk => {
          buffered += String(chunk);
          let newline;
          while ((newline = buffered.indexOf('\n')) >= 0) {
            const line = buffered.slice(0, newline); buffered = buffered.slice(newline + 1);
            if (!line.trim()) continue;
            let frame;
            try {frame = JSON.parse(line);}
            catch {record('non-json', {direction, line}); continue;}
            record('frame', {direction, frame});
            if (mode === 'accepted-kill' && !killed && direction === 'from-sidecar' && frame.kind === 'response' && frame.ok && frame.streamId && frame.cursor === 0) {
              killed = true;
              // Only the first binding is faulted; the restored run remains a control.
              if (!wire.some(row => row.type === 'fault-sigkill')) {
                record('fault-sigkill', {sent: child.kill('SIGKILL'), requestId: frame.requestId});
              }
            }
            if (queryStatus && direction === 'from-sidecar' && frame.final && frame.outcome === 'failed' && !statusId) {
              statusId = 'b-diagnostic-status-' + child.pid;
              statusPending = true;
              statusTimer = setTimeout(() => {record('status-timeout'); finishStatus();}, 2000);
              child.stdin.write(JSON.stringify({kind: 'request', messageId: statusId, method: 'status', requestId: frame.requestId}) + '\n');
            }
            if (direction === 'from-sidecar' && statusId && frame.inReplyTo === statusId) finishStatus();
          }
        };
        if (direction === 'from-sidecar') {
          stream.on('data', observe);
          stream.once('end', () => record('stdout-end', {remaining: buffered}));
        } else {
          const write = stream.write, end = stream.end;
          stream.write = function(chunk, ...rest) {observe(chunk); return write.call(this, chunk, ...rest);};
          stream.end = function(...args) {
            if (statusPending) {
              record('stdin-end-deferred');
              deferredEnd = () => {record('stdin-end'); end.apply(stream, args);};
              return this;
            }
            record('stdin-end'); return end.apply(this, args);
          };
        }
      }
      return child;
    };
    syncBuiltinESMExports();
  }
  const {createLocalGateway} = await import('../../../../src/cli/createLocalGateway.ts');
  const {startGatewayServer} = await import('../../../../src/gateway/server/GatewayServer.ts');
  const {GatewayWsClient} = await import('../../../../src/gateway/client/GatewayWsClient.ts');
  const {RemoteGateway} = await import('../../../../src/gateway/client/RemoteGateway.ts');
  const {readTranscript} = await import('../../../../src/session/transcript/TranscriptReader.ts');
  const {SessionRuntime} = await import('../../../../src/session/events/SessionRuntime.ts');
  const {replayTranscriptEntries} = await import('../../../../src/session/transcript/TranscriptReplay.ts');
  const {ContextStore, validateCompletedToolProjection} = await import('../../../../src/agent/runtime/context/ContextStore.ts');
  const {getPilotProjectChatDir} = await import('../../../../src/pilot/paths.ts');
  const {SessionAgentLoopOperationLedger} = await import('../../../../src/agent/modules/transport/sessionOperationLedger.ts');
  const root = process.env.B_PLUGIN_ROOT, marker = join(root, 'plugin-marks.jsonl');
  const report = {mode, pid: process.pid, events: [], transport: [], providerRequests: [],
    ...(captureWire ? {wire, instrumentation: queryStatus
      ? 'active diagnostic status after failed final; stdin end deferred until response or 2s timeout'
      : mode === 'accepted-kill' ? 'active SIGKILL of first temporary sidecar after accepted; passive wire capture; no status injection'
      : 'passive spawn/stream observation; delegates original writes/end without delay or query injection'} : {})};
  if (lateDispose) {
    report.unhandledRejections = [];
    report.rejectionPolicy = 'listener retains evidence after known post-turn rejection; not native process-survival acceptance';
    process.on('unhandledRejection', error => report.unhandledRejections.push({message: error?.message ?? String(error), stack: error?.stack}));
  }
  const http = createServer(async (incoming, response) => {
    if (realState) {
      const row = {method: incoming.method, path: incoming.url}; report.providerRequests.push(row);
      try {
        let body = ''; for await (const chunk of incoming) body += String(chunk);
        row.body = JSON.parse(body);
        const upstream = await fetch(process.env.B_PLUGIN_REAL_URL + incoming.url, {method: incoming.method,
          headers: {'content-type': 'application/json'}, body, signal: AbortSignal.timeout(45000)});
        row.status = upstream.status; row.responseBody = '';
        response.writeHead(upstream.status, {'content-type': upstream.headers.get('content-type') ?? 'text/event-stream'});
        const decoder = new TextDecoder();
        for await (const chunk of upstream.body) {row.responseBody += decoder.decode(chunk, {stream: true}); response.write(chunk);}
        row.responseBody += decoder.decode(); row.complete = true; response.end();
      } catch (error) {row.error = error.message; if (!response.headersSent) response.writeHead(502); response.end();}
      return;
    }
    report.providerRequests.push({method: incoming.method, path: incoming.url});
    response.writeHead(503, {'content-type': 'application/json'});
    response.end(JSON.stringify({error: {message: 'B startup probe provider tripwire'}}));
  });
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve));
  const selected = mode === 'partial-create' || mode === 'cycle' || lateDispose ? ['b-first', 'b-second'] : ['b-first'];
  const stateful = ['state-counter', 'state-upgrade'].includes(mode);
  for (const id of selected) {
    if (mode === 'missing') continue;
    const directory = join(root, '.pilotdeck', 'plugins', id);
    await mkdir(directory, {recursive: true});
    await writeFile(join(directory, 'plugin.json'), JSON.stringify({name: id, version: '1.0.0',
      agentLoop: {apiVersion: mode === 'invalid-api' ? 1 : 2, entry: './loop.mjs'}}));
    const other = id === 'b-first' ? 'b-second' : 'b-first';
    await writeFile(join(directory, 'loop.mjs'), `
      import {appendFileSync} from 'node:fs';
      const mark=(type,extra={})=>appendFileSync(${JSON.stringify(marker)},JSON.stringify({pid:process.pid,id:${JSON.stringify(id)},type,...extra})+'\\n');
      mark('import');
      export default {id:${JSON.stringify(id)},apiVersion:2,create({state}){
        mark('create',${stateful ? '{state:state??null}' : '{}'});
        ${stateful ? "if(state&&state.version!==1)throw Error('B_STATE_VERSION_1_REQUIRED');let count=state?.value?.count??0;" : ''}
        ${mode === 'partial-create' && id === 'b-second' ? "throw Error('B_SECOND_CREATE_FAILED');" : ''}
        return {
          ${mode === 'cycle' ? `order:{beforeRequest:{after:[${JSON.stringify(other)}]}},` : ''}
          hooks:{beforeRequest(){${stateful ? 'count++;' : ''}mark('hook'${stateful ? ',{count}' : ''});return ${realState ? '{}' : "{decision:{type:'stop',reason:'B_PLUGIN_STARTUP_STOP',error:false}}"};}
          ${realState ? `,requestBuilt(snapshot){mark('request',{count});const last=snapshot.request.messages.findLastIndex(message=>message.role==='user');return {effects:[{type:'request',request:{...snapshot.request,tools:undefined,toolChoice:'none',messages:snapshot.request.messages.map((message,index)=>index===last?{...message,content:[...message.content,{type:'text',text:'Reply exactly B_PLUGIN_REAL_OK. Do not call tools.'}]}:message)}}]};}` : ''}},
          finish(result){mark('finish',{result:result?.type});},snapshot(){mark('snapshot'${stateful ? ',{count}' : ''});return {version:1,value:${stateful ? '{count}' : '{mode:' + JSON.stringify(mode) + '}'}};},
          dispose(){mark('dispose');}
        };
      }};
    `);
  }
  if (lateDispose) {
    const descendantFile = join(root, 'descendant-ready.json');
    const descendantSource = `import {createServer} from 'node:net'; import {writeFileSync} from 'node:fs';
      const server=createServer(socket=>socket.end()); server.listen(0,'127.0.0.1',()=>writeFileSync(${JSON.stringify(descendantFile)},JSON.stringify({pid:process.pid,ppid:process.ppid,port:server.address().port})));`;
    await writeFile(join(root, '.pilotdeck', 'plugins', 'b-second', 'loop.mjs'), `
      import {appendFileSync,existsSync,readFileSync} from 'node:fs';
      import {createServer} from 'node:net';
      import {spawn} from 'node:child_process';
      const mark=(type,extra={})=>appendFileSync(${JSON.stringify(marker)},JSON.stringify({pid:process.pid,id:'b-second',type,...extra})+'\\n');
      mark('import');
      export default {id:'b-second',apiVersion:2,async create({signal}){
        mark('create');
        ${descendant ? `const child=spawn(process.execPath,['--input-type=module','-e',${JSON.stringify(descendantSource)}],{stdio:'ignore'}); child.unref();
          await new Promise(resolve=>{const timer=setInterval(()=>{if(existsSync(${JSON.stringify(descendantFile)})){clearInterval(timer);resolve();}},10);});
          mark('descendant-ready',JSON.parse(readFileSync(${JSON.stringify(descendantFile)},'utf8')));` : ''}
        const listener=createServer(socket=>socket.end());
        await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));
        mark('acquired',{port:listener.address().port});
        ${ignoreTerm ? "process.on('SIGTERM',()=>mark('sigterm-ignored'));" : ''}
        signal.addEventListener('abort',()=>mark('abort'),{once:true});
        await new Promise(resolve=>{const timer=setInterval(()=>{if(existsSync(${JSON.stringify(join(root, 'release-create'))})){clearInterval(timer);resolve();}},10);});
        mark('returned',{aborted:signal.aborted});
        return {hooks:{beforeRequest(){mark('hook');}},finish(){mark('finish');},snapshot(){mark('snapshot');return {version:1,value:{}};},
          async dispose(){mark('dispose-start');await new Promise(resolve=>listener.close(resolve));mark('dispose-end');}};
      }};
    `);
  }
  const drifting = ['version-drift', 'entry-delete'].includes(mode);
  const recovering = drifting || mode === 'accepted-kill' || stateful;
  const pluginDirectory = join(root, '.pilotdeck', 'plugins', 'b-first');
  const manifestPath = join(pluginDirectory, 'plugin.json'), entryPath = join(pluginDirectory, 'loop.mjs');
  const originalManifest = drifting ? await readFile(manifestPath, 'utf8') : undefined;
  const originalEntry = drifting ? await readFile(entryPath, 'utf8') : undefined;
  let drifted = false;
  const sidecars = () => execFileSync('ps', ['-axo', 'pid=,ppid=,command='], {encoding: 'utf8'}).trim().split('\n')
    .map(line => line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
    .filter(match => Number(match[2]) === process.pid && match[3].includes('pilotdeck-agent-loop-sidecar'))
    .map(match => ({pid: Number(match[1]), ppid: Number(match[2]), command: match[3]}));
  const alive = pid => {try {process.kill(pid, 0); return true;} catch (error) {if (error.code === 'ESRCH') return false; throw error;}};
  async function readMarks() {
    try {return (await readFile(marker, 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line));}
    catch (error) {if (error.code === 'ENOENT') return []; throw error;}
  }
  await writeFile(join(root, 'pilotdeck.yaml'), `schemaVersion: 1
agent:
  model: audit/${realState ? 'Qwen3.5-27B' : 'unused'}
  maxContextTokens: 131072
  maxOutputTokens: 64
agentLoop:
  preset: minimal
  plugins:
${selected.map(id => '    - id: ' + id).join('\n')}
router:
  enabled: false
model:
  providers:
    audit:
      protocol: openai
      url: http://127.0.0.1:${http.address().port}/v1
      apiKey: not-used
${realState ? '      extraBody:\n        chat_template_kwargs:\n          enable_thinking: false' : ''}
      retry:
        requestMaxRetries: 0
        streamMaxRetries: 0
      models:
        ${realState ? 'Qwen3.5-27B' : 'unused'}:
          capabilities:
            supportsStreaming: true
            supportsToolUse: true
            maxContextTokens: 131072
            maxOutputTokens: 8192
`);
  let local, server, client, sdk, lateRuntime, descendantResource;
  const cleanupDescendant = async () => {
    if (descendant && !descendantResource) {
      try {descendantResource = JSON.parse(await readFile(join(root, 'descendant-ready.json'), 'utf8'));}
      catch (error) {if (error.code !== 'ENOENT') throw error;}
    }
    if (!descendantResource) return;
    const {pid} = descendantResource;
    if (alive(pid)) {
      const command = execFileSync('ps', ['-p', String(pid), '-o', 'command='], {encoding: 'utf8'});
      assert(command.includes(join(root, 'descendant-ready.json')), 'only clean up this probe child');
      process.kill(pid, 'SIGTERM');
      const deadline = Date.now() + 3000;
      while (alive(pid) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL');
        const forcedDeadline = Date.now() + 3000;
        while (alive(pid) && Date.now() < forcedDeadline) await new Promise(resolve => setTimeout(resolve, 20));
      }
      assert.equal(alive(pid), false, 'probe descendant cleanup completed');
    }
  };
  try {
    local = createLocalGateway({projectRoot: root, pilotHome: root,
      env: {...process.env, PILOTDECK_STORAGE_ROOT: join(root, 'invocations'), PILOTDECK_AGENT_LOOP_TRANSPORT: 'stdio'},
      nativeArchiveAuthorizer: {authorize() {}},
      agentLoopTransportObserver: {observe: event => {
        report.transport.push(structuredClone(event));
        if (recovering && event.type === 'handshake_completed') {
          (report.handshakeProcesses ??= []).push(sidecars());
        }
        if (drifting && !drifted && event.type === 'handshake_completed') {
          drifted = true;
          if (mode === 'version-drift') {
            const manifest = JSON.parse(originalManifest);
            manifest.version = '2.0.0';
            writeFileSync(manifestPath, JSON.stringify(manifest));
          } else unlinkSync(entryPath);
          report.drift = {at: 'handshake_completed observer before callback returns', mode,
            originalManifest: JSON.parse(originalManifest),
            changedVersion: mode === 'version-drift' ? '2.0.0' : undefined,
            entryDeleted: mode === 'entry-delete'};
        }
      }},
      sessionTitleProviderFactory: () => ({providerId: 'b-plugin-no-title', generate: async () => null})});
    server = await startGatewayServer({gateway: local.gateway, port: 0, token: 'b-plugin-startup'});
    client = new GatewayWsClient({url: server.wsUrl, token: server.token, clientName: 'web'});
    await client.connect();
    const gateway = new RemoteGateway(client), context = {sessionKey: 'b-plugin-startup', projectKey: root};
    let sdkSubmit;
    if (sdkStart) {
      const {createPilotDeckClient} = await import('../../../../packages/sdk/src/client.ts');
      sdk = createPilotDeckClient({gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root});
      sdkSubmit = async () => {
        const run = sdk.runs.start({sessionId: context.sessionKey, runId: mode,
          input: {type: 'text', text: 'Stop at the selected startup plugin.'}, options: {channelKey: 'web', includePartialMessages: true}});
        const events = [];
        for await (const event of run.events()) events.push(event);
        const result = await run.result();
        return {events, result: {...result, ...(result.error ? {error: {name: result.error.name, code: result.error.code, message: result.error.message}} : {})}};
      };
    }
    try {
      if (lateDispose) {
        const submit = (async () => {
          for await (const event of gateway.submitTurn({...context, channelKey: 'web', runId: mode,
            message: 'Stop at the selected startup plugin.', canPrompt: false, mode: 'default'})) report.events.push(event);
          report.submitFinished = true;
        })();
        const waitMark = async type => {
          const deadline = Date.now() + 12000;
          while (Date.now() < deadline) {
            const found = (await readMarks()).find(row => row.id === 'b-second' && row.type === type);
            if (found) return found;
            await new Promise(resolve => setTimeout(resolve, 10));
          }
          throw Error('timeout waiting for b-second ' + type);
        };
        const {connect} = await import('node:net');
        const reachable = port => new Promise(resolve => {
          const socket = connect({host: '127.0.0.1', port});
          socket.once('connect', () => {socket.destroy(); resolve(true);});
          socket.once('error', () => {socket.destroy(); resolve(false);});
        });
        const acquired = await waitMark('acquired'), runtime = local.registry.resolve(root);
        if (descendant) {
          descendantResource = JSON.parse(await readFile(join(root, 'descendant-ready.json'), 'utf8'));
          report.descendantBefore = {...descendantResource, alive: alive(descendantResource.pid), reachable: await reachable(descendantResource.port),
            process: execFileSync('ps', ['-p', String(descendantResource.pid), '-o', 'pid=,ppid=,command='], {encoding: 'utf8'}).trim()};
          assert.equal(descendantResource.ppid, wire.find(row => row.type === 'spawn').pid);
        }
        lateRuntime = runtime;
        report.beforeLateDispose = {marks: await readMarks(), port: acquired.port, reachable: await reachable(acquired.port),
          state: runtime.runtimeState, leases: runtime.sessionLeases};
        const started = Date.now();
        const disposal = local.dispose().then(() => {
          report.lateDisposeReturned = {elapsedMs: Date.now() - started, state: runtime.runtimeState, leases: runtime.sessionLeases,
            submitFinished: report.submitFinished === true, resources: wire.filter(row => row.type === 'spawn').map(row => ({pid: row.pid, alive: alive(row.pid)})), sampledBeforeFirstAwait: true};
        });
        const aborted = await waitMark('abort');
        report.atLateRelease = {aborted, marks: await readMarks(), reachable: await reachable(acquired.port), released: !withholdCreate};
        if (withholdCreate) {
          await new Promise(resolve => setTimeout(resolve, 150));
          report.withheldCreate = {released: false, marks: await readMarks(), reachable: await reachable(acquired.port),
            disposalReturned: !!report.lateDisposeReturned,
            resources: wire.filter(row => row.type === 'spawn').map(row => ({pid: row.pid, alive: alive(row.pid)}))};
          if (ignoreTerm) {
            await waitMark('sigterm-ignored');
            report.afterIgnoredTerm = {marks: await readMarks(), reachable: await reachable(acquired.port),
              disposalReturned: !!report.lateDisposeReturned,
              resources: wire.filter(row => row.type === 'spawn').map(row => ({pid: row.pid, alive: alive(row.pid)}))};
          }
        } else {
          await writeFile(join(root, 'release-create'), 'release');
          await waitMark('dispose-end');
        }
        await disposal; await submit;
        report.afterLateDispose = {marks: await readMarks(), reachable: await reachable(acquired.port)};
        if (descendant) {
          report.descendantAfterDispose = {pid: descendantResource.pid, alive: alive(descendantResource.pid), reachable: await reachable(descendantResource.port),
            process: execFileSync('ps', ['-p', String(descendantResource.pid), '-o', 'pid=,ppid=,command='], {encoding: 'utf8'}).trim()};
          await cleanupDescendant();
          report.descendantCleanup = {actor: 'probe, after product disposal', alive: alive(descendantResource.pid), reachable: await reachable(descendantResource.port)};
        }
      } else if (sdkStart) report.sdkSubmission = await sdkSubmit();
      else for await (const event of gateway.submitTurn({...context, channelKey: 'web', runId: mode,
        message: 'Stop at the selected startup plugin.', canPrompt: false, mode: 'default'})) report.events.push(event);
    } catch (error) {report.submitError = error.message;}
    report.run = await gateway.runGet({...context, runId: mode});
    report.durableEvents = await gateway.runEvents({...context, runId: mode});
    if (sdkStart) {
      report.events = report.durableEvents.events.map(row => row.event);
      report.eventSource = 'durable Gateway query; actual live consumer events are sdkSubmission.events';
      const reference = {sessionId: context.sessionKey, runId: mode, projectKey: root};
      report.sdkQuery = {get: await sdk.runs.get(reference), observe: await sdk.runs.observe(reference)};
      try {report.sdkQuery.result = await sdk.runs.result(reference);}
      catch (error) {report.sdkQuery.resultError = {name: error.name, code: error.code, message: error.message};}
    }
    const runtime = lateRuntime ?? local.registry.resolve(root);
    report.runtimeBeforeDispose = {state: runtime.runtimeState, leases: runtime.sessionLeases};
    const transcript = join(getPilotProjectChatDir(root, root), 'b-plugin-startup.jsonl');
    const before = await readFile(transcript, 'utf8');
    const history = await readTranscript(transcript);
    report.entries = history.entries;
    const replay = replayTranscriptEntries(history.entries), errors = {};
    const check = (name, fn) => {try {fn(); return 'accepted';} catch (error) {errors[name] = error.message; return 'rejected';}};
    report.validation = {readDiagnostics: history.diagnostics, replayDiagnostics: replay.diagnostics,
      domain: check('domain', () => new SessionRuntime().restore(history.entries)),
      context: check('context', () => new ContextStore(replay.messages)),
      pairing: check('pairing', () => validateCompletedToolProjection(replay.messages)), errors,
      fileUnchangedDuringRead: before === await readFile(transcript, 'utf8')};
    const ledger = new SessionAgentLoopOperationLedger({sessionId: context.sessionKey, restoredEntries: history.entries,
      transcript: {recordSessionEvent() {throw Error('read-only');}}});
    report.operations = history.entries.filter(entry => entry.type === 'agent_loop_operation_started')
      .map(entry => ({operationId: entry.operationId, recovery: ledger.recover(entry)}));
    if (sdkStart) {
      const transportIndex = report.transport.length, marks = await readMarks();
      report.sdkRetry = await sdkSubmit();
      report.sdkRetryChecks = {transcriptUnchanged: before === await readFile(transcript, 'utf8'),
        marksUnchanged: JSON.stringify(marks) === JSON.stringify(await readMarks()),
        transport: report.transport.slice(transportIndex),
        runUnchanged: JSON.stringify(report.run) === JSON.stringify(await gateway.runGet({...context, runId: mode})),
        eventsUnchanged: JSON.stringify(report.durableEvents) === JSON.stringify(await gateway.runEvents({...context, runId: mode}))};
      assert(report.sdkRetryChecks.transcriptUnchanged && report.sdkRetryChecks.marksUnchanged
        && report.sdkRetryChecks.runUnchanged && report.sdkRetryChecks.eventsUnchanged);
      assert.deepEqual(report.sdkRetryChecks.transport, []);
    }
    if (recovering) {
      if (drifting) assert.equal(drifted, true);
      report.marksAtFailure = await readMarks();
      report.manifestAtFailure = JSON.parse(await readFile(manifestPath, 'utf8'));
      if (drifting) {
        await writeFile(manifestPath, originalManifest);
        await writeFile(entryPath, originalEntry);
      }
      if (mode === 'state-upgrade') {
        const entry = await readFile(entryPath, 'utf8');
        await writeFile(entryPath, entry.replace("state.version!==1", "state.version!==2")
          .replace('B_STATE_VERSION_1_REQUIRED', 'B_STATE_VERSION_2_REQUIRED').replace('return {version:1,value:', 'return {version:2,value:'));
        const manifest = JSON.parse(await readFile(manifestPath, 'utf8')); manifest.version = '2.0.0';
        await writeFile(manifestPath, JSON.stringify(manifest));
        report.upgrade = {oldManifest: report.manifestAtFailure, newManifest: manifest, policy: 'reject non-v2 state; accept empty state'};
      }
      const events = [], transportIndex = report.transport.length;
      for await (const event of gateway.submitTurn({...context, channelKey: 'web', runId: mode + '-restored',
        message: 'Stop at the restored startup plugin.', canPrompt: false, mode: 'default'})) events.push(event);
      const after = await readFile(transcript, 'utf8'), finalHistory = await readTranscript(transcript);
      const replay = replayTranscriptEntries(finalHistory.entries);
      new SessionRuntime().restore(finalHistory.entries);
      new ContextStore(replay.messages);
      validateCompletedToolProjection(replay.messages);
      const finalLedger = new SessionAgentLoopOperationLedger({sessionId: context.sessionKey, restoredEntries: finalHistory.entries,
        transcript: {recordSessionEvent() {throw Error('read-only');}}});
      report.restored = {events, run: await gateway.runGet({...context, runId: mode + '-restored'}),
        durableEvents: await gateway.runEvents({...context, runId: mode + '-restored'}),
        oldRunAfter: await gateway.runGet({...context, runId: mode}),
        oldEventsAfter: await gateway.runEvents({...context, runId: mode}),
        transport: report.transport.slice(transportIndex), entries: finalHistory.entries,
        originalPrefixUnchanged: after.startsWith(before), readDiagnostics: finalHistory.diagnostics,
        replayDiagnostics: replay.diagnostics, validation: 'accepted',
        operations: finalHistory.entries.filter(entry => entry.type === 'agent_loop_operation_started')
          .map(entry => ({operationId: entry.operationId, recovery: finalLedger.recover(entry)}))};
      assert.deepEqual(report.restored.oldRunAfter, report.run);
      assert.deepEqual(report.restored.oldEventsAfter, report.durableEvents);
      assert.equal(report.restored.originalPrefixUnchanged, true);
      const retryEvents = [], retryTransportIndex = report.transport.length;
      const marksBeforeRetry = await readMarks();
      if (!sdkStart) for await (const event of gateway.submitTurn({...context, channelKey: 'web', runId: mode,
        message: 'Stop at the selected startup plugin.', canPrompt: false, mode: 'default'})) retryEvents.push(event);
      if (!sdkStart) {
        report.oldRetry = {events: retryEvents, transcriptUnchanged: after === await readFile(transcript, 'utf8'),
          transport: report.transport.slice(retryTransportIndex), marksUnchanged: JSON.stringify(marksBeforeRetry) === JSON.stringify(await readMarks())};
        assert.deepEqual(retryEvents, report.durableEvents.events.map(entry => entry.event));
        assert.equal(report.oldRetry.transcriptUnchanged, true);
        assert.equal(report.oldRetry.marksUnchanged, true);
        assert.equal(report.oldRetry.transport.length, 0);
      }
      if (mode === 'state-upgrade') {
        const events = [], transportIndex = report.transport.length;
        for await (const event of gateway.submitTurn({...context, channelKey: 'web', runId: mode + '-after-reject',
          message: 'Stop after the state rejection.', canPrompt: false, mode: 'default'})) events.push(event);
        const history = await readTranscript(transcript);
        const ledger = new SessionAgentLoopOperationLedger({sessionId: context.sessionKey, restoredEntries: history.entries,
          transcript: {recordSessionEvent() {throw Error('read-only');}}});
        report.afterReject = {events, run: await gateway.runGet({...context, runId: mode + '-after-reject'}), entries: history.entries,
          transport: report.transport.slice(transportIndex), marks: await readMarks(),
          operations: history.entries.filter(entry => entry.type === 'agent_loop_operation_started').map(entry => ({operationId: entry.operationId, recovery: ledger.recover(entry)}))};
      }
    }
    await local.dispose();
    report.runtimeAfterDispose = {state: runtime.runtimeState, leases: runtime.sessionLeases};
    if (recovering) report.resourcesAfterDispose = report.handshakeProcesses.flat().map(row => ({...row, alive: alive(row.pid)}));
    if (coldReopen) {
      client.close(); await server.close(); server = undefined;
      const child = spawn(process.execPath, ['--import', 'tsx', join(here, 'verify-gateway-plugin-recovery.mjs'), root, mode, ...(inspectSdk ? ['--sdk'] : []), ...(realState ? ['--real-state'] : [])],
        {env: process.env, stdio: ['ignore', 'pipe', 'pipe']});
      const closed = new Promise((resolve, reject) => {child.once('error', reject); child.once('close', (code, signal) => resolve({code, signal}));});
      let stdout = '', stderr = '';
      child.stdout.on('data', chunk => {stdout += String(chunk);}); child.stderr.on('data', chunk => {stderr += String(chunk);});
      const timer = setTimeout(() => child.kill('SIGKILL'), realState ? 60000 : 30000);
      let exit; try {exit = await closed;} finally {clearTimeout(timer);}
      const line = stdout.split('\n').find(line => line.startsWith('B_PLUGIN_COLD '));
      report.cold = {pid: child.pid, exit, stdout, stderr, result: line && JSON.parse(line.slice('B_PLUGIN_COLD '.length))};
      assert.equal(exit.code, 0, stderr); assert.equal(report.cold.result.checks, 'passed');
      assert.deepEqual(report.cold.result.oldRunBefore, report.run);
      assert.deepEqual(report.cold.result.oldEventsBefore, report.durableEvents);
    }
  } catch (error) {report.error = {message: error.message, stack: error.stack}; process.exitCode = 1;}
  finally {
    if (lateDispose) await writeFile(join(root, 'release-create'), 'release-on-cleanup');
    sdk?.close();
    client?.close();
    if (server) await server.close();
    if (local) await local.dispose();
    await cleanupDescendant();
    await new Promise(resolve => http.close(resolve));
    if (realState) {
      report.invocations = [];
      async function scan(path) {
        for (const entry of await readdir(path, {withFileTypes: true})) {
          const full = join(path, entry.name);
          if (entry.isDirectory()) await scan(full);
          else if (entry.name === 'invocations.jsonl') report.invocations.push(...(await readFile(full, 'utf8')).split('\n').filter(Boolean).map(JSON.parse));
        }
      }
      await scan(join(root, 'invocations'));
    }
    try {report.marks = (await readFile(marker, 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line));}
    catch (error) {if (error.code === 'ENOENT') report.marks = []; else throw error;}
    if (captureWire) {childProcess.spawn = originalSpawn; syncBuiltinESMExports();}
    console.log('B_PLUGIN_STARTUP ' + JSON.stringify(report));
  }
} else {
  const root = await mkdtemp(join(tmpdir(), 'b-gateway-plugin-startup-'));
  const report = {pid: process.pid, node: process.version, cases: []};
  let ssh, sshExit;
  if (realState) report.root = root;
  try {
    if (realState) {
      const listener = createTcpServer(); await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
      const port = listener.address().port; await new Promise(resolve => listener.close(resolve));
      ssh = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
        '-N', '-L', `127.0.0.1:${port}:127.0.0.1:8000`, 'jinan40'], {stdio: ['ignore', 'ignore', 'pipe']});
      report.ssh = {pid: ssh.pid, stderr: ''}; ssh.stderr.on('data', chunk => {report.ssh.stderr += chunk;});
      sshExit = new Promise((resolve, reject) => {ssh.once('error', reject); ssh.once('exit', (code, signal) => {report.ssh.exit = {code, signal}; resolve();});});
      let ready = false;
      for (let attempt = 0; attempt < 40; attempt++) {
        try {if ((await fetch(`http://127.0.0.1:${port}/v1/models`, {signal: AbortSignal.timeout(2000)})).ok) {ready = true; break;}} catch {}
        assert.equal(report.ssh.exit, undefined); await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.ok(ready, 'real provider unavailable'); report.providerUrl = `http://127.0.0.1:${port}`;
    }
    for (const name of descendant ? ['descendant-create-dispose'] : ignoreTerm ? ['ignored-term-create-dispose'] : withholdCreate ? ['withheld-create-dispose'] : lateDispose ? ['late-create-dispose'] : sdkStart ? ['version-drift'] : inspectUpgrade ? ['state-upgrade'] : inspectState ? ['state-counter'] : coldReopen ? ['version-drift', 'entry-delete', 'accepted-kill'] : killSuite ? ['accepted-kill'] : driftSuite ? ['version-drift', 'entry-delete'] : ['healthy', 'missing', 'invalid-api', 'partial-create', 'cycle']) {
      const directory = join(root, name);
      await mkdir(directory);
      const env = {...process.env, PILOT_HOME: directory, B_PLUGIN_ROOT: directory,
        ...(realState ? {B_PLUGIN_REAL_URL: report.providerUrl} : {})};
      for (const key of ['NODE_OPTIONS', 'PILOTDECK_AGENT_LOOP_FACTORY', 'PILOTDECK_AGENT_LOOP_TRANSPORT',
        'PILOTDECK_AGENT_LOOP_TCP_HOST', 'PILOTDECK_AGENT_LOOP_TCP_PORT']) delete env[key];
      const child = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--case=' + name, ...(captureWire ? ['--wire'] : []), ...(queryStatus ? ['--status'] : []), ...(coldReopen ? ['--cold'] : []), ...(inspectSdk ? ['--sdk'] : []), ...(sdkStart ? ['--sdk-start'] : []), ...(lateDispose ? ['--late-dispose'] : []), ...(withholdCreate ? ['--withhold-create'] : []), ...(ignoreTerm ? ['--ignore-term'] : []), ...(descendant ? ['--descendant'] : []), ...(realState ? ['--state', '--real-state'] : [])],
        {env, stdio: ['ignore', 'pipe', 'pipe']});
      const closed = new Promise((resolve, reject) => {child.once('error', reject); child.once('close', (code, signal) => resolve({code, signal}));});
      let stdout = '', stderr = '';
      child.stdout.on('data', chunk => {stdout += String(chunk);});
      child.stderr.on('data', chunk => {stderr += String(chunk);});
      const timer = setTimeout(() => child.kill('SIGKILL'), realState ? 120000 : 45000);
      let exit;
      try {exit = await closed;} finally {clearTimeout(timer);}
      const row = {name, pid: child.pid, exit, stdout, stderr};
      report.cases.push(row);
      const line = stdout.split('\n').find(line => line.startsWith('B_PLUGIN_STARTUP '));
      if (line) row.result = JSON.parse(line.slice('B_PLUGIN_STARTUP '.length));
      assert.equal(exit.code, 0, stderr);
      assert.equal(row.result.providerRequests.length, realState ? 3 : 0);
      assert.equal(row.result.validation.fileUnchangedDuringRead, true);
      assert.deepEqual(row.result.events, row.result.durableEvents.events.map(entry => entry.event));
      assert.equal(row.result.events.filter(event => event.type === 'turn_completed').length, 1);
      assert.equal(row.result.validation.domain, 'accepted');
      assert.equal(row.result.validation.context, 'accepted');
      assert.equal(row.result.validation.pairing, 'accepted');
      if (sdkStart) {
        assert.deepEqual(row.result.sdkRetry, row.result.sdkSubmission);
        assert.equal(row.result.sdkSubmission.result.status, 'failed');
        assert.equal(row.result.sdkSubmission.result.error.code, 'agent_invalid_state');
        assert.equal(row.result.sdkSubmission.events.filter(event => event.type === 'error').length, 1);
        assert.equal(row.result.sdkSubmission.events.filter(event => event.type === 'result').length, 0);
        assert.deepEqual(row.result.sdkQuery.observe.events, row.result.durableEvents.events);
        assert.equal(row.result.sdkQuery.get.state, 'completed');
        assert.equal(row.result.sdkQuery.resultError.code, 'run_not_found');
      }
      assert.deepEqual(row.result.runtimeAfterDispose, {state: 'disposed', leases: 0});
      const marks = coldReopen ? row.result.marks.filter(mark => !row.result.cold.result.sidecars.includes(mark.pid)) : row.result.marks;
      if (lateDispose) {
        assert.equal(row.result.beforeLateDispose.reachable, true);
        assert.equal(row.result.atLateRelease.reachable, true);
        assert.equal(row.result.afterLateDispose.reachable, false);
        const lateMarks = marks.filter(row => row.id === 'b-second');
        if (withholdCreate) {
          assert.deepEqual(lateMarks.map(row => row.type), ['import', 'create', ...(descendant ? ['descendant-ready'] : []), 'acquired', 'abort', ...(ignoreTerm ? ['sigterm-ignored'] : [])]);
          assert.equal(row.result.withheldCreate.reachable, true);
          assert.equal(row.result.withheldCreate.disposalReturned, false);
          assert(row.result.withheldCreate.resources.every(row => row.alive));
          const kills = row.result.wire.filter(row => row.type === 'child-kill-call');
          assert.deepEqual(kills.map(row => [row.signal, row.sent]), [['SIGTERM', true], ...(ignoreTerm ? [['SIGKILL', true]] : [])]);
          const end = row.result.wire.find(row => row.type === 'stdin-end');
          assert(kills[0].elapsedMs - end.elapsedMs >= 4900);
          assert.equal(row.result.wire.find(row => row.type === 'exit').signal, ignoreTerm ? 'SIGKILL' : 'SIGTERM');
          if (ignoreTerm) {
            assert(kills[1].elapsedMs - kills[0].elapsedMs >= 4900);
            assert.equal(row.result.afterIgnoredTerm.reachable, true);
            assert.equal(row.result.afterIgnoredTerm.disposalReturned, false);
            assert(row.result.afterIgnoredTerm.resources.every(row => row.alive));
          }
        } else {
          assert.deepEqual(lateMarks.map(row => row.type), ['import', 'create', 'acquired', 'abort', 'returned', 'dispose-start', 'dispose-end']);
          assert.equal(lateMarks.find(row => row.type === 'returned').aborted, true);
        }
        assert.equal(row.result.operations[0].recovery.resolution.outcome, 'cancelled');
        assert.equal(row.result.lateDisposeReturned.sampledBeforeFirstAwait, true);
        assert.equal(row.result.unhandledRejections.length, 1);
        assert.equal(row.result.unhandledRejections[0].message, 'Project runtime registry is disposed.');
        assert(row.result.lateDisposeReturned.resources.every(row => !row.alive));
        if (descendant) {
          assert(row.result.descendantBefore.alive && row.result.descendantBefore.reachable);
          assert(row.result.descendantAfterDispose.alive && row.result.descendantAfterDispose.reachable);
          assert.equal(row.result.descendantCleanup.alive, false);
          assert.equal(row.result.descendantCleanup.reachable, false);
        }
      } else if (name === 'healthy') {
        assert.deepEqual(marks.map(mark => mark.type), ['import', 'create', 'hook', 'finish', 'snapshot', 'dispose']);
        assert.equal(row.result.operations[0].recovery.resolution.outcome, 'completed');
      } else if (name === 'missing' || name === 'invalid-api') {
        assert.equal(marks.length, 0);
        assert.equal(row.result.transport.length, 0);
        assert.equal(row.result.operations.length, 0);
        assert.equal(row.result.events.find(event => event.type === 'error').code, 'agent_invalid_state');
      } else if (name === 'state-upgrade') {
        const result = row.result;
        assert.equal(result.operations[0].recovery.resolution.outcome, 'completed');
        assert.equal(result.restored.operations[1].recovery.resolution.outcome, 'failed');
        assert.equal(result.afterReject.operations[2].recovery.resolution.outcome, 'completed');
        assert.deepEqual(marks.filter(mark => mark.type === 'create').map(mark => mark.state), [null, {version: 1, value: {count: 1}}, null]);
        assert.deepEqual(marks.filter(mark => mark.type === 'snapshot').map(mark => mark.count), [1, 1]);
        const executes = result.wire.filter(row => row.direction === 'to-sidecar' && row.frame?.method === 'execute');
        assert.deepEqual(executes.map(row => row.frame.payload.pluginState), [{}, {'b-first': {version: 1, value: {count: 1}}}, {}]);
        const finals = result.wire.filter(row => row.direction === 'from-sidecar' && row.frame?.final);
        assert.deepEqual(finals.map(row => row.frame.payload.pluginState), [{'b-first': {version: 1, value: {count: 1}}}, {}, {'b-first': {version: 2, value: {count: 1}}}]);
      } else if (name === 'state-counter') {
        const result = row.result, cold = result.cold.result;
        assert.equal(result.operations[0].recovery.resolution.outcome, 'completed');
        assert.equal(result.restored.operations[1].recovery.resolution.outcome, 'completed');
        assert.deepEqual(marks.filter(mark => mark.type === 'create').map(mark => mark.state), [null, {version: 1, value: {count: 1}}]);
        assert.deepEqual(marks.filter(mark => mark.type === 'snapshot').map(mark => mark.count), [1, 2]);
        assert.deepEqual(cold.marks.find(mark => mark.type === 'create').state, null);
        assert.equal(cold.marks.find(mark => mark.type === 'snapshot').count, 1);
        const executes = result.wire.filter(row => row.direction === 'to-sidecar' && row.frame?.method === 'execute');
        assert.deepEqual(executes.map(row => row.frame.payload.pluginState), [{}, {'b-first': {version: 1, value: {count: 1}}}]);
        const finals = result.wire.filter(row => row.direction === 'from-sidecar' && row.frame?.final);
        assert.deepEqual(finals.map(row => row.frame.payload.pluginState), [{'b-first': {version: 1, value: {count: 1}}}, {'b-first': {version: 1, value: {count: 2}}}]);
      } else if (['version-drift', 'entry-delete', 'accepted-kill'].includes(name)) {
        assert.deepEqual(row.result.marksAtFailure, []);
        assert.equal(row.result.handshakeProcesses.length, 2);
        assert(row.result.handshakeProcesses.every(rows => rows.length === 1));
        assert.notEqual(row.result.handshakeProcesses[0][0].pid, row.result.handshakeProcesses[1][0].pid);
        assert(row.result.resourcesAfterDispose.every(row => !row.alive));
        assert.equal(row.result.events.find(event => event.type === 'error').code, 'agent_invalid_state');
        assert.equal(row.result.operations[0].recovery.state, 'result_unknown');
        assert.equal(row.result.operations[0].recovery.unknown.code, 'TRANSPORT_INTERRUPTED');
        assert.equal(row.result.entries.filter(entry => entry.type === 'turn_result').length, 1);
        assert.deepEqual(marks.map(mark => mark.type), ['import', 'create', 'hook', 'finish', 'snapshot', 'dispose']);
        assert.equal(row.result.restored.run.result.finishReason, 'completed');
        assert.deepEqual(row.result.restored.events, row.result.restored.durableEvents.events.map(entry => entry.event));
        assert.equal(row.result.restored.operations[0].recovery.state, 'result_unknown');
        assert.equal(row.result.restored.operations[1].recovery.resolution.outcome, 'completed');
        const starts = row.result.restored.entries.filter(entry => entry.type === 'agent_loop_operation_started');
        assert.equal(starts.length, 2);
        assert.notEqual(starts[0].binding.moduleInstanceId, starts[1].binding.moduleInstanceId);
        assert.notEqual(starts[0].binding.connectionGeneration, starts[1].binding.connectionGeneration);
        if (captureWire) {
          const frames = row.result.wire.filter(row => row.type === 'frame');
          const execute = frames.find(row => row.direction === 'to-sidecar' && row.frame.kind === 'request' && row.frame.method === 'execute');
          assert(execute, 'actual execute frame captured');
          assert.equal(execute.frame.operationId, starts[0].operationId);
          assert.equal(execute.frame.requestId, starts[0].requestId);
          const accepted = frames.find(row => row.direction === 'from-sidecar' && row.frame.inReplyTo === execute.frame.messageId);
          assert(accepted?.frame.ok, 'execute accepted response captured');
          const final = frames.find(row => row.direction === 'from-sidecar' && row.frame.final && row.frame.operationId === starts[0].operationId);
          if (name === 'accepted-kill') {
            assert.equal(final, undefined, 'killed operation has no wire final');
            const fault = row.result.wire.find(row => row.type === 'fault-sigkill');
            const exit = row.result.wire.find(row => row.pid === accepted.pid && row.type === 'exit');
            assert(fault?.sent && exit);
            assert(accepted.sequence < fault.sequence && fault.sequence < exit.sequence);
            assert.equal(exit.signal, 'SIGKILL');
            assert.equal(exit.code, null);
            assert.equal(fault.requestId, execute.frame.requestId);
            assert.equal(row.result.operations[0].recovery.unknown.lastAppliedSequence, -1);
            assert.match(row.result.operations[0].recovery.unknown.error.message, /exited from signal SIGKILL/);
          } else {
          assert(final, 'original operation final captured');
          assert.equal(final.frame.streamId, accepted.frame.streamId);
          assert(execute.sequence < accepted.sequence && accepted.sequence < final.sequence);
          assert.equal(final.frame.outcome, 'failed');
          assert.equal(final.frame.requestId, starts[0].requestId);
          assert.equal(final.frame.payload.result, undefined);
          assert.equal(final.frame.payload.messages, undefined);
          assert(final.frame.payload.error);
          const exit = row.result.wire.find(row => row.pid === final.pid && row.type === 'exit');
          const close = row.result.wire.find(row => row.pid === final.pid && row.type === 'stdin-end');
          assert(exit && close);
          assert(final.sequence < close.sequence && close.sequence < exit.sequence);
          assert.equal(exit.code, 0);
          assert.equal(exit.signal, null);
          if (queryStatus) {
            const status = frames.find(row => row.direction === 'to-sidecar' && row.frame.method === 'status' && row.frame.requestId === execute.frame.requestId);
            const response = frames.find(row => row.direction === 'from-sidecar' && row.frame.inReplyTo === status?.frame.messageId);
            assert(status && response?.frame.ok, 'original server status captured');
            assert(final.sequence < status.sequence && status.sequence < response.sequence && response.sequence < close.sequence);
            assert.equal(response.frame.requestId, execute.frame.requestId);
            assert.equal(response.frame.payload.operationId, execute.frame.operationId);
            assert(response.frame.payload.requestIds.includes(execute.frame.requestId));
            assert.equal(response.frame.payload.state, 'failed');
            assert.equal(response.frame.payload.outcome, 'failed');
            assert.equal(response.frame.payload.cancelRequested, false);
            assert.equal(row.result.wire.some(row => row.type === 'status-timeout'), false);
          }
          }
        }
      } else {
        assert.equal(marks.filter(mark => mark.type === 'hook').length, 0);
        assert.deepEqual(marks.filter(mark => mark.type === 'create').map(mark => mark.id), ['b-first', 'b-second']);
        assert.deepEqual(marks.filter(mark => mark.type === 'dispose').map(mark => mark.id),
          name === 'cycle' ? ['b-second', 'b-first'] : ['b-first']);
        assert.equal(row.result.operations[0].recovery.resolution.outcome, 'failed');
        assert.equal(row.result.events.find(event => event.type === 'error').code, 'agent_model_error');
      }
      console.log(JSON.stringify({name, pid: row.pid, exit, events: row.result.events.map(event => ({type: event.type, code: event.code, finishReason: event.finishReason})),
        marks: row.result.marks, operations: row.result.operations.map(operation => ({id: operation.operationId, state: operation.recovery.state})), validation: row.result.validation}));
    }
    report.checks = 'passed';
  } catch (error) {report.error = {message: error.message, stack: error.stack}; process.exitCode = 1;}
  finally {
    if (ssh && !report.ssh.exit) {ssh.kill('SIGTERM'); await sshExit;}
    await rm(root, {recursive: true, force: true});
    report.tempRemoved = true;
    await writeFile(join(here, realState ? 'artifacts/' + (process.env.B_PLUGIN_STATE_ARTIFACT ?? 'gateway-plugin-state-real-reopen.json') : descendant ? 'artifacts/gateway-plugin-descendant.json' : ignoreTerm ? 'artifacts/gateway-plugin-ignored-term.json' : withholdCreate ? 'artifacts/gateway-plugin-withheld-create.json' : lateDispose ? 'artifacts/gateway-plugin-late-dispose.json' : sdkStart ? 'artifacts/gateway-plugin-sdk-start.json' : inspectUpgrade ? 'artifacts/gateway-plugin-state-upgrade.json' : inspectState ? 'artifacts/gateway-plugin-state-reopen.json' : inspectSdk ? 'artifacts/gateway-plugin-sdk-reopen.json' : coldReopen ? 'artifacts/gateway-plugin-cold-reopen.json' : killSuite ? 'artifacts/gateway-plugin-accepted-kill.json' : queryStatus ? 'artifacts/gateway-plugin-drift-status.json' : captureWire ? 'artifacts/gateway-plugin-drift-wire.json' : driftSuite ? 'artifacts/gateway-plugin-drift.json' : 'artifacts/gateway-plugin-startup.json'), JSON.stringify(report, null, 2) + '\n', realState ? {flag: 'wx'} : {});
    console.log(JSON.stringify({pid: report.pid, checks: report.checks, error: report.error, tempRemoved: true}));
  }
}
