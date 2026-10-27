import assert from "node:assert/strict";
import test from "node:test";
import { PILOTDECK_TOOL_ERROR_CODES } from "../../src/tool/protocol/errors.js";
import { assertPilotDeckToolResultProjection, isPilotDeckToolResultProjection } from "../../src/tool/protocol/projectedResult.js";
import { isPilotDeckToolResultContent } from "../../src/tool/protocol/result.js";
import type { PilotDeckToolResultProjection } from "../../src/tool/protocol/projectedResult.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

type WireProjection = Extract<GatewayEvent, { type: "tool_call_finished" }>;
type Assert<T extends true> = T;
type ProjectionFitsExistingWire = Assert<PilotDeckToolResultProjection extends WireProjection ? true : false>;
type ExistingFieldsFitProjection = Assert<Omit<Pick<WireProjection, keyof PilotDeckToolResultProjection>, "errorCode"> extends Omit<PilotDeckToolResultProjection, "errorCode"> ? true : false>;

const minimal = { type: "tool_call_finished", toolCallId: "call", ok: true };

test("projection accepts minimal existing success/failure without full result fields", () => {
  for (const ok of [true, false]) assertPilotDeckToolResultProjection({ ...minimal, ok });
  for (const errorCode of PILOTDECK_TOOL_ERROR_CODES) {
    assertPilotDeckToolResultProjection({ ...minimal, ok: false, errorCode });
  }
  assertPilotDeckToolResultProjection({ ...minimal, toolCallId: "", errorCode: "tool_timeout" });
});

test("projection validates without cloning or changing opaque data and envelope extensions", () => {
  const opaque = { nested: [null, { future: true }], arbitrary: undefined };
  const value = { ...minimal, resultPreview: "", resultLineCount: 0, resultBytes: Number.MAX_SAFE_INTEGER,
    toolName: "canonical", resultPath: "", images: [{ mimeType: "image/png", data: "AA==", bytes: 0, detail: "auto" }],
    data: opaque, sessionId: "s", runId: "r", sequence: 2, future: opaque };
  const before = structuredClone(value);
  assertPilotDeckToolResultProjection(value);
  assert.equal(value.data, opaque);
  assert.deepEqual(value, before);
  assertPilotDeckToolResultProjection({ ...minimal, images: [], resultPreview: undefined, data: undefined });
});

test("projection and full result share image bytes and detail rules", () => {
  for (const detail of [undefined, "auto", "low", "high", "future", null]) {
    for (const bytes of [undefined, 0, 1, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      const image = { mimeType: "image/png", data: "AA==", bytes, detail };
      assert.equal(isPilotDeckToolResultProjection({ ...minimal, images: [image] }),
        isPilotDeckToolResultContent({ type: "image", ...image }));
    }
  }
});

test("projection rejects malformed required and known optional fields", () => {
  const malformed: unknown[] = [null, [], {}, { ...minimal, type: "tool.completed" }, { ...minimal, toolCallId: 1 },
    { ...minimal, ok: "false" }, { ...minimal, errorCode: "future_code" }, { ...minimal, errorCode: null },
    { ...minimal, resultPreview: 1 }, { ...minimal, toolName: null }, { ...minimal, resultPath: [] },
    ...["resultLineCount", "resultBytes"].flatMap(key => [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "1", null]
      .map(value => ({ ...minimal, [key]: value }))),
    ...[null, [], "x", 1].map(data => ({ ...minimal, data })),
    ...[null, {}, [null], [{ mimeType: "image/png" }], new Array(1)].map(images => ({ ...minimal, images }))];
  for (const value of malformed) {
    assert.equal(isPilotDeckToolResultProjection(value), false);
    assert.throws(() => assertPilotDeckToolResultProjection(value), /Invalid tool result projection payload/);
  }
});
