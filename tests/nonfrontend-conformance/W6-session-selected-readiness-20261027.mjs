import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';

const candidate = process.env.W6_CANDIDATE_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, file)));
const {createAgentSessionWithStorageAsync} = await load('src/agent/session/createAgentSession.ts');
const {createAgentProjectSessionStorage, initializeAgentProjectSessionScope,
  readAgentProjectSessionPersistence} = await load('src/session/storage/ProjectSessionStorage.ts');
const {createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile} = await load('src/agent/modules/transport/AgentLoopDeploymentProfile.ts');
const {MODULE_SLOT_CONTRACTS} = await load('src/composition/types.ts');
const {ToolRegistry} = await load('src/tool/registry/ToolRegistry.ts');
const results = [];

for (const compatible of [false, true]) {
  const scenario = compatible ? 'compatible' : 'incompatible-tools';
  const root = path.join(process.env.W6_ARTIFACT_ROOT, scenario);
  fs.mkdirSync(root);
  const sessionId = `readiness-${scenario}`, turnId = `turn-${scenario}`;
  const toolCallId = `tool-${scenario}`;
  const descriptor = {name: 'selected_identity', description: 'Return local fixture identity',
    inputSchema: {type: 'object', properties: {}, additionalProperties: false}};
  const methods = {modelProvider: ['prepare', 'stream'], tools: ['execute'],
    context: ['prepare_for_model', 'apply_tool_results']};
  const requests = [], failures = [], fallback = [], events = [], observations = [];
  const server = createServer((request, response) => {
    void (async () => {
      const slot = request.url.split('/').at(-1);
      response.setHeader('content-type', 'application/json');
      const recorded = {method: request.method, slot};
      requests.push(recorded);
      if (request.method === 'GET') {
        response.end(JSON.stringify({protocolVersion: '2.0',
          implementationId: !compatible && slot === 'tools' ? 'incompatible-tools' : 'selected-' + slot,
          contract: MODULE_SLOT_CONTRACTS[slot], transport: 'module-http-v2', methods: methods[slot]}));
        return;
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const payload = body.payload;
      recorded.operation = payload.operation ?? 'execute';
      let result;
      if (slot === 'modelProvider' && payload.operation === 'prepare') {
        result = {prepared: {request: payload.request, provider: 'selected-provider', model: 'selected-model'}};
      } else if (slot === 'modelProvider') {
        const previous = payload.request.messages.flatMap(message => message.content)
          .some(block => block.type === 'tool_result' && block.toolCallId === toolCallId);
        result = {events: [{type: 'request_started', provider: 'selected-provider', model: 'selected-model'},
          {type: 'message_start', role: 'assistant'},
          ...(previous ? [{type: 'text_delta', text: 'readiness-complete'}]
            : [{type: 'tool_call_start', id: toolCallId, name: descriptor.name},
              {type: 'tool_call_end', toolCall: {id: toolCallId, name: descriptor.name, input: {}}}]),
          {type: 'message_end', finishReason: previous ? 'stop' : 'tool_call'}]};
      } else if (slot === 'tools') {
        result = {type: 'success', toolCallId: payload.toolCallId, toolName: payload.name,
          content: [{type: 'text', text: 'selected-tool-result'}],
          startedAt: '2026-10-27T00:00:00Z', completedAt: '2026-10-27T00:00:01Z'};
      } else if (payload.operation === 'apply_tool_results') {
        const appendedMessages = [payload.input.toolResultMessage, ...(payload.input.supplementalMessages ?? [])];
        result = {result: {messages: [...payload.input.messages, ...appendedMessages], appendedMessages, diagnostics: []}};
      } else {
        result = {result: {messages: payload.input.messages, tools: [descriptor],
          systemPrompt: 'selected-readiness', diagnostics: [], boundaries: []}};
      }
      response.end(JSON.stringify({kind: 'response', messageId: 'reply-' + body.messageId,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload: result}));
    })().catch(error => {failures.push(error.message); response.destroy(error);});
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  const moduleBindings = Object.fromEntries(Object.keys(methods).map(slot => [slot, {
    enabled: true, implementationId: 'selected-' + slot, contract: MODULE_SLOT_CONTRACTS[slot],
    transport: 'module-http-v2', endpoint, manifestPath: '/manifest/' + slot, callPath: '/call/' + slot,
    timeoutMs: 5000, methods: methods[slot],
    ...(slot === 'tools' ? {tools: [{...descriptor, readOnly: true, concurrencySafe: true}]} : {}),
  }]));
  const storageOptions = {projectRoot: root, pilotHome: root, sessionId};
  const storage = createAgentProjectSessionStorage(storageOptions), registry = new ToolRegistry();
  const close = storage.persistence.close.bind(storage.persistence);
  let closes = 0, created, failure;
  storage.persistence.close = async () => {closes++; await close();};
  const forbid = name => () => {fallback.push(name); throw new Error('Unexpected fallback ' + name);};
  try {
    await initializeAgentProjectSessionScope(storage, {sessionId, projectRoot: root, workspaceCwd: root});
    const profile = resolveAgentLoopDeploymentProfile({cwd: root,
      env: {...process.env, NODE_OPTIONS: '', PILOTDECK_AGENT_LOOP_TRANSPORT: 'stdio',
        PILOTDECK_AGENT_LOOP_SIDECAR_PATH: undefined, PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND: undefined,
        PILOTDECK_AGENT_LOOP_FACTORY: undefined, PILOTDECK_TELEMETRY_DISABLED: '1'}});
    created = await createAgentSessionWithStorageAsync({sessionId, storage, collectFileArtifacts: false,
      config: {provider: 'selected-provider', model: 'selected-model', cwd: root,
        maxContextTokens: 32768, maxOutputTokens: 1024, permissionMode: 'bypassPermissions',
        permissionContext: {mode: 'bypassPermissions', cwd: root, additionalWorkingDirectories: [],
          canPrompt: false, bypassAvailable: true, rules: {allow: [], deny: [], ask: []}}, moduleBindings},
      agentLoopFactory: createAgentLoopDeploymentFactory(profile, {transportObserver: {observe(row) {observations.push(row);}}}),
      dependencies: {router: {}, tools: {registry}, context: {prepareForModel: forbid('context')},
        ports: {model: {prepare: forbid('model.prepare'), stream: forbid('model.stream')},
          tools: {list: () => [], executeAll: forbid('tools')}}}});
    try {
      for await (const event of created.handle.submit({type: 'text', text: 'Check selected readiness'},
        {turnId, execution: {runId: 'run-' + scenario, operationId: 'operation-' + scenario}, maxTurns: 3})) events.push(event);
    } catch (error) {failure = {code: error.code, message: error.message};}
    await created.handle.dispose();
    const saved = await readAgentProjectSessionPersistence(storageOptions);
    const posts = requests.filter(row => row.method === 'POST');
    const evidence = {scenario, compatible, requests, posts: posts.length,
      events: events.map(event => ({type: event.type, result: event.type === 'turn_completed' ? event.result : undefined})),
      failure, fallback, failures, writerCloses: closes, handleState: created.handle.state,
      handshake: observations.some(row => row.type === 'handshake_completed'),
      toolResults: saved.entries.filter(entry => entry.turnId === turnId && entry.type === 'tool_result').length,
      turnResults: saved.entries.filter(entry => entry.turnId === turnId && entry.type === 'turn_result').length,
      diagnostics: saved.diagnostics, providerRequests: 0};
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log(JSON.stringify(evidence));
    assert.deepEqual(failures, []); assert.deepEqual(fallback, []);
    assert.equal(closes, 1); assert.equal(created.handle.state, 'disposed');
    assert.equal(fs.existsSync(storage.transcriptPath + '.writer.lock'), false);
    assert(evidence.handshake);
    if (compatible) {
      assert.equal(failure, undefined);
      assert.deepEqual(new Set(requests.filter(row => row.method === 'GET').map(row => row.slot)), new Set(Object.keys(methods)));
      const firstPost = requests.findIndex(row => row.method === 'POST');
      assert.equal(new Set(requests.slice(0, firstPost).map(row => row.slot)).size, 3);
      assert.equal(posts.filter(row => row.slot === 'tools').length, 1);
      assert.equal(evidence.toolResults, 1); assert.equal(evidence.turnResults, 1);
      assert.equal(events.filter(event => event.type === 'turn_completed' && event.result.type === 'success').length, 1);
    } else {
      assert.equal(posts.length, 0, 'All selected manifests must pass before any business POST through real Session/default sidecar');
      assert.equal(evidence.toolResults, 0);
      assert.equal(events.filter(event => event.type === 'turn_completed' && event.result.type === 'success').length, 0);
    }
    results.push(evidence);
  } finally {
    if (created) await created.handle.dispose(); else await storage.dispose();
    registry.dispose(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  }
}
console.log(JSON.stringify({candidate: process.env.W6_CANDIDATE_COMMIT, results,
  actualSession: true, defaultStdioSidecar: true, providerRequests: 0, full35_8Accepted: false}));
