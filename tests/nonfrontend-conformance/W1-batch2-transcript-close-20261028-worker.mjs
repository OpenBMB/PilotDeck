import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createAgentProjectSessionStorage} from '../../src/session/storage/ProjectSessionStorage.ts';
import {decodeTranscriptEntry} from '../../src/session/transcript/TranscriptFormat.ts';
import {commitTranscript} from '../../src/agent/runtime/context/CommitReceipt.ts';

const root = process.argv[2];
const evidence = JSON.parse(await readFile(join(root, 'evidence.json'), 'utf8'));
assert.notEqual(process.pid, evidence.parentPid);
const storage = createAgentProjectSessionStorage(evidence.options);
let appends = 0, saves = 0;
const append = storage.persistence.append.bind(storage.persistence);
storage.persistence.append = async entry => { appends++; return append(entry); };
try {
  const restored = await storage.restore();
  const expected = decodeTranscriptEntry(evidence.event);
  assert.deepEqual(restored.entries[1], expected);
  assert.deepEqual((await storage.events.read()).entries, restored.entries);
  assert.deepEqual(storage.transcript.snapshotState(), {sequence: 2, lastEntryId: expected.entryId});
  const receipt = await commitTranscript(storage.transcript, 'original-operation', evidence.input, () => {
    saves++;
    throw new Error('Cold recovery must not redispatch the saved operation');
  }, evidence.descriptor);
  assert.equal(receipt.confirmation, 'entries');
  assert.equal(receipt.receiptId, expected.runtimeCommit.receiptId);
  assert.deepEqual(receipt.entries, [{entryId: expected.entryId, sequence: 2, recordKind: 'turn_started'}]);
  assert.deepEqual(JSON.parse(await readFile(join(root, 'effect.json'), 'utf8')), {effectId: evidence.input.effectId, executions: 1});
  assert.equal(await readFile(storage.transcriptPath, 'utf8'), evidence.bytes);
  assert.deepEqual([appends, saves], [0, 0]);
  await storage.dispose();
  assert.equal(await readFile(storage.transcriptPath, 'utf8'), evidence.bytes);
  console.log(JSON.stringify({pid: process.pid, appends, saves, effects: 1, sequence: 2, receiptId: receipt.receiptId}));
} finally { await storage.dispose(); }
