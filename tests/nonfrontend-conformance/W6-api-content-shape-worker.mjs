import assert from 'node:assert/strict';
import { ApiServerChannel } from '../../src/adapters/channel/api-server/ApiServerChannel.ts';

const scene = process.argv[2];
assert.ok(['object', 'text-part'].includes(scene));
const calls = [];
const channel = new ApiServerChannel({ host: '127.0.0.1', port: 0, apiKey: 'local-content' });
const handle = await channel.start({ gateway: { async *submitTurn(input) {
  calls.push(input);
  yield { type: 'assistant_text_delta', text: 'original response' };
} } });
const origin = `http://127.0.0.1:${channel.server.address().port}`;
const post = async content => {
  const response = await fetch(origin + '/v1/chat/completions', { method: 'POST',
    headers: { authorization: 'Bearer local-content', 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content }] }), signal: AbortSignal.timeout(3000) });
  return { status: response.status, body: await response.json() };
};
try {
  const control = await post(['original string', { type: 'text', text: 'original text' },
    { type: 'input_text', text: 'original input_text' }]);
  assert.equal(control.status, 200);
  assert.equal(calls[0].message, 'original string\noriginal text\noriginal input_text');
  assert.equal(control.body.choices[0].message.content, 'original response');
  const malformed = scene === 'object'
    ? [{ toString: null }, { arbitrary: 'object' }]
    : [[{ type: 'text', text: { toString: null } }], [{ type: 'input_text', text: 7 }],
      [{ type: 'text', text: true }], [{ type: 'text', text: ['nested'] }]];
  const refusals = [];
  for (const content of malformed) {
    const result = await post(content);
    refusals.push({ content, status: result.status, code: result.body.error?.code });
    assert.equal(result.status, 400);
    assert.equal(result.body.error?.code, 'invalid_message_content');
    assert.equal(calls.length, 1, 'invalid content must not become a Gateway command');
  }
  const after = await post('valid after refusal');
  assert.equal(after.status, 200);
  assert.equal(after.body.choices[0].message.content, 'original response');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].message, 'valid after refusal');
  console.log('W6_API_CONTENT_SHAPE ' + JSON.stringify({ scene, refusals,
    mappedControl: calls[0].message, validAfterRefusal: calls[1].message, calls: calls.length }));
} finally {
  await handle.stop();
}
