import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { validateModuleMessage } from '../../src/agent/modules/protocol.ts';

const validateSchema = new Ajv2020({ strict: false,
  formats: { 'date-time': value => Number.isFinite(Date.parse(value)) } })
  .compile(JSON.parse(readFileSync('docs/pilotdeck-module-protocol-v2.schema.json', 'utf8')));

test('Current shared schema and protocol reject all four historical discrepancy samples', () => {
  const base = { kind: 'response', messageId: 'response', inReplyTo: 'request', ok: true };
  const cases = [
    { name: 'response-final', value: { ...base, final: 'true' } },
    { name: 'response-payload', value: { ...base, payload: [] } },
    { name: 'execute-deadline', value: { kind: 'request', messageId: 'm', method: 'execute', runId: 'r',
      operationId: 'o', requestId: 'q', payload: {}, operationDeadline: 7 } },
    { name: 'control-correlation', value: { kind: 'request', messageId: 'm', method: 'status', requestId: 'q', runtimeCorrelation: {} } },
  ];
  const observations = cases.map(({ name, value }) => ({ name, value,
    schemaAccepted: validateSchema(value), schemaErrors: structuredClone(validateSchema.errors),
    runtime: validateModuleMessage(value) }));
  assert.deepEqual(observations.map(row => [row.schemaAccepted, row.runtime.ok]),
    [[false, false], [false, false], [false, false], [false, false]]);
  assert.deepEqual(observations.map(row => row.runtime.code),
    ['INVALID_RESPONSE', 'INVALID_RESPONSE', 'INVALID_EXECUTE_FIELD', 'INVALID_CORRELATION']);
  console.log('W6_MODULE_SCHEMA_RECONCILIATION ' + JSON.stringify(observations));
});
