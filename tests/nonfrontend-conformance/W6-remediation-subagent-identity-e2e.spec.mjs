import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createOneShotSubagentPort } from '../../src/agent/sub/OneShotSubagentPort.ts';
import { SessionSubagentTranscriptBundle } from '../../src/cli/SessionSubagentTranscriptBundle.ts';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.ts';
import { InMemorySessionPersistence } from '../../src/session/persistence/InMemorySessionPersistence.ts';
import { InMemorySessionProjectionCheckpointStore } from '../../src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts';
import { readWebSessionMessages } from '../../src/web/server/readSessionMessages.ts';
import { ToolRegistry } from '../../src/tool/index.ts';

const stamp = '2026-10-23T00:00:00.000Z';
for (const mode of ['native-jsonl', 'selected-memory']) test(`Original one-shot to durable ${mode} to history retains parent tool identity without tool results`, async t => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'identity-e2e-'));
  const backends = new Map();
  const storageProvider = mode === 'selected-memory' ? { create(input) {
    let backend = backends.get(input.transcriptPath);
    if (!backend) { backend = { persistence: new InMemorySessionPersistence(), projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore() }; backends.set(input.transcriptPath, backend); }
    return backend;
  } } : undefined;
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: 'parent', now: () => new Date(stamp), ...(storageProvider ? { storageProvider } : {}) });
  t.after(async () => { try { await storage.dispose(); } finally { await rm(root, { recursive: true, force: true }); } });
  const calls = [{ type: 'tool_call', id: 'unstarted', name: 'agent', input: {} }, { type: 'tool_call', id: 'call-a', name: 'agent', input: {} }, { type: 'tool_call', id: 'call-b', name: 'Task', input: {} }];
  await storage.transcript.recordDurableMessage('parent', 'turn', { role: 'assistant', content: calls });
  const hooks = new SessionSubagentTranscriptBundle({ storage, now: () => new Date(stamp) }).compose();
  const events = [], received = []; let releases = 0;
  const provider = { name: 'local-fixture', capabilities: { continuation: false, depthLimit: true, toolFilter: true }, async start(request) {
    received.push(request.parentToolCallId);
    return { result: Promise.resolve({ subagentId: request.subagentId, definitionId: request.definition.id, markdown: `completed-${request.subagentId}`, usage: {}, turns: 1, durationMs: 1 }), async dispose() { releases++; } };
  } };
  const config = { provider: 'fixture', model: 'fixture', cwd: root, runMode: 'agent', permissionMode: 'bypassPermissions', permissionContext: { mode: 'bypassPermissions', cwd: root, additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } };
  const port = createOneShotSubagentPort({ config, dependencies: { router: {}, tools: { registry: new ToolRegistry(), scheduler: {} }, subagentProvider: provider, subagentTranscript: hooks, eventEmitter: event => events.push(event) } });
  const fork = port.createForkApi({ sessionId: 'parent', turnId: 'turn' });
  for (const suffix of ['b', 'a']) await fork.fork({ definitionId: 'explore', directive: `inspect-${suffix}`, subagentId: `child-${suffix}`, toolCallId: `call-${suffix}`, timeoutMs: 1000 });
  const durable = await storage.persistence.load();
  assert.deepEqual(durable.entries.filter(entry => entry.type === 'subagent_started').map(entry => [entry.subagentId, entry.toolCallId]), [['child-b', 'call-b'], ['child-a', 'call-a']]);
  assert.deepEqual(received, ['call-b', 'call-a']); assert.equal(releases, 2);
  assert.deepEqual(events.filter(event => event.type === 'subagent_started').map(event => event.toolCallId), ['call-b', 'call-a']);
  const result = await readWebSessionMessages({ sessionKey: 'parent' }, { projectRoot: root, pilotHome: root, ...(storageProvider ? { storageProvider } : {}), sessionCatalog: { async list() { return []; } } });
  assert.deepEqual(result.messages.filter(message => message.kind === 'tool_use').map(message => [message.toolCallId, message.subagentId]), [['unstarted', undefined], ['call-a', 'child-a'], ['call-b', 'child-b']]);
  const recovered = result.messages.filter(message => message.kind === 'tool_result');
  assert.equal(recovered.length, 2);
  assert.deepEqual(Object.fromEntries(recovered.map(message => [message.toolCallId, message.text])), { 'call-a': 'completed-child-a', 'call-b': 'completed-child-b' });
});
