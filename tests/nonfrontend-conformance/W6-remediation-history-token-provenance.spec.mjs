import assert from 'node:assert/strict';
import test from 'node:test';
import { readWebSessionMessages } from '../../src/web/server/readSessionMessages.ts';
import { mergeUsage } from '../../src/agent/loop/model/mergeUsage.ts';

const stamp = '2026-10-23T00:00:00.000Z';
const base = sequence => ({ sessionId: 'parent', turnId: `turn-${sequence}`, sequence, createdAt: stamp, entryId: `entry-${sequence}` });
const turn = (sequence, usage) => ({ ...base(sequence), type: 'turn_result', result: { type: 'success', sessionId: 'parent', turnId: `turn-${sequence}`, usage, turns: 2, stopReason: 'completed', permissionDenials: [], startedAt: stamp, completedAt: stamp } });
async function history(entries) {
  return readWebSessionMessages({ sessionKey: 'parent' }, { projectRoot: '/fixture/project', pilotHome: '/fixture/home', maxContextTokens: 1000, maxOutputTokens: 100,
    sessionCatalog: { async list() { return []; } }, storage: { chatDir: '/fixture/chats', transcriptPath: '/fixture/chats/parent.jsonl', async readTranscript() { return { entries, diagnostics: [] }; } } });
}

test('Web history accumulated turn usage cannot certify exact current context', async () => {
  const usage = mergeUsage({ inputTokens: 100, outputTokens: 5, cacheReadTokens: 20, totalTokens: 125 }, { inputTokens: 140, outputTokens: 10, cacheReadTokens: 30, totalTokens: 180 });
  const result = await history([turn(1, usage), turn(2, {})]);
  assert.equal(result.tokenUsage.used, 290);
  assert.equal(result.tokenUsage.exact, false);
  assert.equal(result.tokenUsage.source, 'history');
  assert.deepEqual(result.tokenUsage.breakdown, { input: 240, cacheRead: 50, cacheWrite: 0, output: 15, total: 305 });
  assert.equal(result.tokenUsage.effectiveTotal, 900);
});

test('Web history total-only fallback remains approximate and empty usage remains absent', async () => {
  const result = await history([turn(1, { totalTokens: 50, outputTokens: 10 })]);
  assert.equal(result.tokenUsage.used, 40);
  assert.equal(result.tokenUsage.exact, false);
  assert.equal((await history([turn(1, {})])).tokenUsage, undefined);
});
