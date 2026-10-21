import assert from "node:assert/strict";
import test from "node:test";
import { GatewaySessionPermissionRuleSetRegistry } from "../../src/gateway/permission/GatewaySessionPermissionRuleSetRegistry.js";
import type { PermissionRuleSet } from "../../src/permission/index.js";
import { PermissionRuntime, createDefaultPermissionContext } from "../../src/permission/index.js";
import { createMcpToolDefinitionsFromSpecs } from "../../src/mcp/runtime/PluginToToolBridge.js";

test("close then load uses current configuration without replaying remembered grants", () => {
  const registry = new GatewaySessionPermissionRuleSetRegistry();
  const configured: PermissionRuleSet = {
    allow: [{ source: "project", behavior: "allow", toolName: "read_file" }],
    deny: [], ask: [],
  };
  const old = registry.acquire("load", configured);
  old.rules.allow.push({ source: "session", behavior: "allow", toolName: "write_file" });
  registry.grant("load", { source: "session", behavior: "allow", toolName: "bash" });
  old.release();
  registry.closeSession("load");
  assert.equal(registry.size, 0);
  assert.equal(configured.allow.length, 1, "live remembered grants must not mutate trusted configuration");
  configured.deny.push({ source: "project", behavior: "deny", toolName: "bash" });
  configured.ask.push({ source: "project", behavior: "ask", toolName: "write_file" });
  const loaded = registry.acquire("load", configured);
  assert.deepEqual(loaded.rules, configured);
  assert.equal(loaded.rules.allow.some(rule => rule.source === "session"), false);
  old.release();
  assert.equal(registry.size, 1);
  loaded.release();
  assert.equal(registry.size, 0);
});

test("configured rule objects and later merged arrays remain independent of live grants", () => {
  const registry = new GatewaySessionPermissionRuleSetRegistry();
  const rule = { source: "project" as const, behavior: "allow" as const, toolName: "read_file" };
  registry.grant("load", { source: "session", behavior: "allow", toolName: "write_file" });
  const loaded = registry.acquire("load", { allow: [rule] });
  loaded.rules.allow.find(entry => entry.toolName === "read_file")!.toolName = "bash";
  assert.equal(rule.toolName, "read_file");
  loaded.release();
  registry.closeSession("load");
});

test("loaded MCP requires confirmation again while current deny and allow take effect", async () => {
  const registry = new GatewaySessionPermissionRuleSetRegistry();
  const runtime = new PermissionRuntime();
  const [tool] = createMcpToolDefinitionsFromSpecs({
    async start() { return []; }, async stop() {}, async listAllTools() { return []; },
    getServerInfo() { return { transport: "stdio" }; },
    async callTool() { assert.fail("permission checks execute no effects"); },
  }, [{ serverId: "load", toolName: "effect", wireName: "mcp__load__effect", description: "Effect",
    inputSchema: { type: "object", properties: {} } }]);
  const decide = (rules: PermissionRuleSet) => runtime.decide(tool, {}, {
    sessionId: "load", turnId: "new", cwd: "/tmp/project", permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp/project", canPrompt: true, rules }),
  }, "effect");
  const configured: PermissionRuleSet = { allow: [], deny: [], ask: [] };
  const old = registry.acquire("load", configured);
  old.rules.allow.push({ source: "session", behavior: "allow", toolName: tool.name });
  assert.equal((await decide(old.rules)).type, "allow");
  old.release();
  registry.closeSession("load");
  const loaded = registry.acquire("load", configured);
  assert.equal((await decide(loaded.rules)).type, "ask");
  loaded.rules.deny.push({ source: "project", behavior: "deny", toolName: tool.name });
  assert.equal((await decide(loaded.rules)).type, "deny");
  loaded.rules.deny.length = 0;
  loaded.rules.allow.push({ source: "project", behavior: "allow", toolName: tool.name });
  assert.equal((await decide(loaded.rules)).type, "allow");
  loaded.release();
});
