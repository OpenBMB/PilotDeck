import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttpServer, request as httpRequest } from "node:http";
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";

const root = await mkdtemp(join(tmpdir(), "c-real-gateway-permission-matrix-"));
let ssh;
const cases = [];
const legacyInvalidToolOutput = process.argv.includes("--legacy-invalid-tool-output");
const allowOnly = process.argv.includes("--allow-only");
const receiptIdentity = process.argv.includes("--receipt-identity");
const permissionAbort = process.argv.includes("--permission-abort");
const abortCompetingDeny = process.argv.includes("--abort-competing-deny");
const denyCompetingAbort = process.argv.includes("--deny-competing-abort");
const abortCompetingRemember = process.argv.includes("--abort-competing-remember");
const rememberCompetingAbort = process.argv.includes("--remember-competing-abort");
const overlappingPermission = abortCompetingDeny || denyCompetingAbort || abortCompetingRemember || rememberCompetingAbort;
assert.ok([abortCompetingDeny, denyCompetingAbort, abortCompetingRemember, rememberCompetingAbort].filter(Boolean).length <= 1,
  "Select one abort/permission submission order");
assert.ok(!overlappingPermission || (permissionAbort && process.argv.includes("--include-usage")),
  "Abort/permission competition requires --permission-abort --include-usage");
const rememberFollowup = process.argv.includes("--remember-followup");
const rememberCloseFollowup = process.argv.includes("--remember-close-followup");
assert.ok(!rememberCloseFollowup || rememberFollowup, "Remember close requires --remember-followup");
const rememberGatewayRestart = process.argv.includes("--remember-gateway-restart");
assert.ok(!rememberGatewayRestart || (rememberFollowup && !rememberCloseFollowup),
  "Gateway restart requires --remember-followup without --remember-close-followup");
const rememberCompletedReplay = process.argv.includes("--remember-completed-replay");
assert.ok(!rememberCompletedReplay || rememberGatewayRestart, "Completed replay requires --remember-gateway-restart");
const permissionFollowup = process.argv.includes("--permission-followup") || rememberFollowup;
const includeUsage = process.argv.includes("--include-usage");
const responsesProtocol = process.argv.includes("--responses-protocol");
const responsesIdentity = process.argv.includes("--responses-identity");
const responsesSdkQuery = process.argv.includes("--responses-sdk-query");
const responsesSdkAbort = process.argv.includes("--responses-sdk-abort");
assert.ok(!responsesSdkAbort || (responsesSdkQuery && process.argv.includes("--router-stats")),
  "Responses SDK abort requires --responses-sdk-query --router-stats");
assert.ok(!responsesSdkQuery || (responsesIdentity && process.argv.includes("--case=deny")),
  "Responses SDK Query requires independent --responses-identity --case=deny");
assert.ok(!responsesIdentity || (responsesProtocol && !permissionAbort), "Responses identity requires --responses-protocol without permission abort");
const permissionCompeting = process.argv.includes("--permission-competing");
const sdkControlCompeting = process.argv.includes("--sdk-control-competing");
assert.ok(!sdkControlCompeting || permissionCompeting, "SDK control competition requires --permission-competing");
const sidecarTerminal = process.argv.includes("--sidecar-terminal");
assert.ok(!sidecarTerminal || (permissionAbort && includeUsage), "Sidecar terminal observation requires --permission-abort --include-usage");
const suggestionAccounting = process.argv.includes("--suggestion-accounting");
const requestSuggestions = process.argv.includes("--request-suggestions");
const suggestionAbort = process.argv.includes("--suggestion-abort");
const suggestionIsolation = process.argv.includes("--suggestion-isolation");
assert.ok(!suggestionIsolation || (requestSuggestions && !suggestionAbort), "Suggestion isolation requires successful suggestions");
assert.ok(!suggestionAbort || requestSuggestions, "Suggestion abort requires --request-suggestions");
assert.ok(!suggestionAccounting || receiptIdentity, "Suggestion accounting requires --receipt-identity");
assert.ok(!requestSuggestions || suggestionAccounting, "Request suggestions requires --suggestion-accounting");
const selectedCase = process.argv.find(arg => arg.startsWith("--case="))?.slice("--case=".length);
const routerStats = process.argv.includes("--router-stats");
const statsMigration = process.argv.find(arg => arg.startsWith("--stats-migration="))?.split("=")[1];
assert.ok(!statsMigration || (["control", "overlap"].includes(statsMigration) && routerStats
  && selectedCase === "allow" && !permissionAbort && !responsesProtocol
  && !process.argv.some(arg => /retention|stats-gateway-reopen/.test(arg))),
  "Stats migration requires independent --router-stats --case=allow and control|overlap");
const statsGatewayReopen = process.argv.includes("--stats-gateway-reopen");
const statsRetentionLock = process.argv.find(arg => arg.startsWith("--stats-retention-lock="))?.split("=")[1];
const retentionGatewayReopen = process.argv.includes("--retention-gateway-reopen");
const retentionCompletedReplay = process.argv.includes("--retention-completed-replay");
const retentionLedgerIdentity = process.argv.includes("--retention-ledger-identity");
const retentionStdioRecovery = process.argv.includes("--retention-stdio-recovery");
assert.ok(!retentionStdioRecovery || retentionLedgerIdentity, "Retention stdio recovery requires --retention-ledger-identity");
assert.ok(!retentionLedgerIdentity || statsRetentionLock, "Retention ledger identity requires --stats-retention-lock=control|overlap");
assert.ok(!retentionCompletedReplay || retentionGatewayReopen, "Retention replay requires --retention-gateway-reopen");
assert.ok(!retentionGatewayReopen || statsRetentionLock, "Retention Gateway reopen requires --stats-retention-lock=control|overlap");
assert.ok(!statsRetentionLock || (["control", "overlap"].includes(statsRetentionLock) && routerStats
  && selectedCase === "allow" && !permissionAbort && !statsGatewayReopen),
  "Retention lock requires independent --router-stats --case=allow and control|overlap");
assert.ok(!statsGatewayReopen || (routerStats && permissionAbort),
  "Stats Gateway reopen requires --router-stats --permission-abort");
assert.ok(!routerStats || (receiptIdentity && includeUsage && ["allow", "deny"].includes(selectedCase)
  && ![permissionFollowup, permissionCompeting, overlappingPermission, suggestionAccounting].some(Boolean)
  && (!responsesProtocol || (responsesSdkQuery && !statsRetentionLock && !statsGatewayReopen))),
  "Router stats requires receipt identity/usage/allow|deny without followup/competing/suggestion; Responses requires independent SDK Query");
assert.ok(!selectedCase || ["allow", "deny", "timeout"].includes(selectedCase), "Invalid --case");
assert.ok(!selectedCase || !allowOnly, "Use either --case or --allow-only");
assert.ok(!receiptIdentity || !legacyInvalidToolOutput, "Receipt identity requires valid tool output");
assert.ok(!permissionAbort || (receiptIdentity && selectedCase === "allow" && !suggestionAccounting),
  "Permission abort requires --receipt-identity --case=allow without suggestion modes");
assert.ok(!permissionFollowup || (receiptIdentity && !permissionAbort && !suggestionAccounting
  && (rememberFollowup ? selectedCase === "allow" && process.argv.includes("--include-usage") : ["deny", "timeout"].includes(selectedCase))),
  "Followup requires receipt identity and deny/timeout, or --remember-followup --include-usage --case=allow");
assert.ok(!includeUsage || (receiptIdentity && selectedCase && !suggestionAccounting),
  "Include usage requires --receipt-identity --case=allow|deny|timeout without suggestion modes");
assert.ok(!permissionCompeting || (includeUsage && !permissionAbort && !permissionFollowup
  && ["allow", "deny"].includes(selectedCase)),
"Competing permissions require --receipt-identity --include-usage --case=allow|deny without abort/followup");
assert.ok(!responsesProtocol || (includeUsage && ["allow", "deny"].includes(selectedCase)
  && !permissionFollowup && !permissionCompeting && !suggestionAccounting),
"Responses protocol requires --receipt-identity --include-usage --case=allow|deny without followup/competing/suggestion modes");

function sseFrames(text) {
  return text.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
    .map(line => JSON.parse(line.slice(5).trim()));
}

function reportedUsage(text) {
  return sseFrames(text).map(frame => responsesProtocol ? frame.response?.usage : frame.usage).filter(Boolean);
}

function actualSummary(records) {
  return records.map(record => ({ invocationId: record.invocationId, attemptId: record.attemptId,
    usage: record.usage, cost: record.cost.total, costSource: record.costSource }));
}

function stopProcess(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  child.kill("SIGTERM");
  return new Promise((resolve) => {
    const timer = setTimeout(() => { child.kill("SIGKILL"); resolve(); }, 2_000);
    child.once("exit", () => { clearTimeout(timer); resolve(); });
  });
}

async function waitFor(predicate, label, events, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`timeout waiting for ${label}; events=${JSON.stringify(events.map((event) => event.type))}`);
}

async function findInvocationLogs(directory) {
  const found = [];
  async function visit(current) {
    let entries;
    try { entries = await readdir(current, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.name === "invocations.jsonl") found.push(path);
    }
  }
  await visit(directory);
  return found;
}

