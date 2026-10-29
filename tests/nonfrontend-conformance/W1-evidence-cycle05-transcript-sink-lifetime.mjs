import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import test from 'node:test';
import {JsonlTranscriptWriter} from '../../src/session/transcript/JsonlTranscriptWriter.ts';

test('W1 cycle05 selected transcript sink remains valid for an admitted append after options mutation', async () => {
  const saved = [];
  const options = {path: 'unused-cycle05', appendEntry: async (_path, entry) => saved.push(entry)};
  const writer = new JsonlTranscriptWriter(options);
  const admitted = writer.recordSessionMetadata('cycle05-session', 'cycle05-turn', {title: 'admitted'});
  delete options.appendEntry;
  const [append, close] = await Promise.allSettled([admitted, writer.close()]);
  const facts = {mutation: 'delete optional appendEntry after admission, before queued callback',
    append: {status: append.status, errorName: append.reason?.name, errorMessage: append.reason?.message},
    close: {status: close.status, errorName: close.reason?.name, errorMessage: close.reason?.message},
    sameFailure: append.status === 'rejected' && close.status === 'rejected' && append.reason === close.reason,
    saved: saved.map(entry => ({sessionId: entry.sessionId, turnId: entry.turnId, title: entry.metadata?.title}))};
  await writeFile(process.env.W1_CYCLE03_FACTS, JSON.stringify(facts, null, 2) + '\n');
  assert.equal(append.status, 'fulfilled', 'constructor-selected optional sink must remain callable through the admitted callback');
  assert.equal(close.status, 'fulfilled');
  assert.equal(saved.length, 1);
  assert.equal(saved[0].metadata.title, 'admitted');
});
