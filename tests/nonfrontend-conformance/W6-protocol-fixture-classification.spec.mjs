import assert from 'node:assert/strict';
import test from 'node:test';
import { PassThrough } from 'node:stream';
import { mapA2AMessage } from '../../dist/src/adapters/a2a/A2AContentMapper.js';
import { AcpGatewayAdapter } from '../../dist/src/adapters/acp/AcpGatewayAdapter.js';
import { AcpStdioTransport } from '../../dist/src/adapters/acp/AcpStdioTransport.js';

const message = (part) => ({ messageId: 'original', contextId: 'context', role: 'ROLE_AGENT', parts: [{ text: 'first' }, part] });

test('current A2A mapper explicitly preserves raw and JSON data parts', () => {
  for (const part of [{ raw: 'YQ==', mediaType: 'image/png' }, { data: { text: 'x' } }]) {
    const mapped = mapA2AMessage(message(part));
    assert.equal(mapped.ok, true);
    const kind = 'raw' in part ? 'raw' : 'data';
    assert.equal(mapped.value.parts[1].content, kind);
    assert.deepEqual(mapped.value.parts[1].value, part[kind]);
    assert.deepEqual(mapped.value.canonical.content[0], { type: 'text', text: 'first' });
    assert.deepEqual(mapped.value.usage, { availability: 'unavailable' });
  }
});

test('current A2A mapper still rejects malformed oneof and legacy parts atomically', () => {
  for (const part of [{ kind: 'text', text: 'legacy' }, { content: { $case: 'text', value: 'SDK object' } },
    { text: 'a', url: 'https://example.invalid' }, { url: '' }, { unknown: 'media' }]) {
    const mapped = mapA2AMessage(message(part));
    assert.equal(mapped.ok, false);
    assert.equal(Object.hasOwn(mapped, 'value'), false);
  }
});

test('ACP load validates params then reports unavailable capability; absent optional methods remain unknown', { timeout: 2000 }, async (t) => {
  const input = new PassThrough();
  const output = new PassThrough();
  let buffered = '';
  let resolveResponse;
  const transport = new AcpStdioTransport({ input, output, createAdapter: callbacks => new AcpGatewayAdapter({
    ...callbacks, projectKey: '/project',
    gateway: { async newSession() { assert.fail('no session allocation'); }, async closeSession() {}, async *submitTurn() { assert.fail('no submission'); } },
    async prepareSession() { assert.fail('no preparation'); },
  }) });
  output.on('data', chunk => {
    buffered += chunk;
    while (buffered.includes('\n')) {
      const index = buffered.indexOf('\n');
      const response = JSON.parse(buffered.slice(0, index));
      buffered = buffered.slice(index + 1);
      resolveResponse?.(response);
    }
  });
  transport.start();
  t.after(async () => { await transport.stop(); input.destroy(); output.destroy(); });
  let sequence = 0;
  const rpc = async (method, params) => {
    const response = new Promise(resolve => { resolveResponse = resolve; });
    input.write(JSON.stringify({ jsonrpc: '2.0', id: ++sequence, method, params }) + '\n');
    return response;
  };
  assert.equal((await rpc('initialize', { protocolVersion: 1 })).result.agentCapabilities.loadSession, false);
  assert.equal((await rpc('session/load', { sessionId: 'saved' })).error.code, -32602);
  const unavailable = await rpc('session/load', { sessionId: 'saved', cwd: '/project', mcpServers: [] });
  assert.equal(unavailable.error.code, 1000);
  assert.equal(unavailable.error.data.pilotdeck.code, 'CAPABILITY_UNAVAILABLE');
  for (const method of ['session/resume', 'session/list', 'session/close', 'session/delete', 'session/fork',
    'session/set_mode', 'session/set_config_option', 'authenticate']) {
    assert.equal((await rpc(method, { sessionId: 'saved' })).error.code, -32601);
  }
});
