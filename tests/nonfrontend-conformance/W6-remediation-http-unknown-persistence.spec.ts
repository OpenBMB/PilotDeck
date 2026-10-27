import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { FileRunRegistry } from '../../src/gateway/run/RunRegistry.js';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.js';
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from '../../src/gateway/protocol/version.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';

function gate() {
  let resolve!: () => void;
  return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() };
}

for (const mode of ['abort', 'close'] as const) {
  test(`W6 HTTP production ${mode} persists original unknown and ends delivery without replay`, { timeout: 15000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), 'w6-http-cancel-'));
    const admitted = gate(), disconnected = gate();
    let posts = 0, streams = 0, runId: string | undefined;
    const events: Array<Record<string, unknown>> = [];
    const frames: Array<Record<string, unknown>> = [];
    const hello = gate(), delivered = gate();
    let disposed = false;
    const server = createServer(async (req, res) => {
      try {
        const tools = req.url === '/tools';
        res.setHeader('content-type', 'application/json');
        if (req.method === 'GET') {
          res.end(JSON.stringify({ protocolVersion: '2.0', implementationId: tools ? 'tools' : 'model',
            contract: tools ? 'pilotdeck.tools/v1' : 'pilotdeck.model/v1', transport: 'module-http-v2',
            methods: tools ? ['execute'] : ['prepare', 'stream'] }));
          return;
        }
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(Buffer.from(chunk));
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (tools) {
          posts++;
          assert.equal(body.payload.name, 'remote_mutation');
          assert.equal(body.payload.toolCallId, 'original-tool');
          res.once('close', disconnected.resolve);
          res.writeHead(200);
          res.write('{"kind":"response",');
          admitted.resolve();
          return;
        }
        const payload = body.payload.operation === 'prepare'
          ? { prepared: { request: body.payload.request, provider: 'remote', model: 'm' } }
          : { events: [
            { type: 'request_started', provider: 'remote', model: 'm' },
            { type: 'message_start', role: 'assistant' },
            { type: 'tool_call_end', toolCall: { id: 'original-tool', name: 'remote_mutation', input: { original: true } } },
            { type: 'message_end', finishReason: 'tool_call' },
          ] };
        if (body.payload.operation === 'stream') streams++;
        res.end(JSON.stringify({ kind: 'response', messageId: `response-${body.messageId}`,
          inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload }));
      } catch (error) { res.destroy(error as Error); }
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address(); assert.ok(address && typeof address !== 'string');
    const endpoint = `http://127.0.0.1:${address.port}`;
    await writeFile(join(root, 'pilotdeck.yaml'), `
schemaVersion: 1
agent: { model: remote/m }
model:
  providers:
    remote:
      protocol: openai
      url: http://provider.invalid/v1
      apiKey: local-only
      models: { m: {} }
modules:
  modelProvider:
    enabled: true
    implementationId: model
    contract: pilotdeck.model/v1
    transport: module-http-v2
    endpoint: ${endpoint}
    manifestPath: /model
    callPath: /model
    methods: [prepare, stream]
  tools:
    enabled: true
    implementationId: tools
    contract: pilotdeck.tools/v1
    transport: module-http-v2
    endpoint: ${endpoint}
    manifestPath: /tools
    callPath: /tools
    methods: [execute]
    catalog:
      - name: remote_mutation
        description: Controlled original mutation
        inputSchema: { type: object }
        readOnly: false
        concurrencySafe: false
  skills: { enabled: false }
  knowledge: { enabled: false }
`);
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
      permissionMode: 'bypassPermissions' });
    let dispatch!: (message: string) => void;
    new GatewayWsConnection({
      onMessage(handler) { dispatch = handler; },
      onClose() {},
      close() { throw new Error('Unexpected transport close'); },
      sendText(message) {
        const frame = JSON.parse(message);
        frames.push(frame);
        if (frame.type === 'hello_ok') hello.resolve();
        if (frame.type === 'event' && frame.id === 'original-delivery') {
          if (frame.final) delivered.resolve();
          else {
            events.push(frame.event);
            if (frame.event.type === 'turn_started') runId = frame.event.runId;
          }
        }
      },
    }, { gateway: local.gateway, token: 'local-only', serverVersion: 'local-test' });
    dispatch(JSON.stringify({ type: 'hello', token: 'local-only',
      protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION, clientName: 'test', clientVersion: 'test' }));
    await hello.promise;
    dispatch(JSON.stringify({ type: 'request', id: 'original-delivery', method: 'submit_turn',
      params: { sessionKey: 'original', workspaceCwd: root, channelKey: 'test',
        message: 'Run original mutation', mode: 'bypassPermissions' } }));
    const active = delivered.promise;
    try {
      await admitted.promise;
      assert.ok(runId);
      assert.equal(events.some(event => event.type === 'turn_completed'), false);
      if (mode === 'abort') {
        await local.gateway.abortTurn({ sessionKey: 'original', runId, reason: 'original-test-cancel' });
      } else {
        const closing = local.gateway.closeSession({ sessionKey: 'original' });
        assert.equal(local.gateway.closeSession({ sessionKey: 'original' }), closing);
        await closing;
      }
      await disconnected.promise;
      await active;
      assert.equal(posts, 1);
      assert.equal(streams, 1);
      assert.equal(events.filter(event => event.type === 'turn_completed').length, 0, JSON.stringify(events));
      const unknown = events.filter(event => event.type === 'error' && event.code === 'result_unknown');
      assert.equal(unknown.length, 1, JSON.stringify(events));
      const finals = frames.filter(frame => frame.type === 'event' && frame.final === true);
      assert.equal(finals.length, 1);
      assert.equal(finals[0]!.id, 'original-delivery');
      assert.deepEqual(finals[0]!.event, unknown[0]);
      const delivery = frames.filter(frame => frame.type === 'event');
      assert.deepEqual(delivery.map(frame => frame.seq), delivery.map((_, i) => i));
      assert.equal(delivery.at(-1)!.final, true);
      await local.gateway.closeSession({ sessionKey: 'original' });
      await local.dispose(); disposed = true;

      const registryPath = join(root, 'runs', 'registry.json');
      const saved = JSON.parse(await readFile(registryPath, 'utf8'));
      assert.equal(saved.records.length, 1);
      const record = saved.records[0];
      assert.equal(record.runId, runId);
      assert.equal(record.sessionKey, 'original');
      assert.equal(record.state, 'interrupted');
      assert.deepEqual(record.result, unknown[0]);
      const query = { sessionKey: record.sessionKey, runId: record.runId, projectKey: record.projectKey };
      const coldRegistry = new FileRunRegistry(registryPath);
      assert.deepEqual(await coldRegistry.get(query), record);
      const coldEvents = await coldRegistry.events(query);
      assert.equal(coldEvents.length, record.lastSeq);
      assert.deepEqual(coldEvents.at(-1)!.event, unknown[0]);
      assert.equal(coldEvents.filter(row => row.event.type === 'turn_completed').length, 0);
      const coldStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: 'original' });
      try {
        const { entries, diagnostics } = await coldStorage.persistence.load();
        assert.equal(diagnostics.length, 0);
        const original = entries.filter(entry => entry.type === 'agent_loop_operation_terminal');
        assert.equal(original.length, 1, JSON.stringify(entries));
        assert.equal(original[0]!.outcome, 'result_unknown');
        assert.equal(original[0]!.runId, runId);
        assert.equal(Object.hasOwn(original[0]!, 'result'), false);
        assert.equal(entries.filter(entry => entry.type === 'turn_result').length, 0);
        const started = entries.filter(entry => entry.type === 'agent_loop_operation_started');
        assert.equal(started.length, 1);
        assert.equal(started[0]!.operationId, original[0]!.operationId);
        assert.equal(started[0]!.requestId, original[0]!.requestId);
      } finally { await coldStorage.dispose(); }
      assert.equal(posts, 1);
      assert.equal(streams, 1);
      assert.deepEqual(JSON.parse(await readFile(registryPath, 'utf8')), saved);
    } finally {
      server.closeAllConnections();
      await active.catch(() => {});
      if (!disposed) await local.dispose();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await rm(root, { recursive: true, force: true });
    }
  });
}
