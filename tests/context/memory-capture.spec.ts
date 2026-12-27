import assert from 'node:assert/strict';
import test from 'node:test';
import { EdgeClawMemoryProvider } from '../../src/context/memory/EdgeClawMemoryProvider.js';
import { canonicalMessagesToMemoryMessages } from '../../src/context/memory/MemoryResolver.js';
import { normalizeMessages } from '../../src/context/memory/edgeclaw-memory-core/src/message-utils.js';
import type { CanonicalMessage } from '../../src/model/index.js';

test('task memory capture keeps real lasting guidance instead of runtime reference instructions', async () => {
  const messages: CanonicalMessage[] = [
    { role: 'user', content: [{ type: 'text', text: 'Earlier request' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'Earlier answer' }] },
    { role: 'user', content: [{ type: 'text', text: 'Always cite primary sources. Mark unknown evidence as unverified.' }] },
    ...['scheduled_task_context', 'memory_context', 'date_update', 'session_artifact_status'].map(purpose => ({
      role: 'user' as const, metadata: { synthetic: true, purpose }, content: [{ type: 'text' as const, text: 'Internal reference, not user feedback' }],
    })),
    { role: 'assistant', content: [{ type: 'text', text: 'Task requirements saved' }] },
  ];
  let captured: unknown[] = [];
  const provider = new EdgeClawMemoryProvider({ service: {
    async retrieveContext() { return {}; },
    captureTurn(raw, input) {
      captured = normalizeMessages([...raw], { includeAssistant: true, maxMessageChars: 6000, captureStrategy: 'last_turn' });
      return { captured: true, normalizedMessages: [], sessionKey: input.sessionKey };
    },
  } });
  await provider.captureTurn({ sessionId: 'cron:task', projectRoot: '/tmp/synthetic-project', messages, errored: false });
  assert.deepEqual(captured, [
    { role: 'user', content: 'Always cite primary sources. Mark unknown evidence as unverified.' },
    { role: 'assistant', content: 'Task requirements saved' },
  ]);
});

test('memory projection retains real mid-turn corrections and excludes fork carryover when capturing', () => {
  const messages: CanonicalMessage[] = [
    { role: 'user', metadata: { forkCarryover: { sourceSessionId: 'web:source' } }, content: [{ type: 'text', text: 'Copied source conversation' }] },
    { role: 'user', metadata: { purpose: 'mid_turn_steer', queueItemId: 'correction' }, content: [{ type: 'text', text: 'Future reports must verify citations' }] },
  ];
  assert.deepEqual(canonicalMessagesToMemoryMessages(messages, { includeForkCarryover: false }), [
    { msgId: 'message-1', role: 'user', content: 'Future reports must verify citations' },
  ]);
});

test('a recall timeout aborts the actual model request and leaves the same query retriable', async t => {
  const { EdgeClawMemoryService } = await import('edgeclaw-memory-core');
  const { MemoryAttachmentBuilder } = await import('../../src/context/memory/MemoryAttachmentBuilder.js');
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-memory-timeout-'));
  const service = new EdgeClawMemoryService({
    rootDir: home, workspaceDir: home,
    llm: { apiType: 'openai-completions', provider: 'test', model: 'recall', apiKey: 'fixture', baseUrl: 'https://example.test/v1' },
  });
  t.after(async () => { service.close(); await rm(home, { recursive: true, force: true }); });
  let requests = 0;
  let pending: AbortSignal | undefined;
  t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
    if (++requests === 1) {
      pending = init.signal!;
      return new Promise<Response>((_, reject) => pending!.addEventListener('abort', () => reject(pending!.reason), { once: true }));
    }
    return Response.json({ choices: [{ message: { content: '{"route":"none"}' } }] });
  });
  const memory = new MemoryAttachmentBuilder(new EdgeClawMemoryProvider({ service }));
  const input = { sessionId: 'fixture', projectRoot: home, query: 'Recall project conventions', recentMessages: [] };
  const first = await memory.build({ ...input, timeoutMs: 50 });
  assert.deepEqual(first.attachments, []);
  assert.match(first.diagnostics[0]!.message, /timed out/);
  assert.equal(pending?.aborted, true);
  assert.equal(requests, 1);
  await memory.build({ ...input, timeoutMs: 1000 });
  assert.equal(requests, 2);
});
