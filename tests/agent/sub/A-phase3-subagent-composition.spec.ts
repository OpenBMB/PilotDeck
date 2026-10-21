import assert from "node:assert/strict";
import test from "node:test";
import { buildSubagentRuntimeConfig, createSubagentRuntimeComposition } from "../../../src/agent/sub/SubagentRuntimeComposition.js";
import { SUBAGENT_DEFINITIONS } from "../../../src/agent/sub/builtinSubagentTypes.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import { AgentRuntimeScope } from "../../../src/agent/scope/AgentRuntimeScope.js";
import { NullContextRuntime } from "../../../src/context/NullContextRuntime.js";
import { PermissionRuntime } from "../../../src/permission/index.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";

const definition = SUBAGENT_DEFINITIONS["general-purpose"]!;
function config(): AgentRuntimeConfig {
  return { provider: "local", model: "parent", cwd: process.cwd(), permissionMode: "default",
    permissionContext: { mode: "default", cwd: process.cwd(), canPrompt: false, bypassAvailable: false,
      additionalWorkingDirectories: ["/parent"], rules: { allow: [], deny: [], ask: [] } } };
}
function dependencies(): AgentRuntimeDependencies {
  return { router: { async *stream() { assert.fail("must not send"); },
    async decide() { assert.fail("must not route"); }, async *execute() { assert.fail("must not execute"); } },
    tools: { registry: new ToolRegistry(), scheduler: { async executeAll() { assert.fail("must not execute tools"); } } } };
}
function compose(parentDependencies: AgentRuntimeDependencies, subagentId = "child") {
  return createSubagentRuntimeComposition({ definition, subagentId, parentSessionId: "parent",
    parentConfig: config(), parentDependencies });
}

test("child model selection preserves the explicit output ceiling without inventing one from capacity", () => {
  const parent: AgentRuntimeConfig = { ...config(), maxOutputTokens: 16000,
    requestMaxOutputTokens: 700, subagentModel: { provider: "local", model: "child", maxOutputTokens: 32000 } };
  for (const resolvedModel of [undefined, { provider: "other", model: "override" }]) {
    const child = buildSubagentRuntimeConfig({ definition, subagentId: "child", parentConfig: parent, resolvedModel });
    assert.equal(child.requestMaxOutputTokens, 700);
    assert.equal(child.maxOutputTokens, undefined);
    const descendant = buildSubagentRuntimeConfig({ definition, subagentId: "descendant", parentConfig: child });
    assert.equal(descendant.requestMaxOutputTokens, 700);
  }
  const { requestMaxOutputTokens: _explicitCeiling, ...capacityOnly } = parent;
  const child = buildSubagentRuntimeConfig({ definition, subagentId: "capacity", parentConfig: capacityOnly });
  assert.equal(child.requestMaxOutputTokens, undefined);
  assert.equal("requestMaxOutputTokens" in child, false);
});

test("child config isolates nested value data and permission arrays while preserving callbacks and opaque services", () => {
  class Service { calls = 0; }
  const service = new Service();
  const callback = () => service.calls++;
  const port = { send: callback };
  const parent = config();
  parent.permissionContext.rules.deny.push({ source: "session", behavior: "deny", toolName: "write_file" });
  parent.env = { MODE: "parent" };
  parent.metadata = { nested: { labels: ["parent"] }, service, callback, port };
  parent.managedModelPolicy = { allow: ["local:parent"], deny: [] };
  parent.moduleBindings = { modelProvider: { enabled: false } };
  const make = () => buildSubagentRuntimeConfig({ definition, subagentId: "child", parentConfig: parent });
  const child = make();
  const sibling = make();
  child.permissionContext.rules.allow.push({ source: "session", behavior: "allow", toolName: "read_file" });
  child.permissionContext.rules.deny[0]!.toolName = "child-tool";
  child.permissionContext.rules.ask.push({ source: "session", behavior: "ask", toolName: "bash" });
  child.permissionContext.additionalWorkingDirectories.push("/child");
  child.env!.MODE = "child";
  (child.metadata!.nested as { labels: string[] }).labels.push("child");
  child.managedModelPolicy!.allow.push("local:child");
  assert.deepEqual(parent.permissionContext.rules.allow, []);
  assert.equal(parent.permissionContext.rules.deny[0]!.toolName, "write_file");
  assert.deepEqual(parent.permissionContext.rules.ask, []);
  assert.deepEqual(parent.permissionContext.additionalWorkingDirectories, ["/parent"]);
  assert.equal(parent.env.MODE, "parent");
  assert.deepEqual(parent.metadata.nested, { labels: ["parent"] });
  assert.deepEqual(sibling.metadata!.nested, { labels: ["parent"] });
  assert.deepEqual(parent.managedModelPolicy.allow, ["local:parent"]);
  assert.notEqual(child.moduleBindings, parent.moduleBindings);
  assert.equal(child.metadata!.service, service);
  assert.equal(child.metadata!.callback, callback);
  assert.equal(child.metadata!.port, port);
  parent.env.MODE = "later";
  assert.equal(child.env!.MODE, "child");
});

