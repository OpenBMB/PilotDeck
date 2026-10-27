import assert from 'node:assert/strict';
import test from 'node:test';
import { readWebSessionMessages } from '../../src/web/server/readSessionMessages.ts';
import { toCanonicalToolResultBlock } from '../../src/tool/protocol/result.ts';
import { SessionSubagentTranscriptBundle } from '../../src/cli/SessionSubagentTranscriptBundle.ts';

const stamp = '2026-10-23T00:00:00.000Z';
const base = (turnId, sequence) => ({ sessionId: 'parent', turnId, sequence, createdAt: stamp, entryId: `entry-${sequence}` });
const call = (turnId, sequence, id, name = 'agent') => ({ ...base(turnId, sequence), type: 'durable_message', message: { role: 'assistant', content: [{ type: 'tool_call', id, name, input: { prompt: id } }] } });
const started = (turnId, sequence, subagentId) => ({ ...base(turnId, sequence), type: 'subagent_started', subagentId, subagentType: 'explore', promptPreview: subagentId, promptTruncated: false, transcriptRelativePath: `${subagentId}.jsonl` });
const completed = (turnId, sequence, subagentId, errored = false) => ({ ...base(turnId, sequence), type: 'subagent_completed', subagentId, subagentType: 'explore', summaryPreview: `result-${subagentId}`, summaryTruncated: false, turns: 1, durationMs: 1, errored });
const resultEntry = (turnId, sequence, toolCallId, subagentId, toolName = 'agent') => ({ ...base(turnId, sequence), type: 'durable_message', message: { role: 'user', content: [toCanonicalToolResultBlock({ type: 'success', toolCallId, toolName, content: [{ type: 'text', text: `full-${toolCallId}` }], metadata: { subagentId } })] } });
async function history(entries, input = {}) {
  return readWebSessionMessages({ sessionKey: 'parent', ...input }, { projectRoot: '/fixture/project', pilotHome: '/fixture/home',
    sessionCatalog: { async list() { return []; } }, storage: { chatDir: '/fixture/chats', transcriptPath: '/fixture/chats/parent.jsonl', async readTranscript() { return { entries, diagnostics: [] }; } } });
}

test('Web history unmatched earlier agent call cannot take later turn child identity or result', async () => {
  const entries = [call('old-turn', 1, 'not-started'), call('new-turn', 2, 'actual-call'), started('new-turn', 3, 'actual-child'), completed('new-turn', 4, 'actual-child')];
  const result = await history(entries); const old = result.messages.find(m => m.toolCallId === 'not-started' && m.kind === 'tool_use');
  const current = result.messages.find(m => m.toolCallId === 'actual-call' && m.kind === 'tool_use');
  assert.equal(old.subagentId, undefined); assert.equal(current.subagentId, 'actual-child');
  const recovered = result.messages.filter(m => m.kind === 'tool_result'); assert.equal(recovered.length, 1);
  assert.equal(recovered[0].toolCallId, 'actual-call'); assert.equal(recovered[0].turnId, 'new-turn'); assert.equal(recovered[0].text, 'result-actual-child');
});

test('Web history child reference without same turn tool call cannot fabricate another turn result', async () => {
  const result = await history([call('other-turn', 1, 'unrelated'), started('child-turn', 2, 'orphan-child'), completed('child-turn', 3, 'orphan-child')]);
  assert.equal(result.messages.find(m => m.kind === 'tool_use').subagentId, undefined);
  assert.equal(result.messages.filter(m => m.kind === 'tool_result').length, 0);
});

