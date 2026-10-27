import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createRuntimeModulePorts } from '../../src/composition/runtimePorts.ts';

for (const initial of [false, true]) {
  test(`HTTP selected tool retains admitted policy and schema (initial=${initial})`, async () => {
    const requests = [];
    const manifest = { protocolVersion: '2.0', implementationId: 'catalog-tool', contract: 'pilotdeck.tools/v1',
      transport: 'module-http-v2', methods: ['execute'] };
    const server = createServer(async (req, res) => {
      if (req.method === 'GET') { res.end(JSON.stringify(manifest)); return; }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')); requests.push(body);
      res.end(JSON.stringify({ kind: 'response', messageId: 'peer', inReplyTo: body.messageId,
        requestId: body.requestId, ok: true, payload: { type: 'success', toolCallId: body.payload.toolCallId,
          toolName: body.payload.name, content: [{ type: 'text', text: 'original-result' }],
          startedAt: '2026-10-25T00:00:00Z', completedAt: '2026-10-25T00:00:01Z' } }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const descriptor = { name: 'original_tool', description: 'Original tool', readOnly: initial,
        concurrencySafe: initial, requiresUserInteraction: initial,
        inputSchema: { type: 'object', properties: { marker: { type: 'string' } }, required: ['marker'] } };
      const originalSchema = structuredClone(descriptor.inputSchema);
      const port = createRuntimeModulePorts({ tools: { enabled: true, ...manifest,
        endpoint: `http://127.0.0.1:${server.address().port}`, manifestPath: '/manifest', callPath: '/call', tools: [descriptor] } }, 'catalog-session').tools;
      const tool = port.list()[0];
      descriptor.readOnly = !initial; descriptor.concurrencySafe = !initial; descriptor.requiresUserInteraction = !initial;
      descriptor.inputSchema.properties.marker.type = 'number';
      const result = await port.executeAll([{ id: 'catalog-call', name: 'original_tool', input: { marker: 'original' } }],
        { sessionId: 'catalog-session', cwd: process.cwd(), permissionMode: 'bypassPermissions',
          permissionContext: { mode: 'bypassPermissions', cwd: process.cwd(), rules: { allow: [], deny: [], ask: [] },
            additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true } },
        { runId: 'catalog-run', operationId: 'catalog-operation', turnId: 'catalog-turn' });
      assert.equal(result[0].type, 'success'); assert.equal(requests.length, 1);
      assert.equal(requests[0].payload.name, 'original_tool');
      assert.deepEqual(requests[0].payload.arguments, { marker: 'original' });
      const observed = { readOnly: tool.isReadOnly({}), concurrencySafe: tool.isConcurrencySafe({}),
        requiresUserInteraction: tool.requiresUserInteraction({}), schema: tool.inputSchema };
      console.log('W6_HTTP_TOOL_CATALOG_ADMISSION ' + JSON.stringify({ initial, observed, originalSchema, posts: requests.length }));
      assert.deepEqual(observed, { readOnly: initial, concurrencySafe: initial, requiresUserInteraction: initial, schema: originalSchema });
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
}
