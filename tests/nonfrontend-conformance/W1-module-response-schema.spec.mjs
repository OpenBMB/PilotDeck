import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Ajv2020 } from 'ajv/dist/2020.js';

const validate = new Ajv2020({ strict: false,
  formats: { 'date-time': value => Number.isFinite(Date.parse(value)) } })
  .compile(JSON.parse(readFileSync('docs/pilotdeck-module-protocol-v2.schema.json', 'utf8')));
const response = { kind: 'response', messageId: 'response', inReplyTo: 'request', ok: true };
const execute = { kind: 'request', messageId: 'm', method: 'execute', runId: 'r',
  operationId: 'o', requestId: 'q', payload: {} };
const status = { kind: 'request', messageId: 'm', method: 'status', requestId: 'q' };
const correlation = { traceId: 'trace', spanId: 'span' };
const envelopes = [execute, { ...execute, method: 'module_call', module: 'context' }, status,
  response, { kind: 'event', eventType: 'progress', streamId: 'stream', sequence: 0,
    runId: 'r', operationId: 'o', requestId: 'q', final: false, payload: {} },
  { kind: 'error', messageId: 'error', code: 'FAILED', message: 'failed', retryability: 'unsafe' }];

function check(cases) {
  const observations = cases.map(({ name, value, accepted }) => ({ name, value, expected: accepted,
    accepted: validate(value), errors: structuredClone(validate.errors) }));
  console.log('W1_SCHEMA_CASES ' + JSON.stringify(observations));
  for (const row of observations) assert.equal(row.accepted, row.expected, row.name);
}

for (const [name, value] of [
  ['response-final', { ...response, final: 'true' }],
  ['response-payload', { ...response, payload: [] }],
  ['execute-deadline', { ...execute, operationDeadline: 7 }],
  ['control-correlation', { ...status, runtimeCorrelation: {} }],
]) {
  test(`W6 original counterexample: ${name}`, () => check([{ name, value, accepted: false }]));
}

test('execute deadline fields retain string-only validation', () => {
  check(['operationDeadline', 'attemptDeadline'].flatMap(field => [
    ...[7, null, false, [], {}].map(value => ({ name: `${field}:${JSON.stringify(value)}`,
      value: { ...execute, [field]: value }, accepted: false })),
    ...['2026-10-25T00:00:00Z', '', 'opaque-deadline'].map(value => ({ name: `${field}:${value}`,
      value: { ...execute, [field]: value }, accepted: true })),
  ]));
});

test('generic envelopes validate supplied correlation identity', () => {
  check(envelopes.flatMap((envelope, index) => [null, [], {}, { traceId: 'trace' },
    { traceId: '', spanId: 'span' }, { traceId: 'trace', spanId: 1 }].map(value => ({
    name: `${index}:${JSON.stringify(value)}`, value: { ...envelope, runtimeCorrelation: value }, accepted: false,
  }))));
});

test('valid optional response, deadline and correlation controls stay accepted', () => {
  const values = [response, { ...response, final: false },
    { ...response, final: true, outcome: 'completed', payload: {} },
    { ...response, payload: { extension: [1, 2] } },
    { ...execute, operationDeadline: '2026-10-25T00:00:00Z', attemptDeadline: '2026-10-25T00:00:00Z' },
    ...envelopes.flatMap(envelope => [envelope, { ...envelope, runtimeCorrelation: correlation },
      { ...envelope, runtimeCorrelation: { ...correlation, extension: { preserved: true } } }])];
  check(values.map((value, index) => ({ name: `valid:${index}`, value, accepted: true })));
  check([{ name: 'final-requires-outcome', value: { ...response, final: true }, accepted: false }]);
});

test('observation envelope retains its independent correlation rules', () => {
  check([{ name: 'observation-extension', value: { kind: 'observation', schemaVersion: 1,
    runId: 'r', operationId: 'o', records: [], gaps: [], runtimeCorrelation: {} }, accepted: true }]);
});
