import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnChatHistoryTool } from '../../src/always-on/tool/AlwaysOnChatHistoryTool.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import type { AgentTranscriptEntry } from '../../src/session/transcript/TranscriptEntry.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const projectRoot = join(root!, 'project'), pilotHome = join(root!, 'home');
const context = { sessionId: 'discovery', turnId: 'turn', cwd: projectRoot,
  permissionMode: 'bypassPermissions' as const,
  permissionContext: createDefaultPermissionContext({ cwd: projectRoot, mode: 'bypassPermissions', bypassAvailable: true }) };
const base = { sessionId: 'actual', turnId: 'turn', createdAt: '2026-10-23T00:00:00Z' };
const input: AgentTranscriptEntry = { ...base, type: 'accepted_input', sequence: 1,
  messages: [{ role: 'user', content: [{ type: 'text', text: 'prompt' }] }] };
function registry() {
  const runContexts = new AlwaysOnRunContextRegistry();
  runContexts.register({ kind: 'discovery', sessionKey: 'discovery', runId: 'parent', projectKey: projectRoot,
    paths: resolveAlwaysOnPaths({ pilotHome, projectKey: projectRoot }), startedAt: new Date(base.createdAt),
    planStore: {} as never, planCallCount: 0, chatSessionAliases: new Map([['chat_1', 'actual']]) });
  return runContexts;
}

test('W5 2330 history title selects transcript title then AI title then catalog then real identity', async () => {
  for (const [metadata, catalogTitle, expected] of [
    [{ title: 'Manual', aiTitle: 'AI' }, 'Catalog', 'Manual'],
    [{ aiTitle: 'AI' }, 'Catalog', 'AI'],
    [{}, 'Catalog', 'Catalog'],
    [{}, undefined, 'actual'],
    [{ title: '' }, 'Catalog', ''],
  ] as const) {
    let catalogs = 0;
    const tool = createAlwaysOnChatHistoryTool({ runContexts: registry(),
      sessionTranscriptReader: { async read() { return { entries: [input,
        { ...base, type: 'session_metadata', sequence: 2, metadata }], diagnostics: [] }; },
      async readUserPromptDigest() { assert.fail('No prompt digest'); } },
      sessionCatalog: { async list() { catalogs++; return catalogTitle === undefined ? []
        : [{ sessionId: 'actual', summary: catalogTitle, lastModified: 1 }]; } } });
    const result = await tool.execute({ sessionId: 'chat_1' }, context);
    assert.equal(result.data?.title, expected); assert.equal(result.data?.sessionId, 'actual');
    assert.equal(result.metadata?.runId, 'parent'); assert.equal(catalogs, 1);
  }
});

test('W5 2330 history projects text only with assistant 300 boundary and retains full user text', async () => {
  const entries: AgentTranscriptEntry[] = [
    { ...base, type: 'accepted_input', sequence: 1, messages: [{ role: 'user', content: [
      { type: 'text', text: '  ' + 'u'.repeat(400) + '  ' }, { type: 'text', text: ' second ' },
    ] }] },
    { ...base, type: 'assistant_message', sequence: 2,
      message: { role: 'assistant', content: [{ type: 'text', text: 'a'.repeat(300) }] } },
    { ...base, type: 'assistant_message', sequence: 3,
      message: { role: 'assistant', content: [{ type: 'text', text: 'b'.repeat(301) }] } },
    { ...base, type: 'assistant_message', sequence: 4,
      message: { role: 'assistant', content: [{ type: 'text', text: '  ' },
        { type: 'tool_call', id: 'call', name: 'controlled', input: {} }] } },
    { ...base, type: 'turn_result', sequence: 5, result: {
      type: 'success', sessionId: 'actual', turnId: 'turn', stopReason: 'completed',
      usage: { inputTokens: 0, outputTokens: 0 }, permissionDenials: [], turns: 1,
      startedAt: base.createdAt, completedAt: base.createdAt,
    } },
  ];
  const before = JSON.stringify(entries);
  const tool = createAlwaysOnChatHistoryTool({ runContexts: registry(),
    sessionTranscriptReader: { async read() { return { entries, diagnostics: [] }; },
      async readUserPromptDigest() { assert.fail('No prompt digest'); } },
    sessionCatalog: { async list() { return []; } } });
  const output = await tool.execute({ sessionId: 'actual' }, context);
  assert.deepEqual(output.data?.conversation, [
    { role: 'user', text: 'u'.repeat(400) + '\n\nsecond', createdAt: '' },
    { role: 'assistant', text: 'a'.repeat(300), createdAt: '' },
    { role: 'assistant', text: 'b'.repeat(300) + '...', createdAt: '' },
  ]);
  assert.equal(output.data?.messageCount, 3); assert.equal(JSON.stringify(entries), before);
});

test('W5 2330 admitted history read retains captured context after retirement while next call refuses', async () => {
  const runContexts = registry(); let reads = 0, catalogs = 0;
  let release!: () => void, admitted!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const reading = new Promise<void>(resolve => { admitted = resolve; });
  const tool = createAlwaysOnChatHistoryTool({ runContexts,
    sessionTranscriptReader: { async read(value) {
      reads++; assert.deepEqual(value, { projectRoot, pilotHome, sessionId: 'actual' }); admitted();
      await held; return { entries: [input], diagnostics: [] };
    }, async readUserPromptDigest() { assert.fail('No prompt digest'); } },
    sessionCatalog: { async list(value) { catalogs++; assert.deepEqual(value, { projectRoot, pilotHome, includeInternal: false }); return []; } } });
  const pending = tool.execute({ sessionId: 'chat_1' }, context);
  await reading; runContexts.unregister('discovery'); release();
  const output = await pending;
  assert.equal(output.data?.sessionId, 'actual'); assert.equal(output.metadata?.runId, 'parent');
  assert.equal(runContexts.getDiscovery('discovery'), undefined);
  await assert.rejects(tool.execute({ sessionId: 'chat_1' }, context), /only available during Always-On discovery/);
  assert.equal(reads, 1); assert.equal(catalogs, 1);
});
