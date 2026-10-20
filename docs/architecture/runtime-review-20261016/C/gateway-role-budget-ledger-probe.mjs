import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-gateway-role-budget-"));
const previousHome = process.env.PILOT_HOME;
process.env.PILOT_HOME = root;
const originalFetch = globalThis.fetch;
let fetchCalls = 0, toolCalls = 0, local, server, client;
globalThis.fetch = async () => { fetchCalls++; throw new Error("Unexpected provider fetch after budget rejection"); };
try {
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", "  model: audit/Qwen3.5-27B", "router:", "  enabled: true",
    "  tokenSaver:", "    enabled: false", "  autoOrchestrate:", "    enabled: false",
    "    subagentMaxTokens: 1", "  stats:", "    enabled: true", "model:", "  providers:", "    audit:",
    "      protocol: openai", "      url: http://127.0.0.1:1/v1", "      apiKey: not-used",
    "      retry:", "        requestMaxRetries: 0", "        streamMaxRetries: 0",
    "      models:", "        Qwen3.5-27B:", "          capabilities:", "            supportsStreaming: true",
    "            supportsToolUse: true", "",
  ].join("\n"));
  const { createLocalGateway } = await import("../../../../src/cli/createLocalGateway.ts");
  const { startGatewayServer } = await import("../../../../src/gateway/server/GatewayServer.ts");
  const { GatewayWsClient } = await import("../../../../src/gateway/client/GatewayWsClient.ts");
  const { RemoteGateway } = await import("../../../../src/gateway/client/RemoteGateway.ts");
  const { JsonlInvocationLogSink } = await import("../../../../src/storage/invocationStorage.ts");
  const { resolveAgentLoopDeploymentProfile } = await import("../../../../src/agent/modules/transport/AgentLoopDeploymentProfile.ts");
  const { createStdioAgentLoopSidecarConnectionFactory } = await import("../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts");
  const { createAgentLoopSidecarRuntimeFactory } = await import("../../../../src/agent/modules/transport/agentLoopSidecarClient.ts");
  const profile = resolveAgentLoopDeploymentProfile({ env: process.env, cwd: root });
  assert.equal(profile.transport, "stdio");
  const connect = createStdioAgentLoopSidecarConnectionFactory(profile);
  const settlements = [], moduleCalls = new Map();
  const factory = createAgentLoopSidecarRuntimeFactory({ connect: async input => {
    const connection = await connect(input);
    return { send(message) {
      if (message.kind === "response" && message.payload?.accounting) settlements.push(structuredClone(message.payload.accounting));
      return connection.send(message);
    }, async *receive() {
      for await (const message of connection.receive()) {
        if (message.kind === "request" && message.method === "module_call") moduleCalls.set(message.messageId, message.payload?.operation);
        yield message;
      }
    }, close: reason => connection.close?.(reason) };
  } });
  const counts = { stage: 0, append: 0 };
  const sink = new JsonlInvocationLogSink({ root: join(root, "invocations") });
  local = createLocalGateway({ projectRoot: root, pilotHome: root,
    env: { ...process.env, PILOTDECK_STORAGE_ROOT: join(root, "invocations") },
    agentLoopFactory: factory, interactionProfile: "interactive",
    extraTools: [{ name: "audit_tool", kind: "custom", title: "Audit Tool", description: "Unused audit tool",
      alwaysLoad: true, inputSchema: { type: "object", properties: {} },
      isReadOnly: () => true, isConcurrencySafe: () => true,
      execute: async () => { toolCalls++; throw new Error("Unexpected tool execution"); } }],
    sessionTitleProviderFactory: () => ({ providerId: "c-no-title", generate: async () => null }),
    invocationLogSink: { stage(record) { counts.stage++; return sink.stage(record); },
      append(record) { counts.append++; return sink.append(record); } },
  });
  server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-role-budget" });
  client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
  await client.connect();
  const gateway = new RemoteGateway(client), events = [];
  const input = { sessionKey: "web:c-role-budget", projectKey: root, channelKey: "web", runId: "c-role-budget",
    message: "Do not call tools. Reply only after checking the budget.", mode: "default", basePermissionMode: "default",
    canPrompt: true, allowedTools: ["audit_tool"], sdkSessionConfig: { promptSuggestions: false } };
  for await (const event of gateway.submitTurn(input)) events.push(event);
  const run = await gateway.runGet(input);
  const usage = await gateway.usageSnapshot(input), models = await gateway.modelUsageSnapshot(input);
  const pending = await gateway.listPermissions(input);
  assert.equal(fetchCalls, 0); assert.equal(toolCalls, 0);
  assert.deepEqual(counts, { stage: 0, append: 0 });
  assert.equal(settlements.length, 1);
  assert.equal(settlements[0].coverage, "single_attempt_estimate");
  assert.equal(settlements[0].attempts[0].status, "failed");
  assert.ok(settlements[0].knownCostUsd > 0);
  assert.equal(events.filter(event => event.type === "permission_request").length, 0);
  assert.deepEqual(pending.requests, []);
  const terminal = events.find(event => event.type === "turn_completed");
  assert.ok(terminal); assert.equal(terminal.finishReason, "model_error");
  assert.deepEqual(terminal.usage, {});
  assert.equal(run.state, "completed"); assert.deepEqual(run.result.usage, {});
  assert.equal(usage.aggregate.totalRequests, 0); assert.deepEqual(models.models, []);
  const { getPilotProjectChatDir } = await import("../../../../src/pilot/paths.ts");
  const { sanitizeSessionIdForPath } = await import("../../../../src/session/storage/ProjectSessionStorage.ts");
  const path = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(input.sessionKey)}.jsonl`);
  const before = await readFile(path, "utf8");
  const source = `import {readFile} from "node:fs/promises";
    import {readTranscript} from "./src/session/transcript/TranscriptReader.ts";
    import {replayTranscriptEntries} from "./src/session/transcript/TranscriptReplay.ts";
    import {SessionAgentLoopOperationLedger} from "./src/agent/modules/transport/sessionOperationLedger.ts";
    const path=process.argv[1],before=await readFile(path,"utf8"),history=await readTranscript(path),replay=replayTranscriptEntries(history.entries);
    const started=history.entries.find(e=>e.type==="agent_loop_operation_started");
    const ledger=new SessionAgentLoopOperationLedger({sessionId:started.sessionId,restoredEntries:history.entries,
      transcript:{recordSessionEvent(){throw Error("Cold reader must not write");}}});
    const recovery=ledger.recover(started);
    console.log(JSON.stringify({pid:process.pid,entryCount:history.entries.length,readDiagnostics:history.diagnostics,
      replayDiagnostics:replay.diagnostics,results:history.entries.filter(e=>e.type==="turn_result"),
      modelEvents:history.entries.filter(e=>e.type==="model_stream_event").map(e=>({sequence:e.sequence,event:e.event})),
      operationStarted:started,operations:history.entries.filter(e=>e.type==="agent_loop_operation_terminal"),
      recovery,replayUsage:replay.usage,fileUnchanged:before===await readFile(path,"utf8")}));`;
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source, path],
    { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
  const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  let output = "", error = "";
  child.stdout.on("data", chunk => { output += String(chunk); }); child.stderr.on("data", chunk => { error += String(chunk); });
  const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
  let code; try { code = await exit; } finally { clearTimeout(timer); }
  assert.equal(code, 0, error); const cold = JSON.parse(output);
  assert.deepEqual(cold.readDiagnostics, []); assert.deepEqual(cold.replayDiagnostics, []);
  assert.equal(cold.results.length, 1); assert.deepEqual(cold.results[0].result.usage, {});
  assert.equal(cold.results[0].result.stopReason, "model_error");
  assert.equal(cold.modelEvents.filter(e => e.event.type === "usage").length, 0);
  assert.ok(cold.modelEvents.some(e => e.event.error?.code === "subagent_budget_exceeded"));
  assert.equal(cold.operations.length, 1); assert.equal(cold.recovery.state, "terminal");
  assert.deepEqual(cold.recovery.resolution.result, cold.results[0].result);
  assert.deepEqual(cold.replayUsage, {}); assert.equal(cold.fileUnchanged, true);
  assert.equal(await readFile(path, "utf8"), before);
  console.log(JSON.stringify({ pid: process.pid, root, fetchCalls, toolCalls, counts, settlements,
    moduleOperations: [...moduleCalls.values()], events: events.map(event => ({ type: event.type, code: event.code,
      message: event.message, finishReason: event.finishReason, usage: event.usage })), run, usage, models,
    pendingPermissions: pending.requests.length, cold,
    scope: "Real local WebSocket Gateway/Session/native stdio/operation ledger with production budget rejection and fetch sentinel; original Gateway alive during cold read; no real provider send, permission prompt, crash, old settlement restore, ACP or deployment" }, null, 2));
} finally {
  client?.close(); await server?.close(); await local?.dispose();
  globalThis.fetch = originalFetch;
  if (previousHome === undefined) delete process.env.PILOT_HOME; else process.env.PILOT_HOME = previousHome;
  await rm(root, { recursive: true, force: true });
}
