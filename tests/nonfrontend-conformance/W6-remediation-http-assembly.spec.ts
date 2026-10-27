import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createRuntimeModulePorts } from '../../src/composition/runtimePorts.js';
import type { ExternalModuleBinding } from '../../src/composition/types.js';

test('W6 HTTP selected runtime factories execute original model tool and context with complete tool result wire', async t => {
  const calls: Array<{ implementation: string; operation: string; input: Record<string, unknown> }> = [];
  const manifests: string[] = [];
  const timestamp = '2026-10-23T00:00:00.000Z';
  const slots = {
    model: { contract: 'pilotdeck.model/v1', methods: ['prepare', 'stream'] },
    tools: { contract: 'pilotdeck.tools/v1', methods: ['execute'] },
    context: { contract: 'pilotdeck.context/v1', methods: ['prepare_for_model'] },
  };
  const server = createServer(async (req, res) => {
    try {
      const implementation = req.url!.slice(1) as keyof typeof slots;
      const slot = slots[implementation];
      assert.ok(slot);
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET') {
        manifests.push(implementation);
        res.end(JSON.stringify({ protocolVersion: '2.0', implementationId: implementation,
          contract: slot.contract, transport: 'module-http-v2', methods: slot.methods }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const input = body.payload;
      calls.push({ implementation, operation: input.operation, input });
      const payload = implementation === 'model'
        ? input.operation === 'prepare'
          ? { prepared: { request: input.request, provider: 'remote', model: 'm' } }
          : { events: [{ type: 'message_end', finishReason: 'stop' }] }
        : implementation === 'tools'
          ? { type: 'success', toolCallId: input.toolCallId, toolName: input.name,
            content: [{ type: 'text', text: 'original remote result' }], startedAt: timestamp, completedAt: timestamp }
          : { result: { messages: [], systemPromptParts: ['original context'], tools: [], diagnostics: [], boundaries: [] } };
      res.end(JSON.stringify({ kind: 'response', messageId: `response-${body.messageId}`,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload }));
    } catch (error) { res.destroy(error as Error); }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const endpoint = `http://127.0.0.1:${address.port}`;
  const binding = (key: keyof typeof slots): ExternalModuleBinding => ({ enabled: true,
    implementationId: key, contract: slots[key].contract, transport: 'module-http-v2',
    endpoint, manifestPath: `/${key}`, callPath: `/${key}`, methods: slots[key].methods });
  const ports = createRuntimeModulePorts({ modelProvider: binding('model'), context: binding('context'),
    tools: { ...binding('tools'), tools: [{ name: 'remote_lookup', description: 'Remote lookup',
      inputSchema: { type: 'object' }, kind: 'custom', readOnly: true, concurrencySafe: true }] } }, 'session');
  const execution = { sessionId: 'session', turnId: 'turn', runId: 'run' };
  const request = { provider: 'remote', model: 'm', messages: [] };
  const prepared = await ports.model!.prepare({ request, context: execution });
  const events = [];
  for await (const event of ports.model!.stream({ prepared, context: execution })) events.push(event);
  assert.equal(events.at(-1)?.type, 'message_end');
  const permissionContext = { mode: 'default' as const, rules: { allow: [], deny: [], ask: [] },
    cwd: '/tmp', additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false };
  const call = { id: 'call', name: 'remote_lookup', input: { key: 'original' } };
  const [result] = await ports.tools!.executeAll([call], { ...execution, cwd: '/tmp',
    permissionMode: 'default', permissionContext }, execution);
  assert.deepEqual(result, { type: 'success', toolCallId: 'call', toolName: 'remote_lookup',
    content: [{ type: 'text', text: 'original remote result' }], startedAt: timestamp, completedAt: timestamp });
  const context = await ports.context!.prepareForModel({ ...execution, cwd: '/tmp', provider: 'remote', model: 'm',
    permissionMode: 'default', additionalWorkingDirectories: [], messages: [], tools: [] });
  assert.deepEqual(context.systemPromptParts, ['original context']);
  assert.deepEqual(manifests, ['model', 'tools', 'context']);
  assert.deepEqual(calls.map(({ implementation, operation }) => [implementation, operation]),
    [['model', 'prepare'], ['model', 'stream'], ['tools', 'execute'], ['context', 'prepare_for_model']]);
  assert.deepEqual(calls[2]!.input.arguments, call.input);
  assert.deepEqual(call, { id: 'call', name: 'remote_lookup', input: { key: 'original' } });
  assert.deepEqual(request, { provider: 'remote', model: 'm', messages: [] });
});
