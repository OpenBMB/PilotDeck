import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PluginRuntime } from "../../src/extension/plugins/runtime/PluginRuntime.js";
import type { PilotDeckLoadedPlugin } from "../../src/extension/plugins/protocol/plugin.js";
import { PluginRuntimeExtensionResolver } from "../../src/context/extension/PluginRuntimeExtensionResolver.js";
import { SessionToolCompositionBundle } from "../../src/cli/SessionToolCompositionBundle.js";
import { ToolRegistry, type PilotDeckToolDefinition } from "../../src/tool/index.js";

test("W4 independent factory review retains callable original generation and lease-owned disposal across same-name replacement", async () => {
  const root = await mkdtemp(join(tmpdir(), "w4-w5-factory-review-"));
  let oldCalls = 0, newCalls = 0, oldDisposals = 0, newDisposals = 0;
  const makeTool = (execute: () => void): PilotDeckToolDefinition => ({ name: "same_tool", description: "probe", kind: "custom",
    inputSchema: { type: "object" }, isReadOnly: () => true, isConcurrencySafe: () => true,
    async execute() { execute(); return { content: [] }; } });
  const makePlugin = (version: string, tool: PilotDeckToolDefinition, dispose: () => void): PilotDeckLoadedPlugin => ({
    name: "same-plugin", path: join(root, "plugin"), source: "builtin", manifest: { name: "same-plugin", version },
    toolContributions: [{ tools: [tool] }], dispose,
  });
  const plugins = [makePlugin("1.0.0", makeTool(() => oldCalls++), () => { oldDisposals++; })];
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, "home"), builtinPlugins: plugins });
  const parent = new ToolRegistry();
  parent.register({ ...makeTool(() => undefined), name: "borrowed_project_tool" });
  const registries: ToolRegistry[] = [];
  const leases: ReturnType<PluginRuntime["acquireSessionContributions"]>[] = [];
  const compose = async (lease: typeof leases[number]) => {
    const working = new ToolRegistry({ parent });
    const composed = await new SessionToolCompositionBundle({ composeMcpTools: async () => working,
      extension: new PluginRuntimeExtensionResolver(lease.contributions), availability: { cwd: root, env: {} }, isAlwaysOnSession: false }).compose();
    registries.push(composed.registry);
    assert.equal(working.state, "disposed");
    return composed.registry;
  };
  try {
    await runtime.refresh();
    const oldLease = runtime.acquireSessionContributions(); leases.push(oldLease);
    const oldRegistry = await compose(oldLease);
    const original = oldRegistry.get("same_tool")!;
    await original.execute({}, {} as never);
    plugins[0] = makePlugin("2.0.0", makeTool(() => newCalls++), () => { newDisposals++; });
    await runtime.refresh();
    const newLease = runtime.acquireSessionContributions(); leases.push(newLease);
    assert.notEqual(oldLease.generation, newLease.generation);
    const newRegistry = await compose(newLease);
    assert.equal(oldDisposals, 0, "original plugin disposer waits for the captured lease");
    assert.equal(oldRegistry.get("same_tool"), original);
    await oldRegistry.get("same_tool")!.execute({}, {} as never);
    await newRegistry.get("same_tool")!.execute({}, {} as never);
    assert.equal(oldCalls, 2); assert.equal(newCalls, 1);
    oldRegistry.dispose();
    assert.equal(oldDisposals, 0, "catalogue disposal alone does not release the provider lease");
    await oldLease.release();
    assert.equal(oldDisposals, 1);
    oldRegistry.dispose(); await oldLease.release();
    assert.equal(oldDisposals, 1, "repeated original release does not replay cleanup");
    assert.equal(newDisposals, 0);
    await newRegistry.get("same_tool")!.execute({}, {} as never);
    assert.equal(newCalls, 2);
    assert.equal(parent.state, "active");
    assert.ok(parent.get("borrowed_project_tool"));
  } finally {
    for (const registry of registries) registry.dispose();
    for (const lease of leases) await lease.release();
    await runtime.dispose(); parent.dispose(); await rm(root, { recursive: true, force: true });
  }
  assert.equal(oldDisposals, 1); assert.equal(newDisposals, 1);
});