test('Web history same-turn original ordered Agent Task controls retain result dedupe and failed child refusal', async () => {
  const entries = [call('turn', 1, 'call-a', 'Task'), call('turn', 2, 'call-b', 'agent'), call('turn', 3, 'ordinary', 'read_file'),
    started('turn', 4, 'child-a'), started('turn', 5, 'child-b'), completed('turn', 6, 'child-a'), completed('turn', 7, 'child-b', true),
    { ...base('turn', 8), type: 'durable_message', message: { role: 'user', content: [{ type: 'tool_result', toolCallId: 'call-a', content: [{ type: 'text', text: 'original full result' }], raw: { toolName: 'Task' } }] } }];
  const result = await history(entries);
  assert.equal(result.messages.find(m => m.kind === 'tool_use' && m.toolCallId === 'call-a').subagentId, 'child-a');
  assert.equal(result.messages.find(m => m.kind === 'tool_use' && m.toolCallId === 'call-b').subagentId, 'child-b');
  assert.equal(result.messages.find(m => m.toolCallId === 'ordinary').subagentId, undefined);
  const results = result.messages.filter(m => m.kind === 'tool_result'); assert.equal(results.length, 1); assert.equal(results[0].text, 'original full result');
  const page = await history(entries, { cursor: '1', limit: 2 }); assert.deepEqual(page.messages, result.messages.slice(1, 3));
});

test('Web history same tool call ID in different turns retains child result turn scope', async () => {
  const result = await history([call('first', 1, 'reused'), call('second', 2, 'reused'), started('second', 3, 'second-child'), completed('second', 4, 'second-child')]);
  const uses = result.messages.filter(m => m.kind === 'tool_use'); assert.equal(uses[0].subagentId, undefined); assert.equal(uses[1].subagentId, 'second-child');
  assert.equal(result.messages.find(m => m.kind === 'tool_result').turnId, 'second');
});

test('Web history reserves durable exact identity before an earlier unstarted same-turn call', async () => {
  const result = await history([call('turn', 1, 'not-started'), call('turn', 2, 'actual-call'), started('turn', 3, 'actual-child'), completed('turn', 4, 'actual-child'), resultEntry('turn', 5, 'actual-call', 'actual-child')]);
  assert.equal(result.messages.find(m => m.kind === 'tool_use' && m.toolCallId === 'not-started').subagentId, undefined);
  assert.equal(result.messages.find(m => m.kind === 'tool_use' && m.toolCallId === 'actual-call').subagentId, 'actual-child');
  assert.deepEqual(result.messages.filter(m => m.kind === 'tool_result').map(m => [m.toolCallId, m.text]), [['actual-call', 'full-actual-call']]);
});

test('Web history durable exact identity survives reversed same-turn child start order', async () => {
  const result = await history([call('turn', 1, 'call-a', 'Task'), call('turn', 2, 'call-b'), started('turn', 3, 'child-b'), started('turn', 4, 'child-a'), resultEntry('turn', 5, 'call-b', 'child-b'), resultEntry('turn', 6, 'call-a', 'child-a', 'Task')]);
  assert.deepEqual(result.messages.filter(m => m.kind === 'tool_use').map(m => [m.toolCallId, m.subagentId]), [['call-a', 'child-a'], ['call-b', 'child-b']]);
});

test('Web history exact identities cannot bind across turns or from ordinary tool metadata', async () => {
  const result = await history([call('old', 1, 'reused'), started('new', 2, 'new-child'), resultEntry('old', 3, 'reused', 'new-child'), call('ordinary', 4, 'read', 'read_file'), resultEntry('ordinary', 5, 'read', 'new-child', 'read_file')]);
  assert.ok(result.messages.filter(m => m.kind === 'tool_use').every(m => m.subagentId === undefined));
  assert.equal(result.messages.find(m => m.kind === 'tool_result' && m.toolCallId === 'read').subagentId, undefined);
});

test('Web history preserves unclaimed legacy child recovery beside exact durable identity', async () => {
  const result = await history([call('turn', 1, 'legacy'), call('turn', 2, 'exact'), started('turn', 3, 'exact-child'), started('turn', 4, 'legacy-child'), completed('turn', 5, 'legacy-child'), resultEntry('turn', 6, 'exact', 'exact-child')]);
  assert.deepEqual(result.messages.filter(m => m.kind === 'tool_use').map(m => [m.toolCallId, m.subagentId]), [['legacy', 'legacy-child'], ['exact', 'exact-child']]);
  assert.equal(result.messages.find(m => m.kind === 'tool_result' && m.toolCallId === 'legacy').text, 'result-legacy-child');
});

