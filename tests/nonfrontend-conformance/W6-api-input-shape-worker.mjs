import assert from 'node:assert/strict';
import { ApiServerChannel } from '../../src/adapters/channel/api-server/ApiServerChannel.ts';

const channel = new ApiServerChannel({ host: '127.0.0.1', port: 0, apiKey: 'local-shape' });
let calls = 0;
const handle = await channel.start({ gateway: { async *submitTurn() {
  calls += 1;
  yield { type: 'assistant_text_delta', text: 'still alive' };
} } });
const origin = `http://127.0.0.1:${channel.server.address().port}`;
const responses = [];
try {
  for (const body of [null, [], 'scalar', 7, true]) {
    const response = await fetch(origin + '/v1/chat/completions', { method: 'POST',
      headers: { authorization: 'Bearer local-shape', 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(3000) });
    const result = await response.json();
    responses.push({ body, status: response.status, code: result.error?.code });
    assert.equal(response.status, 400);
    assert.equal(result.error?.code, 'invalid_request_body');
    assert.equal(calls, 0);
  }
  const response = await fetch(origin + '/v1/chat/completions', { method: 'POST',
    headers: { authorization: 'Bearer local-shape', 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'after refusals' }] }),
    signal: AbortSignal.timeout(3000) });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).choices[0].message.content, 'still alive');
  assert.equal(calls, 1);
  console.log('W6_API_INPUT_SHAPE ' + JSON.stringify({ responses, calls, acceptedAfterRefusal: true }));
} finally {
  await handle.stop();
}
