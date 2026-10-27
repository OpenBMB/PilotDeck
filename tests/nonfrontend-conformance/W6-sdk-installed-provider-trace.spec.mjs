import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.ts';
import { createProjectId } from '../../src/pilot/paths.ts';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.ts';
import { queryRuntimeTrace } from '../../src/agent/runtime/observation/TraceStore.ts';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.ts';
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle } from '../../src/tool/execution-world/ExecutionWorldBundle.ts';
import { readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.ts';
import { invocationLogPath, JsonlInvocationLogSink } from '../../src/storage/invocationStorage.ts';

test('W6 installed SDK tool turn joins original provider HTTP audit and shared trace', { timeout: 30000 }, async t => {
  const sdk = await import(process.env.E_INSTALLED_SDK_ENTRY);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'provider-trace-'));
  const pilotHome = join(root, 'pilot-home'), storage = { root: join(root, 'trace') };
  const bodies = [], records = [], observations = [], pendingAudits = [], tools = [], events = [];
  const effects = { creates: 0, reads: 0, disposals: 0 };
  const toolCallId = 'w6-installed-trace-read';
  const server = createServer(async (request, response) => {
    const chunks = []; for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const body = Buffer.concat(chunks); bodies.push(body);
    if (bodies.length > 2) { response.writeHead(500); response.end('unexpected replay'); return; }
    const delta = bodies.length === 1 ? { role: 'assistant', tool_calls: [{ index: 0, id: toolCallId,
      type: 'function', function: { name: 'read_file', arguments: JSON.stringify({ file_path: 'input.txt' }) } }] }
      : { role: 'assistant', content: 'W6 installed trace complete' };
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    response.end('data: ' + JSON.stringify({ id: 'response-' + bodies.length, choices: [{ index: 0, delta,
      finish_reason: bodies.length === 1 ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 } }) + '\n\ndata: [DONE]\n\n');
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const config = `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 32768, maxOutputTokens: 4096 }
router:
  enabled: true
  tokenSaver: { enabled: false }
  autoOrchestrate: { enabled: false }
  zeroUsageRetry: { enabled: false }
  stats: { enabled: true, filePath: ${JSON.stringify(join(root, 'stats.json'))} }
extension:
  builtinPluginsEnabled: { funasr: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:${server.address().port}/v1
      apiKey: local-fixture-only
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 }
      models:
        test:
          capabilities: { supportsToolUse: true, supportsStreaming: true, maxContextTokens: 32768, maxOutputTokens: 4096 }
`;
  await mkdir(join(pilotHome, 'projects', createProjectId(root)), { recursive: true });
  await writeFile(join(pilotHome, 'projects', createProjectId(root), '.cwd'), root);
  await writeFile(join(root, 'pilotdeck.yaml'), config); await writeFile(join(pilotHome, 'pilotdeck.yaml'), config);
  const execute = ToolRuntime.prototype.execute;
  t.mock.method(ToolRuntime.prototype, 'execute', function(...args) {
    tools.push({ call: structuredClone(args[0]), execution: args[1].execution, correlation: RuntimeObservation.current()?.correlation });
    return execute.apply(this, args);
  });
  const provider = { id: 'w6-native-node', contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; }, async dispose() {},
    async createSession(binding) {
      effects.creates++;
      const workspace = binding.storage.workspace; await mkdir(workspace, { recursive: true });
      await writeFile(join(workspace, 'input.txt'), 'W6 installed shared trace input\n');
      const native = createNodeExecutionWorldBundle({ projectRoot: workspace, sandboxMode: 'danger-full-access' });
      const world = createExecutionWorldBundleWithOwner({ ...native, fs: { ...native.fs,
        async readFileInRange(...args) { if (args[0].endsWith('input.txt')) effects.reads++; return native.fs.readFileInRange(...args); },
      } }, () => native.dispose());
      return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: '/workspace', hostWorkspaceRoot: workspace,
        world, async stop() { await world.dispose(); }, async dispose() { effects.disposals++; await world.dispose(); } };
    } };
  const journal = new JsonlInvocationLogSink(storage);
  const local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
    invocationLogSink: { stage: record => journal.stage(record), append(record) { const pending = journal.append(record); pendingAudits.push(pending); return pending; } },
    env: { PILOT_HOME: pilotHome, PILOTDECK_STORAGE_ROOT: storage.root, PILOTDECK_RUNTIME_TRACE_MODE: 'snapshot', PILOTDECK_TELEMETRY_DISABLED: '1' },
    permissionMode: 'bypassPermissions', sessionExecutionProvider: provider, sessionExecutionStorageRoot: join(root, 'execution'),
    sessionTitleProviderFactory: () => ({ providerId: 'null-title', generate: async () => null }),
  });
  const options = local.gateway.options, factory = options.createTurnObservation;
  options.createTurnObservation = input => { const observation = factory(input); observations.push(observation); return observation; };
  let gatewayServer, client;
  try {
    gatewayServer = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w6-installed-trace' });
    client = sdk.createPilotDeckClient({ gatewayUrl: gatewayServer.wsUrl, authToken: gatewayServer.token, projectKey: root });
    const session = await client.sessions.create();
    const query = client.query('Read input.txt exactly once and report its content.', { sessionId: session.id,
      tools: ['read_file'], maxTurns: 3, permissionMode: 'bypassPermissions' });
    for await (const event of query) events.push(event);
    const result = await query.result();
    await Promise.all(observations.map(observation => observation.flush())); await Promise.all(pendingAudits);
    const workspaceId = observations[0].correlation.workspaceId, runId = events.find(event => event.type === 'result').runId;
    const trace = await queryRuntimeTrace(storage, { workspaceId, sessionId: session.id, turnId: runId });
    records.push(...trace.records);
    const audit = (await readFile(invocationLogPath(storage, workspaceId, session.id), 'utf8')).trim().split('\n').map(JSON.parse);
    const history = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome, sessionId: session.id });
    const evidence = { root, result, runId, sessionId: session.id, events, effects, bodies: bodies.map(body => body.toString('utf8')), tools,
      trace, audit, history: history.entries, installedEntry: process.env.E_INSTALLED_SDK_ENTRY };
    await writeFile(join(process.env.W6_ARTIFACT_ROOT, 'provider-trace.json'), JSON.stringify(evidence, null, 2) + '\n');
    assert.equal(result.status, 'completed'); assert.equal(bodies.length, 2); assert.equal(audit.length, 2);
    assert.equal(effects.reads, 1); assert.equal(effects.creates, 1); assert.equal(tools.length, 1);
    assert.equal(tools[0].call.id, toolCallId); assert.equal(tools[0].execution.sessionId, session.id);
    assert.equal(tools[0].execution.runId, runId); assert.equal(tools[0].correlation.traceId, observations[0].correlation.traceId);
    for (const [index, log] of audit.entries()) {
      assert.deepEqual(Buffer.from(log.requestBody, 'utf8'), bodies[index]);
      assert.equal(log.requestBytes, bodies[index].length); assert.equal(log.runId, runId); assert.equal(log.sessionId, session.id);
      assert.equal(log.outcome, 'success'); assert.equal(log.attempt, 1);
      const started = records.find(record => record.name === 'provider.attempt.started' && record.data.requestLogId === log.requestLogId);
      assert.ok(started); assert.equal(started.correlation.traceId, observations[0].correlation.traceId);
      assert.equal(started.correlation.requestId, log.requestId); assert.equal(started.correlation.logicalCallId, log.logicalCallId);
      const canonical = records.find(record => record.name === 'request.canonical' && record.correlation.modelInvocationId === log.logicalCallId);
      assert.ok(canonical); assert.equal(started.correlation.spanId, canonical.correlation.spanId);
      const encoding = records.find(record => record.name === 'request.transformed' && record.data.requestLogId === log.requestLogId);
      assert.ok(encoding); assert.deepEqual(encoding.data.request.output, JSON.parse(bodies[index].toString('utf8')));
      const settled = history.entries.find(entry => entry.type === 'model_invocation_settled' && entry.invocationId === log.logicalCallId);
      assert.equal(settled.accounting.attempts[0].attemptId, log.requestId);
    }
    const continuation = JSON.parse(bodies[1].toString('utf8')).messages.filter(message => message.role === 'tool');
    assert.equal(continuation.length, 1); assert.equal(continuation[0].tool_call_id, toolCallId);
    assert.match(continuation[0].content, /W6 installed shared trace input/);
    const completed = events.find(event => event.type === 'tool.completed');
    assert.equal(completed.toolCallId, toolCallId); assert.equal(completed.runId, runId); assert.equal(completed.sessionId, session.id);
    assert.equal(trace.completeness, 'incomplete'); assert.equal(trace.reconstructable, false);
    assert.ok(trace.reasons.includes('canonical_source_mapping_unavailable'));
    assert.equal(trace.reasons.includes('provider_encoding_mapping_unavailable'), false);
    const count = bodies.length; assert.deepEqual(await queryRuntimeTrace(storage, { workspaceId, sessionId: session.id, turnId: runId }), trace);
    assert.equal(bodies.length, count); assert.equal(effects.reads, 1);
    await query.close(); await client.sessions.close(session.id);
  } finally { await client?.close(); await gatewayServer?.close(); await local.dispose(); await new Promise(resolve => server.close(resolve)); }
});
