import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { validateModuleMessage } from '../../src/agent/modules/protocol.ts';

const schema = new Ajv2020({ strict: false,
  formats: { 'date-time': value => Number.isFinite(Date.parse(value)) } })
  .compile(JSON.parse(readFileSync('docs/pilotdeck-module-protocol-v2.schema.json', 'utf8')));
const response = { kind: 'response', messageId: 'response', inReplyTo: 'request', ok: true };
const execute = { kind: 'request', messageId: 'm', method: 'execute', runId: 'r',
  operationId: 'o', requestId: 'q', payload: {} };
const status = { kind: 'request', messageId: 'm', method: 'status', requestId: 'q' };
const cases = [
  { name: 'response-final', value: { ...response, final: 'true' }, accepted: false, code: 'INVALID_RESPONSE' },
  { name: 'response-payload', value: { ...response, payload: [] }, accepted: false, code: 'INVALID_RESPONSE' },
  { name: 'execute-deadline', value: { ...execute, operationDeadline: 7 }, accepted: false, code: 'INVALID_EXECUTE_FIELD' },
  { name: 'control-correlation', value: { ...status, runtimeCorrelation: {} }, accepted: false, code: 'INVALID_CORRELATION' },
  { name: 'valid-response-final', value: { ...response, final: false }, accepted: true },
  { name: 'valid-response-payload', value: { ...response, payload: { extension: [1, 2] } }, accepted: true },
  { name: 'valid-execute-deadline', value: { ...execute, operationDeadline: '2026-10-25T00:00:00Z' }, accepted: true },
  { name: 'valid-control-correlation', value: { ...status, runtimeCorrelation: { traceId: 'trace', spanId: 'span' } }, accepted: true },
];
for (const sample of cases) {
  test(`Reviewed Module joint candidate: ${sample.name}`, () => {
    const schemaAccepted = schema(sample.value);
    const runtime = validateModuleMessage(sample.value);
    const row = { ...sample, schemaAccepted, schemaErrors: structuredClone(schema.errors), runtime };
    console.log('W6_MODULE_REVIEWED_JOINT ' + JSON.stringify(row));
    assert.equal(schemaAccepted, sample.accepted);
    assert.equal(runtime.ok, sample.accepted);
    if (!sample.accepted) assert.equal(runtime.code, sample.code);
  });
}
