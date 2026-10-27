import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { validateModuleMessage } from "../../src/agent/modules/protocol.js";

const schema = new Ajv2020({ strict: false, formats: {
  "date-time": (value: string) => Number.isFinite(Date.parse(value)),
} }).compile(JSON.parse(readFileSync("docs/pilotdeck-module-protocol-v2.schema.json", "utf8")));
const response = { kind: "response", messageId: "response", inReplyTo: "request", ok: true };
const execute = { kind: "request", messageId: "m", method: "execute", runId: "r",
  operationId: "o", requestId: "q", payload: {} };
const status = { kind: "request", messageId: "m", method: "status", requestId: "q" };
const cases = [
  { name: "response-final", value: { ...response, final: "true" }, code: "INVALID_RESPONSE" },
  { name: "response-payload", value: { ...response, payload: [] }, code: "INVALID_RESPONSE" },
  { name: "execute-deadline", value: { ...execute, operationDeadline: 7 }, code: "INVALID_EXECUTE_FIELD" },
  { name: "control-correlation", value: { ...status, runtimeCorrelation: {} }, code: "INVALID_CORRELATION" },
];

for (const entry of cases) {
  test(`W4 shared Module protocol rejects original ${entry.name}`, () => {
    const validation = validateModuleMessage(entry.value);
    console.log("W4_MODULE_SCHEMA_SAMPLE " + JSON.stringify({ name: entry.name, value: entry.value,
      schemaAccepted: schema(entry.value), runtime: validation }));
    assert.equal(validation.ok, false);
    if (!validation.ok) assert.equal(validation.code, entry.code);
  });
}

test("W4 shared Module response retains absent optional fields and object payload extensions", () => {
  for (const fields of [{}, { final: false }, { payload: {} },
    { payload: { original: true, nested: [1, 2], extension: { retained: true } } },
    { final: true, outcome: "completed", payload: {} }]) {
    const value = { ...response, ...fields };
    const original = structuredClone(value);
    assert.deepEqual(validateModuleMessage(value), { ok: true });
    assert.equal(schema(value), true);
    assert.deepEqual(value, original);
  }
});

test("W4 shared Module execute retains optional and string deadlines", () => {
  for (const fields of [{}, { operationDeadline: "2026-10-25T03:00:00.000Z" },
    { operationDeadline: "2026-10-25T03:00:00.000Z", attemptDeadline: "2026-10-25T02:00:00.000Z" }]) {
    const value = { ...execute, ...fields };
    assert.deepEqual(validateModuleMessage(value), { ok: true });
    assert.equal(schema(value), true);
  }
});

test("W4 shared Module status retains absent and valid correlation identities", () => {
  for (const fields of [{}, { runtimeCorrelation: { traceId: "trace", spanId: "span" } }]) {
    const value = { ...status, ...fields };
    assert.deepEqual(validateModuleMessage(value), { ok: true });
    assert.equal(schema(value), true);
  }
});

test("W4 shared Module response preserves terminal outcome rules and rejects wrong optional shapes", () => {
  assert.deepEqual(validateModuleMessage({ ...response, final: true }), {
    ok: false, code: "MISSING_OUTCOME", message: "Final response requires outcome.",
  });
  assert.deepEqual(validateModuleMessage({ ...response, final: false, outcome: "other" }), {
    ok: false, code: "INVALID_OUTCOME", message: "Response outcome is invalid.",
  });
  for (const fields of [{ final: null }, { final: 0 }, { payload: null }, { payload: "wrong" }]) {
    const validation = validateModuleMessage({ ...response, ...fields });
    assert.equal(validation.ok, false);
    if (!validation.ok) assert.equal(validation.code, "INVALID_RESPONSE");
  }
});