test('Web history conflicting durable identities cannot assign or recover an ambiguous child', async () => {
  for (const results of [[resultEntry('turn', 5, 'a', 'child-a'), resultEntry('turn', 6, 'b', 'child-a')], [resultEntry('turn', 5, 'a', 'child-a'), resultEntry('turn', 6, 'a', 'child-b')]]) {
    const result = await history([call('turn', 1, 'a'), call('turn', 2, 'b'), started('turn', 3, 'child-a'), started('turn', 4, 'child-b'), ...results]);
    assert.equal(result.messages.find(m => m.kind === 'tool_use' && m.toolCallId === 'a').subagentId, undefined);
    assert.ok(result.messages.filter(m => m.kind === 'tool_use').every(m => m.subagentId !== 'child-a'));
  }
});

test('Web history durable started exact identity recovers correct result without parent tool result', async () => {
  const result = await history([call('turn', 1, 'unstarted'), call('turn', 2, 'a'), call('turn', 3, 'b'), { ...started('turn', 4, 'child-b'), toolCallId: 'b' }, { ...started('turn', 5, 'child-a'), toolCallId: 'a' }, completed('turn', 6, 'child-a'), completed('turn', 7, 'child-b')]);
  assert.deepEqual(result.messages.filter(m => m.kind === 'tool_use').map(m => [m.toolCallId, m.subagentId]), [['unstarted', undefined], ['a', 'child-a'], ['b', 'child-b']]);
  assert.deepEqual(result.messages.filter(m => m.kind === 'tool_result').map(m => [m.toolCallId, m.text]), [['a', 'result-child-a'], ['b', 'result-child-b']]);
});

test('Web history orphan durable exact call identity cannot be consumed by legacy order', async () => {
  const result = await history([call('turn', 1, 'other'), { ...started('turn', 2, 'orphan'), toolCallId: 'absent' }, completed('turn', 3, 'orphan')]);
  assert.equal(result.messages.find(m => m.kind === 'tool_use').subagentId, undefined);
  assert.equal(result.messages.filter(m => m.kind === 'tool_result').length, 0);
});

test('Subagent transcript bundle forwards original optional toolCallId without inventing legacy identity', async () => {
  const recorded = [];
  const hooks = new SessionSubagentTranscriptBundle({ storage: { transcript: { async recordSubagentStarted(sessionId, turnId, data) { recorded.push({ sessionId, turnId, data }); } } }, now: () => new Date(stamp) }).compose();
  const args = { sessionId: 'parent', turnId: 'turn', subagentId: 'child', subagentType: 'explore', prompt: 'prompt', transcriptRelativePath: 'child.jsonl' };
  await hooks.recordSubagentStarted({ ...args, toolCallId: 'original-call' });
  await hooks.recordSubagentStarted(args);
  assert.equal(recorded[0].data.toolCallId, 'original-call');
  assert.equal(Object.hasOwn(recorded[1].data, 'toolCallId'), false);
});

test('Web history conflicting durable started and result identity cannot recover another child', async () => {
  const result = await history([call('turn', 1, 'a'), call('turn', 2, 'b'), { ...started('turn', 3, 'child-a'), toolCallId: 'a' }, { ...started('turn', 4, 'child-b'), toolCallId: 'b' }, resultEntry('turn', 5, 'a', 'child-b'), completed('turn', 6, 'child-a'), completed('turn', 7, 'child-b')]);
  assert.ok(result.messages.filter(m => m.kind === 'tool_use').every(m => m.subagentId === undefined));
  assert.equal(result.messages.filter(m => m.kind === 'tool_result').length, 1);
});
