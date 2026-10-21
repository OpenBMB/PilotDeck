import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway, type CreateLocalGatewayOptions } from "../../src/cli/createLocalGateway.js";
import { SessionAgentConfigBundle } from "../../src/cli/SessionAgentConfigBundle.js";
import { SessionInteractionBundle } from "../../src/cli/SessionInteractionBundle.js";
import { resolveInteractionProfile } from "../../src/interaction/InteractionProfile.js";
import type { McpRuntimeFactory, McpRuntimePort } from "../../src/mcp/runtime/McpRuntimePort.js";
import type { PilotDeckMcpServerSpec, PilotDeckMcpToolSpec } from "../../src/mcp/protocol/types.js";
import { buildMcpToolWireName } from "../../src/tool/builtin/mcpTool.js";
import { ChainModel, textResponse } from "../sdk/E-phase2-chain-fixture.js";
import type { GatewayMcpServerConfig } from "../../src/gateway/protocol/types.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

type RuntimeProbe = { specs: PilotDeckMcpServerSpec[]; stops: number; discoveries: number; legacyLists: number };

async function fixture(t: TestContext, mode: "ok" | "discover-error" | "start-error" | "missing" | "cleanup-error" = "ok",
  options: Pick<CreateLocalGatewayOptions, "interactionProfile" | "organizationPolicy"> = {}) {
  const root = await mkdtemp(join(tmpdir(), "E-phase4-mcp-"));
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 8192, maxOutputTokens: 1024 }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024 }
`);
  const probes: RuntimeProbe[] = [];
  let effects = 0;
  let models = 0;
  const sessionTools: string[][] = [];
  let stopping: ReturnType<typeof gate> | undefined;
  let stopped: ReturnType<typeof gate> | undefined;
  const factory: McpRuntimeFactory = specs => {
    const probe = { specs, stops: 0, discoveries: 0, legacyLists: 0 };
    probes.push(probe);
    const tool = (spec: PilotDeckMcpServerSpec): PilotDeckMcpToolSpec => ({ serverId: spec.id,
      toolName: "echo", wireName: buildMcpToolWireName(spec.id, "echo"), description: "Echo",
      inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true } });
    const runtime: McpRuntimePort = {
      async start() { return specs.map(spec => ({ serverId: spec.id,
        status: mode === "start-error" && spec.transport === "stdio" && spec.command === "bad" ? "error" as const : "ready" as const })); },
      async stop() { probe.stops++; stopping?.resolve(); await stopped?.promise;
        if (mode === "cleanup-error") throw new Error("controlled cleanup failed"); },
      async listAllTools() { probe.legacyLists++; return specs.map(tool); },
      getServerInfo(id) { const spec = specs.find(spec => spec.id === id); return spec && { transport: spec.transport }; },
      async callTool() { effects++; return { content: [] }; },
    };
    if (mode !== "missing") runtime.discoverTools = async input => {
      probe.discoveries++;
      return { servers: input.serverIds.map(id => {
        const spec = specs.find(spec => spec.id === id)!;
        if ((mode === "discover-error" || mode === "cleanup-error") && spec.transport === "stdio" && spec.command === "bad") {
          return { serverId: id, status: "error" as const, tools: [], error: "MCP discovery failed" };
        }
        return { serverId: id, status: "ready" as const,
          tools: spec.transport === "stdio" && spec.command === "empty" ? [] : [tool(spec)] };
      }) };
    };
    return runtime;
  };
  const model = new ChainModel(async function* () { yield* textResponse("unused"); });
  const originalStream = model.stream.bind(model);
  model.stream = (...args) => { models++; return originalStream(...args); };
  const originalComplete = model.complete.bind(model);
  model.complete = () => { models++; return originalComplete(); };
  const local = createLocalGateway({ ...options, projectRoot: root, pilotHome: root, mcpRuntimeFactory: factory,
    __testAgentLoopFactory: input => {
      sessionTools.push(input.dependencies.tools.registry.listAll().map(tool => tool.name));
      return { snapshotFileState: () => ({}), async *run() { assert.fail("preparation must not execute the Loop"); } };
    },
    __testModelFactory: () => model, extraTools: [{ name: "host_marker", description: "Host marker", kind: "custom",
      isReadOnly: () => true, isConcurrencySafe: () => true,
      inputSchema: { type: "object", properties: {} }, async execute() { effects++; return { content: [] }; } }] });
  t.after(async () => { stopped?.resolve(); await local.dispose(); await rm(root, { recursive: true, force: true }); });
  const prepare = (sessionKey: string, servers: Record<string, GatewayMcpServerConfig> = { same: { type: "stdio", command: "ok" } }) =>
    local.prepareAcpSession({ sessionKey, projectKey: root, workspaceCwd: root, channelKey: "api_server", servers });
  return { local, root, probes, prepare, sessionTools, counters: () => ({ effects, models }), blockStop() {
    stopping = gate(); stopped = gate(); return { entered: stopping.promise, release: stopped.resolve };
  } };
}

test("same-name sessions have distinct per-session servers and one discovery, with the host tool preserved", async t => {
  const f = await fixture(t);
  const first = await f.prepare("first");
  const second = await f.prepare("second");
  assert.notEqual(first.servers[0].serverId, second.servers[0].serverId);
  assert.equal(f.probes.length, 2);
  assert.ok(f.probes.every(probe => probe.specs.every(spec => spec.transport === "stdio" && spec.perSession)));
  assert.ok(f.probes.every(probe => probe.discoveries === 1 && probe.legacyLists === 0));
  const runtime = f.local.registry.resolve(f.root);
  assert.equal(runtime.tools.has("host_marker"), true);
  assert.equal(f.sessionTools.length, 2);
  assert.ok(f.sessionTools[0].includes("host_marker"));
  assert.ok(f.sessionTools[0].includes(first.servers[0].toolNames[0]));
  assert.equal(f.sessionTools[0].includes(second.servers[0].toolNames[0]), false);
  assert.equal(runtime.sessionLeases, 2);
  await f.local.gateway.closeSession({ sessionKey: "first" });
  assert.equal(f.probes[0].stops, 1);
  assert.equal(f.probes[1].stops, 0);
  assert.equal(runtime.sessionLeases, 1);
  assert.deepEqual(f.counters(), { effects: 0, models: 0 });
});

for (const mode of ["discover-error", "start-error"] as const) {
  test(`second server ${mode} rejects the whole new session and awaits its exact cleanup`, async t => {
    const f = await fixture(t, mode);
    await f.prepare("other");
    const stop = f.blockStop();
    let done = false;
    const failed = f.prepare("failed", { same: { type: "stdio", command: "ok" }, second: { type: "stdio", command: "bad" } })
      .then(() => assert.fail("failure must not publish ready"), error => { done = true; return error; });
    await stop.entered;
    assert.equal(done, false);
    assert.equal(f.probes[0].stops, 0);
    stop.release();
    assert.match(String(await failed), /MCP/);
    assert.equal(f.probes[1].stops, 1);
    assert.equal(f.local.registry.resolve(f.root).sessionLeases, 1);
    const retry = await f.prepare("failed");
    assert.equal(retry.servers.length, 1);
    assert.equal(f.local.registry.resolve(f.root).sessionLeases, 2);
    await assert.rejects(f.prepare("other"), /new, unmaterialized|without durable history/);
    assert.deepEqual(f.counters(), { effects: 0, models: 0 });
  });
}

test("successful empty tools differ from missing discovery capability", async t => {
  const f = await fixture(t);
  const result = await f.prepare("empty", { same: { type: "stdio", command: "empty" } });
  assert.deepEqual(result.servers[0].toolNames, []);
  assert.equal(f.probes[0].discoveries, 1);
  const missing = await fixture(t, "missing");
  await assert.rejects(missing.prepare("missing"), { code: "CAPABILITY_UNAVAILABLE" });
  assert.equal(missing.probes[0].stops, 1);
  assert.equal(missing.local.registry.resolve(missing.root).sessionLeases, 0);
});

test("scope, materialized sessions, and existing SDK configuration reject before ACP staging", async t => {
  const f = await fixture(t);
  await assert.rejects(f.local.prepareAcpSession({ sessionKey: "outside", projectKey: f.root,
    workspaceCwd: tmpdir(), channelKey: "api_server", servers: {} }), /outside/);
  assert.equal(f.probes.length, 0);
  await f.local.gateway.prepareSession!({ sessionKey: "native", projectKey: f.root, channelKey: "api_server" });
  await assert.rejects(f.prepare("native"), /new, unmaterialized/);
  await f.local.gateway.setMcpServers!({ sessionKey: "configured", projectKey: f.root,
    servers: { original: { type: "stdio", command: "original" } } });
  await assert.rejects(f.prepare("configured"), /configuration already exists/);
  const status = await f.local.gateway.mcpServerStatus!({ sessionKey: "configured", projectKey: f.root });
  assert.ok(status.servers.some(server => server.name === "original"));
  assert.deepEqual(f.counters(), { effects: 0, models: 0 });
});

test("cold durable history is rejected without opening MCP or rewriting the transcript", async t => {
  const f = await fixture(t);
  const storage = f.local.registry.createPersistentSessionStorage(f.root, "cold");
  await storage.transcript.recordSessionMetadata("cold", "host", { title: "existing" });
  await storage.flush();
  assert.ok(storage.readTranscript);
  const entries = await storage.readTranscript();
  await storage.dispose();
  await assert.rejects(f.prepare("cold"), /durable history/);
  const check = f.local.registry.createPersistentSessionStorage(f.root, "cold");
  try { assert.ok(check.readTranscript); assert.deepEqual((await check.readTranscript()).entries, entries.entries); }
  finally { await check.dispose(); }
  assert.equal(f.probes.length, 0);
  assert.deepEqual(f.counters(), { effects: 0, models: 0 });
});

test("cleanup failure preserves the original error and reports an unknown rollback", async t => {
  const f = await fixture(t, "cleanup-error");
  await assert.rejects(f.prepare("failed", { same: { type: "stdio", command: "bad" } }), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal((error as AggregateError & { code: string }).code, "result_unknown");
    assert.match(String(error.cause), /discovery failed/);
    assert.equal(error.errors.length, 2);
    return true;
  });
  assert.deepEqual(f.counters(), { effects: 0, models: 0 });
});

test("strict prepare reports the assembled permission answerer and effective organization/profile policy", async t => {
  for (const mode of ["interactive", "headless", "disabled", "organization"] as const) {
    const f = await fixture(t, "ok", mode === "organization"
      ? { organizationPolicy: { permissions: { canPrompt: false } } } : { interactionProfile: mode });
    const result = await f.prepare(mode, {});
    assert.deepEqual(result.permissionPrompt, { available: mode === "interactive" });
    result.permissionPrompt!.available = !result.permissionPrompt!.available;
    assert.deepEqual(f.counters(), { effects: 0, models: 0 });
    await f.local.gateway.closeSession({ sessionKey: mode });
  }
});

test("actual SDK configuration composition disables permission readiness for managed policy and dontAsk", async t => {
  const f = await fixture(t);
  const runtime = f.local.registry.resolve(f.root);
  for (const sdk of [{ managedPermissions: { canPrompt: false as const, deny: [], ask: [] } }, { permissionMode: "dontAsk" as const }]) {
    const config = new SessionAgentConfigBundle({ runtime, sdkSessionConfig: sdk,
      permissionRules: { allow: [], deny: [], ask: [] }, interaction: { canPrompt: true }, permissionMode: "default", env: {} }).compose();
    assert.equal(config.permissionContext.canPrompt, false);
  }
  // Strict new-session preparation rejects pre-existing SDK configuration; verify that boundary explicitly.
  await f.local.registry.setSdkSessionConfig("managed", { managedPermissions: { canPrompt: false, deny: [], ask: [] } }, f.root);
  await assert.rejects(f.prepare("managed", {}), /configuration already exists/);
  const noAnswerer = new SessionInteractionBundle({ sessionKey: "no-answerer", profile: resolveInteractionProfile("interactive"),
    canPrompt: true, permissionRules: [], projectRoot: f.root, hookSettings: {},
    shell: { async execute() { assert.fail("no shell execution during assembly"); } } });
  assert.equal(noAnswerer.hasGatewayPermissionAnswerer, false);
  await noAnswerer.lifecycle.dispose();
  assert.deepEqual(f.counters(), { effects: 0, models: 0 });
});
