import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createKnowledgeAgentTools } from '../../src/composition/knowledgeAgentTools.js';
import { PermissionRuntime } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { normalizeToolError, PilotDeckToolRuntimeError } from '../../src/tool/protocol/errors.js';
import { toCanonicalToolResultBlock } from '../../src/tool/protocol/result.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';

const context: PilotDeckToolRuntimeContext = {
  sessionId: 'audit', turnId: 'turn', cwd: process.cwd(), permissionMode: 'bypassPermissions',
  permissionContext: { mode: 'bypassPermissions', cwd: process.cwd(), additionalWorkingDirectories: [],
    canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } },
};

for (const failure of ['disconnect', 'body', 'timeout', 'abort'] as const) {
  test(`KM ${failure} after dispatch stays unknown through ToolRuntime and canonical projection`, async t => {
    let writes = 0;
    const abort = new AbortController();
    const server = createServer(async (req, res) => {
      if (req.url === '/api/km/config') {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: { spaces: false }, operations: {
          import_document: { method: 'POST', path: '/api/km/v1/documents' },
        } }));
        return;
      }
      for await (const _chunk of req) { /* Wait for the actual write dispatch. */ }
      writes++;
      if (failure === 'abort') abort.abort();
      else if (failure === 'disconnect') req.socket.destroy();
      else if (failure === 'body') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.write('{"id":');
        res.flushHeaders();
        setImmediate(() => res.destroy());
      }
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => { server.closeAllConnections(); server.close(); });
    const address = server.address() as { port: number };
    const tools = await createKnowledgeAgentTools({ enabled: true, implementationId: 'knowledge-core',
      contract: 'knowledge-core/v1', transport: 'rest-http-v1', manifestPath: '/api/km/config', callPath: '/api/km/v1',
      endpoint: `http://127.0.0.1:${address.port}`, timeoutMs: failure === 'timeout' ? 100 : 2000,
      methods: ['query', 'import_document'], agentMethods: ['import_document'] });
    const registry = new ToolRegistry(); registry.register(tools[0]!);
    const runtime = new ToolRuntime(registry, new PermissionRuntime());
    const call = { id: `write-${failure}`, name: 'knowledge_import_document', input: { title: 'audit', content_md: 'local' } };
    const result = await runtime.execute(call, { ...context, abortSignal: abort.signal });
    assert.equal(writes, 1);
    assert.equal(result.type, 'error');
    if (result.type !== 'error') return;
    assert.equal(result.error.code, 'result_unknown');
    assert.equal(result.error.outcome, 'result_unknown');
    assert.equal(result.error.details?.toolCallId, call.id);
    assert.equal(result.error.details?.sourceCode, failure === 'timeout' ? 'MODULE_TIMEOUT'
      : failure === 'abort' ? 'MODULE_ABORTED' : 'MODULE_TRANSPORT_UNAVAILABLE');
    assert.match(JSON.stringify(result.metadata), /original owner/);
    assert.match(JSON.stringify(result.metadata), /Do not replay/);
    assert.doesNotMatch(JSON.stringify(result), /then retry only with corrected inputs/);
    const canonical = toCanonicalToolResultBlock(result);
    assert.match(JSON.stringify(canonical), /result_unknown/);
    assert.match(JSON.stringify(canonical.content), /original owner/);
    console.log(JSON.stringify({ failure, writes, error: result.error, recovery: result.metadata?.recovery }));
  });
}

test('unknown normalization preserves owner details without changing ordinary errors', () => {
  const error = Object.assign(new Error('lost reply'), { code: 'MODULE_TIMEOUT', outcome: 'result_unknown',
    details: { operationId: 'original-operation', retryability: 'retry_after_status' } });
  const normalized = normalizeToolError(error);
  assert.equal(normalized.code, 'result_unknown');
  assert.equal(normalized.details?.operationId, 'original-operation');
  assert.equal(normalizeToolError(new Error('ordinary')).code, 'tool_execution_failed');
  assert.equal(normalizeToolError(new PilotDeckToolRuntimeError('permission_denied', 'denied')).code, 'permission_denied');
});

test('KM invalid tool input and pre-aborted calls never dispatch a mutation', async t => {
  let writes = 0;
  const server = createServer((req, res) => {
    if (req.url !== '/api/km/config') writes++;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: { spaces: false }, operations: {
      import_document: { method: 'POST', path: '/api/km/v1/documents' },
    } }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const tools = await createKnowledgeAgentTools({ enabled: true, implementationId: 'knowledge-core',
    contract: 'knowledge-core/v1', transport: 'rest-http-v1', manifestPath: '/api/km/config', callPath: '/api/km/v1',
    endpoint: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
    methods: ['query', 'import_document'], agentMethods: ['import_document'] });
  const registry = new ToolRegistry(); registry.register(tools[0]!);
  const runtime = new ToolRuntime(registry, new PermissionRuntime());
  const invalid = await runtime.execute({ id: 'invalid', name: tools[0]!.name, input: {} }, context);
  assert.equal(invalid.type === 'error' && invalid.error.code, 'invalid_tool_input');
  const abort = new AbortController(); abort.abort();
  const cancelled = await runtime.execute({ id: 'pre-abort', name: tools[0]!.name,
    input: { title: 'audit', content_md: 'local' } }, { ...context, abortSignal: abort.signal });
  assert.equal(cancelled.type === 'error' && cancelled.error.code, 'tool_aborted');
  assert.equal(writes, 0);
});
