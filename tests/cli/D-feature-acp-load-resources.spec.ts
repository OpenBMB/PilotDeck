import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import type { PermissionContext } from "../../src/permission/index.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("LocalGateway load drains old MCP, resets live permission and rolls back failed replacement", { timeout: 15000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-D-acp-load-"));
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
  const contexts: PermissionContext[] = [];
  const runtimes: { stops: number; serverIds: string[]; commands: string[] }[] = [];
  let failDiscovery = false;
  let blocked: ReturnType<typeof deferred> | undefined;
  let stopping: ReturnType<typeof deferred> | undefined;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    __testAgentLoopFactory: ({ config }) => {
      contexts.push(config.permissionContext!);
      return { snapshotFileState: () => ({}), async *run() { assert.fail("preparation must not execute effects"); } };
    },
    mcpRuntimeFactory: specs => {
      const record = { stops: 0, serverIds: specs.map(spec => spec.id), commands: specs.map(spec => spec.transport === "stdio" ? spec.command : spec.url) };
      runtimes.push(record);
      return {
        async start() { return specs.map(spec => ({ serverId: spec.id, status: "ready" as const })); },
        async stop() { record.stops++; stopping?.resolve(); await blocked?.promise; },
        async listAllTools() { return []; },
        async discoverTools() { return { servers: specs.map(spec => failDiscovery
          ? { serverId: spec.id, status: "error" as const, tools: [], error: "controlled discovery failure" }
          : { serverId: spec.id, status: "ready" as const, tools: [] }) }; },
        async callTool() { assert.fail("load must not replay MCP effects"); },
        getServerInfo() { return { transport: "stdio" }; },
      };
    },
  });
  const input = { sessionKey: "load", projectKey: root, workspaceCwd: root, channelKey: "api_server",
    servers: { original: { type: "stdio" as const, command: "original" } } };
  try {
    await local.prepareAcpSession(input);
    const oldRules = contexts[0]!.rules;
    local.registry.permissionGrantPort().grant("load", { source: "session", behavior: "allow", toolName: "bash" });
    local.registry.permissionModePort().set("load", "bypassPermissions");
    assert.equal(oldRules.allow.some(rule => rule.toolName === "bash"), true);
    blocked = deferred(); stopping = deferred();
    const loading = local.loadAcpSession({ ...input, servers: { current: { type: "stdio", command: "current" } } });
    await Promise.race([stopping.promise, loading.then(() => assert.fail("load skipped old stop"))]);
    assert.equal(runtimes.length, 1, "replacement must wait for old MCP stop");
    blocked.resolve();
    await loading;
    assert.equal(runtimes[0]!.stops, 1);
    const currentId = `acp_${Buffer.from("load").toString("hex")}_${Buffer.from("current").toString("hex")}`;
    const originalId = `acp_${Buffer.from("load").toString("hex")}_${Buffer.from("original").toString("hex")}`;
    assert.ok(runtimes[1]!.serverIds.includes(currentId));
    assert.ok(!runtimes[1]!.serverIds.includes(originalId));
    assert.equal(runtimes[1]!.commands[runtimes[1]!.serverIds.indexOf(currentId)], "current");
    assert.notEqual(contexts[1]!.rules, oldRules);
    assert.equal(contexts[1]!.rules.allow.some(rule => rule.source === "session"), false);
    assert.equal(contexts[1]!.mode, "default");
    assert.equal(local.registry.resolve(root).sessionLeases, 1);
    failDiscovery = true;
    await assert.rejects(local.loadAcpSession(input), error => {
      assert.match((error as Error).message, /ACP preparation failed/);
      assert.match(String((error as Error).cause), /MCP/);
      return true;
    });
    assert.equal(runtimes[1]!.stops, 1);
    assert.equal(runtimes[2]!.stops, 1);
    assert.equal(local.registry.resolve(root).sessionLeases, 0);
    assert.deepEqual(local.registry.permissionGrantPort().allowRules("load"), []);
    failDiscovery = false;
    await local.loadAcpSession(input);
    assert.equal(local.registry.resolve(root).sessionLeases, 1);
    assert.equal(contexts.at(-1)!.rules.allow.some(rule => rule.source === "session"), false);
  } finally {
    blocked?.resolve();
    await local.dispose();
    await rm(root, { recursive: true, force: true });
  }
  assert.ok(runtimes.every(runtime => runtime.stops === 1));
});
