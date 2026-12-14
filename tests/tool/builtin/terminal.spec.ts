import assert from "node:assert/strict";
import test, { before } from "node:test";
import { PersistentTerminalRuntime } from "../../../src/runtime/terminal/PersistentTerminalRuntime.js";
import { createTerminalTool } from "../../../src/tool/builtin/terminal.js";
import { createBuiltinRegistry } from "../../../src/tool/registry/createBuiltinRegistry.js";
import { preloadBashParser } from "../../../src/tool/builtin/bash/parser.js";
import { ToolRegistry, ToolRuntime, type PilotDeckToolRuntimeContext } from "../../../src/tool/index.js";
import { createDefaultPermissionContext, PermissionRuntime, type PermissionMode } from "../../../src/permission/index.js";
import { matchPermissionRule } from "../../../src/permission/policy/matchPermissionRule.js";
import { toolGuidance } from "../../../src/context/prompt/toolGuidance.js";

before(preloadBashParser);

function context(mode: PermissionMode = "bypassPermissions"): PilotDeckToolRuntimeContext {
  return { sessionId: "owner", turnId: "turn", cwd: process.cwd(), permissionMode: mode,
    permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), mode, canPrompt: true, bypassAvailable: true }) };
}

test("terminal requires an explicitly owned runtime and advertises the selection workflow", t => {
  const terminals = new PersistentTerminalRuntime(); t.after(() => terminals.dispose());
  assert.equal(createBuiltinRegistry().has("terminal"), false);
  assert.equal(createBuiltinRegistry({ terminal: { runtime: terminals } }).has("terminal"), true);
  const guidance = toolGuidance([{ name: "terminal", description: "test", inputSchema: { type: "object" } }]).join("\n");
  assert.match(guidance, /reuse terminal_id/);
  assert.doesNotMatch(toolGuidance([]).join("\n"), /Persistent terminal workflow/);
});

test("every start and input requires permission, even if it looks read-only", async t => {
  const terminals = new PersistentTerminalRuntime(); t.after(() => terminals.dispose());
  const tool = createTerminalTool(terminals), permission = new PermissionRuntime();
  for (const input of [{ command: "pwd" }, { command: "ls\n", terminal_id: "existing", is_input: true }, { command: "", terminal_id: "existing", close: true }]) {
    assert.equal(tool.isReadOnly(input), false);
    assert.equal((await permission.decide(tool, input, context("default"), "call")).type, "ask");
  }
  assert.equal((await permission.decide(tool, { command: "", terminal_id: "existing" }, context("default"), "call")).type, "allow");
  assert.equal((await permission.decide(tool, { command: "rm -rf /" }, context(), "call")).type, "deny");
});

test("terminal prefix rules never grant subsequent input and match each launch command", () => {
  const rule = { toolName: "terminal", behavior: "allow" as const, pattern: "ssh *", source: "user" as const };
  assert.equal(matchPermissionRule(rule, "terminal", { command: "ssh example.com" }), true);
  assert.equal(matchPermissionRule(rule, "terminal", { command: "ssh example.com; touch output" }), false);
  assert.equal(matchPermissionRule(rule, "terminal", { terminal_id: "existing", is_input: true, command: "ssh example.com\n" }), false);
  assert.equal(matchPermissionRule({ ...rule, behavior: "deny" }, "terminal", { command: "ssh example.com" }), true);
});

test("plan and ask modes only read existing terminal output; remembered grants cannot bypass them", async t => {
  const terminals = new PersistentTerminalRuntime(); t.after(() => terminals.dispose());
  const tool = createTerminalTool(terminals);
  const registry = new ToolRegistry(); registry.register(tool);
  let executed = 0;
  t.mock.method(terminals, "execute", async () => { executed++; return { terminal_id: "existing", status: "running" as const, output: "", nextOffset: 0, totalChars: 0, truncated: false, hasMore: false, exitCode: null }; });
  const runtime = new ToolRuntime(registry, new PermissionRuntime());
  for (const mode of ["plan", "ask"] as const) {
    const ctx = context(mode === "plan" ? "plan" : "bypassPermissions");
    if (mode === "ask") ctx.runMode = "ask";
    ctx.permissionContext.rules.allow.push({ toolName: "terminal", behavior: "allow", source: "session" });
    for (const input of [{ command: "pwd" }, { command: "pwd\n", terminal_id: "existing", is_input: true }, { command: "", terminal_id: "existing", close: true }]) {
      const result = await runtime.execute({ name: "terminal", id: "call", input }, ctx);
      assert.equal(result.type === "error" && result.error.code, `${mode}_mode_violation`);
    }
    const read = await runtime.execute({ name: "terminal", id: "call", input: { command: "", terminal_id: "existing" } }, ctx);
    assert.equal(read.type, "success");
  }
  assert.equal(executed, 2);
});

test("invalid combinations and unsafe input are rejected before dispatch", async t => {
  const terminals = new PersistentTerminalRuntime(); t.after(() => terminals.dispose());
  const registry = new ToolRegistry(); registry.register(createTerminalTool(terminals));
  const executed = t.mock.method(terminals, "execute", async () => { throw new Error("must not execute"); });
  const runtime = new ToolRuntime(registry, new PermissionRuntime());
  for (const input of [
    { command: "" }, { command: "input", is_input: true }, { command: "input", terminal_id: "existing" },
    { command: "input", terminal_id: "existing", is_input: true, close: true },
    { command: "pwd", wait_ms: -1 }, { command: "pwd", wait_ms: 30_001 },
    { command: "", terminal_id: "existing", offset: 0.5 },
    { command: "", terminal_id: "existing", lifecycle: "finite" },
  ]) {
    const result = await runtime.execute({ name: "terminal", id: "invalid", input }, context());
    assert.equal(result.type === "error" && result.error.code, "invalid_tool_input");
  }
  const ctx = context();
  ctx.permissionContext.rules.allow.push({ toolName: "terminal", behavior: "allow", source: "user" });
  const dangerous = await runtime.execute({ name: "terminal", id: "dangerous", input: { command: "rm -rf /" } }, ctx);
  assert.equal(dangerous.type === "error" && dangerous.error.code, "permission_denied");
  assert.equal(executed.mock.callCount(), 0);
});

test("finite terminal creation acquires a background checkpoint lease and releases failed starts", async t => {
  const terminals = new PersistentTerminalRuntime(); t.after(() => terminals.dispose());
  const tool = createTerminalTool(terminals), ctx = context();
  let tracked = 0, released = 0;
  ctx.fileHistory = {
    trackEdit: async () => {},
    trackCommand: async options => { assert.equal(options?.background, true); tracked++; return async () => { released++; }; },
  };
  // A disposed host fails before spawning but must not leak an acquired lease.
  terminals.dispose();
  await assert.rejects(tool.execute({ command: "echo test", lifecycle: "finite" }, ctx), /closed/);
  assert.equal(tracked, 1); assert.equal(released, 1);
  await assert.rejects(tool.execute({ command: "echo test" }, ctx), /closed/);
  assert.equal(tracked, 1);
});
