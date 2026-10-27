import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { buildChatDigest } from '../../src/always-on/context/ChatDigestBuilder.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnChatHistoryTool } from '../../src/always-on/tool/AlwaysOnChatHistoryTool.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import type { SessionTranscriptReaderPort } from '../../src/session/history/SessionTranscriptReaderPort.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const projectRoot = join(root!, 'project'), pilotHome = join(root!, 'home');
const now = new Date('2026-10-23T00:00:00Z');
const session = (sessionId: string) => ({ sessionId, summary: 'Title ' + sessionId, lastModified: 1 });
const context = { sessionId: 'discovery', turnId: 'turn', cwd: projectRoot,
  permissionMode: 'bypassPermissions' as const,
  permissionContext: createDefaultPermissionContext({ cwd: projectRoot, mode: 'bypassPermissions', bypassAvailable: true }) };
const accepted = { type: 'accepted_input' as const, sessionId: 'actual', turnId: 'turn', sequence: 1,
  createdAt: now.toISOString(), messages: [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'Original prompt' }] }] };
function registry() {
  const runContexts = new AlwaysOnRunContextRegistry();
  runContexts.register({ kind: 'discovery', sessionKey: 'discovery', runId: 'parent', projectKey: projectRoot,
    paths: resolveAlwaysOnPaths({ pilotHome, projectKey: projectRoot }), startedAt: now, planStore: {} as never,
    planCallCount: 0, chatSessionAliases: new Map([['chat_1', 'actual']]) });
  return runContexts;
}

test('W5 2290 digest excludes internal execution before finite selection and skips empty prompts without backfill', async () => {
  const calls: unknown[] = [], prompts = ['original selected prompt'];
  const result = await buildChatDigest({ projectRoot, pilotHome, now: () => now, maxSessions: 2,
    maxPromptsPerSession: 3, maxPromptLength: 77,
    sessionCatalog: { async list(input) { assert.deepEqual(input, { projectRoot, pilotHome, includeInternal: false });
      return [session('always-on-execute:internal'), session('empty'), session('selected'), session('beyond')]; } },
    sessionTranscriptReader: { async read() { assert.fail('Digest cannot request full transcript'); },
      async readUserPromptDigest(input) { calls.push(input); return { prompts: input.sessionId === 'empty' ? [] : prompts }; } } });
  assert.deepEqual(calls, ['empty', 'selected'].map(sessionId => ({ projectRoot, pilotHome, sessionId, maxPrompts: 3, maxPromptLength: 77 })));
  assert.deepEqual(result.sessions, [{ sessionId: 'selected', alias: 'chat_1', title: 'Title selected',
    lastModified: new Date(1).toISOString(), userPrompts: ['original selected prompt'] }]);
  assert.deepEqual([...result.aliasMap], [['chat_1', 'selected']]); assert.equal(result.generatedAt, now.toISOString());
  prompts[0] = 'mutated reader result'; assert.deepEqual(result.sessions[0].userPrompts, ['original selected prompt']);
});

test('W5 2290 digest propagates exact catalog or selected transcript failure without reading later sessions', async () => {
  for (const boundary of ['catalog', 'reader'] as const) for (const cause of [new Error('original digest refusal'), undefined]) {
    let reads = 0;
    await assert.rejects(buildChatDigest({ projectRoot, pilotHome,
      sessionCatalog: { async list() { if (boundary === 'catalog') throw cause; return [session('first'), session('later')]; } },
      sessionTranscriptReader: { async read() { assert.fail('Full transcript not admitted'); },
        async readUserPromptDigest() { reads++; throw cause; } } }), error => Object.is(error, cause));
    assert.equal(reads, boundary === 'reader' ? 1 : 0);
  }
});

test('W5 2290 history tool refuses retired context before readers and empty transcript before catalog', async () => {
  const runContexts = registry(); let reads = 0, catalogs = 0;
  const tool = createAlwaysOnChatHistoryTool({ runContexts,
    sessionCatalog: { async list() { catalogs++; return []; } },
    sessionTranscriptReader: { async read(input) { reads++; assert.equal(input.sessionId, 'actual');
      return { entries: [], diagnostics: [] }; }, async readUserPromptDigest() { assert.fail('No digest read'); } } });
  runContexts.unregister('discovery');
  await assert.rejects(tool.execute({ sessionId: 'chat_1' }, context), /only available during Always-On discovery/);
  assert.equal(reads, 0); assert.equal(catalogs, 0);
  const active = registry();
  const empty = createAlwaysOnChatHistoryTool({ runContexts: active,
    sessionCatalog: { async list() { catalogs++; return []; } },
    sessionTranscriptReader: { async read(input) { reads++; assert.deepEqual(input, { projectRoot, pilotHome, sessionId: 'actual' });
      return { entries: [], diagnostics: [] }; }, async readUserPromptDigest() { assert.fail('No digest read'); } } });
  await assert.rejects(empty.execute({ sessionId: 'chat_1' }, context), /Could not read session chat_1: No transcript entries found/);
  assert.equal(reads, 1); assert.equal(catalogs, 0);
});

test('W5 2290 history tool retains exact reader and catalog failures without successful output or context mutation', async () => {
  for (const boundary of ['reader', 'catalog'] as const) for (const cause of [new Error('original history refusal'), undefined]) {
    const runContexts = registry(), before = runContexts.getDiscovery('discovery'); let reads = 0, catalogs = 0;
    const sessionTranscriptReader: SessionTranscriptReaderPort = {
      async read(input) { reads++; assert.equal(input.sessionId, 'actual'); if (boundary === 'reader') throw cause;
        return { entries: [accepted], diagnostics: [] }; },
      async readUserPromptDigest() { assert.fail('No digest read'); },
    };
    const tool = createAlwaysOnChatHistoryTool({ runContexts, sessionTranscriptReader,
      sessionCatalog: { async list(input) { catalogs++; assert.deepEqual(input, { projectRoot, pilotHome, includeInternal: false }); throw cause; } } });
    await assert.rejects(tool.execute({ sessionId: 'chat_1' }, context), error => Object.is(error, cause));
    assert.equal(reads, 1); assert.equal(catalogs, boundary === 'catalog' ? 1 : 0);
    assert.equal(runContexts.getDiscovery('discovery'), before);
    assert.deepEqual([...before!.chatSessionAliases!], [['chat_1', 'actual']]);
  }
});
