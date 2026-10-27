import assert from "node:assert/strict";
import test from "node:test";
import { SessionToolCompositionBundle } from "../../src/cli/SessionToolCompositionBundle.js";
import { ToolRegistry, type PilotDeckToolDefinition } from "../../src/tool/index.js";
import type { ExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

const tool = (): PilotDeckToolDefinition => ({ name: "original-probe", kind: "custom", description: "probe",
  inputSchema: { type: "object" }, execute: async () => ({ content: [] }), isReadOnly: () => true, isConcurrencySafe: () => true });

test("selected confined extension missing execution binding refuses before original MCP factory", async () => {
  let mcp = 0;
  await assert.rejects(async () => new SessionToolCompositionBundle({ sessionKey: "original-session",
    sessionExecutionWorld: {} as ExecutionWorldBundle,
    composeMcpTools: async () => { mcp++; return new ToolRegistry(); },
    extension: { listToolContributions: () => [{ namespace: "original-extension", tool: tool() }] },
    availability: { cwd: "/unused", env: {} }, isAlwaysOnSession: false,
  }).compose(), /session execution binding|capability/);
  assert.equal(mcp, 0, "missing selected safety dependency must refuse before MCP creation");
});

test("actual selected tool graph retains extension and execution dependencies before registry publication", async () => {
  const world = {} as ExecutionWorldBundle; const selected = tool(); let lists = 0; let binds = 0; let mcp = 0;
  selected.bindExecutionWorld = binding => { binds++; assert.equal(binding, world); return tool(); };
  const bundle = new SessionToolCompositionBundle({ sessionKey: "original-session", sessionExecutionWorld: world,
    composeMcpTools: async () => { mcp++; return new ToolRegistry(); },
    extension: { listToolContributions: () => { lists++; return [{ namespace: "original-extension", tool: selected }]; } },
    availability: { cwd: "/unused", env: {} }, isAlwaysOnSession: false,
  });
  const records = bundle.moduleAssemblyRecords;
  assert.ok(records.length >= 4);
  assert.ok(records.every(record => record.scope.id === "original-session"));
  const catalogue = records.find(record => record.instanceId === "session-tool-catalogue")!;
  assert.ok(catalogue.requires.some(dependency => dependency.port === "compose-mcp-tools"));
  assert.ok(catalogue.requires.some(dependency => dependency.port === "extension-tools"));
  assert.ok(records.some(record => record.safetyCapabilities.some(capability => capability.capability === "session-execution-binding")));
  assert.equal(mcp, 0);
  const composed = await bundle.compose();
  try {
    assert.equal(composed.registry.has("original-probe"), true);
    assert.equal(mcp, 1); assert.equal(lists, 1); assert.equal(binds, 1);
  } finally { composed.registry.dispose(); }
});

test("selected tool graph refuses missing callable dependency before MCP creation", async () => {
  let mcp = 0; const selected = tool();
  (selected as unknown as { execute: unknown }).execute = undefined;
  await assert.rejects(async () => new SessionToolCompositionBundle({
    composeMcpTools: async () => { mcp++; return new ToolRegistry(); },
    extension: { listToolContributions: () => [{ tool: selected }] },
    availability: { cwd: "/unused", env: {} }, isAlwaysOnSession: false,
  }).compose(), /Unsatisfied module dependency/);
  assert.equal(mcp, 0);
});

test("selected tool graph declares absent optional contributions and retains selected bindings", async () => {
  const selected = tool(); let originalBinds = 0;
  selected.bindExecutionWorld = function () { assert.equal(this, selected); originalBinds++; return tool(); };
  const contributions = [{ tool: selected }];
  const bundle = new SessionToolCompositionBundle({ sessionExecutionWorld: {} as ExecutionWorldBundle,
    composeMcpTools: async () => new ToolRegistry(), extension: { listToolContributions: () => contributions },
    availability: { cwd: "/unused", env: {} }, isAlwaysOnSession: false });
  selected.bindExecutionWorld = () => { throw new Error("late replaced binding"); };
  contributions.length = 0;
  const composed = await bundle.compose();
  try { assert.equal(originalBinds, 1); assert.equal(composed.registry.has("original-probe"), true); }
  finally { composed.registry.dispose(); }
  const absent = new SessionToolCompositionBundle({ composeMcpTools: async () => new ToolRegistry(), extension: {},
    availability: { cwd: "/unused", env: {} }, isAlwaysOnSession: false });
  assert.match(absent.moduleAssemblyRecords.find(record => record.instanceId === "session-tool-catalogue")!
    .optionalCapabilities[0]!.defaultBehavior, /empty contribution/);
  const empty = await absent.compose();
  assert.equal(empty.registry.list().length, 0); empty.registry.dispose();
});
