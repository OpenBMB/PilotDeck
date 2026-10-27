import assert from 'node:assert/strict';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { getPilotProjectChatDir } from '../../src/pilot/paths.ts';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.ts';
import { readTranscript } from '../../src/session/transcript/TranscriptReader.ts';
import { forkWebSession } from '../../src/web/server/forkSession.ts';

for (const orphan of [false, true]) test(`W6 fork validates reused tool identity in message order (orphan=${orphan})`, async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'order-' + orphan); await mkdir(root, { recursive: true });
  const chats = getPilotProjectChatDir(root, root), sourcePath = join(chats, 'source.jsonl');
  const writer = new JsonlTranscriptWriter({ path: sourcePath });
  const call = { role: 'assistant', content: [{ type: 'tool_call', id: 'reused', name: 'read', input: {} }] };
  const result = { role: 'user', content: [{ type: 'tool_result', toolCallId: 'reused', content: [{ type: 'text', text: 'done' }] }] };
  const end = turnId => writer.recordTurnResult('source', turnId, { type: 'success', sessionId: 'source', turnId,
    stopReason: 'completed', usage: {}, permissionDenials: [], turns: 1,
    startedAt: '2026-10-25T00:00:00Z', completedAt: '2026-10-25T00:01:00Z' });
  await writer.recordAcceptedInput('source', 'one', [{ role: 'user', content: [{ type: 'text', text: 'one' }] }]);
  await writer.recordDurableMessage('source', 'one', call); await writer.recordDurableMessage('source', 'one', result); await end('one');
  await writer.recordAcceptedInput('source', 'two', [{ role: 'user', content: [{ type: 'text', text: 'two' }] }]);
  await writer.recordDurableMessage('source', 'two', orphan ? result : call);
  const cut = (await readTranscript(sourcePath)).entries.at(-1);
  if (!orphan) await writer.recordDurableMessage('source', 'two', result);
  await end('two');
  const before = await readFile(sourcePath, 'utf8'), files = await readdir(chats);
  await assert.rejects(forkWebSession({ sessionKey: 'source', fromEntryId: cut.entryId }, { projectRoot: root, pilotHome: root }),
    error => error.code === 'fork_incomplete_tool_batch');
  assert.equal(await readFile(sourcePath, 'utf8'), before); assert.deepEqual(await readdir(chats), files);
  if (!orphan) {
    const complete = (await readTranscript(sourcePath)).entries.at(-1);
    const fork = await forkWebSession({ sessionKey: 'source', fromEntryId: complete.entryId }, { projectRoot: root, pilotHome: root });
    assert.notEqual(fork.newSessionKey, 'source');
  }
});
