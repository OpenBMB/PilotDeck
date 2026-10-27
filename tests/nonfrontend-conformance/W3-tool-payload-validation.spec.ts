import assert from "node:assert/strict";
import test from "node:test";
import { createHostCapabilityToolPort, createPermissionAwareToolPort } from "../../src/agent/modules/capability/hostToolPort.js";
import { createToolSchedulerPort } from "../../src/agent/modules/capability/toolSchedulerAdapter.js";
import type { PilotDeckToolResult } from "../../src/tool/protocol/result.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";
import {
  ToolRegistry, ToolRuntime, SequentialToolScheduler,
  PILOTDECK_TOOL_ERROR_CODES, assertPilotDeckToolResult, assertPilotDeckToolResults,
  assertPilotDeckToolContextOptions, isPilotDeckToolErrorCode, isPilotDeckToolError,
  isPilotDeckToolResult, isPilotDeckToolResultContent,
} from "../../src/tool/index.js";
import { PermissionRuntime } from "../../src/permission/index.js";

const context: PilotDeckToolRuntimeContext = {
  sessionId: "s", turnId: "t", cwd: "/tmp", permissionMode: "default",
  permissionContext: { mode: "default", rules: { allow: [], deny: [], ask: [] }, cwd: "/tmp",
    additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false },
};
const execution = { sessionId: "s", turnId: "t", runId: "r" };
const calls = [{ id: "c", name: "lookup", input: {} }];
function result(patch: Record<string, unknown> = {}): PilotDeckToolResult {
  return { type: "success", toolCallId: "c", toolName: "lookup", startedAt: "now", completedAt: "now",
    content: [{ type: "text", text: "ok" }], ...patch } as PilotDeckToolResult;
}

const invalid = [
  { type: "invented" }, { toolCallId: "other" }, { toolName: 4 }, { startedAt: 4 },
  { content: [{ type: "audio", data: "x" }] }, { content: [{ type: "text", text: 1 }] },
  { content: [{ type: "json" }] }, { content: [{ type: "file", path: 3 }] },
  { content: [{ type: "image", data: "x", mimeType: "image/png", detail: "invented" }] },
  ...[-1, NaN, Infinity, 0.5, "4"].map(bytes => ({ content: [{ type: "image", data: "x", mimeType: "image/png", bytes }] })),
  { content: [{ type: "pdf", data: "x", mimeType: "text/plain", bytes: 1 }] },
  { supplementalMessages: [{ role: "assistant", content: [] }] },
  { supplementalMessages: [{ role: "user", content: [{ type: "text", text: 1 }] }] },
  { supplementalMessages: [{ role: "user", content: [], isMeta: "yes" }] },
  { metadata: { returnedBytes: -1 } }, { metadata: [] },
  { content: Array(1) }, { supplementalMessages: Array(1) },
  { type: "error", error: { code: "invented", message: "cancelled" } },
  { type: "error", error: { code: "tool_timeout", message: "failed", outcome: "invented" } },
  { type: "error", error: { code: "tool_timeout", message: 1 } },
  { type: "error", error: { code: "tool_timeout", message: "failed", details: [] } },
];

test("shared public validators accept the existing vocabulary and preserve opaque data", () => {
  const content = [
    { type: "text", text: "ok" }, { type: "json", value: { arbitrary: true } },
    { type: "image", mimeType: "image/png", data: "AA==", bytes: 1, detail: "high" },
    { type: "pdf", mimeType: "application/pdf", data: "AA==", bytes: 1, pages: 1 },
    { type: "file", path: "/tmp/test", mimeType: "text/plain", description: "file" },
  ];
  const payload = result({ content, data: { code: "opaque", mode: "opaque", bytes: -3 },
    metadata: { originalBytes: 1, returnedBytes: 0, truncated: true, persistedPath: "/tmp/out", extension: "opaque" },
    supplementalMessages: [{ role: "user", content, isMeta: true }] });
  assert.equal(isPilotDeckToolResult(payload), true);
  assert.ok(content.every(isPilotDeckToolResultContent));
  assertPilotDeckToolResult(payload, calls[0]);
  assertPilotDeckToolResults([payload], calls);
  assert.throws(() => assertPilotDeckToolResults([], calls), /one result/);
  assert.throws(() => assertPilotDeckToolResults(Array(1), calls), /Invalid/);
  assert.equal(isPilotDeckToolErrorCode("invented"), false);
  for (const code of PILOTDECK_TOOL_ERROR_CODES) {
    const error = { code, message: "failure", ...(code === "result_unknown" ? { outcome: "result_unknown" } : {}) };
    assert.equal(isPilotDeckToolErrorCode(code), true);
    assert.equal(isPilotDeckToolError(error), true);
    assertPilotDeckToolResult(result({ type: "error", error }), calls[0]);
  }
  for (const permissionMode of ["default", "plan", "bypassPermissions"]) {
    for (const runMode of [undefined, "agent", "plan", "ask"]) {
      assertPilotDeckToolContextOptions({ ...context, permissionMode, runMode, maxResultBytes: -1,
        permissionContext: { ...context.permissionContext, mode: permissionMode } });
    }
  }
});

