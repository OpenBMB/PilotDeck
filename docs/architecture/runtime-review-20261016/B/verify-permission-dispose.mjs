import assert from 'node:assert/strict';
import {spawn, execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {createServer as createHttpServer, request} from 'node:http';
import {mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLocalGateway} from '../../../../src/cli/createLocalGateway.ts';
import {startGatewayServer} from '../../../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../../../src/gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '../../../../src/gateway/client/RemoteGateway.ts';
import {getPilotProjectChatDir} from '../../../../src/pilot/paths.ts';
import {sanitizeSessionIdForPath} from '../../../../src/session/storage/ProjectSessionStorage.ts';

const here = dirname(fileURLToPath(import.meta.url));
const coldReopen = process.argv.includes('--cold-reopen');
const root = await mkdtemp(join(tmpdir(), 'b-permission-dispose-'));
const report = {pid: process.pid, node: process.version, root, events: [], provider: [], tools: [], transport: []};
// Keep collecting after the known post-turn rejection; do not count this as native process survival.
report.unhandledRejections = [];
process.on('unhandledRejection', error => {
  report.unhandledRejections.push({message: error?.message ?? String(error), stack: error?.stack});
});
let ssh, proxy, local, server, client, disposal, submit;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const alive = pid => {try {process.kill(pid, 0); return true;} catch (error) {if (error.code === 'ESRCH') return false; throw error;}};
async function waitFor(predicate, label, timeout = 60000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {if (predicate()) return; await sleep(40);}
  throw Error(`timeout: ${label}`);
}
function descendants() {
  const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,command='], {encoding: 'utf8'}).trim().split('\n')
    .map(line => line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
    .map(match => ({pid: Number(match[1]), ppid: Number(match[2]), command: match[3]}));
  const selected = new Set([process.pid]);
  for (let n = 0; n < rows.length; n++) for (const row of rows) if (selected.has(row.ppid)) selected.add(row.pid);
  return rows.filter(row => selected.has(row.pid) && row.command.includes('pilotdeck-agent-loop'));
}
async function closeChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  await waitFor(() => child.exitCode !== null || child.signalCode !== null, 'ssh exit', 5000);
}
async function files(directory, name) {
  const found = [];
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await files(path, name));
    else if (entry.name === name) found.push(path);
  }
  return found;
}
try {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  ssh = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
    '-N', '-L', `127.0.0.1:${port}:127.0.0.1:8000`, 'jinan40'], {stdio: ['ignore', 'ignore', 'pipe']});
  const sshClosed = new Promise(resolve => {ssh.once('error', error => {report.sshError = error.message; resolve();});
    ssh.once('close', (code, signal) => {report.sshExit = {code, signal}; resolve();});});
  report.sshPid = ssh.pid;
  let sshError = '';
  ssh.stderr.on('data', chunk => {sshError += String(chunk);});
  await sleep(1000);
  assert.equal(ssh.exitCode, null, sshError);
  proxy = createHttpServer((incoming, outgoing) => {
    const observation = {path: incoming.url, method: incoming.method, body: '', response: ''};
    if (incoming.method === 'POST') report.provider.push(observation);
    incoming.on('data', chunk => {observation.body += String(chunk);});
    const upstream = request(new URL(incoming.url, `http://127.0.0.1:${port}`),
      {method: incoming.method, headers: incoming.headers}, response => {
        observation.status = response.statusCode;
        response.on('data', chunk => {observation.response += String(chunk);});
        response.on('end', () => {observation.ended = true;});
        outgoing.writeHead(response.statusCode, response.headers);
        response.pipe(outgoing);
      });
    upstream.on('error', error => {observation.error = error.message; outgoing.destroy();});
    incoming.on('aborted', () => upstream.destroy());
    incoming.pipe(upstream);
  });
  await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve));
  await writeFile(join(root, 'pilotdeck.yaml'), `schemaVersion: 1
agent:
  model: audit/Qwen3.5-27B
  maxContextTokens: 131072
  maxOutputTokens: 256
router:
  enabled: false
model:
  providers:
    audit:
      protocol: openai
      url: http://127.0.0.1:${proxy.address().port}/v1
      apiKey: not-used
      timeoutMs: 45000
      retry:
        requestMaxRetries: 0
        streamMaxRetries: 0
      extraBody:
        stream_options:
          include_usage: true
        chat_template_kwargs:
          enable_thinking: false
      models:
        Qwen3.5-27B:
          capabilities:
            supportsStreaming: true
            supportsToolUse: true
            maxContextTokens: 131072
            maxOutputTokens: 8192
`);
  const tool = {name: 'audit_tool', description: 'Call this audit tool exactly once when asked.', kind: 'custom',
    title: 'Audit Tool', alwaysLoad: true,
    inputSchema: {type: 'object', additionalProperties: false, properties: {value: {type: 'string'}}},
    isReadOnly: () => false, isConcurrencySafe: () => false,
    checkPermissions: async (_input, context) => ({type: 'ask',
      reason: {type: 'tool', toolName: 'audit_tool', message: 'Audit permission required.'},
      request: {toolCallId: context.currentToolCallId ?? 'pending', toolName: 'audit_tool', inputSummary: 'audit tool invocation',
        reason: {type: 'tool', toolName: 'audit_tool', message: 'Audit permission required.'},
        options: [{id: 'allow_once', label: 'Allow once'}, {id: 'deny', label: 'Deny'}]}}),
    execute: async input => {report.tools.push(input); return {content: [{type: 'text', text: 'audit completed'}]};}};
  local = createLocalGateway({projectRoot: root, pilotHome: root,
    env: {...process.env, PILOTDECK_STORAGE_ROOT: join(root, 'invocations'), PILOTDECK_AGENT_LOOP_TRANSPORT: 'stdio'},
    extraTools: [tool], interactionProfile: 'interactive', permissionTimeoutMs: 30000,
    nativeArchiveAuthorizer: {authorize() {}},
    agentLoopTransportObserver: {observe: fact => report.transport.push(structuredClone(fact))},
    sessionTitleProviderFactory: () => ({providerId: 'b-audit-no-title', generate: async () => null})});
  server = await startGatewayServer({gateway: local.gateway, port: 0, token: 'b-local-audit'});
  client = new GatewayWsClient({url: server.wsUrl, token: server.token, clientName: 'web'});
  await client.connect();
  const gateway = new RemoteGateway(client);
  const sessionKey = 'web:b-permission-dispose', runId = 'b-permission-dispose';
  report.identity = {sessionKey, runId};
  const context = {sessionKey, projectKey: root};
  submit = (async () => {
    try {
      for await (const event of gateway.submitTurn({...context, channelKey: 'web', runId,
        message: 'Use audit_tool exactly once now, then report the result.', mode: 'default', basePermissionMode: 'default',
        canPrompt: true, allowedTools: ['audit_tool']})) report.events.push(event);
    } catch (error) {report.clientError = error.message;}
    report.submitFinished = true;
  })();
  await waitFor(() => report.events.some(event => event.type === 'permission_request'), 'permission request');
  const permission = report.events.find(event => event.type === 'permission_request');
  const runtime = local.registry.resolve(root), observed = descendants();
  assert(observed.length > 0);
  report.before = {pending: await gateway.listPermissions(context), tools: report.tools.length,
    resources: observed.map(row => ({...row, alive: alive(row.pid)})),
    runtimeState: runtime.runtimeState, sessionLeases: runtime.sessionLeases};
  assert.equal(report.before.pending.requests.length, 1);
  assert.equal(report.before.tools, 0);
  const startedAt = Date.now();
  disposal = Promise.resolve(local.dispose()).then(() => {
    report.disposed = {elapsedMs: Date.now() - startedAt, runtimeState: runtime.runtimeState,
      sessionLeases: runtime.sessionLeases, resources: observed.map(row => ({...row, alive: alive(row.pid)})),
      sampledBeforeFirstAwait: true, submitFinished: report.submitFinished === true};
  });
  await disposal;
  report.afterPending = await gateway.listPermissions(context);
  report.lateDecision = await gateway.permissionDecide({sessionKey, requestId: permission.requestId, decision: 'allow'});
  await waitFor(() => report.submitFinished, 'submit completion after disposal');
  await submit;
  report.run = await gateway.runGet({...context, runId});
  report.runEvents = await gateway.runEvents({...context, runId});
  const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
  const readerSource = `
    import {readFile} from 'node:fs/promises';
    import {readTranscript} from './src/session/transcript/TranscriptReader.ts';
    import {replayTranscriptEntries} from './src/session/transcript/TranscriptReplay.ts';
    import {SessionRuntime} from './src/session/events/SessionRuntime.ts';
    import {ContextStore,validateCompletedToolProjection} from './src/agent/runtime/context/ContextStore.ts';
    import {SessionAgentLoopOperationLedger} from './src/agent/modules/transport/sessionOperationLedger.ts';
    const before=await readFile(process.argv[1],'utf8'), history=await readTranscript(process.argv[1]);
    const errors={}, check=(name,fn)=>{try{fn();return 'accepted';}catch(error){errors[name]=error.message;return 'rejected';}};
    const domain=check('domain',()=>new SessionRuntime().restore(history.entries));
    const replay=replayTranscriptEntries(history.entries);
    const context=check('context',()=>new ContextStore(replay.messages));
    const completedPairing=check('completedPairing',()=>validateCompletedToolProjection(replay.messages));
    const start=history.entries.find(entry=>entry.type==='agent_loop_operation_started');
    const ledger=new SessionAgentLoopOperationLedger({sessionId:start.sessionId,restoredEntries:history.entries,
      transcript:{recordSessionEvent(){throw Error('read-only');}}});
    const recovery=ledger.recover(start);
    console.log(JSON.stringify({pid:process.pid,entries:history.entries,readDiagnostics:history.diagnostics,
      replayDiagnostics:replay.diagnostics,domain,context,completedPairing,errors,recovery,
      fileUnchanged:before===await readFile(process.argv[1],'utf8')}));
  `;
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', readerSource, transcriptPath],
    {stdio: ['ignore', 'pipe', 'pipe']});
  const ended = new Promise((resolve, reject) => {child.once('error', reject); child.once('close', (code, signal) => resolve({code, signal}));});
  let output = '', stderr = '';
  child.stdout.on('data', chunk => {output += String(chunk);});
  child.stderr.on('data', chunk => {stderr += String(chunk);});
  report.reader = {pid: child.pid, exit: await ended, stderr};
  assert.equal(report.reader.exit.code, 0, stderr);
  report.reader.result = JSON.parse(output);
  report.receipts = [];
  for (const path of await files(root, 'invocations.jsonl')) {
    report.receipts.push(...(await readFile(path, 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line)));
  }
  report.finalTools = report.tools.length;
  assert.equal(report.disposed.runtimeState, 'disposed');
  assert.equal(report.disposed.sessionLeases, 0);
  assert(report.disposed.resources.every(row => !row.alive));
  assert.equal(report.afterPending.requests.length, 0);
  assert.deepEqual(report.lateDecision, {delivered: false});
  assert.equal(report.finalTools, 0);
  assert.equal(report.reader.result.fileUnchanged, true);
  if (coldReopen) {
    const beforePosts = report.provider.length;
    const replacement = spawn(process.execPath, ['--import', 'tsx', join(here, 'verify-permission-dispose-recovery.mjs'), root],
      {env: {...process.env}, stdio: ['ignore', 'pipe', 'pipe']});
    const closed = new Promise((resolve, reject) => {
      replacement.once('error', reject);
      replacement.once('close', (code, signal) => resolve({code, signal}));
    });
    let stdout = '', stderr = '';
    replacement.stdout.on('data', chunk => {stdout += String(chunk);});
    replacement.stderr.on('data', chunk => {stderr += String(chunk);});
    const timer = setTimeout(() => replacement.kill('SIGKILL'), 60000);
    try {report.coldReopen = {pid: replacement.pid, exit: await closed, stdout, stderr};}
    finally {clearTimeout(timer);}
    assert.equal(report.coldReopen.exit.code, 0, stderr);
    report.coldReopen.result = JSON.parse(stdout.trim().split('\n').find(line => line.startsWith('B_PERMISSION_RECOVERY ')).slice('B_PERMISSION_RECOVERY '.length));
    report.coldReopen.providerPosts = report.provider.length - beforePosts;
    assert.equal(report.coldReopen.providerPosts, 0);
  }
  report.observationChecks = 'passed';
  await closeChild(ssh);
  await sshClosed;
} catch (error) {
  report.error = {message: error.message, stack: error.stack};
  process.exitCode = 1;
} finally {
  if (local) await local.dispose();
  if (disposal) await disposal;
  client?.close();
  if (server) await server.close();
  if (proxy) await new Promise(resolve => proxy.close(resolve));
  await closeChild(ssh);
  report.cleanupResources = (report.before?.resources ?? []).map(row => ({...row, alive: alive(row.pid)}));
  await rm(root, {recursive: true, force: true});
  report.tempRemoved = true;
  await writeFile(join(here, coldReopen ? 'artifacts/permission-dispose-cold-reopen.json' : 'artifacts/permission-dispose.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({pid: report.pid, error: report.error, before: report.before, disposed: report.disposed,
    lateDecision: report.lateDecision, eventTypes: report.events.map(event => event.type),
    reader: report.reader && {pid: report.reader.pid, exit: report.reader.exit, ...report.reader.result,
      entries: report.reader.result?.entries.length}, observationChecks: report.observationChecks,
    provider: report.provider.map(value => ({path: value.path, status: value.status, ended: value.ended})),
    coldReopen: report.coldReopen && {pid: report.coldReopen.pid, exit: report.coldReopen.exit,
      checks: report.coldReopen.result?.checks, providerPosts: report.coldReopen.providerPosts,
      phases: report.coldReopen.result?.phases.map(phase => ({label: phase.label,
        events: phase.events.map(event => ({type: event.type, code: event.code, finishReason: event.finishReason})),
        addedEntries: phase.addedEntries.length, transport: phase.transport.length})),
      operations: report.coldReopen.result?.operations.map(operation => ({operationId: operation.operationId,
        state: operation.state, outcome: operation.resolution?.outcome}))},
    cleanupResources: report.cleanupResources, tempRemoved: report.tempRemoved}, null, 2));
}
