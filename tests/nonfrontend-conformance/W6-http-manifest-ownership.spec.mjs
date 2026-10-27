import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';

const manifest = () => ({ protocolVersion: '2.0', implementationId: 'original', contract: 'original/v1',
  transport: 'module-http-v2', methods: ['execute', 'status'] });
const binding = endpoint => ({ enabled: true, ...manifest(), endpoint,
  manifestPath: '/manifest', callPath: '/call', timeoutMs: 3000 });
const corrupt = value => {
  value.protocolVersion = 'changed'; value.implementationId = 'changed'; value.contract = 'changed';
  value.transport = 'changed'; value.methods.splice(0, value.methods.length, 'injected');
};

for (const warmByCall of [false, true]) {
  test(`HTTP manifest query snapshots retain validated identity and methods (warmByCall=${warmByCall})`, async () => {
    let discoveries = 0; let posts = 0;
    const server = createServer(async (request, response) => {
      if (request.method === 'GET') {
        discoveries++;
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(manifest()));
        return;
      }
      posts++;
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ kind: 'response',
        messageId: 'peer', inReplyTo: body.messageId, ok: true, payload: {} }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const client = new HttpModuleClient(binding(`http://127.0.0.1:${server.address().port}`));
    try {
      if (warmByCall) await client.call({ payload: {} });
      const [first, second] = await Promise.all([client.manifest(), client.manifest()]);
      corrupt(first);
      assert.deepEqual(second, manifest(), 'One query result must not mutate a concurrent result.');
      const third = await client.manifest();
      assert.deepEqual(third, manifest(), 'Query mutation must not overwrite the validated cache.');
      second.methods.push('second-only'); second.implementationId = 'second-only';
      assert.deepEqual(third, manifest());
      assert.deepEqual(await client.manifest(), manifest());
      await client.call({ payload: {} });
      assert.equal(discoveries, 1); assert.equal(posts, warmByCall ? 2 : 1);
      console.log('W6_HTTP_MANIFEST_QUERY ' + JSON.stringify({ warmByCall, discoveries, posts,
        original: third, callerChanged: first, independent: first !== second && second !== third }));
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
}

test('HTTP manifest cache detaches method array from custom transport response', async () => {
  const responseValue = manifest(); let discoveries = 0;
  const client = new HttpModuleClient(binding('http://127.0.0.1:1'), async () => {
    discoveries++;
    return { ok: true, json: async () => responseValue };
  });
  const first = await client.manifest();
  responseValue.methods.splice(0, responseValue.methods.length, 'transport-injected');
  assert.deepEqual(first, manifest());
  const next = await client.manifest();
  assert.deepEqual(next, manifest()); assert.equal(discoveries, 1);
  console.log('W6_HTTP_MANIFEST_TRANSPORT ' + JSON.stringify({ discoveries, original: next,
    transportMethods: responseValue.methods }));
});
