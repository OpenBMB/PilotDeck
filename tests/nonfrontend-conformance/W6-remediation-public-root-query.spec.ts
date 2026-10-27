import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { createModelRuntime } from '../../src/model/ModelRuntime.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { getPilotProjectChatDir } from '../../src/pilot/paths.js';
import { handlePublicHostHttpRequest } from '../../src/composition/publicHostHttpTransport.js';
import { createRuntimeHostCapabilityProvider, PUBLIC_RUNTIME_HOST_OPERATIONS } from '../../src/composition/publicHostRuntimeAdapter.js';
import type { CanonicalModelEvent } from '../../src/model/protocol/canonical.js';

const principal = { pilotDeckUserId: 'pilot', tenantId: 'tenant', actorUserId: 'actor' };
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'public-root-query-'));
  await writeFile(join(root, 'pilotdeck.yaml'), `schemaVersion: 1
agent: { model: p/selected }
extension:
  builtinPluginsEnabled: { funasr: false }
model:
  providers:
    p:
      protocol: openai
      url: https://fixture.invalid/v1
      apiKey: fixture
      models:
        selected:
          capabilities: { supportsStreaming: false }
router:
  tokenSaver: { enabled: false }
  zeroUsageRetry: { enabled: false }
  stats: { enabled: true }
`);
  let sends = 0;
  const sessions: string[] = [];
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    env: { PILOT_HOME: root, PILOTDECK_STORAGE_ROOT: join(root, 'audit') },
    nativeSessionStorage: {
      getProjectChatDir: value => getPilotProjectChatDir(value.projectRoot, value.pilotHome),
      createSessionStorage(value) { sessions.push(value.sessionId); return createAgentProjectSessionStorage(value); },
    },
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async () => {
      sends++;
      return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'original answer' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 } }), { headers: { 'content-type': 'application/json' } });
    } }),
  });
  return { root, local, sessions, sends: () => sends, async close() { await local.dispose(); await rm(root, { recursive: true, force: true }); } };
}

