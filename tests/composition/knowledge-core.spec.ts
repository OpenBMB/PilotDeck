import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createKnowledgeModulePort } from '../../src/composition/domainPorts.js';
import { parseModulesConfig } from '../../src/pilot/config/parseModulesConfig.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';
import { knowledgeCoreCapabilities } from '../../src/composition/knowledgeCoreOperations.mjs';
import type { ExternalModuleBinding } from '../../src/composition/types.js';
import { createKnowledgeAgentTools } from '../../src/composition/knowledgeAgentTools.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/index.js';
import { withKnowledgeAuthority } from '../../src/composition/sopCapabilityAuthority.js';

test('independent port validates declarations and rejects unavailable credentials or SD authority before dispatch', async () => {
  const binding: ExternalModuleBinding = { enabled: true, implementationId: 'knowledge-core', contract: 'knowledge-core/v1',
    transport: 'rest-http-v1', manifestPath: '/api/km/config', callPath: '/api/km/v1/query',
    endpoint: 'http://127.0.0.1:1', methods: ['query'] };
  assert.throws(() => createKnowledgeModulePort({ ...binding, implementationId: '' }), /must not be empty/);
  assert.throws(() => createKnowledgeModulePort({ ...binding, transport: 'module-http-v2' }), /requires rest-http-v1/);
  assert.throws(() => createKnowledgeModulePort({ ...binding, methods: ['query', 'invented'] }), /does not support/);
  await assert.rejects(createKnowledgeModulePort({ ...binding, credentialEnv: 'D_INTEGRATION_MISSING_KM_CREDENTIAL' }).call('query', {}), /credential is unavailable/);
  await assert.rejects(withKnowledgeAuthority({ sessionKey: 's', projectKey: 'p', expectedRevision: 1, requestId: 'r',
    snapshotId: 'snapshot', registryGeneration: 1 }, () => createKnowledgeModulePort(binding).call('query', {})), /does not accept an SD capability lease/);
});

test('independent KM write disconnect keeps result unknown and never replays the write', async t => {
  let writes = 0;
  const server = createServer(async (req, res) => {
    if (req.url === '/api/km/config') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: { spaces: false }, operations: {
        import_document: { method: 'POST', path: '/api/km/v1/documents' },
      } }));
      return;
    }
    for await (const _part of req) { /* Consume the dispatched request before losing its reply. */ }
    writes++;
    req.socket.destroy();
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const address = server.address() as { port: number };
  const port = createKnowledgeModulePort({ enabled: true, implementationId: 'knowledge-core', contract: 'knowledge-core/v1',
    transport: 'rest-http-v1', manifestPath: '/api/km/config', callPath: '/api/km/v1/query',
    endpoint: `http://127.0.0.1:${address.port}`, methods: ['query', 'import_document'] });
  await assert.rejects(port.call('import_document', { filename: 'note.md', content_base64: 'eA==' }),
    (error: unknown) => (error as { code?: string }).code === 'MODULE_TRANSPORT_UNAVAILABLE'
      && (error as { outcome?: string }).outcome === 'result_unknown');
  assert.equal(writes, 1);
});

test('capability discovery applies the binding timeout by default', async t => {
  const server = createServer(() => {});
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address() as { port: number };
  const binding = { endpoint: `http://127.0.0.1:${address.port}`, timeoutMs: 25 } as ExternalModuleBinding;
  await assert.rejects(knowledgeCoreCapabilities(binding), { name: 'TimeoutError' });
});

test('Agent cancellation aborts dispatched KM requests and rejects pre-aborted calls', async t => {
  let dispatched: () => void = () => {};
  const server = createServer((req, res) => {
    if (req.url === '/api/km/config') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: { spaces: false }, operations: { query: { method: 'POST', path: '/api/km/v1/query' } } }));
    } else dispatched();
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address() as { port: number };
  const binding: ExternalModuleBinding = { enabled: true, implementationId: 'knowledge-core', contract: 'knowledge-core/v1', transport: 'rest-http-v1',
    manifestPath: '/api/km/config', callPath: '/api/km/v1/query', endpoint: `http://127.0.0.1:${address.port}`, methods: ['query'] };
  const port = createKnowledgeModulePort(binding);
  const abort = new AbortController();
  const received = new Promise<void>(resolve => { dispatched = resolve; });
  const [tool] = await createKnowledgeAgentTools(binding);
  const result = tool.execute({ query: 'receipts', use_model: false }, { abortSignal: abort.signal } as PilotDeckToolRuntimeContext);
  const rejection = assert.rejects(result, { name: 'AbortError' });
  await received;
  abort.abort();
  await rejection;
  await assert.rejects(port.call('query', {}, abort.signal), { name: 'AbortError' });
});

