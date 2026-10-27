import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import test from 'node:test';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';
import { validateModuleMessage } from '../../src/agent/modules/protocol.ts';

const validateSchema = new Ajv2020({ strict: false,
  formats: { 'date-time': value => Number.isFinite(Date.parse(value)) } })
  .compile(JSON.parse(readFileSync('docs/pilotdeck-module-protocol-v2.schema.json', 'utf8')));

test('Module schema and original validator optional-field discrepancies stay explicit', () => {
  const base = { kind: 'response', messageId: 'response', inReplyTo: 'request', ok: true };
  const cases = [
    { name: 'response-final', value: { ...base, final: 'true' } },
    { name: 'response-payload', value: { ...base, payload: [] } },
    { name: 'execute-deadline', value: { kind: 'request', messageId: 'm', method: 'execute', runId: 'r',
      operationId: 'o', requestId: 'q', payload: {}, operationDeadline: 7 } },
    { name: 'control-correlation', value: { kind: 'request', messageId: 'm', method: 'status', requestId: 'q', runtimeCorrelation: {} } },
  ];
  const observations = cases.map(({ name, value }) => ({ name, value,
    schemaAccepted: validateSchema(value), runtime: validateModuleMessage(value) }));
  assert.deepEqual(observations.map(row => [row.schemaAccepted, row.runtime.ok]),
    [[false, true], [false, true], [true, false], [true, false]]);
  console.log('W6_MODULE_SCHEMA_DISCREPANCIES ' + JSON.stringify(observations));
});

for (const readOnly of [false, true]) {
  test(`HTTP module rejects schema-invalid response fields without retry (readOnly=${readOnly})`, async () => {
    const requests = [];
    let responseFields = {};
    const server = createServer(async (request, response) => {
      if (request.method === 'GET') {
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ protocolVersion: '2.0',
          implementationId: 'original-module', contract: 'original/v1', transport: 'module-http-v2', methods: ['execute'] }));
        return;
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      requests.push(body);
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
        kind: 'response', messageId: 'original-response', inReplyTo: body.messageId, requestId: body.requestId,
        ok: true, ...responseFields }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const client = new HttpModuleClient({ enabled: true, implementationId: 'original-module', contract: 'original/v1',
      transport: 'module-http-v2', endpoint: `http://127.0.0.1:${server.address().port}`, manifestPath: '/manifest',
      callPath: '/call', methods: ['execute'], timeoutMs: 3000 });
    const input = { runId: 'original-run', operationId: 'original-operation', requestId: 'original-request',
      module: 'capability', payload: { operation: 'execute' }, readOnly };
    const observations = [];
    try {
      for (const fields of [{ final: 'true' }, { final: 0 }, { final: null }, { payload: [] }, { payload: null }, { payload: 'wrong' }]) {
        responseFields = fields;
        const before = requests.length;
        await assert.rejects(client.call(input), error => {
          observations.push({ fields, code: error.code, outcome: error.outcome });
          return error.code === 'MODULE_PROTOCOL_INCOMPATIBLE'
            && error.outcome === (readOnly ? undefined : 'result_unknown');
        });
        assert.equal(requests.length, before + 1, 'no automatic replay after dispatched malformed response');
      }
      for (const fields of [{}, { payload: { original: true, extension: { preserved: true } } },
        { final: false }, { final: true, outcome: 'result_unknown', payload: {} }]) {
        responseFields = fields;
        const result = await client.call(input);
        assert.deepEqual(result, { kind: 'response', messageId: 'original-response',
          inReplyTo: requests.at(-1).messageId, requestId: input.requestId, ok: true, ...fields });
      }
      assert.equal(requests.length, 10);
      assert.ok(requests.every(request => request.runId === input.runId && request.operationId === input.operationId
        && request.requestId === input.requestId && !Object.hasOwn(request, 'readOnly')));
      console.log('W6_MODULE_RESPONSE_FIELDS ' + JSON.stringify({ readOnly, observations, posts: requests.length, validControls: 4 }));
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });
}
