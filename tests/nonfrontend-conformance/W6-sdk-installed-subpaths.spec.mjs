import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { createProjectId } from '../../src/pilot/paths.ts';
import { createEmbeddedGatewayEndpoint } from '../../src/gateway/server/EmbeddedGatewayEndpoint.ts';
import { startA2AServer } from '../../src/adapters/a2a/A2AServer.ts';
import { createA2AServerScope } from '../../src/permission/A2AServerScope.ts';
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle } from '../../src/tool/execution-world/ExecutionWorldBundle.ts';
import { readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.ts';

for (const mode of ['embedded', 'a2a']) {
  test(`W6 installed ${mode} export executes one native tool turn and preserves host ownership`, { timeout: 30000 }, async () => {
    const entry = import.meta.resolve('@pilotdeck/sdk/' + mode);
    assert.ok(fileURLToPath(entry).startsWith(process.env.E_INSTALLED_SDK_ENTRY.slice(0, -'index.js'.length)));
    const sdk = await import(entry);
    const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, mode + '-'));
    const pilotHome = join(root, 'pilot-home');
    const bodies = [], effects = { creates: 0, reads: 0, disposals: 0 };
    const toolCallId = 'w6-installed-' + mode + '-read';
    const providerServer = createServer(async (request, response) => {
      const chunks = []; for await (const chunk of request) chunks.push(Buffer.from(chunk));
      bodies.push(Buffer.concat(chunks).toString('utf8'));
      if (bodies.length > 2) { response.writeHead(500); response.end('unexpected replay'); return; }
      const delta = bodies.length === 1 ? { role: 'assistant', tool_calls: [{ index: 0, id: toolCallId,
        type: 'function', function: { name: 'read_file', arguments: JSON.stringify({ file_path: 'input.txt' }) } }] }
        : { role: 'assistant', content: 'W6 installed ' + mode + ' complete' };
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      response.end('data: ' + JSON.stringify({ id: mode + '-' + bodies.length, choices: [{ index: 0, delta,
        finish_reason: bodies.length === 1 ? 'tool_calls' : 'stop' }],
      usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 } }) + '\n\ndata: [DONE]\n\n');
    });
    providerServer.listen(0, '127.0.0.1'); await once(providerServer, 'listening');
    await mkdir(pilotHome, { recursive: true });
    await mkdir(join(pilotHome, 'projects', createProjectId(root)), { recursive: true });
    await writeFile(join(pilotHome, 'projects', createProjectId(root), '.cwd'), root);
    const config = `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 32768, maxOutputTokens: 4096 }
router: { enabled: false }
telemetry: { enabled: false }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:${providerServer.address().port}/v1
      apiKey: local-fixture-only
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 }
      models:
        test:
          capabilities: { supportsToolUse: true, supportsStreaming: true, maxContextTokens: 32768, maxOutputTokens: 4096 }
`;
    await writeFile(join(root, 'pilotdeck.yaml'), config); await writeFile(join(pilotHome, 'pilotdeck.yaml'), config);
    const provider = { id: 'w6-installed-' + mode, contractVersion: 1,
      async probe() { return { ready: true, providerId: this.id }; }, async dispose() {},
      async createSession(binding) {
        effects.creates++;
        const workspace = binding.storage.workspace; await mkdir(workspace, { recursive: true });
        await writeFile(join(workspace, 'input.txt'), 'W6 installed ' + mode + ' input\n');
        const native = createNodeExecutionWorldBundle({ projectRoot: workspace, sandboxMode: 'danger-full-access' });
        const world = createExecutionWorldBundleWithOwner({ ...native, fs: { ...native.fs,
          async readFileInRange(...args) { if (args[0].endsWith('input.txt')) effects.reads++; return native.fs.readFileInRange(...args); },
        } }, () => native.dispose());
        return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: '/workspace', hostWorkspaceRoot: workspace,
          world, async stop() { await world.dispose(); }, async dispose() { effects.disposals++; await world.dispose(); } };
      } };
    const local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
      env: { PILOT_HOME: pilotHome, PILOTDECK_TELEMETRY_DISABLED: '1' }, permissionMode: 'bypassPermissions',
      sessionExecutionProvider: provider, sessionExecutionStorageRoot: join(root, 'execution'),
      sessionTitleProviderFactory: () => ({ providerId: 'null-title', generate: async () => null }) });
    const token = 'w6-installed-subpath';
    let client, a2aServer, sessionId, result;
    const events = [];
    try {
      if (mode === 'embedded') {
        client = sdk.createEmbeddedPilotDeckClient({ projectKey: root,
          connection: { endpoint: createEmbeddedGatewayEndpoint({ gateway: local.gateway, token }), token } });
        const session = await client.sessions.create(); sessionId = session.id;
        const query = client.query('Read input.txt exactly once.', { sessionId, tools: ['read_file'], maxTurns: 3,
          permissionMode: 'bypassPermissions' });
        for await (const event of query) events.push(event);
        result = await query.result(); assert.equal(result.status, 'completed');
        assert.equal(events.filter(event => event.type === 'tool.completed').length, 1);
        assert.equal(events.find(event => event.type === 'tool.completed').toolCallId, toolCallId);
        await query.close(); await client.close();
      } else {
        const scope = await createA2AServerScope({ projectRoot: root, token, skills: [] });
        a2aServer = await startA2AServer({ gateway: local.gateway, scope,
          prepare: (sessionKey, skills) => local.prepareA2AServerSession({ sessionKey, projectKey: root, workspaceCwd: root, skills }),
          facts: { read: local.registry.readA2AServerTask.bind(local.registry),
            admit: local.registry.admitA2AServerTask.bind(local.registry), append: local.registry.appendA2AServerTaskEvent.bind(local.registry) } });
        client = sdk.createA2AClient({ endpoint: a2aServer.endpoint, headers: { authorization: 'Bearer ' + token } });
        const card = await client.getCard(); assert.ok(card.capabilities.streaming);
        result = await client.sendMessage({ message: { messageId: 'installed-a2a-input', role: 'ROLE_USER',
          parts: [{ text: 'Read input.txt exactly once.' }] } });
        assert.equal(result.task.status.state, 'TASK_STATE_COMPLETED'); sessionId = result.task.id;
        assert.match(JSON.stringify(result.task.artifacts), /W6 installed a2a complete/);
        assert.deepEqual(await client.getTask({ id: sessionId, historyLength: 100 }), result.task);
        client.dispose();
      }
      assert.equal(bodies.length, 2); assert.equal(effects.reads, 1); assert.equal(effects.creates, 1);
      const continuation = JSON.parse(bodies[1]).messages.filter(message => message.role === 'tool');
      assert.equal(continuation.length, 1); assert.equal(continuation[0].tool_call_id, toolCallId);
      assert.match(continuation[0].content, new RegExp('W6 installed ' + mode + ' input'));
      const history = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome, sessionId });
      const receipts = ['accepted_input', 'tool_result', 'turn_result'].map(type => {
        const matches = history.entries.filter(row => row.type === type); assert.equal(matches.length, 1);
        assert.ok(matches[0].runtimeCommit?.receiptId); return matches[0];
      });
      assert.equal(new Set(receipts.map(row => row.runtimeCommit.receiptId)).size, 3);
      assert.equal(new Set(receipts.map(row => row.turnId)).size, 1);
      // SDK connection ownership ends here; the native host remains queryable.
      const messages = await local.gateway.readSessionMessages({ sessionKey: sessionId, projectKey: root });
      assert.ok(messages.messages.length > 0);
      assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome, sessionId })).entries, history.entries);
      assert.equal(bodies.length, 2); assert.equal(effects.reads, 1);
      const projectRuntime = local.registry.resolve(root);
      await a2aServer?.dispose(); await local.dispose();
      assert.equal(projectRuntime.sessionLeases, 0);
      await writeFile(join(process.env.W6_ARTIFACT_ROOT, mode + '.json'), JSON.stringify({ entry, root, sessionId,
        result, events, effects, bodies, receipts, history: history.entries, hostQueryableAfterClientClose: true,
        finalSessionLeases: 0 }, null, 2) + '\n');
    } finally {
      if (mode === 'embedded') await client?.close(); else client?.dispose();
      await a2aServer?.dispose(); await local.dispose(); await new Promise(resolve => providerServer.close(resolve));
    }
  });
}