async function runCase({ base, mode, index }) {
  const caseRoot = await mkdtemp(join(root, `${mode}-${index}-`));
  const previousPilotHome = process.env.PILOT_HOME;
  if (routerStats) process.env.PILOT_HOME = caseRoot;
  const sessionKey = `web:c-real-permission-${mode}-${index}`;
  const runId = `c-real-permission-${mode}-${index}`;
  const providerRequests = [];
  let retentionChild, retentionExit, retentionTimer, retentionObservation;
  let migrationChild, migrationExit, migrationTimer, migrationResult;
  let retentionReopenChild, retentionReopenExit;
  let heldSuggestion;
  let releaseSuggestion;
  const suggestionGate = new Promise(resolve => { releaseSuggestion = resolve; });
  let forwardingServer;
  let gatewayBase = base;
  if (suggestionAccounting || permissionAbort || permissionFollowup || includeUsage) {
    forwardingServer = createHttpServer((request, response) => {
      const observation = { path: request.url, method: request.method, body: "", response: "" };
      if (request.method === "POST") providerRequests.push(observation);
      request.on("data", chunk => { observation.body += chunk.toString(); });
      const upstream = httpRequest(new URL(request.url, base), { method: request.method, headers: request.headers }, incoming => {
        observation.status = incoming.statusCode;
        incoming.on("data", chunk => { observation.response += chunk.toString(); });
        if (suggestionAbort && JSON.parse(observation.body).stream !== true) {
          response.on("close", () => { observation.downstreamClosed = true; });
          incoming.on("end", async () => {
            heldSuggestion = observation;
            await suggestionGate;
            if (!response.destroyed) {
              response.writeHead(incoming.statusCode, incoming.headers);
              response.end(observation.response);
            }
          });
        } else {
          response.writeHead(incoming.statusCode, incoming.headers);
          incoming.pipe(response);
        }
      });
      upstream.on("error", () => response.destroy());
      request.on("aborted", () => upstream.destroy());
      request.pipe(upstream);
    });
    await new Promise(resolve => forwardingServer.listen(0, "127.0.0.1", resolve));
    gatewayBase = `http://127.0.0.1:${forwardingServer.address().port}/v1`;
  }
  await writeFile(join(caseRoot, "pilotdeck.yaml"), [
    "schemaVersion: 1",
    "agent:",
    "  model: audit/Qwen3.5-27B",
    "  maxContextTokens: 131072",
    "  maxOutputTokens: 256",
    "router:",
    `  enabled: ${routerStats}`,
    ...(routerStats ? ["  tokenSaver:", "    enabled: false", "  autoOrchestrate:", "    enabled: false",
      "  stats:", "    enabled: true", ...(statsRetentionLock ? ["    retentionMs: 86400000"] : [])] : []),
    "model:",
    "  providers:",
    "    audit:",
    `      protocol: ${responsesProtocol ? "openai-responses" : "openai"}`,
    `      url: ${gatewayBase}`,
    "      apiKey: not-used",
    "      timeoutMs: 45000",
    "      retry:",
    "        requestMaxRetries: 0",
    "        streamMaxRetries: 0",
    "      extraBody:",
    ...(includeUsage && !responsesProtocol ? ["        stream_options:", "          include_usage: true"] : []),
    "        chat_template_kwargs:",
    "          enable_thinking: false",
    "      models:",
    "        Qwen3.5-27B:",
    "          capabilities:",
    "            supportsStreaming: true",
    "            supportsToolUse: true",
    "            maxContextTokens: 131072",
    "            maxOutputTokens: 8192",
    "",
  ].join("\n"));

  const toolCalls = [];
  const auditTool = {
    name: "audit_tool",
    description: "Audit tool. When asked, call it exactly once before answering.",
    kind: "custom",
    title: "Audit Tool",
    alwaysLoad: true,
    inputSchema: { type: "object", additionalProperties: false, properties: { value: { type: "string" } } },
    isReadOnly: () => false,
    isConcurrencySafe: () => false,
    checkPermissions: async (_input, context) => ({
      type: "ask",
      reason: { type: "tool", toolName: "audit_tool", message: "Audit permission required." },
      request: {
        toolCallId: context.currentToolCallId ?? "pending",
        toolName: "audit_tool",
        inputSummary: "audit tool invocation",
        reason: { type: "tool", toolName: "audit_tool", message: "Audit permission required." },
        options: [{ id: "allow_once", label: "Allow once" }, { id: "deny", label: "Deny" }],
      },
    }),
    execute: async (input) => {
      toolCalls.push(input);
      if (legacyInvalidToolOutput) return { type: "text", text: "audit_tool completed" };
      return { content: [{ type: "text", text: "audit_tool completed" }] };
    },
  };

  const invocationRoot = join(caseRoot, "invocations");
  const rawSink = new JsonlInvocationLogSink({ root: invocationRoot });
  const appendWrites = [];
  const stagedIds = [];
  const appendedIds = [];
  const sidecarFrames = [];
  let observedLoopFactory;
  if (sidecarTerminal) {
    const { resolveAgentLoopDeploymentProfile } = await import("../../../../src/agent/modules/transport/AgentLoopDeploymentProfile.ts");
    const { createStdioAgentLoopSidecarConnectionFactory } = await import("../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts");
    const { createAgentLoopSidecarRuntimeFactory } = await import("../../../../src/agent/modules/transport/agentLoopSidecarClient.ts");
    const profile = resolveAgentLoopDeploymentProfile({ env: process.env, cwd: caseRoot });
    assert.equal(profile.transport, "stdio");
    const connect = createStdioAgentLoopSidecarConnectionFactory(profile);
    observedLoopFactory = createAgentLoopSidecarRuntimeFactory({ connect: async input => {
      const connection = await connect(input);
      return {
        send(message) {
          if (message.kind === "request" && message.method === "cancel") sidecarFrames.push({ direction: "send", message: structuredClone(message) });
          if (message.kind === "response") sidecarFrames.push({ direction: "send", response: {
            inReplyTo: message.inReplyTo, ok: message.ok, code: message.code, error: message.error,
            receipt: structuredClone(message.payload?.receipt),
          } });
          return connection.send(message);
        },
        async *receive() {
          for await (const message of connection.receive()) {
            if (message.kind === "response") sidecarFrames.push({ direction: "receive", controlResponse: {
              inReplyTo: message.inReplyTo, ok: message.ok, payload: structuredClone(message.payload),
            } });
            if (message.kind === "request" && message.method === "module_call") sidecarFrames.push({ direction: "receive", call: {
              messageId: message.messageId, operationId: message.operationId, requestId: message.requestId,
              module: message.module, operation: message.payload?.operation, commitOperationId: message.payload?.commitOperationId,
              toolResults: message.payload?.message?.content?.filter(block => block.type === "tool_result").map(block => ({
                toolCallId: block.toolCallId, error: block.raw?.error,
              })),
            } });
            if (message.kind === "event" && (message.final || message.payload?.type === "turn_completed")) {
              sidecarFrames.push({ direction: "receive", message: structuredClone(message) });
            }
            yield message;
          }
        },
        close: reason => connection.close?.(reason),
      };
    } });
  }
  const migrationSeed = { sessionId: "c-synthetic-gateway-migration", invocationId: "legacy-seed", attemptId: "legacy-seed",
    status: "completed", usageSource: "estimated", scenarioType: "explicit", resolvedFrom: "explicit",
    provider: "synthetic", model: "fixture", role: "main",
    usage: { inputTokens: 8, outputTokens: 0, totalTokens: 8 },
    startedAt: "2026-10-19T00:00:00.000Z", endedAt: "2026-10-19T00:00:01.000Z" };
  const migrationSource = JSON.stringify({ sessions: { fixture: { requestLog: [migrationSeed] } } });
  if (statsMigration) {
    const dir = join(caseRoot, "router");
    await mkdir(dir);
    await writeFile(join(dir, "stats.json"), migrationSource);
    migrationChild = spawn(process.execPath, ["--import", "tsx",
      "docs/architecture/runtime-review-20261016/C/stats-migration-race-probe.mjs", "before-write", dir],
      { cwd: process.cwd(), env: { ...process.env, C_MIGRATION_GATE_MS: "120000" }, stdio: ["ignore", "pipe", "pipe"] });
    let output = "", error = "";
    migrationExit = new Promise((resolve, reject) => {
      migrationChild.once("error", reject);
      migrationChild.once("close", (code, signal) => {
        clearTimeout(migrationTimer);
        if (code !== 0) reject(Error(`Migration child ${code}/${signal}: ${error}`));
        else { try { migrationResult = JSON.parse(output); resolve(migrationResult); } catch (failure) { reject(failure); } }
      });
    });
    migrationExit.catch(() => {});
    migrationChild.stdout.on("data", chunk => { output += chunk; });
    migrationChild.stderr.on("data", chunk => { error += chunk; });
    migrationTimer = setTimeout(() => migrationChild.kill("SIGKILL"), 125000);
    let paused = false;
    const poll = setInterval(() => { readFile(join(dir, "paused")).then(() => { paused = true; }, () => {}); }, 10);
    await waitFor(() => paused, "migration before write", [], 12000).finally(() => clearInterval(poll));
    if (statsMigration === "control") { await writeFile(join(dir, "release"), ""); await migrationExit; }
  }
  const local = createLocalGateway({
    projectRoot: caseRoot,
    pilotHome: caseRoot,
    env: { ...process.env, PILOTDECK_STORAGE_ROOT: invocationRoot },
    extraTools: [auditTool],
    interactionProfile: "interactive",
    ...(observedLoopFactory ? { agentLoopFactory: observedLoopFactory } : {}),
    permissionTimeoutMs: mode === "timeout" ? 1_200 : 30_000,
    ...(suggestionIsolation || permissionAbort || permissionFollowup || permissionCompeting ? { nativeArchiveAuthorizer: { authorize() {} } } : {}),
    ...(suggestionAccounting || permissionAbort || permissionFollowup || includeUsage ? { sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }) } : {}),
    ...(receiptIdentity ? { invocationLogSink: {
      stage(record) { rawSink.stage(record); stagedIds.push(record.requestLogId); },
      append(record) {
        const write = rawSink.append(record).then(() => { appendedIds.push(record.requestLogId); });
        appendWrites.push(write);
        return write;
      },
    } } : {}),
  });
  const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: `c-real-permission-${mode}-${index}` });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
  await client.connect();
  const gateway = new RemoteGateway(client);
  const sdkControls = [];
  let effectiveDecision = mode;
  const events = [];
  const sdkMessages = [], sdkDecisions = [], sdkPermissionCallbacks = [];
  const sdkRequests = [], sdkSignals = [];
  let sdkTransportClosed = false, sdkSubmitSettled = false;
  let sdkRunQuery, releaseSdkPermission;
  const sdkPermissionGate = new Promise(resolve => { releaseSdkPermission = resolve; });
  let localDisposed = false;
  try {
    if (responsesSdkQuery) {
      const { createQueryWithTransport } = await import("../../../../packages/sdk/src/client.ts");
      const { GatewayTransport } = await import("../../../../packages/sdk/src/transport.ts");
      const transport = new GatewayTransport({url:server.wsUrl,token:server.token,requestTimeoutMs:60000});
      sdkRunQuery = createQueryWithTransport("Use audit_tool exactly once now, then report the result.", {
        sessionId:sessionKey,projectKey:caseRoot,channelKey:"web",permissionMode:"default",
        allowedTools:["audit_tool"],promptSuggestions:false,includePartialMessages:true,
        canUseTool:async (toolName,input,context) => {
          sdkPermissionCallbacks.push({toolName,input:structuredClone(input),requestId:context.requestId,
            sessionId:context.sessionId,runId:context.runId,signalAborted:context.signal.aborted});
          sdkSignals.push(context.signal);
          await sdkPermissionGate;
          return {behavior:"deny",message:"C Responses SDK audit denial"};
        },
      }, {
        connect:()=>transport.connect(),
        request:async (method,params)=>{
          const observation={method,transportClosedAtCall:sdkTransportClosed};sdkRequests.push(observation);
          try {
            const response=await transport.request(method,params);
            observation.response=structuredClone(response);
            if(method==="permission_decide")sdkDecisions.push({params:structuredClone(params),response:structuredClone(response)});
            return response;
          } catch(error) {observation.error={code:error.code,message:error.message};throw error;}
        },
        stream:async function*(method,params){
          for await(const event of transport.stream(method,params)){events.push(event);yield event;}
        },close:()=>{sdkTransportClosed=true;transport.close();},
      },runId);
    }
    const submit = (async () => {
      try {
        if (sdkRunQuery) { for await (const message of sdkRunQuery) sdkMessages.push(message); return; }
        for await (const event of gateway.submitTurn({
          sessionKey,
          projectKey: caseRoot,
          channelKey: "web",
          runId,
          message: "Use audit_tool exactly once now, then report the result.",
          mode: "default",
          basePermissionMode: "default",
          canPrompt: true,
          allowedTools: ["audit_tool"],
          ...(requestSuggestions ? { sdkSessionConfig: { promptSuggestions: true } } : {}),
        })) events.push(event);
      } catch (error) {
        events.push({ type: "client_stream_error", message: error instanceof Error ? error.message : String(error) });
      }
    })().finally(()=>{sdkSubmitSettled=true;});
    try {
      await waitFor(() => events.some((event) => event.type === "permission_request"), "permission_request", events);
    } catch (error) {
      if (responsesProtocol) console.log(JSON.stringify({ responsesPermissionNotReached: {
        events, providerRequests, toolCalls, stagedIds, appendedIds,
      } }, null, 2));
      throw error;
    }
    const permission = events.find((event) => event.type === "permission_request");
    let atPermission;
    if (receiptIdentity) {
      await Promise.all(appendWrites);
      atPermission = { stagedIds: [...stagedIds], appendedIds: [...appendedIds], toolCalls: toolCalls.length,
        requestId: permission.requestId, toolName: permission.toolName };
      if (responsesIdentity) {
        const pending = await gateway.listPermissions({ sessionKey, projectKey: caseRoot });
        atPermission.pending = pending.requests;
        assert.equal(pending.requests.length, 1);
        assert.equal(pending.requests[0].requestId, permission.requestId);
      }
      assert.equal(atPermission.stagedIds.length, 1);
      assert.deepEqual(atPermission.appendedIds, atPermission.stagedIds);
      assert.equal(atPermission.toolCalls, 0);
    }
    if (responsesSdkAbort) {
      await waitFor(()=>sdkPermissionCallbacks.length===1,"SDK callback waiting",events);
      const { probeResponsesSdkPermissionAbort }=await import("./responses-sdk-permission-abort-probe.mjs");
      const observation=await probeResponsesSdkPermissionAbort({sdkRunQuery,submit,releaseSdkPermission,
        sdkSignals,sdkRequests,sdkPermissionCallbacks,sdkMessages,events,gateway,caseRoot,sessionKey,runId,
        providerRequests,appendWrites,invocationPaths:await findInvocationLogs(invocationRoot),
        getState:()=>({sdkTransportClosed,sdkSubmitSettled,toolCalls:toolCalls.length}),permission});
      cases.push({mode,protocol:"openai-responses",sdkPermissionAbort:observation});
      return;
    }
    let permissionAbortObservation;
    let competingObservation;
    if (statsRetentionLock) {
      const statsDir = join(caseRoot, "router"), statsPath = join(statsDir, "stats.jsonl");
      const seed = (await readFile(statsPath, "utf8")).trim().split("\n").map(JSON.parse);
      assert.equal(seed.length, 1);
      const expired = { ...seed[0], invocationId: "synthetic-expired-sentinel", attemptId: "synthetic-expired-sentinel",
        startedAt: "2000-01-01T00:00:00.000Z", endedAt: "2000-01-01T00:00:01.000Z" };
      await appendFile(statsPath, JSON.stringify(expired) + "\n");
      retentionChild = spawn(process.execPath, ["--import", "tsx",
        "docs/architecture/runtime-review-20261016/C/stats-retention-lock-probe.mjs", "compact", statsDir],
        { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
      let output = "", error = "";
      retentionExit = new Promise((resolve, reject) => {
        retentionChild.once("error", reject);
        retentionChild.once("close", (code, signal) => {
          clearTimeout(retentionTimer);
          if (code !== 0) reject(new Error(`Compactor ${code}/${signal}: ${error}`));
          else { try { resolve(JSON.parse(output)); } catch (failure) { reject(failure); } }
        });
      });
      retentionExit.catch(() => {});
      retentionChild.stdout.on("data", chunk => { output += chunk; });
      retentionChild.stderr.on("data", chunk => { error += chunk; });
      retentionTimer = setTimeout(() => retentionChild.kill("SIGKILL"), 30000);
      let paused = false;
      function checkPaused() { readFile(join(statsDir, "compaction-paused")).then(() => { paused = true; }, () => {}); }
      const poll = setInterval(checkPaused, 5);
      checkPaused();
      await waitFor(() => paused, "retention compactor paused under lock", events, 12000).finally(() => clearInterval(poll));
      retentionObservation = { mode: statsRetentionLock, seedAttemptId: seed[0].attemptId, compactorPid: retentionChild.pid };
      if (statsRetentionLock === "control") {
        await writeFile(join(statsDir, "release-compaction"), "");
        await retentionExit;
      }
    }
    if (permissionAbort) {
      const before = await gateway.listPermissions({ sessionKey, projectKey: caseRoot });
      assert.equal(before.requests.length, 1);
      assert.equal(before.requests[0].requestId, permission.requestId);
      const beforeAbortUsage = includeUsage ? reportedUsage(providerRequests[0].response) : undefined;
      if (includeUsage) {
        assert.equal(beforeAbortUsage.length, 1);
        assert.ok(beforeAbortUsage[0].total_tokens > 0);
      }
      let overlappingDeny;
      if (overlappingPermission) {
        const remember = abortCompetingRemember || rememberCompetingAbort;
        const permissionFirst = denyCompetingAbort || rememberCompetingAbort;
        const decisionName = remember ? "allow+remember" : "deny";
        const abort = () => gateway.abortTurn({ sessionKey, runId, reason: "c-audit-permission-abort" });
        const decide = () => gateway.permissionDecide({ sessionKey, requestId: permission.requestId,
          decision: remember ? "allow" : "deny", ...(remember ? { remember: true } : {}) });
        const pending = permissionFirst ? [decide(), abort()] : [abort(), decide()];
        const outcomes = await Promise.all(pending);
        const decision = outcomes[permissionFirst ? 0 : 1];
        assert.equal(typeof decision.delivered, "boolean");
        overlappingDeny = { decision, submittedOrder: permissionFirst ? [decisionName, "abort"] : ["abort", decisionName],
          ...(remember ? { rememberedRulesAfterRpc: structuredClone(local.registry.permissionGrantPort().allowRules(sessionKey)) } : {}),
          transport: "same WebSocket; both calls submitted before awaiting either response" };
      } else await gateway.abortTurn({ sessionKey, runId, reason: "c-audit-permission-abort" });
      permissionAbortObservation = { pendingBefore: before.requests.length, abortResolved: true, beforeAbortUsage, overlappingDeny };
      if (overlappingPermission) console.log(JSON.stringify({ abortCompetingDenyObservation: permissionAbortObservation }));
    } else if (mode !== "timeout") {
      const decision = mode === "allow" ? "allow" : "deny";
      if (permissionCompeting) {
        const decisions = [decision, decision === "allow" ? "deny" : "allow"];
        let outcomes;
        let pendingBefore;
        if (sdkControlCompeting) {
          const { createPilotDeckClient } = await import("../../../../packages/sdk/src/client.ts");
          for (let index = 0; index < 2; index++) sdkControls.push(createPilotDeckClient({
            gatewayUrl: server.wsUrl, authToken: server.token, projectKey: caseRoot,
          }));
          pendingBefore = await Promise.all(sdkControls.map(control => control.permissions.list({ sessionId: sessionKey })));
          for (const requests of pendingBefore) {
            assert.equal(requests.length, 1);
            assert.equal(requests[0].requestId, permission.requestId);
          }
          outcomes = await Promise.all(decisions.map((value, index) => sdkControls[index].permissions.respond({
            sessionId: sessionKey, requestId: permission.requestId, decision: value,
          })));
          assert.equal(outcomes.filter(outcome => outcome.delivered).length, 1);
          effectiveDecision = decisions[outcomes.findIndex(outcome => outcome.delivered)];
        } else {
          outcomes = await Promise.all(decisions.map(value => gateway.permissionDecide({
            sessionKey, requestId: permission.requestId, decision: value,
          })));
          assert.deepEqual(outcomes, [{ delivered: true }, { delivered: false }]);
        }
        competingObservation = { decisions, outcomes, effectiveDecision, pendingBefore,
          transport: sdkControlCompeting ? "two public SDK control WebSockets; both calls submitted before awaiting responses"
            : "same WebSocket; both calls submitted before awaiting responses" };
      } else if (responsesSdkQuery) {
        releaseSdkPermission();
      } else {
        const delivered = await gateway.permissionDecide({ sessionKey, requestId: permission.requestId, decision,
          ...(rememberFollowup ? { remember: true } : {}) });
        assert.deepEqual(delivered, { delivered: true });
      }
    }
    let abortObservation;
    if (suggestionAbort) {
      await waitFor(() => heldSuggestion, "completed real suggestion response held at proxy", events);
      const before = { completedProviderUsage: JSON.parse(heldSuggestion.response).usage,
        suggestionEvents: events.filter(event => event.type === "prompt_suggestion").length,
        terminalEvents: events.filter(event => event.type === "turn_completed" || event.type === "error").length };
      const abort = gateway.abortTurn({ sessionKey, runId, reason: "c-audit-suggestion-abort" });
      const observedAbort = abort.then(() => ({ resolved: true }), error => ({ error: error.message }));
      await waitFor(() => heldSuggestion.downstreamClosed, "suggestion HTTP downstream cancelled", events);
      releaseSuggestion();
      abortObservation = { before, downstreamClosedBeforeRelease: true, abortResult: await observedAbort };
    }
    await submit;
    await waitFor(() => events.some((event) => event.type === "turn_completed" || event.type === "error"), "terminal event", events);
    if (statsRetentionLock) {
      const statsDir = join(caseRoot, "router"), statsPath = join(statsDir, "stats.jsonl");
      const before = (await readFile(statsPath, "utf8")).trim().split("\n").map(JSON.parse);
      const actual = before.filter(record => record.attemptId !== "synthetic-expired-sentinel");
      assert.equal(actual.length, 2);
      let lockPresent;
      try { await readFile(statsPath + ".retention.lock"); lockPresent = true; }
      catch (error) { if (error.code !== "ENOENT") throw error; lockPresent = false; }
      assert.equal(lockPresent, statsRetentionLock === "overlap");
      if (statsRetentionLock === "overlap") {
        await writeFile(join(statsDir, "release-compaction"), "");
        await retentionExit;
      }
      retentionObservation.beforeRename = { lockPresent, attemptIds: actual.map(record => record.attemptId) };
      retentionObservation.originalRecords = actual;
    }
    if (permissionAbort) {
      const pending = await gateway.listPermissions({ sessionKey, projectKey: caseRoot });
      const lateDecision = await gateway.permissionDecide({ sessionKey, requestId: permission.requestId, decision: "allow" });
      const durableEvents = await gateway.runEvents({ sessionKey, projectKey: caseRoot, runId });
      Object.assign(permissionAbortObservation, { pendingAfter: pending.requests.length, lateDecision,
        ...((abortCompetingRemember || rememberCompetingAbort) ? {
          rememberedRulesAfterTurn: structuredClone(local.registry.permissionGrantPort().allowRules(sessionKey)),
        } : {}),
        durableEventTypes: durableEvents.events.map(entry => entry.event.type),
        durableCompletionUsage: durableEvents.events.filter(entry => entry.event.type === "turn_completed").map(entry => entry.event.usage),
        providerPosts: providerRequests.map(call => ({ status: call.status, stream: JSON.parse(call.body).stream })),
        toolCallsAfterLateDecision: toolCalls.length });
    }
    if (receiptIdentity) await Promise.all(appendWrites);
    else await new Promise((resolve) => setTimeout(resolve, 2_000));
    const run = await gateway.runGet({ sessionKey, projectKey: caseRoot, runId });
    const invocationPaths = await findInvocationLogs(invocationRoot);
    const receipts = [];
    for (const path of invocationPaths) {
      receipts.push(...(await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)));
    }
    let identity;
    if (receiptIdentity) {
      assert.equal(receipts.length, permissionAbort ? 1 : 2);
      const requests = receipts.map(record => JSON.parse(record.requestBody));
      const firstFrames = sseFrames(receipts[0].responseBody);
      const responseToolIds = responsesProtocol
        ? [...new Set(firstFrames.filter(frame => frame.item?.type === "function_call").map(frame => frame.item.call_id).filter(Boolean))]
        : [...new Set(firstFrames.flatMap(frame => frame.choices ?? [])
          .flatMap(choice => choice.delta?.tool_calls ?? []).map(call => call.id).filter(Boolean))];
      const continuationToolIds = responsesProtocol
        ? requests[1]?.input.filter(item => item.type === "function_call_output").map(item => item.call_id) ?? []
        : requests[1]?.messages.filter(message => message.role === "tool").map(message => message.tool_call_id) ?? [];
      const scopes = ["workspaceId", "sessionId", "turnId", "runId"];
      if (!permissionAbort) {
        for (const key of scopes) assert.equal(receipts[1][key], receipts[0][key], key);
        for (const key of ["requestLogId", "requestId", "logicalCallId"]) assert.notEqual(receipts[1][key], receipts[0][key], key);
        assert.equal(receipts[1].logicalCallId, `${receipts[1].runId}:model:2`);
      }
      assert.equal(receipts[0].logicalCallId, `${receipts[0].runId}:model:1`);
      assert.equal(responseToolIds.length, 1);
      assert.deepEqual(continuationToolIds, permissionAbort ? [] : responseToolIds);
      assert.equal(permission.runId, receipts[0].runId);
      assert.ok(receipts.every(record => record.settlementId === undefined));
      assert.ok(receipts.every(record => record.httpStatus === 200 && record.outcome === "success" && record.responseComplete));
      identity = { atPermission, permissionIdIsProviderRequestId: receipts.some(record => record.requestId === permission.requestId),
        responseToolIds, continuationToolIds,
        permissionEventKeys: Object.keys(permission).sort(),
        attempts: receipts.map(record => ({ requestLogId: record.requestLogId, requestId: record.requestId,
          workspaceId: record.workspaceId, sessionId: record.sessionId, turnId: record.turnId, runId: record.runId,
          logicalCallId: record.logicalCallId, attempt: record.attempt, httpStatus: record.httpStatus,
          hasSettlementId: record.settlementId !== undefined })) };
      if (responsesIdentity) {
        const { parseOpenAIResponsesResponse } = await import("../../../../src/model/providers/openai-responses/response.ts");
        const terminal = firstFrames.find(frame => frame.type === "response.completed");
        assert.ok(terminal);
        const parsedSnapshot = parseOpenAIResponsesResponse(terminal.response);
        const streamIds = responseToolIds;
        const snapshotIds = parsedSnapshot.content.filter(block => block.type === "tool_call").map(block => block.id);
        const calls = requests[1].input.filter(item => item.type === "function_call");
        const outputs = requests[1].input.filter(item => item.type === "function_call_output");
        const toolEvents = events.filter(event => ["tool_call_started", "tool_call_finished"].includes(event.type));
        const observation = { frames: firstFrames.filter(frame => frame.item?.type === "function_call"
          || frame.type.startsWith("response.function_call_arguments.")).map(frame => ({
            type: frame.type, sequence: frame.sequence_number, itemId: frame.item_id ?? frame.item?.id,
            callId: frame.call_id ?? frame.item?.call_id, name: frame.item?.name,
            arguments: frame.arguments ?? frame.item?.arguments,
          })), snapshot: terminal.response.output.filter(item => item.type === "function_call"),
          parsedSnapshotToolIds: snapshotIds, streamToolIds: streamIds,
          snapshotMatchesStream: JSON.stringify(snapshotIds) === JSON.stringify(streamIds),
          permission: structuredClone(permission), toolEvents: structuredClone(toolEvents),
          continuation: { calls, outputs }, receiptResponseMatchesWire: providerRequests[0].response === receipts[0].responseBody };
        console.log(JSON.stringify({ responsesIdentityObservation: responsesSdkQuery ? {
          frames:observation.frames.filter(frame=>frame.type!=="response.function_call_arguments.delta"),
          streamToolIds:streamIds,parsedSnapshotToolIds:snapshotIds,snapshotMatchesStream:observation.snapshotMatchesStream,
          permissionRequestId:permission.requestId,toolEvents:toolEvents.map(event=>({type:event.type,toolCallId:event.toolCallId,ok:event.ok})),
          continuationCallIds:calls.map(call=>call.call_id),continuationOutputIds:outputs.map(output=>output.call_id),
          receiptResponseMatchesWire:observation.receiptResponseMatchesWire,
        } : observation }, null, 2));
        assert.equal(observation.receiptResponseMatchesWire, true);
        assert.deepEqual(calls.map(call => call.call_id), streamIds);
        assert.deepEqual(outputs.map(output => output.call_id), streamIds);
        assert.equal(atPermission.pending[0].toolCallId, streamIds[0]);
        assert.equal(toolEvents.filter(event => event.type === "tool_call_started").length, 1);
        assert.equal(toolEvents.filter(event => event.type === "tool_call_finished").length, 1);
        assert.ok(toolEvents.every(event => event.toolCallId === streamIds[0]));
        identity.responses = observation;
      }
    }
    let suggestionObservation;
    if (suggestionAccounting) {
      const nonstream = providerRequests.filter(call => JSON.parse(call.body).stream !== true);
      const suggestions = events.filter(event => event.type === "prompt_suggestion");
      suggestionObservation = { sdkSessionPromptSuggestions: requestSuggestions ? true : "omitted",
        providerPosts: providerRequests.map(call => {
          const body = JSON.parse(call.body);
          const completion = body.stream === true ? undefined : JSON.parse(call.response);
          return { status: call.status, stream: body.stream ?? false, toolCount: body.tools?.length ?? 0,
            matchesReceipt: receipts.some(record => JSON.stringify(JSON.parse(record.requestBody)) === JSON.stringify(body)),
            hasSuggestionSystemPrompt: body.stream === true ? undefined : body.messages.some(message => message.role === "system"
              && typeof message.content === "string" && message.content.startsWith("Suggest the single most useful next message")),
            usage: completion?.usage, completionText: completion?.choices?.[0]?.message?.content };
        }),
        nonstreamCount: nonstream.length, suggestionEvents: suggestions, abortObservation,
        eventTypes: events.map(event => event.type) };
      assert.equal(providerRequests.filter(call => JSON.parse(call.body).stream === true).length, 2);
      assert.equal(nonstream.length, requestSuggestions ? 1 : 0);
      assert.equal(suggestions.length, requestSuggestions && !suggestionAbort ? 1 : 0);
      if (requestSuggestions) {
        const body = JSON.parse(nonstream[0].body);
        const completion = JSON.parse(nonstream[0].response);
        assert.equal(nonstream[0].status, 200);
        assert.ok(body.messages.some(message => message.role === "system" && typeof message.content === "string"
          && message.content.startsWith("Suggest the single most useful next message")));
        assert.ok(completion.usage?.total_tokens > 0);
        if (!suggestionAbort) assert.ok(typeof suggestions[0].suggestion === "string" && suggestions[0].suggestion.length > 0);
        assert.equal(suggestionObservation.providerPosts.filter(post => !post.matchesReceipt).length, 1);
        if (!suggestionAbort) assert.ok(events.findIndex(event => event.type === "prompt_suggestion") < events.findIndex(event => event.type === "turn_completed"));
      }
    }
    const result = {
      mode,
      protocol: responsesProtocol ? "openai-responses" : "openai",
      identity,
      permissionAbortObservation,
      competingObservation,
      suggestionObservation,
      toolOutputContract: legacyInvalidToolOutput ? "legacy-invalid" : "content-array",
      events: events.map((event) => ({ type: event.type, code: event.code, finishReason: event.finishReason, ok: event.ok, message: event.message })),
      permissionRequests: events.filter((event) => event.type === "permission_request").length,
      permissionDenied: events.filter((event) => event.type === "permission_denied").length,
      modelRequests: events.filter((event) => event.type === "model_request_started").length,
      toolCalls: toolCalls.length,
      durableRun: run ? {
        state: run.state,
        revision: run.revision,
        lastSeq: run.lastSeq,
        resultType: run.result?.type ?? null,
        finishReason: run.result?.finishReason ?? null,
        usage: run.result?.usage ?? null,
      } : null,
      receipts: receipts.map((receipt) => ({
        attempt: receipt.attempt,
        outcome: receipt.outcome,
        responseComplete: receipt.responseComplete,
        hasUsage: receipt.usage !== undefined,
        hasNativeCost: receipt.nativeCost !== undefined,
        hasCostUsd: receipt.costUsd !== undefined,
      })),
    };
    assert.equal(result.permissionRequests, 1);
    assert.ok(events.some((event) => event.type === "turn_completed" || event.type === "error"));
    assert.equal(result.toolCalls, effectiveDecision === "allow" && !permissionAbort ? 1 : 0);
    assert.ok(result.modelRequests >= 1);
    assert.ok(result.durableRun);
    if (!legacyInvalidToolOutput) {
      assert.equal(result.durableRun.state, permissionAbort ? "aborted" : "completed");
      assert.equal(result.modelRequests, permissionAbort ? 1 : 2);
      assert.equal(result.receipts.length, permissionAbort ? 1 : 2);
      assert.equal(events.some((event) => event.code === "gateway_submit_failed"), false);
    }
    if (permissionAbort) {
      assert.equal(permissionAbortObservation.pendingAfter, 0);
      assert.deepEqual(permissionAbortObservation.lateDecision, { delivered: false });
      assert.equal(providerRequests.length, 1);
      assert.equal(providerRequests[0].status, 200);
      assert.deepEqual(JSON.parse(providerRequests[0].body), JSON.parse(receipts[0].requestBody));
    }
    if (result.receipts.length === 0) console.log(JSON.stringify({ warning: "no invocation receipts", result }, null, 2));
    assert.equal(result.receipts.every((receipt) => receipt.hasUsage === false && receipt.hasNativeCost === false && receipt.hasCostUsd === false), true);
    if (includeUsage) {
      assert.equal(providerRequests.length, permissionAbort ? 1 : 2);
      const attempts = providerRequests.map((post, index) => {
        const body = JSON.parse(post.body);
        if (responsesProtocol) {
          assert.equal(new URL(post.path, "http://localhost").pathname, "/v1/responses");
          assert.equal(body.stream, true);
          assert.equal(body.stream_options, undefined);
          assert.equal(receipts[index].protocol, "openai-responses");
        } else assert.equal(body.stream_options.include_usage, true);
        assert.equal(post.status, 200);
        assert.deepEqual(body, JSON.parse(receipts[index].requestBody));
        assert.equal(post.response, receipts[index].responseBody);
        const usage = reportedUsage(post.response);
        assert.equal(usage.length, 1);
        assert.ok(usage[0].total_tokens > 0);
        return { requestLogId: receipts[index].requestLogId, logicalCallId: receipts[index].logicalCallId,
          wireUsage: usage[0], terminalFrames: responsesProtocol ? sseFrames(post.response)
            .filter(frame => ["response.completed", "response.incomplete", "response.failed"].includes(frame.type))
            .map(frame => ({ type: frame.type, responseId: frame.response?.id, status: frame.response?.status,
              incompleteDetails: frame.response?.incomplete_details, usage: frame.response?.usage,
              ...(!responsesSdkQuery ? {output: frame.response?.output} : {}) })) : undefined,
          accountingKeys: Object.keys(receipts[index]).filter(key => /usage|cost|settle/i.test(key)) };
      });
      const expectedUsage = attempts.reduce((sum, attempt) => ({
        inputTokens: sum.inputTokens + (responsesProtocol ? attempt.wireUsage.input_tokens : attempt.wireUsage.prompt_tokens),
        outputTokens: sum.outputTokens + (responsesProtocol ? attempt.wireUsage.output_tokens : attempt.wireUsage.completion_tokens),
        totalTokens: sum.totalTokens + attempt.wireUsage.total_tokens,
      }), { inputTokens: 0, outputTokens: 0, totalTokens: 0 });
      const terminal = events.find(event => event.type === "turn_completed");
      result.providerUsage = { attempts, expectedUsage, liveUsage: terminal?.usage, durableRunUsage: run.result?.usage };
      console.log(JSON.stringify({ gatewayUsageObservation: result.providerUsage }, null, 2));
      if (responsesSdkQuery) {
        const sdkResult=await sdkRunQuery.result();
        const sdkUsage=await sdkRunQuery.usage();
        const sdkModels=await sdkRunQuery.modelUsage();
        const gatewayUsage=await gateway.usageSnapshot({sessionKey,projectKey:caseRoot});
        const gatewayModels=await gateway.modelUsageSnapshot({sessionKey,projectKey:caseRoot});
        const expectedSdkUsage={...gatewayUsage.aggregate,scope:gatewayUsage.scope,
          inputTokens:gatewayUsage.aggregate.totalInputTokens,outputTokens:gatewayUsage.aggregate.totalOutputTokens,
          totalCostUsd:gatewayUsage.aggregate.totalCost};
        assert.deepEqual(sdkUsage,expectedSdkUsage);
        assert.deepEqual(sdkModels,gatewayModels);
        if(routerStats){
          assert.equal(sdkUsage.scope,"session");
          assert.equal(sdkUsage.totalRequests,attempts.length);
          assert.equal(sdkUsage.inputTokens,expectedUsage.inputTokens);
          assert.equal(sdkUsage.outputTokens,expectedUsage.outputTokens);
          assert.equal(sdkModels.models.reduce((sum,model)=>sum+model.totalTokens,0),expectedUsage.totalTokens);
        }
        const sdkResults=sdkMessages.filter(message=>message.type==="result");
        assert.equal(sdkResults.length,1);
        assert.deepEqual(sdkResults[0].usage,terminal.usage);
        assert.deepEqual(sdkResult.usage,terminal.usage);
        assert.equal(sdkPermissionCallbacks.length,1);
        assert.equal(sdkPermissionCallbacks[0].requestId,permission.requestId);
        assert.equal(sdkPermissionCallbacks[0].toolName,"audit_tool");
        assert.equal(sdkDecisions.length,1);
        assert.equal(sdkDecisions[0].params.decision,"deny");
        assert.deepEqual(sdkDecisions[0].response,{delivered:true});
        result.responsesSdk={result:sdkResult,usage:sdkUsage,modelUsage:sdkModels,
          callbacks:sdkPermissionCallbacks,decisions:sdkDecisions,
          messageTypes:sdkMessages.map(message=>message.type),resultMessageCount:sdkResults.length,
          resultUsageEqualsGateway:true,statsEqualGateway:true};
        console.log(JSON.stringify({responsesSdkQueryObservation:{...result.responsesSdk,
          result:{status:sdkResult.status,finishReason:sdkResult.finishReason,usage:sdkResult.usage},
          messageTypes:[...new Set(result.responsesSdk.messageTypes)]}},null,2));
      }
      if (!permissionAbort) {
        for (const key of ["inputTokens", "outputTokens", "totalTokens"]) {
          assert.equal(terminal.usage[key], expectedUsage[key]);
          assert.equal(run.result.usage[key], expectedUsage[key]);
        }
      }
      if (permissionAbort) {
        assert.deepEqual(permissionAbortObservation.beforeAbortUsage, attempts.map(attempt => attempt.wireUsage));
        assert.equal(permissionAbortObservation.durableCompletionUsage.length, 1);
        assert.deepEqual(permissionAbortObservation.durableCompletionUsage[0], terminal.usage);
      }
      const { getPilotProjectChatDir } = await import("../../../../src/pilot/paths.ts");
      const { sanitizeSessionIdForPath } = await import("../../../../src/session/storage/ProjectSessionStorage.ts");
      const transcriptPath = join(getPilotProjectChatDir(caseRoot, caseRoot), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
      const readerSource = `
        import assert from "node:assert/strict";
        import { readFile } from "node:fs/promises";
        import { readTranscript } from "./src/session/transcript/TranscriptReader.ts";
        import { replayTranscriptEntries } from "./src/session/transcript/TranscriptReplay.ts";
        import { SessionAgentLoopOperationLedger } from "./src/agent/modules/transport/sessionOperationLedger.ts";
        const before = await readFile(process.argv[1], "utf8");
        const history = await readTranscript(process.argv[1]);
        const replay = replayTranscriptEntries(history.entries);
        const results = history.entries.filter(entry => entry.type === "turn_result");
        const modelUsage = history.entries.filter(entry => entry.type === "model_stream_event" && entry.event.type === "usage")
          .map(entry => ({ sequence: entry.sequence, usage: entry.event.usage }));
        const toolBlocks = history.entries.flatMap(entry => (entry.message?.content ?? [])
          .filter(block => block.type === "tool_call" || block.type === "tool_result")
          .map(block => ({ sequence: entry.sequence, type: block.type, id: block.id,
            toolCallId: block.toolCallId, name: block.name, isError: block.isError })));
        const operations = history.entries.filter(entry => entry.type === "agent_loop_operation_terminal").map(entry => ({
          sequence: entry.sequence, operationId: entry.operationId, requestId: entry.requestId, streamId: entry.streamId,
          lastAppliedSequence: entry.lastAppliedSequence, outcome: entry.outcome, result: entry.result,
          code: entry.code, error: entry.error,
        }));
        const started = history.entries.find(entry => entry.type === "agent_loop_operation_started");
        let writeCalls=0;
        const ledger = new SessionAgentLoopOperationLedger({ sessionId: started.sessionId, restoredEntries: history.entries,
          transcript: { recordSessionEvent() { writeCalls++;throw Error("cold reader must not write"); } } });
        const identity={ sessionId: started.sessionId, turnId: started.turnId,
          runId: started.runId, operationId: started.operationId, requestId: started.requestId, binding: started.binding,
          ...(started.idempotencyKey ? {idempotencyKey:started.idempotencyKey} : {}) };
        const recovery = await ledger.recover(identity);
        let ledgerIdentity;
        if (${retentionLedgerIdentity}) {
          assert.deepEqual(history.diagnostics,[]);assert.deepEqual(replay.diagnostics,[]);
          assert.equal(operations.length,1);assert.equal(results.length,1);
          assert.equal(recovery.state,"terminal");assert.equal(recovery.resolution.outcome,"completed");
          assert.deepEqual(recovery.resolution.result,operations[0].result);
          assert.deepEqual(recovery.resolution.result,results[0].result);
          const variants=[
            {name:"same",input:identity},
            {name:"new-request",input:{...identity,requestId:identity.requestId+"-cold"}},
            {name:"new-binding",input:{...identity,binding:{...identity.binding,
              moduleInstanceId:identity.binding.moduleInstanceId+"-cold",connectionGeneration:identity.binding.connectionGeneration+1}}},
          ];
          const queries=variants.map(({name,input})=>{const value=ledger.recover(input);
            assert.deepEqual(value,recovery);return {name,state:value.state,outcome:value.resolution.outcome};});
          const misses=["runId","turnId","operationId","idempotencyKey"].map(key=>{
            const value=ledger.recover({...identity,[key]:String(identity[key]??"none")+"-different"});
            assert.equal(value,undefined);return key;});
          const mutated=ledger.recover(identity);mutated.resolution.result.usage.totalTokens=-1;
          assert.deepEqual(ledger.recover(identity),recovery);
          assert.equal(writeCalls,0);
          ledgerIdentity={pid:process.pid,operationId:identity.operationId,requestId:identity.requestId,binding:identity.binding,
            terminalSequence:operations[0].sequence,lastAppliedSequence:operations[0].lastAppliedSequence,
            streamId:operations[0].streamId,queries,misses,fullResultEqualsTurnResult:true,
            usage:recovery.resolution.result.usage,queryMutationIsolated:true,writeCalls};
        }
        let stdioRecovery;
        if (${retentionStdioRecovery}) {
          const { probeColdOperationStdioRecovery } = await import("./docs/architecture/runtime-review-20261016/C/cold-terminal-stdio-recovery-probe.mjs");
          stdioRecovery = await probeColdOperationStdioRecovery({ledger,identity,recovery});
          assert.equal(writeCalls,0);
        }
        const after = await readFile(process.argv[1], "utf8");
        console.log(JSON.stringify({ entryCount: history.entries.length, readDiagnostics: history.diagnostics,
          replayDiagnostics: replay.diagnostics, resultCount: results.length, resultUsage: results[0]?.result.usage,
          resultType: results[0]?.result.type, resultTurns: results[0]?.result.turns, resultErrors: results[0]?.result.errors,
          modelUsage, toolBlocks,
          operations, ledgerIdentity, stdioRecovery, recoveredOperation: { state: recovery?.state, outcome: recovery?.resolution?.outcome,
            result: recovery?.resolution?.result },
          replayUsage: replay.usage, fileUnchanged: before === after }));
      `;
      const reader = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", readerSource, transcriptPath],
        { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
      const readerExit = new Promise((resolve, reject) => { reader.once("error", reject); reader.once("close", resolve); });
      let output = "";
      let error = "";
      reader.stdout.on("data", chunk => { output += String(chunk); });
      reader.stderr.on("data", chunk => { error += String(chunk); });
      assert.equal(await readerExit, 0, error);
      const reopened = JSON.parse(output);
      if (responsesIdentity) {
        const calls = reopened.toolBlocks.filter(block => block.type === "tool_call");
        const outputs = reopened.toolBlocks.filter(block => block.type === "tool_result");
        assert.equal(calls.length, 1);
        assert.equal(outputs.length, 1);
        assert.equal(calls[0].id, identity.responseToolIds[0]);
        assert.equal(outputs[0].toolCallId, identity.responseToolIds[0]);
        identity.responses.coldToolBlocks = reopened.toolBlocks;
        console.log(JSON.stringify({ responsesIdentityCold: { toolBlocks: reopened.toolBlocks,
          snapshotMatchesStream: identity.responses.snapshotMatchesStream, fileUnchanged: reopened.fileUnchanged } }, null, 2));
      }
      assert.equal(reopened.resultCount, 1);
      assert.equal(reopened.fileUnchanged, true);
      if (!permissionAbort) {
        for (const key of ["inputTokens", "outputTokens", "totalTokens"]) {
          assert.equal(reopened.resultUsage[key], expectedUsage[key]);
          assert.equal(reopened.replayUsage[key], expectedUsage[key]);
        }
      }
      result.providerUsage.reopened = reopened;
      if (routerStats) {
        const statsPath = join(caseRoot, "router", "stats.jsonl");
        const before = await readFile(statsPath, "utf8");
        const allRecords = before.trim().split("\n").map(JSON.parse);
        const records = statsMigration ? allRecords.filter(record => record.attemptId !== "legacy-seed") : allRecords;
        if (statsMigration) assert.deepEqual(allRecords.filter(record => record.attemptId === "legacy-seed"), [migrationSeed]);
        assert.equal(records.length, statsRetentionLock === "overlap" ? 1 : attempts.length);
        const observedRecords = retentionObservation?.originalRecords ?? records;
        for (const [index, record] of observedRecords.entries()) {
          assert.equal(record.invocationId, attempts[index].logicalCallId);
          assert.ok(record.attemptId);
          assert.equal(record.status, "completed");
          assert.equal(record.usageSource, "provider");
          assert.equal(record.usage.inputTokens, responsesProtocol ? attempts[index].wireUsage.input_tokens : attempts[index].wireUsage.prompt_tokens);
          assert.equal(record.usage.outputTokens, responsesProtocol ? attempts[index].wireUsage.output_tokens : attempts[index].wireUsage.completion_tokens);
          assert.equal(record.usage.totalTokens, attempts[index].wireUsage.total_tokens);
        }
        if (statsRetentionLock === "overlap") assert.deepEqual(records, [observedRecords[0]]);
        const live = JSON.parse(JSON.stringify({
          usage: await gateway.usageSnapshot({ projectKey: caseRoot, sessionKey }),
          models: await gateway.modelUsageSnapshot({ projectKey: caseRoot, sessionKey }),
        }));
        assert.equal(live.usage.scope, "session");
        assert.equal(live.usage.aggregate.totalRequests, attempts.length);
        assert.equal(live.models.models[0].totalTokens, expectedUsage.totalTokens);
        assert.equal(live.usage.aggregate.totalInputTokens, expectedUsage.inputTokens);
        assert.equal(live.usage.aggregate.totalOutputTokens, expectedUsage.outputTokens);
        if (statsMigration) {
          assert.equal(mode, "allow"); assert.equal(result.toolCalls, 1); assert.equal(attempts.length, 2);
          const rawBefore = await Promise.all(invocationPaths.map(path => readFile(path, "utf8")));
          const transcriptBefore = await readFile(transcriptPath, "utf8");
          const runBefore = await gateway.runGet({ projectKey: caseRoot, sessionKey, runId });
          const eventsBefore = await gateway.runEvents({ projectKey: caseRoot, sessionKey, runId });
          if (statsMigration === "overlap") {
            await writeFile(join(caseRoot, "router", "release"), ""); await migrationExit;
          }
          assert.equal(migrationResult.fetches, 0);
          const after = await readFile(statsPath, "utf8");
          const afterRecords = after.trim().split("\n").map(JSON.parse);
          assert.deepEqual(afterRecords, statsMigration === "overlap" ? [migrationSeed] : allRecords);
          assert.equal(await readFile(join(caseRoot, "router", "stats.json.bak"), "utf8"), migrationSource);
          const source = `
            import {readFile} from "node:fs/promises";
            import {TokenStatsCollector} from "./src/router/stats/TokenStatsCollector.ts";
            const [path,id]=process.argv.slice(1),before=await readFile(path,"utf8");
            const stats=new TokenStatsCollector({enabled:true,filePath:path});
            try {console.log(JSON.stringify({pid:process.pid,global:stats.snapshot(),session:stats.sessionSnapshot(id),
              models:stats.modelUsageSnapshot(id),fileUnchanged:before===await readFile(path,"utf8")}));}
            finally {stats.dispose();}
          `;
          const cold = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source, statsPath, sessionKey],
            { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
          let output = "", error = "";
          const exit = new Promise((resolve, reject) => { cold.once("error", reject); cold.once("close", resolve); });
          cold.stdout.on("data", chunk => { output += chunk; }); cold.stderr.on("data", chunk => { error += chunk; });
          const timer = setTimeout(() => cold.kill("SIGKILL"), 30000);
          let code; try { code = await exit; } finally { clearTimeout(timer); }
          assert.equal(code, 0, error);
          const snapshot = JSON.parse(output); assert.equal(snapshot.fileUnchanged, true);
          if (statsMigration === "overlap") {
            assert.equal(snapshot.session, undefined); assert.deepEqual(snapshot.models, []);
            assert.equal(snapshot.global.totalRequests, 1); assert.equal(snapshot.global.totalInputTokens, 8);
          } else {
            assert.deepEqual(snapshot.session.requestLog, records);
            const {perModelUsage,...aggregate}=snapshot.session.aggregate; assert.ok(perModelUsage);
            assert.deepEqual(aggregate,live.usage.aggregate); assert.deepEqual(snapshot.models,live.models.models);
          }
          assert.deepEqual(await gateway.runGet({ projectKey: caseRoot, sessionKey, runId }),runBefore);
          assert.deepEqual(await gateway.runEvents({ projectKey: caseRoot, sessionKey, runId }),eventsBefore);
          assert.deepEqual({usage:await gateway.usageSnapshot({projectKey:caseRoot,sessionKey}),
            models:await gateway.modelUsageSnapshot({projectKey:caseRoot,sessionKey})},live);
          assert.equal(await readFile(transcriptPath,"utf8"),transcriptBefore);
          assert.deepEqual(await Promise.all(invocationPaths.map(path=>readFile(path,"utf8"))),rawBefore);
          assert.equal(await readFile(statsPath,"utf8"),after);
          result.migrationObservation={mode:statsMigration,migrationPid:migrationResult.pid,coldPid:snapshot.pid,
            requests:result.permissionRequests,toolCalls:result.toolCalls,attempts:actualSummary(records),
            beforeIds:allRecords.map(record=>record.attemptId),afterIds:afterRecords.map(record=>record.attemptId),
            liveUsage:live.usage.aggregate,liveModels:live.models.models,cold:snapshot,
            runTokens:run.result.usage.totalTokens,replayTokens:reopened.replayUsage.totalTokens,
            transcriptEntries:reopened.entryCount,receiptCount:receipts.length,
            originalRunEventsUsageUnchanged:true,transcriptRawStatsUnchanged:true,
            scope:"real Gateway WS allow turn/default stdio/two provider calls; synthetic legacy seed/controlled migration pause; no Gateway reopen/ACP/crash/old settlement recovery"};
          console.log(JSON.stringify({migrationObservation:result.migrationObservation},null,2));
        } else {
        const coldSource = `
          import {readFile} from "node:fs/promises";
          import {TokenStatsCollector} from "./src/router/stats/TokenStatsCollector.ts";
          const [path,sessionId]=process.argv.slice(1);
          const before=await readFile(path,"utf8");
          const stats=new TokenStatsCollector({enabled:true,filePath:path, ...(${Boolean(statsRetentionLock)} ? {retentionMs:86400000} : {})});
          try {console.log(JSON.stringify({pid:process.pid,session:stats.sessionSnapshot(sessionId),
            models:stats.modelUsageSnapshot(sessionId),fileUnchanged:before===await readFile(path,"utf8")}));}
          finally {stats.dispose();}
        `;
        const cold = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", coldSource, statsPath, sessionKey],
          { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
        const coldExit = new Promise((resolve, reject) => { cold.once("error", reject); cold.once("close", resolve); });
        let coldOutput = "", coldError = "";
        cold.stdout.on("data", chunk => { coldOutput += String(chunk); });
        cold.stderr.on("data", chunk => { coldError += String(chunk); });
        const timer = setTimeout(() => cold.kill("SIGKILL"), 30000);
        let code;
        try { code = await coldExit; } finally { clearTimeout(timer); }
        assert.equal(code, 0, coldError);
        const snapshot = JSON.parse(coldOutput);
        assert.equal(snapshot.fileUnchanged, true);
        assert.deepEqual(snapshot.session.requestLog, records);
        const { perModelUsage: coldPerModelUsage, ...coldPublicAggregate } = snapshot.session.aggregate;
        assert.ok(coldPerModelUsage);
        if (statsRetentionLock === "overlap") {
          assert.equal(snapshot.session.aggregate.totalRequests, 1);
          assert.equal(snapshot.models[0].totalTokens, attempts[0].wireUsage.total_tokens);
          assert.ok(Math.abs(snapshot.session.aggregate.totalCost - records[0].cost.total) < 1e-12);
        } else {
          assert.deepEqual(coldPublicAggregate, live.usage.aggregate);
          assert.deepEqual(snapshot.models, live.models.models);
        }
        assert.equal(await readFile(statsPath, "utf8"), before);
        result.routerStats = { records, live, cold: snapshot,
          scope: `real fixed-route ${permissionAbort ? "permission-abort" : selectedCase}, native stats and public Gateway usage; independent collector reads while original Gateway lives; no old settlement restore or crash` };
        if (!statsRetentionLock) console.log(JSON.stringify({ routerStatsObservation: result.routerStats }, null, 2));
        if (statsRetentionLock) {
          result.retentionObservation = { ...retentionObservation,
            ...(retentionLedgerIdentity ? { ledgerIdentity: reopened.ledgerIdentity } : {}),
            ...(retentionStdioRecovery ? { stdioRecovery: reopened.stdioRecovery } : {}),
            liveTokens: live.models.models[0].totalTokens, coldTokens: snapshot.models[0].totalTokens,
            runTokens: run.result.usage.totalTokens, coldTranscriptTokens: reopened.replayUsage.totalTokens,
            transcriptEntries: reopened.entryCount, coldStatsPid: snapshot.pid,
            permissionRequests: result.permissionRequests, toolCalls: result.toolCalls,
            rawReceiptCount: receipts.length, coldFileUnchanged: snapshot.fileUnchanged };
          if (retentionGatewayReopen) {
            const originalRun = JSON.parse(JSON.stringify(run));
            const originalEvents = await gateway.runEvents({ sessionKey, projectKey: caseRoot, runId });
            const originalTranscript = await readFile(transcriptPath, "utf8");
            const rawFiles = await Promise.all(invocationPaths.map(path => readFile(path, "utf8")));
            const originalPosts = providerRequests.length;
            client.close(); await server.close(); await local.dispose(); localDisposed = true;
            const source = `
              import assert from "node:assert/strict";
              import {createLocalGateway} from "./src/cli/createLocalGateway.ts";
              import {startGatewayServer} from "./src/gateway/server/GatewayServer.ts";
              import {GatewayWsClient} from "./src/gateway/client/GatewayWsClient.ts";
              import {RemoteGateway} from "./src/gateway/client/RemoteGateway.ts";
              const [root,sessionKey,runId,permissionId]=process.argv.slice(1);
              let fetchCalls=0,titleCalls=0,toolCalls=0,stageCalls=0,appendCalls=0;
              globalThis.fetch=async()=>{fetchCalls++;throw Error("Retention cold Gateway must not send");};
              const local=createLocalGateway({projectRoot:root,pilotHome:root,
                env:{...process.env,PILOTDECK_STORAGE_ROOT:root+"/invocations"},
                ...(${retentionCompletedReplay} ? {invocationLogSink:{stage(){stageCalls++;throw Error("Unexpected stage");},
                  append(){appendCalls++;throw Error("Unexpected append");}},
                  extraTools:[{name:"audit_tool",description:"Audit tool.",kind:"custom",title:"Audit Tool",alwaysLoad:true,
                    inputSchema:{type:"object",properties:{}},isReadOnly:()=>false,isConcurrencySafe:()=>false,
                    execute:async()=>{toolCalls++;throw Error("Unexpected tool");}}]} : {}),
                sessionTitleProviderFactory:()=>({providerId:"c-retention-no-title",generate:async()=>{titleCalls++;return null;}})});
              const server=await startGatewayServer({gateway:local.gateway,port:0,token:"c-retention-reopen"});
              const client=new GatewayWsClient({url:server.wsUrl,token:server.token,clientName:"web"});
              try {await client.connect();const gateway=new RemoteGateway(client);
                const run=await gateway.runGet({sessionKey,projectKey:root,runId});
                const events=await gateway.runEvents({sessionKey,projectKey:root,runId});
                const usage=await gateway.usageSnapshot({sessionKey,projectKey:root});
                const models=await gateway.modelUsageSnapshot({sessionKey,projectKey:root});
                const pending=await gateway.listPermissions({sessionKey,projectKey:root});
                const late=await gateway.permissionDecide({sessionKey,requestId:permissionId,decision:"allow"});
                let replay;
                if (${retentionCompletedReplay}) {
                  const input={sessionKey,projectKey:root,channelKey:"web",runId,
                    message:"Use audit_tool exactly once now, then report the result.",mode:"default",
                    basePermissionMode:"default",canPrompt:true,allowedTools:["audit_tool"]};
                  const duplicate=[],conflict=[],historicalDecisions=[];
                  for await(const event of gateway.submitTurn(input)) {
                    duplicate.push(event);
                    if(event.type==="permission_request") historicalDecisions.push(await gateway.permissionDecide({
                      sessionKey,requestId:event.requestId,decision:"allow"}));
                  }
                  for await(const event of gateway.submitTurn({...input,message:"Changed completed retention run request."})) conflict.push(event);
                  assert.deepEqual(duplicate,events.events.map(entry=>entry.event));
                  assert.equal(conflict.length,1);assert.equal(conflict[0].code,"conflict");
                  assert.ok(historicalDecisions.length>0);assert.ok(historicalDecisions.every(item=>!item.delivered));
                  assert.deepEqual(await gateway.runGet({sessionKey,projectKey:root,runId}),run);
                  assert.deepEqual(await gateway.runEvents({sessionKey,projectKey:root,runId}),events);
                  assert.deepEqual(await gateway.usageSnapshot({sessionKey,projectKey:root}),usage);
                  assert.deepEqual(await gateway.modelUsageSnapshot({sessionKey,projectKey:root}),models);
                  assert.equal(toolCalls,0);assert.equal(stageCalls,0);assert.equal(appendCalls,0);
                  replay={events:duplicate.length,durableEventsEqual:true,historicalDecisions,
                    conflictCode:conflict[0].code,terminalUsage:duplicate.find(event=>event.type==="turn_completed")?.usage,
                    runEventsStatsUnchanged:true,toolCalls,stageCalls,appendCalls};
                }
                console.log(JSON.stringify({pid:process.pid,run,events,usage,models,pending,late,fetchCalls,titleCalls,replay}));
              } finally {client.close();await server.close();await local.dispose();}
            `;
            retentionReopenChild = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
              caseRoot, sessionKey, runId, permission.requestId],
              { cwd: process.cwd(), env: { ...process.env, PILOT_HOME: caseRoot }, stdio: ["ignore", "pipe", "pipe"] });
            let reopenOutput = "", reopenError = "";
            retentionReopenExit = new Promise((resolve, reject) => {
              retentionReopenChild.once("error", reject);
              retentionReopenChild.once("close", code => resolve(code));
            });
            retentionReopenExit.catch(() => {});
            retentionReopenChild.stdout.on("data", chunk => { reopenOutput += chunk; });
            retentionReopenChild.stderr.on("data", chunk => { reopenError += chunk; });
            const reopenTimer = setTimeout(() => retentionReopenChild.kill("SIGKILL"), 30000);
            let reopenCode;
            try { reopenCode = await retentionReopenExit; } finally { clearTimeout(reopenTimer); }
            assert.equal(reopenCode, 0, reopenError);
            const coldGateway = JSON.parse(reopenOutput);
            assert.deepEqual(coldGateway.run, originalRun);
            assert.deepEqual(coldGateway.events, originalEvents);
            assert.equal(coldGateway.usage.scope, "session"); assert.equal(coldGateway.models.scope, "session");
            assert.deepEqual(coldGateway.usage.aggregate, coldPublicAggregate);
            assert.deepEqual(coldGateway.models.models, snapshot.models);
            const publicRecords = records.map(record => ({
              ...(record.turnId ? { turnId: record.turnId } : {}), provider: record.provider, model: record.model,
              ...(record.role ? { role: record.role } : {}), usage: record.usage,
              ...(record.cost ? { cost: record.cost } : {}), ...(record.costSource ? { costSource: record.costSource } : {}),
              startedAt: record.startedAt, endedAt: record.endedAt,
            }));
            assert.deepEqual(coldGateway.usage.requests, publicRecords);
            assert.equal(coldGateway.pending.requests.length, 0); assert.deepEqual(coldGateway.late, { delivered: false });
            assert.equal(coldGateway.fetchCalls, 0); assert.equal(coldGateway.titleCalls, 0);
            assert.equal(providerRequests.length, originalPosts);
            assert.equal(await readFile(statsPath, "utf8"), before);
            assert.equal(await readFile(transcriptPath, "utf8"), originalTranscript);
            for (const [index, path] of invocationPaths.entries()) assert.equal(await readFile(path, "utf8"), rawFiles[index]);
            result.retentionObservation.reopen = { pid: coldGateway.pid, code: reopenCode,
              runDeepEqual: true, eventsDeepEqual: true, runState: coldGateway.run.state,
              runTokens: coldGateway.run.result.usage.totalTokens, statsRequests: coldGateway.usage.aggregate.totalRequests,
              statsTokens: coldGateway.models.models[0].totalTokens, statsCost: coldGateway.usage.aggregate.totalCost,
              publicProjectionsEqualCold: true, pending: 0, latePermission: coldGateway.late,
              fetchCalls: 0, titleCalls: 0, newProviderPosts: 0, rawStatsTranscriptUnchanged: true };
            if (retentionCompletedReplay) {
              assert.equal(coldGateway.replay.runEventsStatsUnchanged, true);
              assert.equal(coldGateway.replay.terminalUsage.totalTokens, expectedUsage.totalTokens);
              result.retentionObservation.reopen.replay = coldGateway.replay;
            }
          }
          console.log(JSON.stringify({ gatewayRetentionObservation: {
            ...result.retentionObservation, originalRecords: actualSummary(result.retentionObservation.originalRecords),
          } }, null, 2));
        }
        }
      }
      if (!statsRetentionLock) console.log(JSON.stringify({ gatewayUsageColdObservation: result.providerUsage }, null, 2));
      if (permissionAbort) {
        assert.equal(reopened.modelUsage.length, 1);
        for (const key of ["inputTokens", "outputTokens", "totalTokens"]) {
          assert.equal(reopened.modelUsage[0].usage[key], expectedUsage[key]);
        }
        assert.deepEqual(terminal.usage, {});
        assert.deepEqual(run.result.usage, {});
        assert.deepEqual(reopened.resultUsage, {});
        assert.deepEqual(reopened.replayUsage, {});
        assert.equal(reopened.resultType, "aborted");
        assert.equal(reopened.resultTurns, 0);
        if (sidecarTerminal) {
          const finals = sidecarFrames.filter(frame => frame.direction === "receive" && frame.message?.final);
          assert.equal(finals.length, 1);
          const final = finals[0].message;
          assert.equal(final.outcome, "cancelled");
          assert.equal(final.payload?.result, undefined);
          assert.equal(reopened.operations.length, 1);
          assert.equal(final.operationId, reopened.operations[0].operationId);
          assert.equal(final.requestId, reopened.operations[0].requestId);
          assert.equal(final.streamId, reopened.operations[0].streamId);
          assert.equal(reopened.operations[0].outcome, "cancelled");
          assert.deepEqual(reopened.operations[0].result.usage, {});
          assert.equal(reopened.recoveredOperation.state, "terminal");
          assert.deepEqual(reopened.recoveredOperation.result, reopened.operations[0].result);
          result.providerUsage.sidecarFrames = sidecarFrames.filter(frame => frame.message || frame.controlResponse);
        }
      }
    }
    if (permissionCompeting) {
      const entries = [];
      let afterSequence;
      while (true) {
        const page = await gateway.nativeArchiveEntries({ sessionKey, projectKey: caseRoot, afterSequence, limit: 200 });
        entries.push(...page.entries);
        if (page.complete) break;
        assert.ok(page.nextSequence > (afterSequence ?? 0));
        afterSequence = page.nextSequence;
      }
      const callId = identity.responseToolIds[0];
      const callCount = entries.flatMap(entry => entry.message?.content ?? [])
        .filter(block => block.type === "tool_call" && block.id === callId).length;
      const resultEntries = entries.filter(entry => entry.message?.content?.some(block => block.type === "tool_result" && block.toolCallId === callId));
      assert.equal(callCount, 1);
      assert.equal(resultEntries.length, 1);
      const pending = await gateway.listPermissions({ sessionKey, projectKey: caseRoot });
      assert.equal(pending.requests.length, 0);
      const beforePosts = providerRequests.length;
      const lateOutcomes = await Promise.all(["allow", "deny"].map(decision => gateway.permissionDecide({
        sessionKey, requestId: permission.requestId, decision,
      })));
      assert.deepEqual(lateOutcomes, [{ delivered: false }, { delivered: false }]);
      if (sdkControlCompeting) {
        const pendingAfter = await Promise.all(sdkControls.map(control => control.permissions.list({ sessionId: sessionKey })));
        assert.deepEqual(pendingAfter, [[], []]);
        const sdkLateOutcomes = await Promise.all(sdkControls.map((control, index) => control.permissions.respond({
          sessionId: sessionKey, requestId: permission.requestId, decision: index === 0 ? "allow" : "deny",
        })));
        assert.deepEqual(sdkLateOutcomes, [{ delivered: false }, { delivered: false }]);
        Object.assign(competingObservation, { pendingAfter, sdkLateOutcomes });
      }
      assert.equal(providerRequests.length, beforePosts);
      assert.equal(beforePosts, 2);
      assert.deepEqual(await gateway.runGet({ sessionKey, projectKey: caseRoot, runId }), run);
      Object.assign(competingObservation, { archiveEntryCount: entries.length, callMessageCount: callCount,
        resultMessageCount: resultEntries.length,
        resultCommit: { receiptId: resultEntries[0].runtimeCommit?.receiptId, operationId: resultEntries[0].runtimeCommit?.operationId },
        pendingPermissions: pending.requests.length, lateOutcomes, providerPostsAfterLateDecisions: providerRequests.length,
        toolCallsAfterLateDecisions: toolCalls.length, durableRunUnchanged: true });
    }
    if (permissionFollowup) {
      const entries = [];
      let afterSequence;
      while (true) {
        const page = await gateway.nativeArchiveEntries({ sessionKey, projectKey: caseRoot, afterSequence, limit: 200 });
        entries.push(...page.entries);
        if (page.complete) break;
        assert.ok(page.nextSequence > (afterSequence ?? 0));
        afterSequence = page.nextSequence;
      }
      const blocks = entries.flatMap(entry => entry.message?.content ?? []);
      const callId = identity.responseToolIds[0];
      const callCount = blocks.filter(block => block.type === "tool_call" && block.id === callId).length;
      const resultEntries = entries.filter(entry => entry.message?.content?.some(block => block.type === "tool_result" && block.toolCallId === callId));
      assert.equal(callCount, 1);
      assert.equal(resultEntries.length, 1);
      const pending = await gateway.listPermissions({ sessionKey, projectKey: caseRoot });
      const lateDecision = await gateway.permissionDecide({ sessionKey, requestId: permission.requestId, decision: "allow" });
      assert.equal(pending.requests.length, 0);
      assert.deepEqual(lateDecision, { delivered: false });
      assert.equal(providerRequests.length, 2);
      const beforePosts = providerRequests.length;
      const rulesBeforeNext = rememberFollowup
        ? structuredClone(local.registry.permissionGrantPort().allowRules(sessionKey)) : undefined;
      if (rememberFollowup) assert.ok(rulesBeforeNext.some(rule => rule.source === "session" && rule.toolName === "audit_tool"));
      let closeObservation;
      if (rememberCloseFollowup) {
        await gateway.closeSession({ sessionKey, reason: "c-audit-remember-close" });
        closeObservation = { rpcResolved: true,
          rulesAfterClose: structuredClone(local.registry.permissionGrantPort().allowRules(sessionKey)) };
        console.log(JSON.stringify({ rememberCloseObservation: closeObservation }));
        assert.equal(closeObservation.rulesAfterClose.some(rule => rule.source === "session" && rule.toolName === "audit_tool"), false);
      }
      const nextRunId = `${runId}-after-${mode}`;
      const nextEvents = [];
      const nextDecisions = [];
      let restartObservation;
      if (rememberGatewayRestart) {
        await Promise.all(appendWrites);
        client.close();
        await server.close();
        await local.dispose();
        localDisposed = true;
        const source = `
          import assert from "node:assert/strict";
          import { readFile, readdir } from "node:fs/promises";
          import { createLocalGateway } from "./src/cli/createLocalGateway.ts";
          import { startGatewayServer } from "./src/gateway/server/GatewayServer.ts";
          import { GatewayWsClient } from "./src/gateway/client/GatewayWsClient.ts";
          import { RemoteGateway } from "./src/gateway/client/RemoteGateway.ts";
          import { JsonlInvocationLogSink } from "./src/storage/invocationStorage.ts";
          import { getPilotProjectChatDir } from "./src/pilot/paths.ts";
          import { sanitizeSessionIdForPath } from "./src/session/storage/ProjectSessionStorage.ts";
          const [root, sessionKey, oldRunId, nextRunId] = process.argv.slice(1);
          const stagedIds = [], appendedIds = [], writes = [];
          let toolCalls = 0;
          const sink = new JsonlInvocationLogSink({ root: root + "/invocations" });
          const local = createLocalGateway({ projectRoot: root, pilotHome: root,
            env: { ...process.env, PILOTDECK_STORAGE_ROOT: root + "/invocations" },
            interactionProfile: "interactive", permissionTimeoutMs: 30000,
            sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }),
            invocationLogSink: {
              stage(record) { sink.stage(record); stagedIds.push(record.requestLogId); },
              append(record) { const write = sink.append(record).then(() => appendedIds.push(record.requestLogId));
                writes.push(write); return write; },
            },
            extraTools: [{ name: "audit_tool", description: "Audit tool. When asked, call it exactly once before answering.",
              kind: "custom", title: "Audit Tool", alwaysLoad: true,
              inputSchema: { type: "object", additionalProperties: false, properties: { value: { type: "string" } } },
              isReadOnly: () => false, isConcurrencySafe: () => false,
              checkPermissions: async (_input, context) => ({ type: "ask",
                reason: { type: "tool", toolName: "audit_tool", message: "Audit permission required." },
                request: { toolCallId: context.currentToolCallId ?? "pending", toolName: "audit_tool", inputSummary: "audit tool invocation",
                  reason: { type: "tool", toolName: "audit_tool", message: "Audit permission required." },
                  options: [{ id: "allow_once", label: "Allow once" }, { id: "deny", label: "Deny" }] } }),
              execute: async () => { toolCalls++; return { content: [{ type: "text", text: "audit_tool completed" }] }; },
            }] });
          const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-remember-restart" });
          const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
          try {
            await client.connect();
            const gateway = new RemoteGateway(client);
            const oldRunBefore = await gateway.runGet({ sessionKey, projectKey: root, runId: oldRunId });
            const pendingBefore = await gateway.listPermissions({ sessionKey, projectKey: root });
            const rulesBefore = structuredClone(local.registry.permissionGrantPort().allowRules(sessionKey));
            let completedReplay;
            if (${rememberCompletedReplay}) {
              const transcriptPath = getPilotProjectChatDir(root, root) + "/" + sanitizeSessionIdForPath(sessionKey) + ".jsonl";
              const snapshot = async () => {
                const files = {};
                const visit = async directory => {
                  for (const entry of await readdir(directory, { withFileTypes: true })) {
                    const path = directory + "/" + entry.name;
                    if (entry.isDirectory()) await visit(path);
                    else files[path] = await readFile(path, "utf8");
                  }
                };
                await visit(root + "/invocations");
                return { transcript: await readFile(transcriptPath, "utf8"), files };
              };
              const before = await snapshot();
              const oldEvents = await gateway.runEvents({ sessionKey, projectKey: root, runId: oldRunId });
              const originalInput = { sessionKey, projectKey: root, channelKey: "web", runId: oldRunId,
                message: "Use audit_tool exactly once now, then report the result.", mode: "default",
                basePermissionMode: "default", canPrompt: true, allowedTools: ["audit_tool"] };
              const duplicate = [], conflict = [], historicalDecisions = [];
              let fetchCalls = 0;
              const originalFetch = globalThis.fetch;
              globalThis.fetch = (...args) => { fetchCalls++; return originalFetch(...args); };
              try {
                for await (const event of gateway.submitTurn(originalInput)) {
                  duplicate.push(event);
                  if (event.type === "permission_request") historicalDecisions.push({ requestId: event.requestId,
                    ...await gateway.permissionDecide({ sessionKey, requestId: event.requestId, decision: "allow", remember: true }) });
                }
                for await (const event of gateway.submitTurn({ ...originalInput, message: "Changed completed run request." })) conflict.push(event);
              } finally { globalThis.fetch = originalFetch; }
              assert.deepEqual(duplicate, oldEvents.events.map(entry => entry.event));
              assert.equal(conflict.length, 1); assert.equal(conflict[0].code, "conflict");
              assert.equal(fetchCalls, 0); assert.equal(toolCalls, 0);
              assert.equal(stagedIds.length, 0); assert.equal(appendedIds.length, 0);
              assert.ok(historicalDecisions.length > 0);
              assert.ok(historicalDecisions.every(decision => decision.delivered === false));
              assert.deepEqual(await gateway.runGet({ sessionKey, projectKey: root, runId: oldRunId }), oldRunBefore);
              assert.deepEqual(await gateway.runEvents({ sessionKey, projectKey: root, runId: oldRunId }), oldEvents);
              assert.deepEqual(await snapshot(), before);
              const rulesAfterReplay = structuredClone(local.registry.permissionGrantPort().allowRules(sessionKey));
              assert.ok(!rulesAfterReplay.some(rule => rule.source === "session" && rule.toolName === "audit_tool"));
              completedReplay = { events: duplicate.length, durableEventsEqual: true,
                terminalUsage: duplicate.find(event => event.type === "turn_completed")?.usage,
                historicalDecisions, conflict, fetchCalls, toolCalls, stage: stagedIds.length, append: appendedIds.length,
                runUnchanged: true, durableEventsUnchanged: true, transcriptAndInvocationsUnchanged: true, rulesAfterReplay };
            }
            const events = [], decisions = [], permissionRules = [];
            for await (const event of gateway.submitTurn({ sessionKey, projectKey: root, channelKey: "web", runId: nextRunId,
              message: "Use audit_tool exactly once now, then report the result.", mode: "default", basePermissionMode: "default",
              canPrompt: true, allowedTools: ["audit_tool"], sdkSessionConfig: { promptSuggestions: false } })) {
              events.push(event);
              if (event.type === "permission_request") {
                permissionRules.push(structuredClone(local.registry.permissionGrantPort().allowRules(sessionKey)));
                decisions.push({ requestId: event.requestId, ...await gateway.permissionDecide({ sessionKey,
                  requestId: event.requestId, decision: "deny" }) });
              }
            }
            await Promise.all(writes);
            const nextRun = await gateway.runGet({ sessionKey, projectKey: root, runId: nextRunId });
            const oldRunAfter = await gateway.runGet({ sessionKey, projectKey: root, runId: oldRunId });
            const pendingAfter = await gateway.listPermissions({ sessionKey, projectKey: root });
            const lateDecision = decisions.length ? await gateway.permissionDecide({ sessionKey,
              requestId: decisions[0].requestId, decision: "allow" }) : null;
            console.log(JSON.stringify({ rememberGatewayRestart: { pid: process.pid, oldRunBefore, oldRunAfter, nextRun,
              events, decisions, toolCalls, stagedIds, appendedIds, rulesBefore, permissionRules, completedReplay,
              rulesAfter: structuredClone(local.registry.permissionGrantPort().allowRules(sessionKey)),
              pendingBefore: pendingBefore.requests, pendingAfter: pendingAfter.requests, lateDecision } }));
          } finally { client.close(); await server.close(); await local.dispose(); }
        `;
        const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
          caseRoot, sessionKey, runId, nextRunId], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
        let output = "", error = "";
        const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
        child.stdout.on("data", chunk => { output += String(chunk); });
        child.stderr.on("data", chunk => { error += String(chunk); });
        const timer = setTimeout(() => child.kill("SIGKILL"), 120000);
        let code;
        try { code = await exit; } finally { clearTimeout(timer); await stopProcess(child); }
        console.log(JSON.stringify({ rememberGatewayRestartProcess: { code, pid: child.pid, stderr: error } }));
        assert.equal(code, 0, error);
        restartObservation = output.trim().split("\n").map(line => {
          try { return JSON.parse(line).rememberGatewayRestart; } catch { return undefined; }
        }).find(Boolean);
        assert.ok(restartObservation, output);
        console.log(JSON.stringify({ rememberGatewayRestartObservation: rememberCompletedReplay
          ? { ...restartObservation, events: restartObservation.events.map(event => ({ type: event.type,
            requestId: event.requestId, toolCallId: event.toolCallId, code: event.code, usage: event.usage })) } : restartObservation }));
        assert.deepEqual(restartObservation.oldRunBefore, run);
        assert.deepEqual(restartObservation.oldRunAfter, run);
        assert.deepEqual(restartObservation.pendingBefore, []);
        assert.deepEqual(restartObservation.pendingAfter, []);
        assert.deepEqual(restartObservation.lateDecision, { delivered: false });
        assert.equal(restartObservation.toolCalls, 0);
        assert.ok(restartObservation.permissionRules.length > 0);
        assert.ok(restartObservation.permissionRules.every(rules => !rules.some(rule => rule.source === "session" && rule.toolName === "audit_tool")));
        nextEvents.push(...restartObservation.events);
        nextDecisions.push(...restartObservation.decisions);
        stagedIds.push(...restartObservation.stagedIds);
        appendedIds.push(...restartObservation.appendedIds);
      } else for await (const event of gateway.submitTurn({ sessionKey, projectKey: caseRoot, channelKey: "web", runId: nextRunId,
        message: rememberFollowup ? "Use audit_tool exactly once now, then report the result."
          : "Do not use tools. Reply with exactly C_PERMISSION_FOLLOWUP_OK.", mode: "default", basePermissionMode: "default",
        canPrompt: true, allowedTools: ["audit_tool"], sdkSessionConfig: { promptSuggestions: false } })) {
        nextEvents.push(event);
        if (rememberCloseFollowup && event.type === "permission_request") {
          const delivered = await gateway.permissionDecide({ sessionKey, requestId: event.requestId, decision: "deny" });
          nextDecisions.push({ requestId: event.requestId, ...delivered });
        }
      }
      await Promise.all(appendWrites);
      const nextRun = restartObservation?.nextRun ?? await gateway.runGet({ sessionKey, projectKey: caseRoot, runId: nextRunId });
      const nextPosts = providerRequests.slice(beforePosts);
      const allReceipts = [];
      for (const path of await findInvocationLogs(invocationRoot)) allReceipts.push(...(await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse));
      const nextReceipts = allReceipts.filter(record => record.runId === nextRunId)
        .sort((left, right) => left.logicalCallId.localeCompare(right.logicalCallId));
      const nextReceipt = nextReceipts[0];
      assert.equal(nextRun.state, "completed");
      assert.equal(nextRun.result?.finishReason, "completed");
      assert.equal(nextEvents.some(event => event.type === "error"), false);
      assert.equal(nextEvents.filter(event => event.type === "permission_request").length, rememberCloseFollowup || rememberGatewayRestart ? 1 : 0);
      if (rememberCloseFollowup || rememberGatewayRestart) assert.deepEqual(nextDecisions.map(decision => decision.delivered), [true]);
      assert.equal(toolCalls.length, rememberFollowup ? (rememberCloseFollowup || rememberGatewayRestart ? 1 : 2) : 0);
      assert.equal(nextPosts.length, rememberFollowup ? 2 : 1);
      assert.equal(nextPosts[0].status, 200);
      assert.equal(allReceipts.length, rememberFollowup ? 4 : 3);
      assert.ok(nextReceipt);
      assert.equal(nextReceipt.outcome, "success");
      assert.equal(nextReceipt.responseComplete, true);
      assert.deepEqual(JSON.parse(nextPosts[0].body), JSON.parse(nextReceipt.requestBody));
      let usageObservation;
      if (includeUsage) {
        assert.equal(nextReceipts.length, nextPosts.length);
        const nextAttempts = nextPosts.map((post, index) => {
          const receipt = nextReceipts[index];
          assert.equal(post.status, 200);
          assert.equal(post.response, receipt.responseBody);
          assert.deepEqual(JSON.parse(post.body), JSON.parse(receipt.requestBody));
          assert.equal(receipt.outcome, "success");
          assert.equal(receipt.responseComplete, true);
          const usages = reportedUsage(post.response);
          assert.equal(usages.length, 1);
          return { requestLogId: receipt.requestLogId, logicalCallId: receipt.logicalCallId, wireUsage: usages[0] };
        });
        assert.equal(JSON.parse(nextPosts[0].body).stream_options.include_usage, true);
        assert.equal(nextPosts[0].response, nextReceipt.responseBody);
        const frames = nextPosts[0].response.split("\n")
          .filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
          .map(line => JSON.parse(line.slice(5).trim())).filter(frame => frame.usage != null);
        assert.equal(frames.length, 1);
        const wireUsage = frames[0].usage;
        assert.ok(wireUsage.total_tokens > 0);
        const expectedNextUsage = nextAttempts.reduce((total, attempt) => ({
          inputTokens: total.inputTokens + attempt.wireUsage.prompt_tokens,
          outputTokens: total.outputTokens + attempt.wireUsage.completion_tokens,
          totalTokens: total.totalTokens + attempt.wireUsage.total_tokens,
        }), { inputTokens: 0, outputTokens: 0, totalTokens: 0 });
        const nextTerminal = nextEvents.find(event => event.type === "turn_completed");
        const expectedSessionUsage = {};
        for (const key of ["inputTokens", "outputTokens", "totalTokens"]) {
          assert.equal(nextTerminal.usage[key], expectedNextUsage[key]);
          assert.equal(nextRun.result.usage[key], expectedNextUsage[key]);
          expectedSessionUsage[key] = result.providerUsage.expectedUsage[key] + expectedNextUsage[key];
        }
        assert.equal(nextReceipt.logicalCallId, `${nextRunId}:model:1`);
        assert.equal(stagedIds.length, rememberFollowup ? 4 : 3);
        assert.deepEqual(appendedIds, stagedIds);
        assert.ok(allReceipts.every(record => !Object.keys(record).some(key => /usage|cost|settle/i.test(key))));
        const { getPilotProjectChatDir } = await import("../../../../src/pilot/paths.ts");
        const { sanitizeSessionIdForPath } = await import("../../../../src/session/storage/ProjectSessionStorage.ts");
        const transcriptPath = join(getPilotProjectChatDir(caseRoot, caseRoot), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
        const readerSource = `
          import { readFile } from "node:fs/promises";
          import { readTranscript } from "./src/session/transcript/TranscriptReader.ts";
          import { replayTranscriptEntries } from "./src/session/transcript/TranscriptReplay.ts";
          const before = await readFile(process.argv[1], "utf8");
          const history = await readTranscript(process.argv[1]);
          const replay = replayTranscriptEntries(history.entries);
          console.log(JSON.stringify({ entryCount: history.entries.length, readDiagnostics: history.diagnostics,
            replayDiagnostics: replay.diagnostics,
            results: history.entries.filter(entry => entry.type === "turn_result").map(entry => entry.result),
            modelUsage: history.entries.filter(entry => entry.type === "model_stream_event" && entry.event.type === "usage")
              .map(entry => entry.event.usage),
            replayUsage: replay.usage, fileUnchanged: before === await readFile(process.argv[1], "utf8") }));
        `;
        const reader = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", readerSource, transcriptPath],
          { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
        let output = "";
        let error = "";
        let timer;
        const readerExit = new Promise((resolve, reject) => {
          reader.once("error", reject);
          reader.once("close", resolve);
          timer = setTimeout(() => { reader.kill("SIGKILL"); reject(Error("followup cold reader timed out")); }, 60_000);
        });
        reader.stdout.on("data", chunk => { output += String(chunk); });
        reader.stderr.on("data", chunk => { error += String(chunk); });
        try { assert.equal(await readerExit, 0, error); }
        finally { clearTimeout(timer); await stopProcess(reader); }
        const reopened = JSON.parse(output);
        assert.equal(reopened.fileUnchanged, true);
        assert.deepEqual(reopened.readDiagnostics, []);
        assert.deepEqual(reopened.replayDiagnostics, []);
        assert.equal(reopened.results.length, 2);
        assert.equal(reopened.modelUsage.length, rememberFollowup ? 4 : 3);
        for (const [index, expected] of [result.providerUsage.expectedUsage, expectedNextUsage].entries()) {
          assert.equal(reopened.results[index].type, "success");
          for (const key of ["inputTokens", "outputTokens", "totalTokens"]) {
            assert.equal(reopened.results[index].usage[key], expected[key]);
          }
        }
        const expectedAttempts = [...result.providerUsage.attempts.map(attempt => ({
          inputTokens: attempt.wireUsage.prompt_tokens, outputTokens: attempt.wireUsage.completion_tokens,
          totalTokens: attempt.wireUsage.total_tokens,
        })), ...nextAttempts.map(attempt => ({ inputTokens: attempt.wireUsage.prompt_tokens,
          outputTokens: attempt.wireUsage.completion_tokens, totalTokens: attempt.wireUsage.total_tokens }))];
        for (const key of ["inputTokens", "outputTokens", "totalTokens"]) {
          assert.equal(reopened.replayUsage[key], expectedSessionUsage[key]);
          for (const [index, expected] of expectedAttempts.entries()) assert.equal(reopened.modelUsage[index][key], expected[key]);
        }
        const unchangedRun = restartObservation?.oldRunAfter ?? await gateway.runGet({ sessionKey, projectKey: caseRoot, runId });
        assert.deepEqual(unchangedRun, run);
        usageObservation = { wireUsage, nextAttempts, expectedNextUsage, nextLiveUsage: nextTerminal.usage,
          expectedSessionUsage, previousRunUnchanged: true, stagedIds, appendedIds, reopened };
      }
      result.permissionFollowup = { archiveEntryCount: entries.length, callMessageCount: callCount, resultMessageCount: resultEntries.length,
        resultCommit: { receiptId: resultEntries[0].runtimeCommit?.receiptId, operationId: resultEntries[0].runtimeCommit?.operationId },
        pendingPermissions: pending.requests.length, lateDecision, toolCalls: toolCalls.length,
        nextRunId, nextRunState: nextRun.state, nextFinishReason: nextRun.result?.finishReason, nextUsage: nextRun.result?.usage,
        nextProviderPosts: nextPosts.length, totalProviderPosts: providerRequests.length, totalReceiptCount: allReceipts.length,
        usageObservation,
        ...(rememberFollowup ? { rulesBeforeNext, rulesAfterNext: restartObservation?.rulesAfter ?? structuredClone(local.registry.permissionGrantPort().allowRules(sessionKey)),
          ...(rememberCloseFollowup ? { closeObservation, nextDecisions } : {}),
          ...(rememberGatewayRestart ? { restartObservation, nextDecisions, originalGatewayDisposed: true,
            originalHostProcessStillAlive: true } : {}),
          nextToolCalls: nextEvents.filter(event => event.type === "tool_call_started").length,
          nextPermissionRequests: nextEvents.filter(event => event.type === "permission_request").length } : {}),
        nextReceipt: { requestLogId: nextReceipt.requestLogId, logicalCallId: nextReceipt.logicalCallId,
          outcome: nextReceipt.outcome, responseComplete: nextReceipt.responseComplete,
          accountingKeys: Object.keys(nextReceipt).filter(key => /usage|cost|settle/i.test(key)) } };
    }
    if (permissionAbort) {
      const archiveEntries = [];
      let afterSequence;
      while (true) {
        const page = await gateway.nativeArchiveEntries({ sessionKey, projectKey: caseRoot, afterSequence, limit: 200 });
        archiveEntries.push(...page.entries);
        if (page.complete) break;
        assert.ok(page.nextSequence > (afterSequence ?? 0));
        afterSequence = page.nextSequence;
      }
      const pairingBlocks = [];
      const visit = (value, location) => {
        if (!value || typeof value !== "object") return;
        if (value.type === "tool_result" || value.type === "tool_call") {
          pairingBlocks.push({ location, type: value.type, toolCallId: value.toolCallId ?? value.id, isError: value.isError });
        }
        for (const [key, child] of Object.entries(value)) {
          if (Array.isArray(child)) child.forEach((item, index) => visit(item, `${location}.${key}[${index}]`));
          else if (child && typeof child === "object") visit(child, `${location}.${key}`);
        }
      };
      archiveEntries.forEach((entry, index) => visit(entry, `entries[${index}]`));
      const messageBlocks = archiveEntries.flatMap(entry => entry.message?.content ?? []);
      const toolCallId = identity.responseToolIds[0];
      const callMessages = messageBlocks.filter(block => block.type === "tool_call" && block.id === toolCallId);
      const resultMessages = messageBlocks.filter(block => block.type === "tool_result" && block.toolCallId === toolCallId);
      assert.equal(callMessages.length, 1);
      assert.equal(resultMessages.length, 2);
      assert.ok(resultMessages.every(block => block.isError === true));
      const resultCommits = archiveEntries.filter(entry => entry.message?.content?.some(block =>
        block.type === "tool_result" && block.toolCallId === toolCallId)).map(entry => ({
          sequence: entry.sequence, entryId: entry.entryId, type: entry.type,
          receiptId: entry.runtimeCommit?.receiptId, operationId: entry.runtimeCommit?.operationId,
          owner: entry.runtimeCommit?.owner,
          blocks: entry.message.content.filter(block => block.type === "tool_result").map(block => ({
            toolCallId: block.toolCallId, isError: block.isError, content: block.content,
            error: block.raw?.error,
          })),
        }));
      assert.equal(resultCommits.length, 2);
      assert.ok(resultCommits.every(commit => commit.receiptId && commit.operationId && commit.entryId));
      for (const key of ["receiptId", "operationId", "entryId"]) assert.notEqual(resultCommits[0][key], resultCommits[1][key]);
      if (sidecarTerminal) {
        const resultCalls = sidecarFrames.filter(frame => frame.call?.toolResults?.length);
        assert.equal(resultCalls.length, 2);
        const commits = resultCalls.map(frame => {
          const response = sidecarFrames.find(candidate => candidate.response?.inReplyTo === frame.call.messageId);
          const persisted = resultCommits.find(commit => commit.operationId === frame.call.commitOperationId);
          assert.ok(persisted);
          assert.equal(response?.response.ok, true);
          assert.equal(response.response.receipt.receiptId, persisted.receiptId);
          return { call: frame.call, response: response.response, persisted,
            requestFrameIndex: sidecarFrames.indexOf(frame), responseFrameIndex: sidecarFrames.indexOf(response) };
        });
        const cancelIndex = sidecarFrames.findIndex(frame => frame.message?.method === "cancel");
        const finalIndex = sidecarFrames.findIndex(frame => frame.message?.final);
        const cancel = sidecarFrames[cancelIndex].message;
        const cancelAckIndex = sidecarFrames.findIndex(frame => frame.controlResponse?.inReplyTo === cancel.messageId);
        assert.equal(sidecarFrames[cancelAckIndex]?.controlResponse.ok, true);
        assert.ok(cancelAckIndex > cancelIndex);
        assert.ok(commits.every(commit => commit.requestFrameIndex > cancelAckIndex));
        result.permissionAbortObservation.moduleCallTimeline = { cancelIndex, cancelAckIndex, finalIndex,
          cancelAck: sidecarFrames[cancelAckIndex].controlResponse,
          commits: commits.map(({ persisted, ...commit }) => ({ ...commit, persisted: {
            sequence: persisted.sequence, entryId: persisted.entryId, receiptId: persisted.receiptId, operationId: persisted.operationId,
          } })),
          calls: sidecarFrames.filter(frame => frame.call && sidecarFrames.indexOf(frame) >= cancelIndex - 1)
            .map(frame => ({ ...frame.call, frameIndex: sidecarFrames.indexOf(frame) })) };
        console.log(JSON.stringify({ moduleCallBoundary: result.permissionAbortObservation.moduleCallTimeline }, null, 2));
      }
      const validationSource = `
        import assert from "node:assert/strict";
        import { readFile } from "node:fs/promises";
        import { ContextStore, validateToolProjection } from "./src/agent/runtime/context/ContextStore.ts";
        import { readTranscript } from "./src/session/transcript/TranscriptReader.ts";
        import { replayTranscriptEntries } from "./src/session/transcript/TranscriptReplay.ts";
        let input = "";
        for await (const chunk of process.stdin) input += chunk;
        const { messages, firstResultIndex, transcriptPath, resultOperationIds } = JSON.parse(input);
        validateToolProjection(messages.slice(0, firstResultIndex + 1));
        let error;
        try { validateToolProjection(messages); } catch (caught) { error = caught.message; }
        const before = await readFile(transcriptPath, "utf8");
        const history = await readTranscript(transcriptPath);
        const replay = replayTranscriptEntries(history.entries);
        const commits = history.entries.filter(entry => resultOperationIds.includes(entry.runtimeCommit?.operationId));
        assert.equal(commits.length, 2);
        let contextError;
        try { new ContextStore(replay.messages); } catch (caught) { contextError = caught.message; }
        const after = await readFile(transcriptPath, "utf8");
        assert.equal(after, before);
        console.log(JSON.stringify({ prefixThroughFirstResultValid: true, messageCount: messages.length, error,
          rawReplay: { entryCount: history.entries.length, readDiagnostics: history.diagnostics,
            replayDiagnostics: replay.diagnostics, messageCount: replay.messages.length,
            resultOperationIds: commits.map(entry => entry.runtimeCommit.operationId),
            resultReceiptIds: commits.map(entry => entry.runtimeCommit.receiptId),
            contextError, fileUnchanged: true } }));
      `;
      const reader = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", validationSource],
        { cwd: process.cwd(), stdio: ["pipe", "pipe", "pipe"] });
      let readerOutput = "";
      let readerError = "";
      const readerExit = new Promise((resolve, reject) => {
        reader.once("error", reject);
        reader.once("close", code => resolve(code));
      });
      reader.stdout.on("data", chunk => { readerOutput += chunk.toString(); });
      reader.stderr.on("data", chunk => { readerError += chunk.toString(); });
      const savedMessages = archiveEntries.filter(entry => entry.message).map(entry => entry.message);
      const firstResultIndex = savedMessages.findIndex(message => message.content.some(block =>
        block.type === "tool_result" && block.toolCallId === toolCallId));
      const { getPilotProjectChatDir } = await import("../../../../src/pilot/paths.ts");
      const { sanitizeSessionIdForPath } = await import("../../../../src/session/storage/ProjectSessionStorage.ts");
      const transcriptPath = join(getPilotProjectChatDir(caseRoot, caseRoot), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
      reader.stdin.end(JSON.stringify({ messages: savedMessages, firstResultIndex, transcriptPath,
        resultOperationIds: resultCommits.map(commit => commit.operationId) }));
      assert.equal(await readerExit, 0, readerError);
      const independentValidation = JSON.parse(readerOutput);
      assert.equal(independentValidation.prefixThroughFirstResultValid, true);
      assert.equal(independentValidation.error, `Unpaired tool result: ${toolCallId}`);
      assert.equal(independentValidation.rawReplay.entryCount, archiveEntries.length);
      assert.equal(independentValidation.rawReplay.contextError, `Unpaired tool result: ${toolCallId}`);
      assert.deepEqual(independentValidation.rawReplay.resultReceiptIds, resultCommits.map(commit => commit.receiptId));
      result.permissionAbortObservation.nativeArchive = { entryCount: archiveEntries.length, pairingBlocks,
        callMessageCount: callMessages.length, resultMessageCount: resultMessages.length, resultCommits, independentValidation };
      const nextRunId = `${runId}-after-abort`;
      const nextEvents = [];
      const beforePosts = providerRequests.length;
      for await (const event of gateway.submitTurn({ sessionKey, projectKey: caseRoot, channelKey: "web",
        runId: nextRunId, message: "Do not use tools. Reply with exactly C_PERMISSION_ABORT_NEXT_OK.",
        mode: "default", basePermissionMode: "default", canPrompt: true, allowedTools: ["audit_tool"],
        sdkSessionConfig: { promptSuggestions: false } })) nextEvents.push(event);
      await Promise.all(appendWrites);
      const nextRun = await gateway.runGet({ sessionKey, projectKey: caseRoot, runId: nextRunId });
      const nextPending = await gateway.listPermissions({ sessionKey, projectKey: caseRoot });
      const nextPosts = providerRequests.slice(beforePosts);
      const nextReceipts = [];
      for (const path of await findInvocationLogs(invocationRoot)) {
        nextReceipts.push(...(await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse));
      }
      const nextReceipt = nextReceipts.find(record => record.runId === nextRunId);
      assert.equal(nextRun.state, "completed");
      assert.equal(nextEvents.find(event => event.type === "turn_completed")?.finishReason, "model_error");
      const failure = nextEvents.find(event => event.type === "error");
      assert.equal(failure?.code, "agent_invalid_state");
      assert.ok(failure.message.includes("Unpaired tool result:"));
      assert.equal(nextEvents.some(event => event.type === "permission_request"), false);
      assert.equal(toolCalls.length, 0);
      assert.equal(nextPending.requests.length, 0);
      assert.equal(nextPosts.length, 0);
      assert.equal(nextReceipt, undefined);
      assert.equal(nextReceipts.length, receipts.length);
      result.permissionAbortObservation.nextTurn = { runId: nextRunId, state: nextRun.state,
        finishReason: nextRun.result?.finishReason, error: { code: failure.code, message: failure.message },
        pendingPermissions: nextPending.requests.length, toolCalls: toolCalls.length,
        providerPosts: nextPosts.length, totalReceiptCount: nextReceipts.length, receipt: null };
      client.close();
      await server.close();
      await local.dispose();
      localDisposed = true;
      const restartSource = `
        import { readFile, readdir } from "node:fs/promises";
        import { createLocalGateway } from ${JSON.stringify(new URL("../../../../src/cli/createLocalGateway.ts", import.meta.url).href)};
        import { startGatewayServer } from ${JSON.stringify(new URL("../../../../src/gateway/server/GatewayServer.ts", import.meta.url).href)};
        import { GatewayWsClient } from ${JSON.stringify(new URL("../../../../src/gateway/client/GatewayWsClient.ts", import.meta.url).href)};
        import { RemoteGateway } from ${JSON.stringify(new URL("../../../../src/gateway/client/RemoteGateway.ts", import.meta.url).href)};
        const root = process.env.C_PERMISSION_REOPEN_ROOT;
        const sessionKey = process.env.C_PERMISSION_REOPEN_SESSION;
        const oldRunId = process.env.C_PERMISSION_REOPEN_RUN;
        let toolCalls = 0;
        let fetchCalls = 0;
        const originalFetch = globalThis.fetch;
        if (${statsGatewayReopen}) globalThis.fetch = async () => { fetchCalls++; throw Error("Unexpected provider send in stats reopen"); };
        const local = createLocalGateway({ projectRoot: root, pilotHome: root,
          env: { ...process.env, PILOTDECK_STORAGE_ROOT: root + "/invocations" },
          interactionProfile: "interactive", sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }),
          extraTools: [{ name: "audit_tool", description: "Audit tool.", kind: "custom", title: "Audit Tool", alwaysLoad: true,
            inputSchema: { type: "object", properties: {} }, isReadOnly: () => false, isConcurrencySafe: () => false,
            execute: async () => { toolCalls++; return { content: [{ type: "text", text: "audit_tool completed" }] }; } }] });
        const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-permission-reopen" });
        const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
        try {
          await client.connect();
          const gateway = new RemoteGateway(client);
          const snapshot = async () => {
            const files = {};
            const visit = async directory => {
              for (const entry of await readdir(directory, { withFileTypes: true })) {
                const path = directory + "/" + entry.name;
                if (entry.isDirectory()) await visit(path);
                else if (entry.name === "invocations.jsonl") files[path] = await readFile(path, "utf8");
              }
            };
            await visit(root + "/invocations");
            files.stats = await readFile(root + "/router/stats.jsonl", "utf8");
            return files;
          };
          const before = ${statsGatewayReopen} ? await snapshot() : undefined;
          const oldRun = await gateway.runGet({ sessionKey, projectKey: root, runId: oldRunId });
          const pending = await gateway.listPermissions({ sessionKey, projectKey: root });
          const stats = ${statsGatewayReopen} ? {
            usage: await gateway.usageSnapshot({ sessionKey, projectKey: root }),
            models: await gateway.modelUsageSnapshot({ sessionKey, projectKey: root }),
          } : undefined;
          const runId = oldRunId + "-cold-reopen";
          const events = [];
          for await (const event of gateway.submitTurn({ sessionKey, projectKey: root, channelKey: "web", runId,
            message: "Do not use tools. Reply with exactly C_PERMISSION_COLD_REOPEN_OK.", mode: "default",
            basePermissionMode: "default", canPrompt: true, allowedTools: ["audit_tool"],
            sdkSessionConfig: { promptSuggestions: false } })) events.push(event);
          const run = await gateway.runGet({ sessionKey, projectKey: root, runId });
          console.log(JSON.stringify({ coldReopen: { pid: process.pid, oldRun, stats, fetchCalls,
            filesBefore: before, filesAfter: ${statsGatewayReopen} ? await snapshot() : undefined,
            oldRunState: oldRun?.state, oldRunUsage: oldRun?.result?.usage,
            pendingPermissions: pending.requests.length, toolCalls,
            events: events.map(event => ({ type: event.type, code: event.code, message: event.message, finishReason: event.finishReason })),
            run: { state: run?.state, finishReason: run?.result?.finishReason, usage: run?.result?.usage } } }));
        } finally { client.close(); await server.close(); await local.dispose(); globalThis.fetch = originalFetch; }
      `;
      const beforeReopenPosts = providerRequests.length;
      const replacement = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", restartSource], {
        cwd: process.cwd(), env: { ...process.env, C_PERMISSION_REOPEN_ROOT: caseRoot,
          C_PERMISSION_REOPEN_SESSION: sessionKey, C_PERMISSION_REOPEN_RUN: runId }, stdio: ["ignore", "pipe", "pipe"],
      });
      let restartOutput = "";
      let restartError = "";
      const replacementExit = new Promise((resolve, reject) => {
        replacement.once("error", reject);
        replacement.once("close", code => resolve(code));
      });
      replacement.stdout.on("data", chunk => { restartOutput += chunk.toString(); });
      replacement.stderr.on("data", chunk => { restartError += chunk.toString(); });
      const restartTimer = setTimeout(() => replacement.kill("SIGKILL"), 60_000);
      let restartCode;
      try { restartCode = await replacementExit; } finally { clearTimeout(restartTimer); }
      assert.equal(restartCode, 0, restartError);
      const coldReopen = restartOutput.trim().split("\n").map(line => {
        try { return JSON.parse(line).coldReopen; } catch { return undefined; }
      }).find(Boolean);
      assert.ok(coldReopen, restartOutput);
      if (statsGatewayReopen) {
        assert.deepEqual(coldReopen.oldRun, run);
        assert.deepEqual(coldReopen.stats, result.routerStats.live);
        assert.equal(coldReopen.fetchCalls, 0);
        assert.equal(JSON.stringify(coldReopen.filesAfter), JSON.stringify(coldReopen.filesBefore),
          "Production invocation receipts and stats changed during Gateway reopen queries/failure turn");
        assert.equal(await readFile(join(caseRoot, "router/stats.jsonl"), "utf8"), coldReopen.filesBefore.stats);
        coldReopen.filesUnchanged = true;
        delete coldReopen.filesBefore;
        delete coldReopen.filesAfter;
      }
      assert.equal(coldReopen.oldRunState, "aborted");
      if (includeUsage) {
        assert.deepEqual(coldReopen.oldRunUsage, result.providerUsage.durableRunUsage);
      }
      assert.equal(coldReopen.pendingPermissions, 0);
      assert.equal(coldReopen.toolCalls, 0);
      assert.equal(coldReopen.run.finishReason, "model_error");
      const coldFailure = coldReopen.events.find(event => event.type === "error");
      assert.equal(coldFailure?.code, "agent_invalid_state");
      assert.ok(coldFailure.message.includes(`Unpaired tool result: ${toolCallId}`));
      assert.equal(providerRequests.length, beforeReopenPosts);
      result.permissionAbortObservation.coldReopen = { ...coldReopen, providerPosts: 0, replacementExitCode: restartCode };
    }
    if (suggestionIsolation) {
      const candidate = events.find(event => event.type === "prompt_suggestion").suggestion;
      const archive = await gateway.exportSessionTranscript({ sessionKey, projectKey: caseRoot });
      const entries = [];
      let afterSequence;
      while (true) {
        const page = await gateway.nativeArchiveEntries({ sessionKey, projectKey: caseRoot, afterSequence, limit: 200 });
        entries.push(...page.entries);
        if (page.complete) break;
        assert.ok(page.nextSequence > (afterSequence ?? 0));
        afterSequence = page.nextSequence;
      }
      const durableEvents = await gateway.runEvents({ sessionKey, projectKey: caseRoot, runId });
      assert.equal(durableEvents.events.filter(entry => entry.event.type === "prompt_suggestion").length, 1);
      assert.equal(durableEvents.events.find(entry => entry.event.type === "prompt_suggestion").event.suggestion, candidate);
      const nativeContainsCandidate = JSON.stringify(entries).includes(candidate);
      const portableContainsCandidate = JSON.stringify(archive.messages).includes(candidate);
      assert.equal(nativeContainsCandidate, false);
      assert.equal(portableContainsCandidate, false);
      const nextRunId = `${runId}-isolation-next`;
      const nextEvents = [];
      const beforePostCount = providerRequests.length;
      for await (const event of gateway.submitTurn({ sessionKey, projectKey: caseRoot, channelKey: "web",
        runId: nextRunId, message: "Do not use tools. Reply with exactly C_ISOLATION_NEXT_OK.",
        mode: "default", basePermissionMode: "default", canPrompt: false, allowedTools: ["audit_tool"],
        sdkSessionConfig: { promptSuggestions: false } })) nextEvents.push(event);
      await Promise.all(appendWrites);
      const nextPosts = providerRequests.slice(beforePostCount);
      assert.equal(nextPosts.length, 1);
      const nextBody = JSON.parse(nextPosts[0].body);
      const nextRequestContainsCandidate = JSON.stringify(nextBody).includes(candidate);
      assert.equal(nextRequestContainsCandidate, false);
      assert.equal(nextPosts[0].status, 200, JSON.stringify({ response: nextPosts[0].response.slice(0, 300),
        toolCount: nextBody.tools?.length, nativeContainsCandidate, portableContainsCandidate }));
      assert.equal(nextBody.stream, true);
      assert.equal(nextEvents.some(event => event.type === "prompt_suggestion"), false);
      assert.equal(nextEvents.find(event => event.type === "turn_completed")?.finishReason, "completed");
      const nextRun = await gateway.runGet({ sessionKey, projectKey: caseRoot, runId: nextRunId });
      assert.equal(nextRun.state, "completed");
      const afterReceipts = [];
      for (const path of await findInvocationLogs(invocationRoot)) {
        afterReceipts.push(...(await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse));
      }
      const nextReceipt = afterReceipts.find(record => record.runId === nextRunId);
      assert.ok(nextReceipt);
      assert.deepEqual(JSON.parse(nextReceipt.requestBody), nextBody);
      result.isolation = { candidate, nativeEntryCount: entries.length, portableMessageCount: archive.messages.length,
        nativeContainsCandidate, portableContainsCandidate, durableSuggestionEventCount: 1,
        nextRunId, nextRunState: nextRun.state, nextRequestContainsCandidate, nextPostCount: nextPosts.length,
        nextRequestMessageCount: nextBody.messages.length, nextRequestToolCount: nextBody.tools?.length ?? 0,
        nextReceipt: { requestLogId: nextReceipt.requestLogId, logicalCallId: nextReceipt.logicalCallId,
          outcome: nextReceipt.outcome, responseComplete: nextReceipt.responseComplete },
        totalProviderPosts: providerRequests.length, totalReceiptCount: afterReceipts.length };
    }
    cases.push(result);
  } finally {
    if (migrationChild) { await stopProcess(migrationChild); await migrationExit.catch(() => {}); clearTimeout(migrationTimer); }
    if (retentionReopenChild) {
      await stopProcess(retentionReopenChild);
      await retentionReopenExit.catch(() => {});
    }
    if (retentionChild) {
      await stopProcess(retentionChild);
      await retentionExit.catch(() => {});
      clearTimeout(retentionTimer);
    }
    releaseSuggestion();
    releaseSdkPermission();
    sdkRunQuery?.close();
    await Promise.all(sdkControls.map(control => control.close()));
    if (!localDisposed) {
      client.close();
      await Promise.race([server.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 2_000))]);
      await local.dispose();
    }
    if (forwardingServer) {
      forwardingServer.closeAllConnections();
      await new Promise(resolve => forwardingServer.close(resolve));
    }
    await rm(caseRoot, { recursive: true, force: true });
    if (routerStats) {
      if (previousPilotHome === undefined) delete process.env.PILOT_HOME;
      else process.env.PILOT_HOME = previousPilotHome;
    }
  }
}

