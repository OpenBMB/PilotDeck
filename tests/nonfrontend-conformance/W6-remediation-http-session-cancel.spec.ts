import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';

function gate() {
  let resolve!: () => void;
  return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() };
}

for (const mode of ['abort', 'close'] as const) {
  test(`W6 HTTP production ${mode} retains admitted tool uncertainty without replay`, { timeout: 15000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), 'w6-http-cancel-'));
    const admitted = gate(), disconnected = gate();
    let posts = 0, streams = 0, runId: string | undefined;
    const events: Array<Record<string, unknown>> = [];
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
    const active = (async () => {
      for await (const event of local.gateway.submitTurn({ sessionKey: 'original', workspaceCwd: root,
        channelKey: 'test', message: 'Run original mutation', mode: 'bypassPermissions' })) {
        events.push(event as unknown as Record<string, unknown>);
        if (event.type === 'turn_started') runId = event.runId;
      }
    })();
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
      const terminal = events.filter(event => event.type === 'turn_completed');
      assert.equal(terminal.length, 1, JSON.stringify(events));
      assert.equal(terminal[0]!.runId, runId);
      assert.notEqual(terminal[0]!.resultType, 'success', JSON.stringify(events));
      assert.match(JSON.stringify(events), /result_unknown|RESULT_UNKNOWN|AGENT_LOOP_RESULT_UNKNOWN/);
    } finally {
      server.closeAllConnections();
      await active.catch(() => {});
      await local.dispose();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await rm(root, { recursive: true, force: true });
    }
  });
}