test("native ToolRuntime alias execution retains canonical result names through validation", async () => {
  const registry = new ToolRegistry();
  registry.register({ name: "lookup", aliases: ["lookup_alias"], kind: "custom", description: "lookup",
    inputSchema: { type: "object" }, isReadOnly: () => true, isConcurrencySafe: () => true,
    execute: async () => ({ content: [{ type: "text", text: "found" }] }) });
  const port = createToolSchedulerPort(registry, new SequentialToolScheduler(new ToolRuntime(registry, new PermissionRuntime())));
  const [output] = await port.executeAll([{ ...calls[0], name: "lookup_alias" }], context, execution);
  assert.equal(output?.toolName, "lookup");
  assert.equal(output?.toolCallId, "c");
  assert.equal(output?.type, "success");
});

test("permission ToolPort validates delegated and authorization results using the shared boundary", async () => {
  const malformed = result({ content: [{ type: "text", text: 1 }] });
  for (const deny of [false, true]) {
    let invoked = 0;
    const port = createPermissionAwareToolPort({ list: () => [], executeAll: async () => { invoked++; return [malformed]; } },
      { authorization: { authorize: async call => deny ? { result: malformed } : { call } } });
    await assert.rejects(port.executeAll(calls, context, execution), /Invalid/);
    assert.equal(invoked, deny ? 0 : 1);
  }
});

for (const mode of ["unary", "batch", "native"] as const) {
  test(`${mode} ToolPort accepts valid payloads without changing their identity`, async () => {
    const payload = result({ toolName: "canonical_lookup", type: "error",
      error: { code: "result_unknown", message: "unknown", outcome: "result_unknown" } });
    const port = mode === "native"
      ? createToolSchedulerPort({ list: () => [] }, { executeAll: async () => [payload] })
      : createHostCapabilityToolPort(async () => ({ kind: "response", ok: true,
        payload: mode === "batch" ? { results: [payload] } : payload }) as never,
      { methods: mode === "batch" ? ["execute_batch"] : [] });
    assert.equal((await port.executeAll(calls, { ...context, maxResultBytes: -1 }, execution))[0], payload);
  });
  test(`${mode} ToolPort rejects nested malformed payloads before accepting results`, async () => {
    let aborted = 0;
    for (const patch of invalid) {
      const payload = result(patch);
      const port = mode === "native"
        ? createToolSchedulerPort({ list: () => [] }, { executeAll: async () => [payload] })
        : createHostCapabilityToolPort(async () => ({ kind: "response", ok: true,
          payload: mode === "batch" ? { results: [payload] } : payload }) as never,
        { methods: mode === "batch" ? ["execute_batch"] : [], onAbort: () => { aborted++; } });
      await assert.rejects(port.executeAll(calls, context, execution), /invalid|match/i, JSON.stringify(patch));
    }
    assert.equal(aborted, 0, "malformed business errors cannot masquerade as cancellation");
  });
  test(`${mode} ToolPort rejects unknown modes and invalid byte budgets before dispatch`, async () => {
    let invoked = 0;
    const payload = result();
    const port = mode === "native"
      ? createToolSchedulerPort({ list: () => [] }, { executeAll: async () => { invoked++; return [payload]; } })
      : createHostCapabilityToolPort(async () => { invoked++; return { kind: "response", ok: true,
        payload: mode === "batch" ? { results: [payload] } : payload } as never; },
      { methods: mode === "batch" ? ["execute_batch"] : [] });
    for (const patch of [{ permissionMode: "invented" }, { runMode: "invented" },
      { permissionContext: { ...context.permissionContext, mode: "invented" } },
      ...[NaN, Infinity, 0.5, "4"].map(maxResultBytes => ({ maxResultBytes }))]) {
      await assert.rejects(port.executeAll(calls, { ...context, ...patch } as PilotDeckToolRuntimeContext, execution), /invalid/i);
    }
    assert.equal(invoked, 0);
  });
}