try {
  const portProbe = createServer();
  await new Promise((resolve) => portProbe.listen(0, "127.0.0.1", resolve));
  const port = portProbe.address().port;
  await new Promise((resolve, reject) => portProbe.close((error) => error ? reject(error) : resolve()));
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  let sshStderr = "";
  ssh.stderr.on("data", (chunk) => { sshStderr += String(chunk); });
  const base = `http://127.0.0.1:${port}/v1`;
  let providerReady = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${base}/models`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) { providerReady = true; break; }
    } catch {}
    if (ssh.exitCode !== null) throw new Error(`ssh exited: ${sshStderr}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(providerReady, true, `real provider unavailable: ${sshStderr}`);
  for (const [offset, mode] of ["allow", "deny", "timeout"].entries()) {
    if (selectedCase ? mode !== selectedCase : allowOnly && mode !== "allow") continue;
    await runCase({ base, mode, index: offset + 1 });
  }
  console.log(JSON.stringify({ provider: "audit/Qwen3.5-27B", cases: responsesSdkAbort ? cases : responsesSdkQuery ? cases.map(result=>({
    mode:result.mode,protocol:result.protocol,toolCalls:result.toolCalls,
    durableRun:result.durableRun,receipts:result.receipts,
    providerUsage:{expectedUsage:result.providerUsage.expectedUsage,
      cold:{entryCount:result.providerUsage.reopened.entryCount,
        readDiagnostics:result.providerUsage.reopened.readDiagnostics,replayDiagnostics:result.providerUsage.reopened.replayDiagnostics,
        resultUsage:result.providerUsage.reopened.resultUsage,replayUsage:result.providerUsage.reopened.replayUsage,
        fileUnchanged:result.providerUsage.reopened.fileUnchanged}},
    sdk:{status:result.responsesSdk.result.status,resultUsage:result.responsesSdk.result.usage,
      usage:result.responsesSdk.usage,modelUsage:result.responsesSdk.modelUsage,
      callbackCount:result.responsesSdk.callbacks.length,decisions:result.responsesSdk.decisions},
    ...(result.routerStats ? {routerStats:{records:actualSummary(result.routerStats.records),
      coldPid:result.routerStats.cold.pid,fileUnchanged:result.routerStats.cold.fileUnchanged,
      coldRequests:result.routerStats.cold.session.aggregate.totalRequests,
      coldModels:result.routerStats.cold.models}} : {}),
  })) : statsRetentionLock ? cases.map(result => ({
    mode: result.mode, permissionRequests: result.permissionRequests, toolCalls: result.toolCalls,
    retention: { ...result.retentionObservation, originalRecords: actualSummary(result.retentionObservation.originalRecords) },
  })) : rememberCompletedReplay ? cases.map(result => ({
    mode: result.mode, providerUsage: result.providerUsage,
    followup: { ...result.permissionFollowup, restartObservation: undefined,
      restart: { pid: result.permissionFollowup.restartObservation.pid,
        completedReplay: result.permissionFollowup.restartObservation.completedReplay,
        permissionRules: result.permissionFollowup.restartObservation.permissionRules } },
  })) : cases }, null, 2));
} finally {
  await stopProcess(ssh);
  await rm(root, { recursive: true, force: true });
}