test('unsupported independent methods are rejected during configuration', () => {
  const diagnostics: PilotConfigDiagnostic[] = [];
  const config = parseModulesConfig({ knowledge: { enabled: true, implementationId: 'knowledge-core',
    contract: 'knowledge-core/v1', transport: 'rest-http-v1', endpoint: 'http://km',
    spaceId: 'local', spaces: [{ id: 'local' }], pilotDeckUserId: 'operator', methods: ['query', 'invented'],
  } }, '/tmp', diagnostics);
  assert.equal(config?.knowledge, undefined);
  assert.ok(diagnostics.some(row => row.severity === 'fatal'));
});

test('runtime space directory is limited to the binding even with a broad service credential', async t => {
  const server = createServer((_req, res) => {
    res.setHeader('content-type', 'application/json');
    if (_req.url === '/api/km/config') { res.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: { spaces: true }, operations: { list_spaces: { method: 'GET', path: '/api/km/v1/spaces' } } })); return; }
    res.end(JSON.stringify([{ id: 'local' }, { id: 'other-host' }]));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Missing port');
  const diagnostics: PilotConfigDiagnostic[] = [];
  const modules = parseModulesConfig({ knowledge: { enabled: true, implementationId: 'knowledge-core',
    contract: 'knowledge-core/v1', transport: 'rest-http-v1', endpoint: `http://127.0.0.1:${address.port}`,
    spaceId: 'local', spaces: [{ id: 'local' }], pilotDeckUserId: 'operator', methods: ['query', 'list_spaces'],
  } }, '/tmp', diagnostics);
  const binding = modules?.knowledge;
  if (!binding || !('endpoint' in binding)) throw Error('Missing binding');
  assert.deepEqual(await createKnowledgeModulePort(binding).call('list_spaces', {}), [{ id: 'local' }]);
});

test('independent KM config and runtime query need no StaffDeck identity or service', async t => {
  const calls: Record<string, unknown>[] = [];
  const server = createServer(async (req, res) => {
    if (req.url === '/api/km/config') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: { spaces: true }, operations: { query: { method: 'POST', path: '/api/km/v1/query' } } })); return; }
    const parts: Buffer[] = [];
    for await (const part of req) parts.push(Buffer.from(part));
    calls.push({ path: req.url, input: JSON.parse(Buffer.concat(parts).toString()), authorization: req.headers.authorization });
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ chunks: [{ id: 'evidence' }] }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Missing port');
  const diagnostics: PilotConfigDiagnostic[] = [];
  const modules = parseModulesConfig({ knowledge: {
    enabled: true, implementationId: 'knowledge-core', contract: 'knowledge-core/v1', transport: 'rest-http-v1',
    endpoint: `http://127.0.0.1:${address.port}`, spaceId: 'local', spaces: [{ id: 'local', name: 'Local' }],
    pilotDeckUserId: 'operator',
  } }, '/tmp', diagnostics);
  assert.deepEqual(diagnostics, []);
  const binding = modules?.knowledge;
  if (!binding || !('implementationId' in binding) || binding.transport !== 'rest-http-v1') throw Error('Missing binding');
  const port = createKnowledgeModulePort(binding);
  await assert.rejects(port.call('query', {
    query: 'receipts', space_id: 'forged', actor_user_id: 'admin', use_model: true,
  }), /identity comes from its binding/);
  const result = await port.call('query', { query: 'receipts' });
  assert.deepEqual(result, { chunks: [{ id: 'evidence' }] });
  assert.deepEqual(calls, [{ path: '/api/km/v1/query?space_id=local', authorization: undefined,
    input: { query: 'receipts', space_id: 'local', use_model: true, max_chunks: 6 },
  }]);
});

test('independent KM port propagates upstream failure and timeout', async t => {
  const server = createServer((req, res) => {
    if (req.url === '/api/km/config') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: { spaces: true }, operations: { query: { method: 'POST', path: '/api/km/v1/query' }, resolve_citation: { method: 'GET', path: '/api/km/v1/citations/{chunk_id}' } } })); return; }
    if (req.url?.includes('timeout')) return;
    res.writeHead(503, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ detail: 'Knowledge unavailable' }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Missing port');
  const diagnostics: PilotConfigDiagnostic[] = [];
  const config = parseModulesConfig({ knowledge: {
    enabled: true, implementationId: 'knowledge-core', contract: 'knowledge-core/v1', transport: 'rest-http-v1',
    endpoint: `http://127.0.0.1:${address.port}`, spaceId: 'local', spaces: [{ id: 'local', name: 'Local' }],
    pilotDeckUserId: 'operator', timeoutMs: 25,
  } }, '/tmp', diagnostics);
  const binding = config?.knowledge;
  if (!binding || !('implementationId' in binding) || binding.transport !== 'rest-http-v1') throw Error('Missing binding');
  const port = createKnowledgeModulePort(binding);
  await assert.rejects(port.call('query', { query: 'policy' }), { message: 'Knowledge unavailable', status: 503 });
  await assert.rejects(port.call('resolve_citation', { chunk_id: 'timeout' }), { name: 'TimeoutError' });
});
