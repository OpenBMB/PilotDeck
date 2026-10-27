import assert from "node:assert/strict";
import test from "node:test";

import { AgentSessionRuntimeBundle } from "../../src/agent/session/AgentSessionRuntimeBundle.js";
import { readSelectedPortAssembly } from "../../src/composition/portAssembly.js";
import type { ModuleAssemblyRecord } from "../../src/composition/moduleAssembly.js";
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
      tools: [{ name: "identity_probe", description: "identity probe", inputSchema: { type: "object" }, readOnly: true, concurrencySafe: true }],
    } : {}),
  };
}

function semanticRecord(record: { [key: string]: unknown }): unknown {
  const { instanceId: _instanceId, ...semantic } = record;
  return semantic;
}

test("AgentSession preserves model/tools/context semantic identity across selected-port cloning", async () => {
  const sessionId = "identity-boundary-session";
  const moduleBindings = {
    modelProvider: binding("modelProvider", "identity-model-service"),
    tools: binding("tools", "identity-tools-service"),
    context: binding("context", "identity-context-service"),
  };
  let selectedRecords = new Map<string, ModuleAssemblyRecord>();
  const bundle = new AgentSessionRuntimeBundle({
    sessionId,
    config: {
      provider: "identity-provider",
      model: "identity-model",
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
      moduleBindings,
    },
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() } },
    onSelectedPortAssembly(records) {
      selectedRecords = new Map(records.map(record => [record.moduleId, record]));
    },
  });
  const resources = bundle.compose();

  try {
    const inventory = new Map(bundle.moduleAssemblyRecords
      .filter(record => ["model", "tools", "context"].includes(record.moduleId))
      .map(record => [record.moduleId, record] as const));
    assert.deepEqual([...inventory.keys()], ["model", "tools", "context"]);
    assert.deepEqual([...selectedRecords.keys()], ["model", "tools", "context"]);
    for (const [moduleId, selected] of selectedRecords) {
      const owned = inventory.get(moduleId)!;
      assert.notEqual(owned, selected, `${moduleId} inventory is a clone boundary`);
      assert.equal(owned.instanceId, selected.instanceId, `${moduleId} clone retains the actual selected instanceId`);
      assert.deepEqual(semanticRecord(owned), semanticRecord(selected), `${moduleId} semantic identity is retained`);
      assert.deepEqual(owned.scope, { kind: "session", id: sessionId });
      assert.equal(Object.isFrozen(owned), true);
      assert.equal(Object.isFrozen(owned.scope), true);
      assert.equal(Object.isFrozen(owned.provides), true);
    }
    assert.equal(readSelectedPortAssembly(resources.dependencies.ports!.model!), undefined);
    assert.equal(readSelectedPortAssembly(resources.dependencies.ports!.tools!), undefined);
    assert.equal(resources.context !== undefined, true);
  } finally {
    await resources.dispose();
  }
});
