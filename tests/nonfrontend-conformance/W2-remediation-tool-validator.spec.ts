import assert from "node:assert/strict";
import test from "node:test";
import { LoopPluginRuntime } from "../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { LoopPlugin } from "../../src/agent/loop/plugins/protocol.js";
import type { PolicyFrame } from "../../src/agent/loop/plugins/internal.js";
import { assertPilotDeckToolResult, assertPilotDeckToolResults, type PilotDeckToolResult } from "../../src/tool/protocol/result.js";
import { applyTrustedPlanModeResults } from "../../src/agent/loop/plugins/builtin/hostAdapters.js";
import { createEnterPlanModeTool } from "../../src/tool/builtin/planMode.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";

function result(patch: Record<string, unknown> = {}): PilotDeckToolResult {
  return { type: "success", toolCallId: "c", toolName: "lookup", content: [{ type: "text", text: "ok" }],
    startedAt: "start", completedAt: "end", ...patch } as PilotDeckToolResult;
}

async function dispatch(results: unknown, original = [result()], generator = false) {
  let later = 0;
  const effect = { type: "toolResults", results };
  const hook = generator ? async function* () { yield effect; return {}; } : () => ({ effects: [effect] });
  const plugins = [
    { id: "boundary", apiVersion: 2, create: () => ({ hooks: { beforeToolCommit: hook } }) },
    { id: "later", apiVersion: 2, create: () => ({ order: { beforeToolCommit: { after: ["boundary"] } },
      hooks: { beforeToolCommit: () => { later++; return {}; } } }) },
  ] as unknown as LoopPlugin[];
  const runtime = new LoopPluginRuntime({ now: () => new Date(0), services: {} as never, options: [],
    emitStatus: async () => assert.fail("unexpected status") }, plugins);
  const frame: PolicyFrame = { input: { turn: { sessionId: "s", turnId: "t", messages: [] } }, messages: [], results: original };
  try {
    await runtime.initialize(frame.input);
    const stream = runtime.dispatch("beforeToolCommit", frame);
    while (true) {
      const next = await stream.next();
      if (next.done) return { outcome: next.value, frame, later };
      assert.fail("unexpected event");
    }
  } finally { await runtime.dispose(); }
}

test("W2 plugin result boundary rejects malformed payloads before either action or generator commits", async () => {
  const malformed: unknown[] = [undefined, null, {}, Array(1), [null],
    [result({ content: [{ type: "text", text: 1 }] })],
    [result({ supplementalMessages: [{ role: "user", content: Array(1) }] })],
    [result({ type: "error", error: { code: "unknown_code", message: "cancelled" } })],
    [result({ metadata: { returnedBytes: Number.MAX_SAFE_INTEGER + 1 } })],
  ];
  for (const generator of [false, true]) {
    for (const results of malformed) {
      const original = [result()];
      const { outcome, frame, later } = await dispatch(results, original, generator);
      assert.equal(outcome.type, "stop");
      if (outcome.type !== "stop") assert.fail("expected stop");
      assert.match(outcome.failure!.message, /Invalid plugin toolResults/);
      assert.equal(frame.results, original);
      assert.equal(later, 0);
    }
  }
});

test("W2 plugin result boundary retains identity order lifecycle and permission guards", async () => {
  for (const [results, original, message] of [
    [[result({ toolCallId: "other" })], [result()], /identities and order/],
    [[result({ metadata: { lifecycle: { decision: "stop" } } })], [result()], /lifecycle decisions/],
    [[result()], [result({ type: "error", error: { code: "permission_denied", message: "denied" } })], /permission decisions/],
  ] as const) {
    const { outcome, frame, later } = await dispatch([...results], [...original]);
    assert.equal(outcome.type, "stop");
    if (outcome.type !== "stop") assert.fail("expected stop");
    assert.match(outcome.failure!.message, message);
    assert.deepEqual(frame.results, original);
    assert.equal(later, 0);
  }
  const accepted = result({ toolName: "canonical_lookup", type: "error",
    error: { code: "result_unknown", message: "unknown", outcome: "result_unknown", cause: { mode: "opaque" } } });
  const { outcome, frame, later } = await dispatch([accepted]);
  assert.equal(outcome.type, "proceed");
  assert.deepEqual(frame.results, [accepted]);
  assert.equal(later, 1);
});

test("shared validator preserves opaque cyclic payloads and original plan authority", async () => {
  const cyclic: Record<string, unknown> = { mode: "opaque", bytes: -1 };
  cyclic.self = cyclic;
  const payload = result({ data: cyclic, content: [{ type: "json", value: undefined }], metadata: { extension: cyclic } });
  const batch = [payload];
  assertPilotDeckToolResults(batch, [{ id: "c" }]);
  assert.equal(batch[0], payload);
  assert.equal((payload as { data: unknown }).data, cyclic);
  for (const bytes of [0, Number.MAX_SAFE_INTEGER]) {
    assertPilotDeckToolResult(result({ content: [{ type: "pdf", mimeType: "application/pdf", data: "", bytes, pages: 0 }] }));
  }
  for (const bytes of [-1, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => assertPilotDeckToolResult(result({ content: [{ type: "pdf", mimeType: "application/pdf", data: "", bytes }] })), /Invalid/);
  }
  const permissionContext = createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false });
  const config = { permissionMode: "default", permissionContext } as AgentRuntimeConfig;
  const enter = await createEnterPlanModeTool().execute({}, { cwd: "/tmp", sessionId: "s", turnId: "t", permissionMode: "default", permissionContext } as never);
  const trusted = result({ data: enter.data });
  assertPilotDeckToolResults([trusted], [{ id: "c" }]);
  assert.deepEqual(applyTrustedPlanModeResults(config, [trusted]), ["plan"]);
  assert.deepEqual(applyTrustedPlanModeResults(config, [trusted]), []);
});
