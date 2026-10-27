import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { confirmTranscriptCommitEntries } from '../../src/agent/runtime/context/CommitReceipt.ts';

const evidencePath = process.env.W6_CHANNEL_SAVED_EVIDENCE;
assert.ok(evidencePath);
const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'));
const original = JSON.stringify(evidence);
const commits = evidence.entries.filter(entry => ['accepted_input', 'turn_result'].includes(entry.type));
const descriptor = entry => ({ sessionId: evidence.sessionKey, turnId: entry.turnId,
  expectedEntries: [entry.type === 'accepted_input'
    ? { type: entry.type, messages: entry.messages, ...(entry.metadata === undefined ? {} : { metadata: entry.metadata }) }
    : { type: entry.type, result: entry.result }] });

test('W6 Channel saved native inputs and results confirm through original owner receipt API', () => {
  assert.equal(commits.length, 4);
  const receipts = commits.map(entry => {
    const input = entry.type === 'accepted_input' ? entry.messages : entry.result;
    const receipt = confirmTranscriptCommitEntries(entry.runtimeCommit.operationId, input, descriptor(entry), [entry]);
    assert.equal(receipt.confirmation, 'entries');
    assert.equal(receipt.owner, 'transcript');
    assert.equal(receipt.receiptId, entry.runtimeCommit.receiptId);
    assert.deepEqual(receipt.entries, [{ entryId: entry.entryId, sequence: entry.sequence, recordKind: entry.type }]);
    assert.ok(Object.isFrozen(receipt) && Object.isFrozen(receipt.entries));
    return receipt;
  });
  assert.equal(new Set(receipts.map(receipt => receipt.receiptId)).size, 4);
  assert.equal(new Set(receipts.map(receipt => receipt.operationId)).size, 4);
  for (const [index, input] of commits.filter(entry => entry.type === 'accepted_input').entries()) {
    const result = commits.find(entry => entry.type === 'turn_result' && entry.turnId === input.turnId);
    assert.ok(input.sequence < result.sequence);
    assert.ok(input.messages.some(message => message.content.some(block => block.type === 'text'
      && block.text === `native channel ${index === 0 ? 'first' : 'second'} input`)));
    assert.equal(result.result.finalMessage.content.filter(block => block.type === 'text').map(block => block.text).join(''),
      evidence.replies[index]);
  }
  assert.equal(JSON.stringify(evidence), original);
  console.log('W6_CHANNEL_RECEIPTS ' + JSON.stringify({ originalEvidence: evidencePath,
    scene: 'confirmed-saved-entries', receipts, inputResultSequences: [3, 21, 25, 40],
    noWriterOrModelInvoked: true,
    boundary: 'Read-only confirmation of saved prior native-run entries; no current Gateway/Channel execution, platform acknowledgment, complete log watermark or process recovery.' }));
});

test('W6 Channel saved native receipt confirmation refuses scope, input, identity and payload substitution', () => {
  const entry = commits[0];
  const call = (changed, operation = entry.runtimeCommit.operationId, input = entry.messages, expected = descriptor(entry)) =>
    confirmTranscriptCommitEntries(operation, input, expected, [changed]);
  const probes = [
    () => call(entry, 'foreign-operation'),
    () => call(entry, undefined, [{ role: 'user', content: [{ type: 'text', text: 'substituted' }] }]),
    () => call({ ...entry, sessionId: 'foreign-session' }),
    () => call({ ...entry, turnId: 'foreign-turn' }),
    () => call({ ...entry, entryId: undefined }),
    () => call({ ...entry, sequence: 0 }),
    () => call({ ...entry, runtimeCommit: { ...entry.runtimeCommit, owner: 'channel' } }),
    () => call({ ...entry, messages: [] }),
    () => confirmTranscriptCommitEntries(entry.runtimeCommit.operationId, entry.messages, descriptor(entry), []),
  ];
  for (const probe of probes) assert.throws(probe, /scope or entry payload conflict|Incomplete saved commit descriptor/);
  assert.equal(JSON.stringify(evidence), original);
  console.log('W6_CHANNEL_RECEIPTS ' + JSON.stringify({ scene: 'substitutions-refused', probes: probes.length,
    sourceUnchanged: true, noWriterOrModelInvoked: true }));
});
