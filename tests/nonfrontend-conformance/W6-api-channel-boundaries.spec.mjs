import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiServerChannel } from '../../dist/src/adapters/channel/api-server/ApiServerChannel.js';

const logger = { info() {}, warn() {}, error() {} };

async function request(events, streaming = false) {
  const channel = new ApiServerChannel({ host: '127.0.0.1', port: 0, apiKey: 'W6-local' });
  const calls = [];
  const gateway = { async *submitTurn(input) { calls.push(input); yield* events; } };
  const handle = await channel.start({ gateway, logger });
  const origin = `http://127.0.0.1:${channel.server.address().port}`;
  try {
    const response = await fetch(origin + '/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: 'Bearer W6-local', 'content-type': 'application/json', 'x-hermes-session-id': 'bounded' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'original input' }], stream: streaming }),
    });
    return { status: response.status, text: await response.text(), calls };
  } finally {
    await handle.stop();
  }
}

test('API channel preserves actual Gateway text in the returned completion', async () => {
  const result = await request([{ type: 'assistant_text_delta', text: 'exact response' }]);
  assert.equal(result.status, 200);
  assert.equal(JSON.parse(result.text).choices[0].message.content, 'exact response');
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0].message, 'original input');
  assert.equal(result.calls[0].channelKey, 'api_server');
});

for (const streaming of [false, true]) {
  test(`API channel does not declare normal stop for original result_unknown (stream=${streaming})`, async () => {
    const result = await request([{ type: 'error', code: 'result_unknown', message: 'original outcome is unknown' }], streaming);
    if (streaming) {
      const frames = result.text.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
        .map(line => JSON.parse(line.slice(6)));
      assert.equal(frames.some(frame => frame.choices?.some(choice => choice.finish_reason === 'stop')), false,
        'unknown result must not be rewritten as normal completion');
    } else {
      const body = JSON.parse(result.text);
      assert.notEqual(body.choices?.[0]?.finish_reason, 'stop', 'unknown result must not be rewritten as normal completion');
    }
    assert.equal(result.calls.length, 1);
  });
}
