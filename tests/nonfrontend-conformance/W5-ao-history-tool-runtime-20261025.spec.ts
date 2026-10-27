import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnChatHistoryTool } from '../../src/always-on/tool/AlwaysOnChatHistoryTool.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { AgentTranscriptEntry } from '../../src/session/transcript/TranscriptEntry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 actual AO history ToolRuntime selected alias diagnostic and late permission preserve discovery reader admission', async () => {
  const projectRoot = join(root!, 'project'), pilotHome = join(root!, 'history-home'), contexts = new AlwaysOnRunContextRegistry();
  const now = new Date('2026-10-25T00:00:00Z');
  contexts.register({ kind: 'discovery', sessionKey: 'discovery', runId: 'original-parent', projectKey: projectRoot,
    paths: resolveAlwaysOnPaths({ pilotHome, projectKey: projectRoot }), startedAt: now, planStore: {} as never,
    planCallCount: 0, chatSessionAliases: new Map([['selected', 'original-chat']]) });
  const entry: AgentTranscriptEntry = { sessionId: 'original-chat', turnId: 'original-turn', createdAt: now.toISOString(),
    sequence: 1, type: 'accepted_input', messages: [{ role: 'user', content: [{ type: 'text', text: 'Original prompt' }] }] };
  const before = JSON.stringify(entry), entered = deferred(), release = deferred();
  let reads = 0, catalogs = 0, decisions = 0, empty = false;
  const tool = createAlwaysOnChatHistoryTool({ runContexts: contexts,
    sessionTranscriptReader: { async read(input) { reads++;
      assert.deepEqual(input, { projectRoot, pilotHome, sessionId: 'original-chat' });
      return { entries: empty ? [] : [entry], diagnostics: empty ? [{ code: 'transcript_missing', severity: 'warning', message: 'original missing transcript' }] : [] }; },
      async readUserPromptDigest() { assert.fail('No prompt digest'); } },
    sessionCatalog: { async list(input) { catalogs++; assert.deepEqual(input, { projectRoot, pilotHome, includeInternal: false });
      return [{ sessionId: 'original-chat', summary: 'Original catalog title', lastModified: 1 }]; } } });
  const registry = new ToolRegistry(); registry.register(tool);
  const runtime = new ToolRuntime(registry, { async decide(_tool, _input, _ctx, id) { decisions++;
    if (id === 'late') { entered.resolve(); await release.promise; }
    return { type: 'allow', reason: { type: 'runtime', message: 'selected alias' }, updatedInput: { sessionId: 'selected' } }; } });
  const context: PilotDeckToolRuntimeContext = { sessionId: 'discovery', turnId: 'tool-turn', cwd: projectRoot,
    permissionMode: 'bypassPermissions', now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd: projectRoot, mode: 'bypassPermissions', bypassAvailable: true }) };
  const execute = (id: string, input: unknown) => runtime.execute({ id, name: 'AlwaysOnReadChatHistory', input }, context);
  let pending: ReturnType<typeof execute> | undefined;
  try {
    const invalid = await execute('invalid', { sessionId: 7 }); assert.equal(invalid.type, 'error');
    if (invalid.type === 'error') assert.equal(invalid.error.code, 'invalid_tool_input');
    assert.equal(decisions, 0); assert.equal(reads, 0);
    const success = await execute('selected', { sessionId: 'caller' });
    assert.equal(success.type, 'success'); assert.equal(success.toolCallId, 'selected'); assert.equal(success.toolName, tool.name);
    if (success.type !== 'success') assert.fail('Expected history result');
    assert.deepEqual(success.data, { sessionId: 'original-chat', title: 'Original catalog title', messageCount: 1,
      conversation: [{ role: 'user', text: 'Original prompt', createdAt: '' }] });
    assert.deepEqual(success.metadata, { runId: 'original-parent' }); assert.equal(reads, 1); assert.equal(catalogs, 1);
    empty = true; const missing = await execute('missing', { sessionId: 'caller' }); assert.equal(missing.type, 'error');
    if (missing.type === 'error') { assert.equal(missing.error.code, 'tool_execution_failed');
      assert.equal(missing.error.message, 'Could not read session selected: original missing transcript'); }
    assert.equal(reads, 2); assert.equal(catalogs, 1);
    pending = execute('late', { sessionId: 'caller' }); await entered.promise; contexts.unregister('discovery'); release.resolve();
    const late = await pending; assert.equal(late.type, 'error'); assert.equal(late.toolCallId, 'late'); assert.equal(late.toolName, tool.name);
    if (late.type === 'error') { assert.equal(late.error.code, 'tool_execution_failed'); assert.match(late.error.message, /only available during Always-On discovery/); }
    assert.equal(reads, 2); assert.equal(catalogs, 1); assert.equal(decisions, 3); assert.equal(JSON.stringify(entry), before);
  } finally { release.resolve(); await pending; contexts.unregister('discovery'); registry.dispose(); }
});