test("parent Context requires an independent child before any child effect and never disposes the parent", async () => {
  for (const mode of ["missing", "undefined", "same"] as const) {
    for (const scoped of [false, true]) {
      const deps = dependencies();
      let disposed = 0;
      let scopedViews = 0;
      const parentContext = Object.assign(new NullContextRuntime(), { dispose() { disposed++; } });
      const createScopedView = deps.tools.registry.createScopedView.bind(deps.tools.registry);
      deps.tools.registry.createScopedView = (...args) => { scopedViews++; return createScopedView(...args); };
      if (scoped) deps.scope = AgentRuntimeScope.createRoot({ router: deps.router, permission: new PermissionRuntime(),
        toolRegistry: deps.tools.registry, toolScheduler: deps.tools.scheduler, context: parentContext });
      else deps.context = parentContext;
      if (mode !== "missing") deps.subagentComposition = { createContext() { return mode === "same" ? parentContext : undefined; } };
      let unexpected: ReturnType<typeof compose> | undefined;
      try {
        assert.throws(() => { unexpected = compose(deps); }, { message: "Subagent context isolation is unavailable" });
        assert.equal(scopedViews, 0);
        assert.equal(disposed, 0);
      } finally {
        await unexpected?.dispose();
        await deps.scope?.dispose();
        deps.tools.registry.dispose();
      }
    }
  }
});

test("original absent-parent-Context mode accepts missing or undefined factory", async () => {
  for (const factory of [false, true]) {
    const deps = dependencies();
    if (factory) deps.subagentComposition = { createContext() { return undefined; } };
    const child = compose(deps);
    try { assert.equal(child.dependencies.context, undefined); }
    finally { await child.dispose(); deps.tools.registry.dispose(); }
  }
});

test("independent child Context is usable and disposal leaves siblings and borrowed parent owners alive", async () => {
  const deps = dependencies();
  let parentClosed = 0;
  let lifecycleClosed = 0;
  let elicitationClosed = 0;
  let childClosed = 0;
  deps.context = Object.assign(new NullContextRuntime(), { dispose() { parentClosed++; } });
  deps.lifecycle = { dispose() { lifecycleClosed++; } } as unknown as NonNullable<AgentRuntimeDependencies["lifecycle"]>;
  deps.elicitation = { dispose() { elicitationClosed++; } } as unknown as NonNullable<AgentRuntimeDependencies["elicitation"]>;
  deps.ownedLifecycle = true;
  deps.ownedElicitation = true;
  deps.subagentComposition = { createContext() { return Object.assign(new NullContextRuntime(), { dispose() { childClosed++; } }); } };
  const first = compose(deps, "first");
  const second = compose(deps, "second");
  try {
    assert.notEqual(first.dependencies.context, deps.context);
    assert.notEqual(first.dependencies.context, second.dependencies.context);
    assert.equal(first.dependencies.router, deps.router);
    assert.equal(first.dependencies.lifecycle, deps.lifecycle);
    await first.dispose();
    await first.dispose();
    assert.equal(childClosed, 1);
    assert.equal(parentClosed, 0);
    assert.equal(lifecycleClosed, 0);
    assert.equal(elicitationClosed, 0);
    const prepared = await second.dependencies.context!.prepareForModel({ messages: [], tools: [] } as never);
    assert.deepEqual(prepared.messages, []);
  } finally {
    await first.dispose();
    await second.dispose();
    deps.tools.registry.dispose();
  }
  assert.equal(childClosed, 2);
  assert.equal(parentClosed + lifecycleClosed + elicitationClosed, 0);
});
