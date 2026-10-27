import assert from 'node:assert/strict';
import test from 'node:test';
import { createA2AClient, A2ARequestError } from '../../packages/sdk/src/a2a.js';

const endpoint = 'http://127.0.0.1:1/rpc';
const base = { name: 'ProtoJSON empty skills', description: 'local controlled peer', version: '1',
  capabilities: { streaming: true }, supportedInterfaces: [{ url: endpoint, protocolBinding: 'JSONRPC', protocolVersion: '1.0' }],
  defaultInputModes: ['text/plain'], defaultOutputModes: ['text/plain'] };
const response = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });

test('A2A card decodes omitted ProtoJSON skills as an owned empty list', async () => {
  const client = createA2AClient({ endpoint, fetch: async () => response(base) });
  try {
    const first = await client.getCard();
    assert.deepEqual(first.skills, []);
    first.skills.push({ id: 'local', name: 'local', description: '', tags: [] });
    assert.deepEqual((await client.getCard()).skills, [], 'returned card mutations cannot alter next wire decode');
    assert.equal(Object.hasOwn(base, 'skills'), false);
  } finally { client.dispose(); }
});

test('A2A card still rejects malformed explicit skills and missing required metadata', async () => {
  for (const value of [{ ...base, skills: null }, { ...base, skills: {} }, { ...base, skills: [null] },
    { ...base, skills: [{ id: 's', name: 's', description: 's', tags: [7] }] },
    { ...base, name: undefined }, { ...base, defaultInputModes: undefined }]) {
    const client = createA2AClient({ endpoint, fetch: async () => response(value) });
    try { await assert.rejects(client.getCard(), error => error instanceof A2ARequestError && error.result === 'rejected'); }
    finally { client.dispose(); }
  }
});
