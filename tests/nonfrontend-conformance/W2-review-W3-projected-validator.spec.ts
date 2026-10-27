import assert from "node:assert/strict";
import test from "node:test";
import fs from "./W2-history-archive-fs.mjs";
import vm from "node:vm";
import ts from "typescript";
import { PILOTDECK_TOOL_ERROR_CODES, isPilotDeckToolError } from "../../src/tool/protocol/errors.js";
import { assertPilotDeckToolResultProjection, isPilotDeckToolResultProjection } from "../../src/tool/protocol/projectedResult.js";
import { isToolResultCount, isToolResultImage } from "../../src/tool/protocol/resultFields.js";
import { isPilotDeckToolResult, isPilotDeckToolResultContent } from "../../src/tool/protocol/result.js";
import { assertPilotDeckToolResultProjection as publicAssert, isPilotDeckToolResultProjection as publicPredicate } from "../../src/tool/index.js";

const minimal = { type: "tool_call_finished", toolCallId: "", ok: false };

test("W2 projection review preserves minimal terminals and opaque frozen cyclic data without full reconstruction", () => {
  const data: Record<string, unknown> = { nested: [undefined, -1, "future"], invalidFullFields: { content: null, startedAt: false } };
  data.self = data;
  Object.freeze(data);
  for (const ok of [false, true]) {
    for (const errorCode of [undefined, ...PILOTDECK_TOOL_ERROR_CODES]) {
      const payload = Object.freeze({ ...minimal, ok, errorCode, data, images: Object.freeze([]),
        resultBytes: 0, resultLineCount: Number.MAX_SAFE_INTEGER, sessionId: null, runId: 1, sequence: "opaque-envelope" });
      assert.equal(isPilotDeckToolResultProjection(payload), true);
      assertPilotDeckToolResultProjection(payload);
      assert.equal(payload.data, data);
      assert.equal(payload.data.self, data);
      assert.equal("content" in payload, false);
      assert.equal("toolName" in payload, false);
      assert.equal("startedAt" in payload, false);
      assert.equal("completedAt" in payload, false);
      assert.equal(isPilotDeckToolResult(payload), false);
    }
  }
  assert.equal(publicAssert, assertPilotDeckToolResultProjection);
  assert.equal(publicPredicate, isPilotDeckToolResultProjection);
});

test("W2 projection review rejects malformed known fields including nested holes without touching opaque values", () => {
  const invalid: unknown[] = [undefined, null, [], true, 1, "terminal", {},
    { ...minimal, type: "tool.failed" }, { ...minimal, toolCallId: null }, { ...minimal, ok: 0 },
    { ...minimal, errorCode: "TOOL_TIMEOUT" }, { ...minimal, errorCode: "future" }];
  for (const key of ["resultPreview", "toolName", "resultPath"]) {
    for (const value of [null, false, [], {}, 1]) invalid.push({ ...minimal, [key]: value });
  }
  for (const key of ["resultBytes", "resultLineCount"]) {
    for (const value of [null, false, "0", -1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) invalid.push({ ...minimal, [key]: value });
  }
  for (const data of [null, [], "", 0, false]) invalid.push({ ...minimal, data });
  for (const images of [null, {}, new Array(1), [undefined], [null], [[]],
    [{ mimeType: "", data: "", detail: "HIGH" }], [{ mimeType: "", data: "", bytes: -1 }]]) invalid.push({ ...minimal, images });
  for (const payload of invalid) {
    assert.equal(isPilotDeckToolResultProjection(payload), false);
    assert.throws(() => assertPilotDeckToolResultProjection(payload), { message: "Invalid tool result projection payload." });
  }
  const opaque = Object.create(null);
  Object.defineProperty(opaque, "unread", { get() { assert.fail("opaque values must not be inspected"); }, enumerable: true });
  assertPilotDeckToolResultProjection({ ...minimal, data: opaque, images: [{ mimeType: "", data: "", extension: opaque }], future: opaque });
});

test("W2 extraction review differentially matches original full result image and count predicates", () => {
  const file = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation/review-w3-lsp-scope0303-02/candidate/src/tool/protocol/result.ts";
  const source = fs.readFileSync(file, "utf8");
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const names = new Set(["isRecord", "isByteCount", "isPilotDeckToolResultContent", "isPilotDeckToolResult"]);
  const functions = ast.statements.filter(node => ts.isFunctionDeclaration(node) && node.name && names.has(node.name.text));
  assert.equal(functions.length, 4, "fixed pre-extraction source retains original predicates");
  const selected = functions.map(node => node.getText(ast).replace(/^export\s+/, "")).join("\n");
  const javascript = ts.transpileModule(selected, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  const original = vm.runInNewContext(javascript + "\n({ isByteCount, isPilotDeckToolResultContent, isPilotDeckToolResult })", { isPilotDeckToolError });
  const counts = [undefined, null, false, "0", -0, 0, 1, -1, 0.1, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1];
  for (const count of counts) assert.equal(isToolResultCount(count), original.isByteCount(count));
  for (const bytes of counts) {
    for (const detail of [undefined, null, "auto", "low", "high", "future", 1]) {
      const image = { mimeType: "not-parsed", data: "not-base64", bytes, detail, extension: { opaque: true } };
      const content = { type: "image", ...image };
      const expected = original.isPilotDeckToolResultContent(content);
      assert.equal(isToolResultImage(image), expected);
      assert.equal(isPilotDeckToolResultContent(content), expected);
      assert.equal(isPilotDeckToolResultProjection({ ...minimal, images: [image] }), expected);
      for (const field of ["originalBytes", "returnedBytes"]) {
        const full = { type: "success", toolCallId: "call", toolName: "tool", content: [], startedAt: "", completedAt: "", metadata: { [field]: bytes } };
        assert.equal(isPilotDeckToolResult(full), original.isPilotDeckToolResult(full));
      }
      const pdf = { type: "pdf", mimeType: "application/pdf", data: "", bytes, pages: bytes };
      assert.equal(isPilotDeckToolResultContent(pdf), original.isPilotDeckToolResultContent(pdf));
    }
  }
  for (const value of [null, [], {}, { type: "text", text: "" }, { type: "json", value: undefined }, { type: "json" }, { type: "file", path: "" }, { type: "audio", data: "" }]) {
    assert.equal(isPilotDeckToolResultContent(value), original.isPilotDeckToolResultContent(value));
  }
});
