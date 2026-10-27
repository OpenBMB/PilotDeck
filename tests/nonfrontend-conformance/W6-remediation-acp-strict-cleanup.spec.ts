import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { AcpGatewayAdapter } from "../../src/adapters/acp/AcpGatewayAdapter.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";

function errorTree(error: unknown): unknown {
  return error instanceof Error ? { message: error.message, cause: errorTree(error.cause),
    ...(error instanceof AggregateError ? { errors: error.errors.map(errorTree) } : {}) } : error;
}

for (const stopFails of [false, true]) test(`actual ACP adapter and host retain one strict preparation rollback (stop rejects ${stopFails})`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "acp-strict-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: local/test }\nrouter: { enabled: false }\ntelemetry: { enabled: false }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n");
  let release!: () => void; let started!: () => void;
  const stopping = new Promise<void>(resolve => { started = resolve; });
  const stopGate = new Promise<void>(resolve => { release = resolve; });
  let stops = 0; let closes = 0; let calls = 0; let settled = false;
  const originalStop = new Error("original controlled MCP stop");
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_ENABLED: "0" },
    __testAgentLoopFactory: () => { assert.fail("strict discovery failure must not construct business loop"); },
    mcpRuntimeFactory: specs => ({
      async start() { return specs.map(spec => ({ serverId: spec.id, status: "ready" as const })); },
      async stop() { stops++; started(); await stopGate; if (stopFails) throw originalStop; },
      async listAllTools() { assert.fail("must use original strict discovery"); },
      async discoverTools({ serverIds }) { return { servers: serverIds.map(serverId => ({ serverId, status: "error" as const, tools: [], error: "original strict failure" })) }; },
      async callTool() { calls++; assert.fail("preparation must not dispatch business effect"); },
      getServerInfo: () => ({ transport: "stdio" }),
    }),
  });
  const closeSession = local.gateway.closeSession.bind(local.gateway);
  local.gateway.closeSession = async input => { closes++; await closeSession(input); };
  const adapter = new AcpGatewayAdapter({ projectKey: root, gateway: local.gateway,
    prepareSession: input => local.prepareAcpSession(input), async sendUpdate() {} });
  adapter.initialize({ protocolVersion: 1 });
  const creating = adapter.newSession({ cwd: root, mcpServers: [{ name: "controlled", command: "/not-spawned", args: [], env: [] }] });
  creating.then(() => { settled = true; }, () => { settled = true; });
  try {
    await stopping; await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false, "original preparation awaits actual rollback stop");
    const disposal = adapter.dispose(); let disposed = false;
    disposal.then(() => { disposed = true; }, () => { disposed = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(disposed, false);
    release();
    let primary: any;
    await assert.rejects(creating, error => {
      primary = error;
      assert.equal((error as any).code, stopFails ? "result_unknown" : "ACP_PREPARATION_FAILED");
      assert.match(JSON.stringify(errorTree(error)), /Strict session MCP discovery failed/);
      return true;
    });
    await assert.rejects(disposal, error => {
      assert.equal((error as any).code, "result_unknown");
      assert.ok((error as any).cause.errors.includes(primary)); return true;
    });
    if (stopFails) assert.match(JSON.stringify(errorTree(primary)), /original controlled MCP stop/);
    assert.equal(stops, 1); assert.equal(closes, 1); assert.equal(calls, 0);
    assert.equal(local.registry.resolve(root).sessionLeases, 0);
    assert.equal(adapter.dispose(), disposal);
  } finally {
    release(); await adapter.dispose().catch(() => {}); await local.dispose().catch(() => {});
    await rm(root, { recursive: true, force: true });
  }
});
