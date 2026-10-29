import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createAgentProjectSessionStorage} from '../../src/session/storage/ProjectSessionStorage.ts';
import {commitTranscript} from '../../src/agent/runtime/context/CommitReceipt.ts';

const root = process.argv[2];
const evidence = JSON.parse(await readFile(join(root, 'review-input.json'), 'utf8'));
assert.notEqual(process.pid, evidence.parentPid);
const storage = createAgentProjectSessionStorage(evidence.options);
let recoverySaves = 0, conflictSaves = 0, freshSaves = 0, appends = 0;
const append = storage.persistence.append.bind(storage.persistence);
storage.persistence.append = async entry => { appends++; return append(entry); };
try {
  await storage.restore();
  const recovered = commitTranscript(storage.transcript, evidence.operationId, evidence.input,
    () => { recoverySaves++; assert.fail('complete original receipt must suppress save'); }, evidence.descriptor);
  assert.equal(commitTranscript(storage.transcript, evidence.operationId, evidence.input,
    () => { recoverySaves++; assert.fail('in-flight duplicate must suppress save'); }, evidence.descriptor), recovered);
  const receipt = await recovered;
  assert.equal(receipt.operationId, evidence.operationId);
  assert.equal(receipt.confirmation, 'entries');
  assert.equal(receipt.entries[0].recordKind, 'turn_started');
  const rows = evidence.bytes.trim().split('\n').map(JSON.parse);
  assert.equal(receipt.receiptId, rows[1].runtimeCommit.receiptId);
  assert.equal(receipt.entries[0].entryId, rows[1].entryId);
  for (const [input, descriptor] of [
    [{...evidence.input, version: 2}, evidence.descriptor],
    [evidence.input, {...evidence.descriptor, expectedEntries: [{type: 'turn_started', inboxItemId: 'changed'}]}],
  ]) {
    await assert.rejects(commitTranscript(storage.transcript, evidence.operationId, input,
      () => { conflictSaves++; assert.fail('conflict must reject before save'); }, descriptor), /payload conflict/);
  }
  const marker = new Error('fresh callback executes');
  await assert.rejects(commitTranscript(storage.transcript, 'fresh-operation', {},
    () => { freshSaves++; throw marker; }, evidence.descriptor),
  error => error.code === 'AGENT_LOOP_RESULT_UNKNOWN' && error.cause === marker);
  assert.deepEqual([recoverySaves, conflictSaves, freshSaves, appends], [0, 0, 1, 0]);
  assert.equal(await readFile(storage.transcriptPath, 'utf8'), evidence.bytes);
  await storage.dispose();
  assert.equal(await readFile(storage.transcriptPath, 'utf8'), evidence.bytes);
  console.log(JSON.stringify({pid: process.pid, recoverySaves, conflictSaves, freshSaves, appends, receipt}));
} finally { await storage.dispose(); }
