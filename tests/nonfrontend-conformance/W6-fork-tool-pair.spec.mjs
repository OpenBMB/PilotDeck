import assert from 'node:assert/strict';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { getPilotProjectChatDir } from '../../src/pilot/paths.ts';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.ts';
import { readTranscript } from '../../src/session/transcript/TranscriptReader.ts';
import { replayTranscriptEntries } from '../../src/session/transcript/TranscriptReplay.ts';
import { forkWebSession } from '../../src/web/server/forkSession.ts';

const call = id => ({ type: 'tool_call', id, name: 'write', input: { value: id } });
const result = id => ({ type: 'tool_result', toolCallId: id, content: [{ type: 'text', text: id + '-confirmed' }] });
const assistant = { role: 'assistant', content: [call('first'), call('second')] };
const first = { role: 'user', content: [result('first')] };
const second = { role: 'user', content: [result('second')] };

for (const cutKind of ['calls', 'first-result', 'compact-partial']) {
  test(`W6 fork refuses unpaired native history at ${cutKind} without publishing a child`, async () => {
    const root = join(process.env.W6_ARTIFACT_ROOT, cutKind); await mkdir(root, { recursive: true });
    const chats = getPilotProjectChatDir(root, root), sourcePath = join(chats, 'source.jsonl');
    const writer = new JsonlTranscriptWriter({ path: sourcePath });
    await writer.recordAcceptedInput('source', 'turn', [{ role: 'user', content: [{ type: 'text', text: 'write both' }] }]);
    await writer.recordDurableMessage('source', 'turn', assistant);
    await writer.recordDurableMessage('source', 'turn', first);
    if (cutKind === 'compact-partial') await writer.recordControlBoundary('source', 'turn', {
      kind: 'compact', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto', preTokens: 100 },
      snapshot: { version: 1, messages: [assistant, first] } });
    const selected = (await readTranscript(sourcePath)).entries.at(cutKind === 'calls' ? -2 : -1);
    await writer.recordDurableMessage('source', 'turn', second);
    await writer.recordTurnResult('source', 'turn', { type: 'success', sessionId: 'source', turnId: 'turn',
      stopReason: 'completed', usage: {}, permissionDenials: [], turns: 1,
      startedAt: '2026-10-25T00:00:00Z', completedAt: '2026-10-25T00:01:00Z' });
    const before = await readFile(sourcePath, 'utf8'), filesBefore = await readdir(chats);
    let failure, fork;
    try { fork = await forkWebSession({ sessionKey: 'source', fromEntryId: selected.entryId }, { projectRoot: root, pilotHome: root }); }
    catch (error) { failure = error; }
    const carried = fork ? replayTranscriptEntries((await readTranscript(join(chats, fork.newSessionKey + '.jsonl'))).entries).messages : [];
    console.log('W6_FORK_TOOL_PAIR ' + JSON.stringify({ cutKind, code: failure?.code ?? null,
      published: Boolean(fork), carriedBlocks: carried.flatMap(message => message.content).map(block => ({ type: block.type, id: block.id ?? block.toolCallId })) }));
    assert.equal(failure?.code, 'fork_incomplete_tool_batch');
    assert.equal(fork, undefined);
    assert.equal(await readFile(sourcePath, 'utf8'), before);
    assert.deepEqual(await readdir(chats), filesBefore);
  });
}