test('W6 actual public root refuses every unmounted operation before owner admission and validates noncallable selection', async () => {
  const f = await fixture();
  const server = createServer((req, res) => { void handlePublicHostHttpRequest(req, res, {
    token: 'service', resolve: () => f.local.getPublicHostCapabilities(),
  }); });
  try {
    const provider = f.local.getPublicHostCapabilities();
    assert.deepEqual([...provider.operations].sort(), ['file_parse', 'list_general_skills', 'list_model_catalog',
      'model_prepare', 'model_stream', 'read_sop_authority']);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address(); assert.ok(address && typeof address !== 'string');
    const call = (path: string, body: unknown) => fetch(`http://127.0.0.1:${address.port}/api/module-host/${path}`, {
      method: 'POST', headers: { authorization: 'Bearer service', 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const described = await call('describe', { principal });
    assert.equal(described.status, 200); assert.deepEqual(await described.json(), { operations: provider.operations });
    const missing = PUBLIC_RUNTIME_HOST_OPERATIONS.filter(operation => !provider.operations.includes(operation));
    assert.equal(missing.length, 15);
    for (const operation of [...missing, 'unknown-operation', 'extract_sop_text']) {
      const direct = await provider.call(operation, {}, { principal });
      assert.equal(direct.status, 503, operation);
      assert.equal((direct.body as { code: string }).code, 'PUBLIC_HOST_PORT_UNAVAILABLE');
      const response = await call('call', { principal, operation, input: {} });
      assert.equal(response.status, 409, operation);
      assert.deepEqual(await response.json(), { code: 'PILOTDECK_HOST_CAPABILITY_UNAVAILABLE' });
    }
    let invoked = 0;
    const base = { profile: { id: 'bounded' }, model: {}, tools: {}, skills: {},
      context: { forTool() { invoked++; return {}; } } };
    for (const selected of [{ model: { stream: 1 } }, { tools: { test: {} } }, { file: { parse: true } }]) {
      assert.throws(() => createRuntimeHostCapabilityProvider({ ...base, ...selected } as never), TypeError);
    }
    assert.equal(invoked, 0); assert.equal(f.sends(), 0); assert.deepEqual(f.sessions, []);
    assert.equal(f.local.registry.resolve().sessionLeases, 0);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error && (error as NodeJS.ErrnoException).code !== 'ERR_SERVER_NOT_RUNNING' ? reject(error) : resolve()));
    await f.close();
  }
});

test('W6 original public model facts query preserves native identity pagination and explicit stats gaps without writes', async () => {
  const f = await fixture();
  try {
    const response = await f.local.getPublicHostCapabilities().call('model_stream', {
      requestId: 'public-query', modelId: 'p/selected', request: {
        provider: 'p', model: 'selected', messages: [{ role: 'user', content: [{ type: 'text', text: 'hello' }] }],
      },
    }, { principal });
    assert.equal(response.status, 200);
    const events: CanonicalModelEvent[] = [];
    for await (const event of response.body as AsyncIterable<CanonicalModelEvent>) events.push(event);
    assert.match(JSON.stringify(events), /original answer/);
    assert.equal(f.sends(), 1); assert.equal(f.sessions.length, 1);
    const sessionId = f.sessions[0]!;
    const storage = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId });
    try {
      const restored = await storage.restore();
      const before = await readFile(storage.transcriptPath);
      const fact = restored.entries.find(entry => entry.type === 'model_invocation_settled');
      assert.ok(fact && fact.type === 'model_invocation_settled');
      const query = f.local.gateway.entitiesQuery!.bind(f.local.gateway);
      const input = { projectId: f.root, sessionId, entityType: 'session.entry', limit: 1 };
      const first = await query(input);
      assert.equal(first.durability, 'durable'); assert.equal(first.completeness, 'complete'); assert.ok(first.nextCursor);
      const records = [...first.records];
      let cursor: string | undefined = first.nextCursor;
      while (cursor) {
        const page = await query({ ...input, cursor }); records.push(...page.records); cursor = page.nextCursor;
      }
      const entryFacts = restored.entries.filter(entry => entry.type !== 'turn_started' && entry.type !== 'turn_result');
      assert.equal(records.length, entryFacts.length);
      assert.deepEqual(records.map(record => record.producerSequence), entryFacts.map(entry => entry.sequence));
      const turns = await query({ ...input, entityType: 'session.turn', limit: 100 });
      assert.deepEqual(turns.records.map(record => record.producerSequence), restored.entries
        .filter(entry => entry.type === 'turn_started' || entry.type === 'turn_result').map(entry => entry.sequence));
      assert.ok(records.every(record => (record.data.entityChange as { entity: { scope: string } }).entity.scope === 'authorized-session'));
      assert.deepEqual((await query({ ...input, cursor: first.nextCursor })).records, [records[1]]);
      await assert.rejects(query({ ...input, cursor: first.nextCursor, limit: 2 }), { code: 'ENTITY_CURSOR_UNAVAILABLE' });
      await assert.rejects(query({ ...input, cursor: 'bad' }), { code: 'ENTITY_CURSOR_UNAVAILABLE' });
      await assert.rejects(query({ ...input, projectId: join(f.root, 'foreign') }), { code: 'ENTITY_SCOPE_DENIED' });
      const stats = await query({ projectId: f.root, sessionId, entityType: 'model.attempt', sourceId: 'model.attempt' });
      assert.equal(stats.records.length, 1); assert.equal(stats.durability, 'durable'); assert.equal(stats.completeness, 'incomplete');
      for (const reason of ['model_stats_not_invocation_history', 'model_stats_operation_mapping_unavailable', 'model_stats_trace_mapping_unavailable']) {
        assert.ok(stats.reasons.includes(reason), reason);
      }
      assert.equal((stats.records[0]!.data.entityChange as { entity: { id: string } }).entity.id, fact.accounting.attempts[0]!.attemptId);
      assert.equal(stats.records[0]!.correlation.logicalCallId, fact.invocationId);
      const unmapped = await query({ projectId: f.root, sessionId, entityType: 'model.attempt', sourceId: 'model.attempt', operationId: fact.operationId });
      assert.deepEqual(unmapped.records, []); assert.equal(unmapped.completeness, 'incomplete');
      assert.deepEqual(await readFile(storage.transcriptPath), before);
      assert.equal(f.sends(), 1);
      assert.ok(f.sessions.every(id => id === sessionId));
    } finally { await storage.dispose(); }
  } finally { await f.close(); }
});
