import assert from 'node:assert/strict';
import test from 'node:test';
import { regenerateLastMessageTransaction } from '../../ui/server/services/regenerateLastMessage.js';

for (const throwsAfterAcceptance of [false, true]) {
  test(`regeneration preserves durable input acceptance after ${throwsAfterAcceptance ? 'later run failure' : 'contradictory run result'}`, async () => {
    const frames = [];
    let rollbacks = 0;
    const failure = new Error('later turn failed');
    const result = await regenerateLastMessageTransaction({ data: { command: 'edited', options: { runId: 'replacement' } },
      sessionId: 'session', requestId: 'request', expectedTurnId: 'original', provider: 'pilotdeck',
      writer: { send(frame) { frames.push(frame); } }, streamWriter: { send(frame) { frames.push(frame); } },
      replaceLastTurn: async () => ({ replacedTurnId: 'original', transactionId: 'transaction' }),
      finalizeLastTurnReplacement: async () => { rollbacks++; },
      runChat: async (_command, _options, _writer, _provider, { onInputAccepted }) => {
        onInputAccepted();
        if (throwsAfterAcceptance) throw failure;
        return { inputAccepted: false };
      },
    });
    assert.equal(rollbacks, 0);
    assert.equal(result.inputAccepted, true);
    assert.equal(result.success, !throwsAfterAcceptance);
    const acknowledgements = frames.filter(frame => frame.type === 'regenerate-last-message-result');
    assert.equal(acknowledgements[0].success, true);
    if (throwsAfterAcceptance) assert.equal(acknowledgements.at(-1).inputAccepted, true);
    else assert.equal(acknowledgements.length, 1);
  });
}
