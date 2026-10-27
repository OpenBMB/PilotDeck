import assert from "node:assert/strict";
import test from "node:test";

import { AgentSessionRuntimeBundle } from "../../src/agent/session/AgentSessionRuntimeBundle.js";
import { MODULE_SLOT_CONTRACTS, type ExternalModuleBinding } from "../../src/composition/types.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";

function binding(slot: "modelProvider" | "tools" | "context", implementationId: string): ExternalModuleBinding {
  const methods = slot === "modelProvider" ? ["prepare", "stream"]
    : slot === "tools" ? ["execute"] : ["prepare_for_model"];
  return {
    enabled: true,
    implementationId,
    contract: MODULE_SLOT_CONTRACTS[slot],
    transport: "module-http-v2",
    endpoint: "http://127.0.0.1:1",
    manifestPath: "/manifest",
    callPath: "/call",
    methods,
    ...(slot === "tools" ? {
      tools: [{ name: "selected_probe", description: "selected probe", inputSchema: { type: "object" }, readOnly: true, concurrencySafe: true }],
    } : {}),
  };
}

test("W6 AgentSessionRuntimeBundle retains selected model, tools and context assembly records", async () => {
  const registry = new ToolRegistry();
  const bundle = new AgentSessionRuntimeBundle({
    sessionId: "selected-session",
    config: {
      provider: "selected-provider",
      model: "selected-model",
      cwd: process.cwd(),
      permissionMode: "default",
      permissionContext: {
        mode: "default",
        cwd: process.cwd(),
        additionalWorkingDirectories: [],
        canPrompt: false,
        bypassAvailable: false,
        rules: { allow: [], deny: [], ask: [] },
      },
      moduleBindings: {
        modelProvider: binding("modelProvider", "selected-model-service"),
        tools: binding("tools", "selected-tools-service"),
        context: binding("context", "selected-context-service"),
      },
    },
    dependencies: { router: {} as never, tools: { registry } },
  });
  const resources = bundle.compose();

  try {
    const selected = bundle.moduleAssemblyRecords.filter(record => ["model", "tools", "context"].includes(record.moduleId));
    assert.deepEqual(selected.map(record => [record.moduleId, record.implementationId, record.scope]), [
      ["model", "selected-model-service", { kind: "session", id: "selected-session" }],
      ["tools", "selected-tools-service", { kind: "session", id: "selected-session" }],
      ["context", "selected-context-service", { kind: "session", id: "selected-session" }],
    ]);
    assert.equal(resources.internalSessionPorts.model.prepare instanceof Function, true);
    assert.deepEqual(resources.internalSessionPorts.tools.list().map(tool => tool.name), ["selected_probe"]);
  } finally {
    await resources.dispose();
  }
  assert.equal(resources.scope.state, "disposed");
});
