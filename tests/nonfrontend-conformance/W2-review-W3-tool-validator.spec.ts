import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import ts from "typescript";
import { PILOTDECK_TOOL_ERROR_CODES, isPilotDeckToolError } from "../../src/tool/protocol/errors.js";
import { assertPilotDeckToolContextOptions } from "../../src/tool/protocol/types.js";
import { PERMISSION_MODES } from "../../src/permission/protocol/types.js";
import { AGENT_RUN_MODES } from "../../src/agent/protocol/input.js";

test("W3 shared vocabulary exactly matches the original error union without a reviewer code list", () => {
  const source = execFileSync("git", ["show", "e30d6bd77340af4a4d5dabc92392d879ecaf1ece:src/tool/protocol/errors.ts"], { encoding: "utf8" });
  const ast = ts.createSourceFile("errors.ts", source, ts.ScriptTarget.Latest, true);
  const declaration = ast.statements.find((node): node is ts.TypeAliasDeclaration =>
    ts.isTypeAliasDeclaration(node) && node.name.text === "PilotDeckToolErrorCode");
  assert.ok(declaration && ts.isUnionTypeNode(declaration.type));
  const original = declaration.type.types.map(node => {
    assert.ok(ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal));
    return node.literal.text;
  });
  assert.equal(original.length, 18);
  assert.deepEqual([...PILOTDECK_TOOL_ERROR_CODES], original);
  for (const code of original) {
    const cause: Record<string, unknown> = {};
    cause.self = cause;
    assert.equal(isPilotDeckToolError({ code, message: "", cause, details: { extension: cause }, outcome: "result_unknown" }), true);
    assert.equal(isPilotDeckToolError({ code: `${code}_unknown`, message: "" }), false);
    assert.equal(isPilotDeckToolError({ code, message: "", outcome: "success" }), false);
  }
});

test("W3 context options share original mode vocabularies and retain safe negative byte opt-out", () => {
  for (const permissionMode of PERMISSION_MODES) {
    for (const nestedMode of PERMISSION_MODES) {
      for (const runMode of [undefined, ...AGENT_RUN_MODES]) {
        for (const maxResultBytes of [undefined, -Number.MAX_SAFE_INTEGER, -1, 0, Number.MAX_SAFE_INTEGER]) {
          assertPilotDeckToolContextOptions({ permissionMode, permissionContext: { mode: nestedMode }, runMode, maxResultBytes });
        }
      }
    }
  }
  const valid = { permissionMode: "default", permissionContext: { mode: "default" } };
  for (const maxResultBytes of [null, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1, "1"]) {
    assert.throws(() => assertPilotDeckToolContextOptions({ ...valid, maxResultBytes }), /Invalid/);
  }
  for (const permissionMode of [null, "DEFAULT", "", 1]) {
    assert.throws(() => assertPilotDeckToolContextOptions({ ...valid, permissionMode }), /Invalid/);
  }
});
