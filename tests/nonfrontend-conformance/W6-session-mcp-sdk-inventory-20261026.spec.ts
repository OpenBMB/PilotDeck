import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import test from "node:test";
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from "undici";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createAgentProjectSessionStorage, type AgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";

test("actual native session, local MCP and SDK plugin objects have explicit inventory dispositions", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "session-mcp-sdk-"));
  const sdk = join(root, "sdk"); await mkdir(sdk);
  await writeFile(join(sdk, "plugin.json"), JSON.stringify({ name: "w6-inventory-sdk", version: "1" }));
  await writeFile(join(root, "pilotdeck.yaml"), JSON.stringify({ schemaVersion: 1, agent: { model: "fixture/none" },
    router: { enabled: false, stats: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", models: { none: {} } } } } }));
  const originalDispatcher = getGlobalDispatcher(), refusing = new MockAgent(); refusing.disableNetConnect(); setGlobalDispatcher(refusing);
  const marker = join(root, "mcp.pid");
  let selected: AgentProjectSessionStorage | undefined;
  let mcp: McpRuntime | undefined;
  let handle: Awaited<ReturnType<ReturnType<typeof createLocalGateway>["registry"]["createSession"]>> | undefined;
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root,
    builtinPlugins: [{ name: "inventory", path: root, source: "builtin", manifest: { name: "inventory" },
      mcpServers: { inventory: { command: process.execPath, perSession: true,
        args: ["--import", "tsx", resolve("tests/fixtures/D-feature-mcp-server.ts"), marker], cwd: process.cwd() } } }],
    mcpRuntimeFactory: specs => { mcp = new McpRuntime(specs); return mcp; },
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" }, nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) { selected = createAgentProjectSessionStorage(input); return selected; },
    } });
  try {
    await local.ready;
    await local.registry.setSdkSessionConfig("inventory", { plugins: [{ type: "local", path: sdk }] }, root);
    const configured = local.getModuleAssemblySnapshot();
    const plugin = configured.bindings.find(binding => binding.record.moduleId === "sdk.plugin")!;
    assert.ok(plugin); assert.equal((plugin.value as { name: string }).name, "w6-inventory-sdk");
    assert.equal(local.getModuleAssemblySnapshot().bindings.find(binding => binding.record === plugin.record)!.value, plugin.value);
    assert.equal(configured.ownership!.filter(relation => relation.member === plugin.record).length, 1);
    handle = await local.registry.createSession({ projectKey: root, sessionKey: "inventory", channelKey: "test" });
    assert.ok(selected);
    assert.ok(mcp, "Gateway session must select the original native MCP runtime");
    const mcpTools = await mcp.listAllTools(); assert.equal(mcpTools.length, 1);
    const pid = Number(await readFile(marker, "utf8")); assert.ok(pid > 0);
    const graph = local.getModuleAssemblySnapshot(), producer = selected.getModuleAssemblySnapshot!();
    const inspect = (name: string, value: object, owner: string, boundary: string) => ({ name, owner, boundary,
      bindings: graph.bindings.filter(binding => binding.value === value).map(binding => binding.record.instanceId),
      producerBindings: producer.bindings.filter(binding => binding.value === value).map(binding => binding.record.instanceId) });
    const rows = [inspect("handle", handle, "Original AgentHandle", "registry.createSession result"),
      inspect("session", handle.session, "Original AgentHandle", "handle.session"),
      inspect("storage", selected, "AgentSessionRuntimeBundle", "Original native adapter result; delegated unchanged")];
    for (const name of ["persistence", "events", "transcript", "projectionRegistry", "projections", "projectionCheckpointStore",
      "projectionCheckpointBinding", "persistenceBinding"] as const) rows.push(inspect(`storage.${name}`, selected[name],
        "Original ProjectSessionStorage", `Original selected storage.${name}`));
    rows.push(inspect("mcp", mcp, "SessionMcpRuntimeRegistry / original AgentHandle resource lease",
      "Gateway actual mcpRuntimeFactory returns new native McpRuntime unchanged; native stdio preparation/discovery"));
    for (const tool of mcpTools) rows.push(inspect(`mcp.tool.${tool.toolName}`, tool, "Original MCP discovery metadata", "Actual listAllTools result; no tool invocation"));
    await handle.dispose("inventory_complete"); handle = undefined;
    await local.dispose();
    assert.ok(!local.getModuleAssemblySnapshot().bindings.some(binding => binding.record === plugin.record));
    assert.ok(configured.bindings.some(binding => binding.record === plugin.record && binding.value === plugin.value));
    await writeFile(join(root, "observations.json"), JSON.stringify({ rows, sdkPlugin: { record: plugin.record,
      uniqueOwner: true, retainedOriginalIdentity: true, removedAfterOriginalDrain: true },
      nativeMcp: { childPid: pid, tools: mcpTools.length, stopped: true, toolCalls: 0 },
      missingGatewayBindings: rows.filter(row => !row.bindings.length).map(row => row.name),
      networkRequests: 0, fullGraphAccepted: false }, null, 2));
  } finally {
    try { await handle?.dispose("inventory_finally"); await local.dispose(); }
    finally { setGlobalDispatcher(originalDispatcher); await refusing.close(); }
  }
});
