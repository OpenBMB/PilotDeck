import assert from "node:assert/strict";
import test from "node:test";
import { acceptsFormDialogAnswer, validateFormDialogSchema, FORM_DIALOG_DRAFT_2020_12 } from "../../src/tool/dialog/FormDialogSchema.js";

test("W3 schema review records the legacy pattern/additional-properties divergence for contract decision", () => {
  const schema = { type: "object", patternProperties: { "^env_": { type: "integer" } }, additionalProperties: false };
  const legacy = validateFormDialogSchema(schema);
  const draft = validateFormDialogSchema({ ...schema, $schema: FORM_DIALOG_DRAFT_2020_12 });
  assert.equal(legacy.ok, true); assert.equal(draft.ok, true);
  if (!legacy.ok || !draft.ok) return;
  assert.equal(acceptsFormDialogAnswer(legacy.schema, { env_count: 1 }), false);
  assert.equal(acceptsFormDialogAnswer(draft.schema, { env_count: 1 }), true);
  assert.equal(acceptsFormDialogAnswer(draft.schema, { env_count: "invalid" }), false);
  assert.equal(acceptsFormDialogAnswer(draft.schema, { other: 1 }), false);
});

test("W3 schema review rejects external refs, invalid schema versions, cycles and excessive size", () => {
  assert.equal(validateFormDialogSchema({ type: "object", $schema: FORM_DIALOG_DRAFT_2020_12,
    properties: { value: { $ref: "https://fixture.invalid/schema" } } }).ok, false);
  assert.equal(validateFormDialogSchema({ type: "object", $schema: "unknown" }).ok, false);
  assert.equal(validateFormDialogSchema({ type: "object", description: "x".repeat(70_000) }).ok, false);
  const cycle: Record<string, unknown> = { type: "object" }; cycle.properties = { self: cycle };
  assert.equal(validateFormDialogSchema(cycle).ok, false);
  const shared = { type: "string" };
  assert.equal(validateFormDialogSchema({ type: "object", properties: { first: shared, second: shared } }).ok, true);
  let deep: Record<string, unknown> = {};
  for (let index = 0; index < 1000; index++) deep = { nested: deep };
  assert.equal(validateFormDialogSchema({ type: "object", default: deep }).ok, false);
});
