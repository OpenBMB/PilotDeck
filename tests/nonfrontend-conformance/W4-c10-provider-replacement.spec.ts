import assert from "node:assert/strict";
import test from "node:test";
import { SubagentProviderRegistry } from "../../src/agent/sub/SubagentProviderRegistry.js";
import { SUBAGENT_DEFINITIONS } from "../../src/agent/sub/builtinSubagentTypes.js";

function provider(name = "shared") {
  let live = true;
  const value = {
    name,
    capabilities: { continuation: false, depthLimit: true, toolFilter: true },
    async run() { if (!live) throw new Error("provider disposed"); return {} as never; },
    dispose() { live = false; },
    isLive() { return live; },
  };
  return value;
}

test("C10 same-object replacement refuses before publication or disposal", async () => {
  const registry = new SubagentProviderRegistry();
  const original = provider();
  try {
    registry.register("shared", original);
    assert.throws(() => registry.replace("shared", original), /same object/);
    assert.equal(registry.get("shared"), original);
    assert.equal(original.isLive(), true);
  } finally { await registry.dispose(); }
});

test("C10 distinct-object replacement drains the old lease before disposing exactly once", async () => {
  const registry = new SubagentProviderRegistry();
  const oldProvider = provider();
  const newProvider = provider();
  let oldDisposed = 0, newDisposed = 0;
  const old = registry.register("shared", oldProvider, { dispose: () => { oldDisposed++; oldProvider.dispose(); } });
  const run = await registry.start("shared", {
    definition: SUBAGENT_DEFINITIONS.explore, directive: "inspect", parentConfig: {} as never,
    parentDependencies: {} as never, parentSessionId: "parent", parentTurnId: "turn",
    subagentSessionId: "child", subagentId: "child",
  });
  const replacement = registry.replace("shared", newProvider, { dispose: () => { newDisposed++; newProvider.dispose(); } });
  try {
    assert.equal(registry.get("shared"), newProvider);
    assert.equal(old.active, false);
    assert.equal(oldDisposed, 0);
    await run.dispose();
    await replacement.previousDisposed;
    assert.equal(oldDisposed, 1);
    assert.equal(newProvider.isLive(), true);
  } finally { await run.dispose(); await registry.dispose(); }
  assert.equal(oldDisposed, 1);
  assert.equal(newDisposed, 1);
});

