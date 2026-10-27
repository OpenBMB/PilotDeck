import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import type { McpRuntimeFactory } from "../../src/mcp/index.js";

function describe(error: unknown): unknown {
  if (!(error instanceof Error)) return error;
  return { name: error.name, message: error.message, code: (error as Error & { code?: string }).code,
    cause: error.cause === undefined ? undefined : describe(error.cause),
    errors: error instanceof AggregateError ? error.errors.map(describe) : undefined };
}

test("W6 ACP strict discovery rollback preserves unknown outcome through host wrapping", { timeout: 15000 }, async t => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "acp-cleanup-"));
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: local/test, maxContextTokens: 8192, maxOutputTokens: 256 }
telemetry: { enabled: false }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    local:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 256 }
`);
  let stops = 0;
  const mcpRuntimeFactory: McpRuntimeFactory = specs => ({
    async start() { return specs.map(spec => ({ serverId: spec.id, status: "ready" as const })); },
    async stop() { stops++; throw new Error("W6-owned-stop-rejected"); },
    async listAllTools() { assert.fail("strict preparation must use discovery"); },
    async discoverTools(input) { return { servers: input.serverIds.map(serverId => ({ serverId, status: "error" as const,
      tools: [], error: "W6-owned-discovery-failed" })) }; },
    getServerInfo() { return { transport: "stdio" }; },
    async callTool() { assert.fail("no business effects during preparation"); },
  });
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, mcpRuntimeFactory,
    __testAgentLoopFactory: () => { assert.fail("failed discovery must not reach Loop construction"); } });
  t.after(async () => { await local.dispose().catch(() => {}); });
  let failure: unknown;
  try { await local.prepareAcpSession({ projectKey: root, workspaceCwd: root, sessionKey: "W6-failed",
    channelKey: "api_server", servers: { controlled: { type: "stdio", command: "W6-not-spawned" } } }); }
  catch (error) { failure = error; }
  const report = { failure: describe(failure), stops, sessionLeases: local.registry.resolve(root).sessionLeases };
  await writeFile(join(root, "outcome.json"), JSON.stringify(report, null, 2));
  assert.ok(failure instanceof Error);
  assert.equal((failure as Error & { code?: string }).code, "result_unknown");
  assert.match(JSON.stringify(report.failure), /W6-owned-stop-rejected/);
  assert.match(JSON.stringify(report.failure), /Strict session MCP discovery failed/);
  assert.equal(stops, 1, "cleanup must retain and await original stop attempt");
  assert.equal(report.sessionLeases, 0, "failed allocation must release the project generation lease");
});
