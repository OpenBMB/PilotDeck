import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { LifecycleRuntime } from "../../src/lifecycle/runtime/LifecycleRuntime.js";
import { emptyLifecycleDispatchResult, type LifecycleDispatchInput, type LifecycleDispatchResult } from "../../src/lifecycle/protocol/payloads.js";
import { PermissionRuntime } from "../../src/permission/decision/PermissionRuntime.js";
import type { PermissionDecisionPort } from "../../src/permission/PermissionDecisionPort.js";
import type { PermissionDecision } from "../../src/permission/protocol/types.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

function context(cwd = tmpdir()): PilotDeckToolRuntimeContext {
  return {
    sessionId: "d-session", turnId: "d-turn", cwd, permissionMode: "default",
    permissionContext: {
      mode: "default", rules: { allow: [], deny: [], ask: [] }, cwd,
      additionalWorkingDirectories: [], canPrompt: true, bypassAvailable: false,
    },
  };
}

function tool(execute: PilotDeckToolDefinition["execute"]): PilotDeckToolDefinition {
  return {
    name: "d_effect", description: "D execution fixture", kind: "custom",
    inputSchema: { type: "object" }, isReadOnly: () => false,
    isConcurrencySafe: () => false, execute,
  };
}

function runtime(definition: PilotDeckToolDefinition, permission: PermissionDecisionPort, lifecycle?: LifecycleRuntime) {
  const registry = new ToolRegistry();
  registry.register(definition);
  return new ToolRuntime(registry, permission, lifecycle);
}

const allow: PermissionDecision = { type: "allow", reason: { type: "runtime", message: "allowed" } };

test("cancellation while awaiting permission rejects a late allow before execution", async () => {
  let finish!: (decision: PermissionDecision) => void;
  let entered!: () => void;
  const deciding = new Promise<void>((resolve) => { entered = resolve; });
  const permission: PermissionDecisionPort = {
    decide: () => { entered(); return new Promise((resolve) => { finish = resolve; }); },
  };
  let executions = 0;
  const definition = tool(async () => { executions++; return { content: [] }; });
  const controller = new AbortController();
  const pending = runtime(definition, permission).execute(
    { id: "late-allow", name: definition.name, input: {} },
    { ...context(), abortSignal: controller.signal },
  );
  await deciding;
  controller.abort(new Error("connection closed"));
  finish(allow);
  finish(allow);
  const result = await pending;
  assert.equal(result.type, "error");
  if (result.type === "error") assert.equal(result.error.code, "tool_aborted");
  assert.equal(executions, 0);
});

test("permission outcomes are consumed once and only allow executes", async () => {
  const reason = { type: "runtime" as const, message: "fixture" };
  const decisions: PermissionDecision[] = [
    allow,
    { type: "deny", reason, message: "denied" },
    { type: "cancel", reason, message: "timed out" },
    { type: "ask", reason, request: { toolCallId: "ask", toolName: "d_effect", inputSummary: "fixture", reason, options: [] } },
  ];
  for (const decision of decisions) {
    let executions = 0;
    let permissionCalls = 0;
    let completions = 0;
    const definition = tool(async () => { executions++; return { content: [] }; });
    const result = await runtime(definition, { decide: async () => { permissionCalls++; return decision; } }).execute(
      { id: decision.type, name: definition.name, input: {} },
      { ...context(), auditRecorder: { recordTool() {}, recordPermission() { completions++; } } },
    );
    assert.equal(result.type, decision.type === "allow" ? "success" : "error");
    assert.equal(executions, decision.type === "allow" ? 1 : 0);
    assert.equal(permissionCalls, 1);
    assert.equal(completions, 1);
  }
});

test("a late PermissionRequest hook allow cannot revive a cancelled execution", async () => {
  let finish!: (result: LifecycleDispatchResult) => void;
  let entered!: () => void;
  const requested = new Promise<void>((resolve) => { entered = resolve; });
  class WaitingLifecycle extends LifecycleRuntime {
    override async dispatch(input: LifecycleDispatchInput): Promise<LifecycleDispatchResult> {
      if (input.event !== "PermissionRequest") return emptyLifecycleDispatchResult();
      entered();
      return new Promise((resolve) => { finish = resolve; });
    }
  }
  let executions = 0;
  const definition = tool(async () => { executions++; return { content: [] }; });
  const lifecycle = new WaitingLifecycle();
  const controller = new AbortController();
  try {
    const pending = runtime(definition, new PermissionRuntime(), lifecycle).execute(
      { id: "late-hook", name: definition.name, input: {} },
      { ...context(), abortSignal: controller.signal },
    );
    await requested;
    controller.abort();
    finish({ ...emptyLifecycleDispatchResult(), effects: [
      { type: "permission_request_result", result: { behavior: "allow" } },
    ] });
    const result = await pending;
    assert.equal(result.type, "error");
    if (result.type === "error") assert.equal(result.error.code, "tool_aborted");
    assert.equal(executions, 0);
  } finally {
    await lifecycle.dispose();
  }
});

test("PermissionRuntime fails closed when an ask cannot be presented", async () => {
  const definition = tool(async () => { throw new Error("must not execute"); });
  const runtimeContext = context();
  runtimeContext.permissionContext.canPrompt = false;
  const result = await runtime(definition, new PermissionRuntime()).execute(
    { id: "no-prompt", name: definition.name, input: {} }, runtimeContext,
  );
  assert.equal(result.type, "error");
  if (result.type === "error") assert.equal(result.error.code, "permission_required");
});

class FailingPostLifecycle extends LifecycleRuntime {
  override async dispatch(input: LifecycleDispatchInput) {
    if (input.event === "PostToolUse") throw new Error("post observer unavailable");
    return emptyLifecycleDispatchResult();
  }
}

test("a real file effect retains its raw success after cancellation and post-execution failure", async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-d-tool-"));
  const controller = new AbortController();
  let executions = 0;
  let audits = 0;
  const definition = tool(async () => {
    executions++;
    await writeFile(join(root, "effect"), "committed");
    controller.abort();
    return { content: [{ type: "text", text: "raw success" }], data: { committed: true } };
  });
  const lifecycle = new FailingPostLifecycle();
  try {
    const result = await runtime(definition, { decide: async () => allow }, lifecycle).execute(
      { id: "effect", name: definition.name, input: {} },
      { ...context(root), abortSignal: controller.signal, auditRecorder: {
        recordPermission() {},
        recordTool() { audits++; throw new Error("audit unavailable"); },
      } },
    );
    assert.equal(result.type, "success");
    assert.deepEqual(result.content, [{ type: "text", text: "raw success" }]);
    assert.deepEqual(result.data, { committed: true });
    assert.equal(await readFile(join(root, "effect"), "utf8"), "committed");
    assert.equal(executions, 1);
    assert.equal(audits, 1);
    assert.deepEqual(result.metadata?.runtimeDiagnostics, [
      { code: "post_execution_failed", error: "post observer unavailable" },
      { code: "tool_audit_failed", error: "audit unavailable" },
    ]);
  } finally {
    await lifecycle.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
