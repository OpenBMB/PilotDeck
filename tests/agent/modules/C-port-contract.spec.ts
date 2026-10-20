import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { PermissionRuntime } from "../../../src/permission/decision/PermissionRuntime.js";
import type { PermissionDecisionPort } from "../../../src/permission/PermissionDecisionPort.js";
import { ToolRuntime } from "../../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { SequentialToolScheduler } from "../../../src/tool/scheduler/SequentialToolScheduler.js";
import { createToolSchedulerPort } from "../../../src/agent/modules/capability/toolSchedulerAdapter.js";
import { createHostCapabilityToolPort } from "../../../src/agent/modules/capability/hostToolPort.js";
import { createNodeExecutionWorkspacePort } from "../../../src/tool/execution-world/NodeExecutionWorkspacePort.js";
import { createNodeFsPort } from "../../../src/tool/execution-world/NodeFsPort.js";
import { createNodeSandboxedFsPort } from "../../../src/tool/execution-world/SandboxedFsPort.js";
import type { ExecutionWorkspacePort } from "../../../src/tool/execution-world/ExecutionWorkspacePort.js";
import type { ToolPort } from "../../../src/agent/modules/protocol.js";
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../../../src/tool/protocol/types.js";

const context: PilotDeckToolRuntimeContext = {
  sessionId: "session", turnId: "turn", cwd: "/tmp", permissionMode: "default",
  permissionContext: { mode: "default", cwd: "/tmp", rules: { allow: [], deny: [], ask: [] },
    additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false },
};
const tool: PilotDeckToolDefinition = { name: "lookup", description: "lookup", kind: "custom",
  inputSchema: { type: "object", properties: { value: { type: "string" } }, required: ["value"] },
  isReadOnly: () => true, isConcurrencySafe: () => true,
  execute: async input => ({ content: [{ type: "text", text: String((input as { value: string }).value) }] }) };

for (const [name, factory] of Object.entries<() => PermissionDecisionPort>({
  native: () => new PermissionRuntime(),
  substitute: () => ({ decide: async defined => defined.isReadOnly({})
    ? { type: "allow", reason: { type: "runtime", message: "read permitted" } }
    : { type: "deny", reason: { type: "runtime", message: "prompt unavailable" }, message: "prompt unavailable" } }),
})) {
  test(`C permission contract: ${name} gates the unchanged ToolRuntime caller`, async () => {
    let effects = 0;
    const registry = new ToolRegistry();
    registry.register({ ...tool, execute: async () => { effects++; return { content: [] }; } });
    registry.register({ ...tool, name: "write", isReadOnly: () => false,
      execute: async () => { effects++; return { content: [] }; } });
    const caller = new ToolRuntime(registry, factory());
    assert.equal((await caller.execute({ id: "read", name: "lookup", input: { value: "a" } }, context)).type, "success");
    assert.equal((await caller.execute({ id: "write", name: "write", input: { value: "a" } }, context)).type, "error");
    assert.equal(effects, 1);
  });
}

for (const name of ["native", "module-substitute"] as const) {
  test(`C tool port contract: ${name} preserves call identity and original result order`, async () => {
    const registry = new ToolRegistry();
    registry.register(tool);
    const native = createToolSchedulerPort(registry, new SequentialToolScheduler(new ToolRuntime(registry, new PermissionRuntime())));
    const port: ToolPort = name === "native" ? native : createHostCapabilityToolPort(async request => {
      const calls = request.payload.calls as Array<{ toolCallId: string; name: string; arguments: unknown }>;
      const results = await native.executeAll(calls.map(call => ({ id: call.toolCallId, name: call.name, input: call.arguments })), context,
        { sessionId: "session", turnId: "turn", runId: "run" });
      return { kind: "response", messageId: "response", inReplyTo: request.requestId, ok: true, payload: { results } };
    }, { tools: [tool], methods: ["execute_batch"] });
    const call = async (selected: ToolPort) => selected.executeAll([
      { id: "first", name: "lookup", input: { value: "a" } }, { id: "second", name: "lookup", input: { value: "b" } },
    ], context, { sessionId: "session", turnId: "turn", runId: "run" });
    const results = await call(port);
    assert.deepEqual(results.map(result => result.toolCallId), ["first", "second"]);
    assert.deepEqual(results.map(result => result.content), [[{ type: "text", text: "a" }], [{ type: "text", text: "b" }]]);
    assert.deepEqual(results.map(result => result.type), ["success", "success"]);
  });
}

function memoryWorkspacePort(): ExecutionWorkspacePort {
  let sequence = 0;
  return { create: async (options = {}) => {
    options.signal?.throwIfAborted();
    const root = `/memory/execution-${++sequence}`;
    let closed = false;
    return { root, writeText: async relative => {
      if (closed) throw new Error("Execution workspace is cleaned");
      const target = path.resolve(root, relative);
      if (!relative || path.isAbsolute(relative) || !target.startsWith(`${root}/`)) throw new Error("Invalid execution path");
      return target;
    }, cleanup: async () => { closed = true; } };
  } };
}

for (const [name, factory] of Object.entries<() => ExecutionWorkspacePort>({ native: createNodeExecutionWorkspacePort, substitute: memoryWorkspacePort })) {
  test(`C workspace contract: ${name} isolates instances, confines writes, cancels creation and cleans idempotently`, async () => {
    const provider = factory();
    const one = await provider.create();
    const two = await provider.create();
    try {
      assert.notEqual(one.root, two.root);
      assert.equal(await one.writeText("script.txt", "value"), path.join(one.root, "script.txt"));
      await assert.rejects(one.writeText("../escape", "value"));
      await one.cleanup();
      await one.cleanup();
      await assert.rejects(one.writeText("late.txt", "value"));
      assert.equal(await two.writeText("independent.txt", "value"), path.join(two.root, "independent.txt"));
      await assert.rejects(provider.create({ signal: AbortSignal.abort() }));
    } finally { await Promise.all([one.cleanup(), two.cleanup()]); }
  });
}

test("C filesystem: workspace confinement rejects a symlink to another root", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "C-world-"));
  const outside = await mkdtemp(path.join(tmpdir(), "C-outside-"));
  try {
    await symlink(outside, path.join(root, "linked"));
    await writeFile(path.join(outside, "original.txt"), "original");
    const fs = createNodeSandboxedFsPort({ fs: createNodeFsPort(), sandboxMode: "workspace-write", workspaceRoot: root });
    await assert.rejects(fs.writeText(path.join(root, "linked", "original.txt"), "changed", { allowOverwrite: true }));
    assert.equal(await readFile(path.join(outside, "original.txt"), "utf8"), "original");
  } finally { await Promise.all([rm(root, { recursive: true, force: true }), rm(outside, { recursive: true, force: true })]); }
});
