import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttpServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";

const root = await mkdtemp(join(tmpdir(), "c-real-gateway-permission-restart-"));
let ssh;
let child;
let replacement;
let forwardingServer;
const exits = new WeakMap();
const receiptIdentity = process.argv.includes("--receipt-identity");
const killBeforeAppend = process.argv.includes("--kill-before-append");
const killAfterAppend = process.argv.includes("--kill-after-append");
const appendCrashMode = killBeforeAppend || killAfterAppend;
const coldOperationRecovery = process.argv.includes("--cold-operation-recovery");
const coldStdioRecovery = process.argv.includes("--cold-stdio-recovery");
const coldStdioHostReplay = process.argv.includes("--cold-stdio-host-replay");
assert.ok(!coldStdioHostReplay || coldStdioRecovery, "Cold host replay requires --cold-stdio-recovery");
assert.ok(!coldStdioRecovery || coldOperationRecovery, "Cold stdio recovery requires --cold-operation-recovery");
assert.ok(!coldOperationRecovery || appendCrashMode, "Cold operation recovery requires an append crash mode");
const retryInterrupted = process.argv.includes("--retry-interrupted");
const sdkInterrupted = process.argv.includes("--sdk-interrupted");
const sdkPermissionError = process.argv.includes("--sdk-permission-error");
const responsesProtocol = process.argv.includes("--responses-protocol");
const routerStatsCrash = process.argv.includes("--router-stats-crash");
assert.ok(!routerStatsCrash || (killAfterAppend && !responsesProtocol),
  "Router stats crash requires --kill-after-append without Responses mode");
assert.ok(!responsesProtocol || (killAfterAppend && retryInterrupted && sdkInterrupted && !sdkPermissionError),
  "Responses mode requires after-append crash and interrupted SDK replay without callback error");
assert.ok(!sdkPermissionError || sdkInterrupted, "SDK permission error requires --sdk-interrupted");
assert.ok(!sdkInterrupted || retryInterrupted, "SDK interrupted mode requires --retry-interrupted");
assert.ok(!retryInterrupted || appendCrashMode, "Interrupted retry requires an append crash mode");
assert.ok(!(killBeforeAppend && killAfterAppend), "Choose one append crash mode");
const titleOwner = process.argv.find(arg => arg.startsWith("--title-owner="))?.slice("--title-owner=".length);
assert.ok(!titleOwner || ["observe", "suppress"].includes(titleOwner), "Invalid --title-owner");
assert.ok(!titleOwner || receiptIdentity, "Title owner mode requires --receipt-identity");
assert.ok(!appendCrashMode || (receiptIdentity && titleOwner === "suppress"),
  "Append crash mode requires --receipt-identity --title-owner=suppress");
const providerPosts = [];
let phase = "first-process";
const sessionKey = "web:c-real-permission-restart";
const runId = "c-real-permission-restart-run";

const childSource = `
import { writeFileSync } from "node:fs";
import { createLocalGateway } from ${JSON.stringify(new URL("../../../../src/cli/createLocalGateway.ts", import.meta.url).href)};
import { startGatewayServer } from ${JSON.stringify(new URL("../../../../src/gateway/server/GatewayServer.ts", import.meta.url).href)};
import { createNativeSessionTitleProvider } from ${JSON.stringify(new URL("../../../../src/session/title/SessionTitleGenerator.ts", import.meta.url).href)};
import { JsonlInvocationLogSink } from ${JSON.stringify(new URL("../../../../src/storage/invocationStorage.ts", import.meta.url).href)};
const root = process.env.C_RESTART_ROOT;
const base = process.env.C_RESTART_BASE;
const killBeforeAppend = process.env.C_RESTART_APPEND_GATE === "1";
const sink = new JsonlInvocationLogSink({ root: root + "/invocations" });
const titleOwner = process.env.C_RESTART_TITLE_OWNER;
const titleOptions = !titleOwner ? {} : { sessionTitleProviderFactory: ({ modelRuntime, snapshot }) => {
  if (titleOwner === "suppress") return { providerId: "c-audit-no-title", generate: async () => {
    writeFileSync(root + "/title-observed.json", JSON.stringify({ mode: "suppress", generateCalled: true, modelCalls: 0 }));
    return null;
  } };
  return createNativeSessionTitleProvider({ agentModel: snapshot.config.agent.model, modelRuntime: {
    async complete(request, options) {
      const observation = { mode: "observe", modelCalls: 1, purpose: request.metadata?.purpose,
        sessionId: request.metadata?.sessionId, turnId: request.metadata?.turnId,
        systemPrompt: request.systemPrompt, hasSignal: !!options?.signal, hasInvocation: !!options?.invocation };
      writeFileSync(root + "/title-observed.json", JSON.stringify(observation));
      const result = await modelRuntime.complete(request, options);
      writeFileSync(root + "/title-observed.json", JSON.stringify({ ...observation,
        completed: true, resultUsage: result.usage ?? null, finishReason: result.finishReason ?? null }));
      return result;
    },
  } });
} };
const auditTool = {
  name: "audit_tool", description: "Audit tool.", kind: "custom", title: "Audit Tool", alwaysLoad: true,
  inputSchema: { type: "object", additionalProperties: false, properties: { value: { type: "string" } } },
  isReadOnly: () => false, isConcurrencySafe: () => false,
  checkPermissions: async (_input, context) => ({ type: "ask",
    reason: { type: "tool", toolName: "audit_tool", message: "Audit permission required." },
    request: { toolCallId: context.currentToolCallId ?? "pending", toolName: "audit_tool", inputSummary: "restart probe",
      reason: { type: "tool", toolName: "audit_tool", message: "Audit permission required." },
      options: [{ id: "allow_once", label: "Allow once" }, { id: "deny", label: "Deny" }] } }),
  execute: async () => {
    if (process.env.C_RESTART_IDENTITY === "1") writeFileSync(root + "/tool-executed", "executed");
    return { content: [{ type: "text", text: "audit_tool completed" }] };
  },
};
const local = createLocalGateway({ projectRoot: root, pilotHome: root, extraTools: [auditTool], interactionProfile: "interactive", permissionTimeoutMs: 30_000,
  ...titleOptions,
  ...(killBeforeAppend ? { invocationLogSink: {
    stage(record) { return sink.stage(record); },
    async append(record) {
      writeFileSync(root + "/probe-held-append.json", JSON.stringify(record));
      await new Promise(() => {});
    },
  } } : {}),
  env: { ...process.env, PILOTDECK_STORAGE_ROOT: root + "/invocations" } });
const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-real-permission-restart-token" });
console.log(JSON.stringify({ type: "ready", wsUrl: server.wsUrl, token: server.token }));
process.stdout.on("error", () => undefined);
const shutdown = async () => { await server.close().catch(() => undefined); await local.dispose().catch(() => undefined); };
process.on("SIGTERM", () => { void shutdown().finally(() => process.exit(0)); });
process.on("SIGINT", () => { void shutdown().finally(() => process.exit(0)); });
setInterval(() => undefined, 1_000).unref();
`;

function stopProcess(processHandle, signal = "SIGKILL") {
  if (!processHandle || processHandle.exitCode !== null || processHandle.signalCode !== null) return Promise.resolve();
  const exit = exits.get(processHandle) ?? new Promise((resolve) => processHandle.once("exit", resolve));
  processHandle.kill(signal);
  return exit;
}

function startGatewayChild(base) {
  const handle = spawn(process.execPath, ["--import", "tsx", "--input-type=module"], {
    env: { ...process.env, C_RESTART_ROOT: root, C_RESTART_BASE: base, C_RESTART_IDENTITY: receiptIdentity ? "1" : "0",
      ...(routerStatsCrash ? { PILOT_HOME: root } : {}),
      C_RESTART_TITLE_OWNER: titleOwner ?? "", C_RESTART_APPEND_GATE: killBeforeAppend && phase === "first-process" ? "1" : "0" },
    stdio: ["pipe", "pipe", "pipe"],
  });
  exits.set(handle, new Promise(resolve => {
    handle.once("error", error => resolve({ error: error.message }));
    handle.once("exit", (code, signal) => resolve({ code, signal }));
  }));
  let stdout = "";
  let stderr = "";
  handle.stdout.on("data", (chunk) => { stdout += String(chunk); });
  handle.stderr.on("data", (chunk) => { stderr += String(chunk); });
  handle.stdin.end(childSource);
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Gateway child ready timeout; stderr=${stderr}`)), 30_000);
    const check = () => {
      for (const line of stdout.split("\n")) {
        if (!line.trim()) continue;
        try {
          const value = JSON.parse(line);
          if (value.type === "ready") { clearTimeout(timer); resolve(value); return; }
        } catch {}
      }
      if (handle.exitCode === null) setTimeout(check, 20);
      else reject(new Error(`Gateway child exited before ready; code=${handle.exitCode}; stderr=${stderr}`));
    };
    check();
  });
  return { handle, ready, get stdout() { return stdout; }, get stderr() { return stderr; } };
}

async function readInvocationFiles() {
  const files = {};
  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true }).catch(error => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.name === "invocations.jsonl" || directory.endsWith("/.pending")) files[path] = await readFile(path, "utf8");
    }
  }
  await visit(join(root, "invocations"));
  return files;
}

async function waitFor(predicate, label, events, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`timeout waiting for ${label}; events=${JSON.stringify(events.map((event) => event.type))}`);
}

try {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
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
  let gatewayBase = base;
  if (receiptIdentity) {
    forwardingServer = createHttpServer((request, response) => {
      const observation = request.method === "POST" ? { phase, path: request.url, status: null } : undefined;
      if (observation) providerPosts.push(observation);
      if (observation) {
        observation.body = "";
        request.on("data", chunk => { observation.body += chunk.toString(); });
      }
      const upstream = httpRequest(new URL(request.url, base), { method: request.method, headers: request.headers }, incoming => {
        if (observation) observation.status = incoming.statusCode;
        if (observation) {
          observation.responseBody = "";
          incoming.on("data", chunk => { observation.responseBody += chunk.toString(); });
        }
        response.writeHead(incoming.statusCode, incoming.headers);
        incoming.pipe(response);
      });
      upstream.on("error", () => { response.destroy(); });
      request.on("aborted", () => upstream.destroy());
      request.pipe(upstream);
    });
    await new Promise(resolve => forwardingServer.listen(0, "127.0.0.1", resolve));
    gatewayBase = `http://127.0.0.1:${forwardingServer.address().port}/v1`;
  }
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", "  model: audit/Qwen3.5-27B", "  maxContextTokens: 131072", "  maxOutputTokens: 256",
    "router:", `  enabled: ${routerStatsCrash}`,
    ...(routerStatsCrash ? ["  tokenSaver:", "    enabled: false", "  autoOrchestrate:", "    enabled: false", "  stats:", "    enabled: true"] : []),
    "model:", "  providers:", "    audit:", `      protocol: ${responsesProtocol ? "openai-responses" : "openai"}`, `      url: ${gatewayBase}`, "      apiKey: not-used", "      timeoutMs: 45000",
    "      retry:", "        requestMaxRetries: 0", "        streamMaxRetries: 0", "      extraBody:",
    ...(appendCrashMode && !responsesProtocol ? ["        stream_options:", "          include_usage: true"] : []),
    "        chat_template_kwargs:", "          enable_thinking: false",
    "      models:", "        Qwen3.5-27B:", "          capabilities:", "            supportsStreaming: true", "            supportsToolUse: true", "            maxContextTokens: 131072", "            maxOutputTokens: 8192", "",
  ].join("\n"));

  child = startGatewayChild(gatewayBase);
  const firstServer = await child.ready;
  const firstClient = new GatewayWsClient({ url: firstServer.wsUrl, token: firstServer.token, clientName: "web" });
  await firstClient.connect();
  const firstGateway = new RemoteGateway(firstClient);
  const firstBinding = firstGateway.interactionBinding;
  const events = [];
  const turnInput = { sessionKey, projectKey: root, channelKey: "web", runId,
    message: "Use audit_tool exactly once now, then report the result.", mode: "default", basePermissionMode: "default",
    canPrompt: true, allowedTools: ["audit_tool"],
    ...(sdkInterrupted ? { canElicit: false } : {}),
    ...(appendCrashMode ? { sdkSessionConfig: { promptSuggestions: false } } : {}) };
  const submit = (async () => {
    try {
      for await (const event of firstGateway.submitTurn(turnInput)) events.push(event);
    } catch (error) { events.push({ type: "client_stream_error", message: error instanceof Error ? error.message : String(error) }); }
  })();
  await waitFor(() => events.some((event) => event.type === "permission_request"), "permission_request", events);
  const request = events.find((event) => event.type === "permission_request");
  let filesBefore;
  if (receiptIdentity) {
    let receiptsReady = false;
    for (let attempt = 0; attempt < 200; attempt += 1) {
      filesBefore = await readInvocationFiles();
      receiptsReady = killBeforeAppend
        ? await readFile(join(root, "probe-held-append.json"), "utf8").then(() => true, error => {
          if (error.code === "ENOENT") return false; throw error;
        })
        : Object.entries(filesBefore).some(([path, body]) => path.endsWith("invocations.jsonl") && body.trim())
          && (!killAfterAppend || !Object.keys(filesBefore).some(path => path.includes("/.pending/")));
      if (receiptsReady) break;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.equal(receiptsReady, true, "first invocation must reach the selected append boundary");
    assert.ok(providerPosts.length >= 1);
  }
  const runBefore = await firstGateway.runGet({ sessionKey, projectKey: root, runId });
  const eventsBefore = await firstGateway.runEvents({ sessionKey, projectKey: root, runId });
  let statsBefore, statsText;
  const statsPath = join(root, "router/stats.jsonl");
  if (routerStatsCrash) {
    statsBefore = { usage: await firstGateway.usageSnapshot({ sessionKey, projectKey: root }),
      models: await firstGateway.modelUsageSnapshot({ sessionKey, projectKey: root }) };
    assert.equal(statsBefore.usage.aggregate.totalRequests, 1);
    for (let index = 0; index < 200; index++) {
      statsText = await readFile(statsPath, "utf8").catch(error => { if (error.code === "ENOENT") return ""; throw error; });
      if (statsText.trim()) break;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.equal(statsText.trim().split("\n").filter(Boolean).length, 1);
  }
  if (!appendCrashMode) firstClient.close();
  await stopProcess(child.handle);
  firstClient.close();
  await submit;

  phase = "replacement";
  replacement = startGatewayChild(gatewayBase);
  const secondServer = await replacement.ready;
  const secondClient = new GatewayWsClient({ url: secondServer.wsUrl, token: secondServer.token, clientName: "web" });
  await secondClient.connect();
  const secondGateway = new RemoteGateway(secondClient);
  const runAfter = await secondGateway.runGet({ sessionKey, projectKey: root, runId });
  const eventsAfter = await secondGateway.runEvents({ sessionKey, projectKey: root, runId });
  const replay = await secondGateway.reconnectInteraction({ sessionKey, previousBinding: firstBinding });
  const permissions = await secondGateway.listPermissions({ sessionKey, projectKey: root });
  let statsCrashObservation;
  if (routerStatsCrash) {
    const statsAfter = { usage: await secondGateway.usageSnapshot({ sessionKey, projectKey: root }),
      models: await secondGateway.modelUsageSnapshot({ sessionKey, projectKey: root }) };
    assert.deepEqual(statsAfter, statsBefore);
    assert.equal(await readFile(statsPath, "utf8"), statsText);
    const records = statsText.trim().split("\n").map(JSON.parse);
    const wire = providerPosts[0].responseBody.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
      .map(line => JSON.parse(line.slice(5))).find(frame => frame.usage)?.usage;
    assert.ok(wire?.total_tokens > 0);
    assert.deepEqual(records[0].usage, { inputTokens: wire.prompt_tokens, outputTokens: wire.completion_tokens, totalTokens: wire.total_tokens });
    assert.equal(records[0].usageSource, "provider");
    assert.equal(statsAfter.models.models[0].totalTokens, wire.total_tokens);
    statsCrashObservation = { firstPid: child.handle.pid, replacementPid: replacement.handle.pid,
      firstExit: await exits.get(child.handle), records, before: statsBefore, after: statsAfter,
      statsFileUnchanged: true, replacementProviderPosts: providerPosts.filter(post => post.phase === "replacement").length,
      scope: "Gateway SIGKILL after complete raw receipt and stats row persisted; public stats restored by independent replacement; no old settlement or permission recovery" };
    console.log(JSON.stringify({ statsCrashObservation }));
  }
  let retryObservation;
  if (retryInterrupted) {
    const { getPilotProjectChatDir } = await import("../../../../src/pilot/paths.ts");
    const { sanitizeSessionIdForPath } = await import("../../../../src/session/storage/ProjectSessionStorage.ts");
    const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
    const before = await readFile(transcriptPath, "utf8");
    const postsBefore = providerPosts.length;
    const duplicate = [], conflict = [];
    const duplicateFrames = [];
    const captureFrame = event => {
      const frame = JSON.parse(String(event.data));
      if (frame.type === "event") duplicateFrames.push(frame);
    };
    const observedSocket = secondClient.ws;
    observedSocket.addEventListener("message", captureFrame);
    try { for await (const event of secondGateway.submitTurn(turnInput)) duplicate.push(event); }
    finally { observedSocket.removeEventListener("message", captureFrame); }
    for await (const event of secondGateway.submitTurn({ ...turnInput, message: "Changed request for interrupted run." })) conflict.push(event);
    const currentRun = await secondGateway.runGet({ sessionKey, projectKey: root, runId });
    const currentEvents = await secondGateway.runEvents({ sessionKey, projectKey: root, runId });
    assert.deepEqual(currentRun, runAfter);
    assert.deepEqual(currentEvents, eventsAfter);
    assert.equal(await readFile(transcriptPath, "utf8"), before);
    assert.deepEqual(await readInvocationFiles(), filesBefore);
    assert.equal(providerPosts.length, postsBefore);
    assert.equal(conflict.length, 1); assert.equal(conflict[0].code, "conflict");
    assert.deepEqual(duplicate, eventsAfter.events.map(entry => entry.event));
    assert.equal(duplicateFrames.length, duplicate.length + 1);
    assert.deepEqual(duplicateFrames.filter(frame => !frame.final).map(frame => frame.event), duplicate);
    const finalFrame = duplicateFrames.at(-1);
    assert.equal(finalFrame.final, true);
    assert.equal(finalFrame.event.code, "result_unknown");
    assert.equal(finalFrame.event.type, "error");
    let sdkObservation;
    if (sdkInterrupted) {
      const { createQueryWithTransport, createPilotDeckClient } = await import("../../../../packages/sdk/src/client.ts");
      const { GatewayTransport } = await import("../../../../packages/sdk/src/transport.ts");
      const transport = new GatewayTransport({ url: secondServer.wsUrl, token: secondServer.token, requestTimeoutMs: 30000 });
      const messages = [], requests = [], permissionCallbacks = [];
      const sdkFrames = [];
      let sdkSocket, resourceClient;
      const captureSdkFrame = event => {
        const frame = JSON.parse(String(event.data));
        if (frame.type === "event") sdkFrames.push(frame);
      };
      let handoff;
      const query = createQueryWithTransport(turnInput.message, { sessionId: sessionKey, projectKey: root, channelKey: "web",
        permissionMode: "default", allowedTools: ["audit_tool"], promptSuggestions: false,
        canUseTool: async (toolName, payload, context) => {
          permissionCallbacks.push({ toolName, payload, requestId: context.requestId });
          if (sdkPermissionError) throw Error("C_AUDIT_PERMISSION_CALLBACK_ERROR");
          return { behavior: "deny", message: "Historical request must not execute." };
        } }, {
        connect: () => transport.connect(),
        request: async (method, params) => {
          const result = await transport.request(method, params);
          requests.push({ method, params, result }); return result;
        },
        stream: (method, params) => {
          assert.equal(method, "submit_turn");
          assert.deepEqual(JSON.parse(JSON.stringify(params)), turnInput);
          return transport.stream(method, params);
        }, close: () => transport.close(),
      }, runId);
      try {
        await transport.connect();
        sdkSocket = transport.socket;
        sdkSocket.addEventListener("message", captureSdkFrame);
        handoff = await transport.request("reconnect_interaction", { sessionKey, previousBinding: secondGateway.interactionBinding });
        assert.equal(handoff.outcome, "reconnected");
        assert.deepEqual(handoff.requests, []);
        let iteratorError;
        try { for await (const message of query) messages.push(message); }
        catch (error) { iteratorError = { code: error.code, message: error.message }; }
        const result = await query.result();
        if (sdkPermissionError) {
          assert.equal(iteratorError.code, "permission_callback_error");
          assert.equal(result.status, "failed");
          assert.equal(result.error.code, "permission_callback_error");
        } else {
          assert.equal(iteratorError, undefined);
          assert.equal(result.status, "result_unknown");
          assert.deepEqual(result.recovery, { sessionId: sessionKey, runId });
          assert.equal(messages.filter(message => message.type === "error" && message.code === "result_unknown").length, 1);
        }
        assert.equal(permissionCallbacks.length, 1);
        const decisions = requests.filter(request => request.method === "permission_decide");
        assert.equal(decisions.length, 1);
        assert.deepEqual(decisions[0].result, { delivered: false });
        resourceClient = createPilotDeckClient({ gatewayUrl: secondServer.wsUrl, authToken: secondServer.token, projectKey: root });
        const resourceRun = await resourceClient.runs.get({ sessionId: sessionKey, runId });
        const resourceResult = await resourceClient.runs.result({ sessionId: sessionKey, runId });
        const { sessionKey: durableSessionKey, ...durableRun } = runAfter;
        assert.deepEqual(resourceRun, { sessionId: durableSessionKey, ...durableRun });
        assert.equal(resourceResult.status, "result_unknown");
        assert.deepEqual(resourceResult.recovery, { sessionId: sessionKey, runId });
        assert.equal(sdkFrames.length, eventsAfter.events.length + 1);
        assert.deepEqual(sdkFrames.filter(frame => !frame.final).map(frame => frame.event), eventsAfter.events.map(entry => entry.event));
        assert.equal(sdkFrames.at(-1).final, true);
        assert.equal(sdkFrames.at(-1).event.code, "result_unknown");
        sdkObservation = { handoff, messages: responsesProtocol ? messages.map(message => ({ type: message.type,
          code: message.code, status: message.status, finishReason: message.finishReason })) : messages,
          iteratorError, result, permissionCallbacks, decisions,
          rawFinalFrame: sdkFrames.at(-1), resourceRun, resourceResult, requestMethods: requests.map(request => request.method) };
      } finally {
        sdkSocket?.removeEventListener("message", captureSdkFrame);
        await resourceClient?.close(); query.close(); transport.close();
      }
      assert.deepEqual(await secondGateway.runGet({ sessionKey, projectKey: root, runId }), runAfter);
      assert.deepEqual(await secondGateway.runEvents({ sessionKey, projectKey: root, runId }), eventsAfter);
      assert.equal(await readFile(transcriptPath, "utf8"), before);
      assert.deepEqual(await readInvocationFiles(), filesBefore);
      assert.equal(providerPosts.length, postsBefore);
    }
    retryObservation = { duplicate, conflict, finalFrame, rawEventFrames: duplicateFrames.length,
      sdkObservation,
      publicIteratorContainsUnknown: duplicate.some(event => event.code === "result_unknown"),
      runUnchanged: true, eventsUnchanged: true, transcriptUnchanged: true,
      invocationFilesUnchanged: true, newProviderPosts: 0,
      pendingAfter: await secondGateway.listPermissions({ sessionKey, projectKey: root }) };
  }
  let identity;
  if (receiptIdentity) {
    const lateDecision = await secondGateway.permissionDecide({ sessionKey, requestId: request.requestId, decision: "allow" });
    assert.deepEqual(lateDecision, { delivered: false });
    const filesAfter = await readInvocationFiles();
    assert.deepEqual(filesAfter, filesBefore);
    const receipts = Object.entries(filesAfter).filter(([path]) => path.endsWith("invocations.jsonl"))
      .flatMap(([, body]) => body.trim().split("\n").filter(Boolean).map(JSON.parse));
    assert.equal(receipts.length, killBeforeAppend ? 0 : 1);
    const receipt = killBeforeAppend ? JSON.parse(await readFile(join(root, "probe-held-append.json"), "utf8")) : receipts[0];
    const responseFrames = receipt.responseBody.split("\n")
      .filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
      .map(line => JSON.parse(line.slice(5)));
    const responseToolIds = [...new Set(responsesProtocol
      ? responseFrames.filter(frame => frame.item?.type === "function_call").map(frame => frame.item.call_id).filter(Boolean)
      : responseFrames.flatMap(frame => frame.choices ?? []).flatMap(choice => choice.delta?.tool_calls ?? []).map(call => call.id).filter(Boolean))];
    assert.equal(responseToolIds.length, 1);
    assert.equal(receipt.runId, runId);
    assert.equal(receipt.turnId, runId);
    assert.equal(receipt.logicalCallId, `${runId}:model:1`);
    assert.equal(receipt.outcome, "success");
    assert.equal(receipt.httpStatus, 200);
    assert.equal(receipt.responseComplete, true);
    const receiptRequests = providerPosts.filter(post => JSON.stringify(JSON.parse(post.body)) === JSON.stringify(JSON.parse(receipt.requestBody)));
    assert.equal(receiptRequests.length, 1);
    if (appendCrashMode) assert.equal(receipt.responseBody, receiptRequests[0].responseBody);
    if (responsesProtocol) {
      assert.equal(receipt.protocol, "openai-responses");
      assert.equal(new URL(receiptRequests[0].path, "http://localhost").pathname, "/v1/responses");
      assert.equal(JSON.parse(receiptRequests[0].body).stream_options, undefined);
      assert.equal(JSON.parse(receiptRequests[0].body).stream, true);
    }
    assert.ok(providerPosts.every(post => post.phase === "first-process" && post.status === 200));
    const toolExecuted = await readFile(join(root, "tool-executed"), "utf8").then(() => true, error => {
      if (error.code === "ENOENT") return false;
      throw error;
    });
    assert.equal(toolExecuted, false);
    const durablePermission = eventsAfter.events.filter(entry => entry.event.type === "permission_request");
    assert.equal(durablePermission.length, 1);
    assert.equal(durablePermission[0].event.requestId, request.requestId);
    const accountingKeys = Object.keys(receipt).filter(key => /usage|cost|settle/i.test(key));
    assert.deepEqual(accountingKeys, []);
    let titleObservation;
    if (titleOwner) {
      const { systemPrompt, ...observation } = JSON.parse(await readFile(join(root, "title-observed.json"), "utf8"));
      if (titleOwner === "observe") {
        const matched = providerPosts.filter(post => {
          const body = JSON.parse(post.body);
          return body.messages?.some(message => message.role === "system" && (typeof message.content === "string"
            ? message.content === systemPrompt : message.content?.some(part => part.text === systemPrompt)));
        });
        assert.equal(observation.purpose, "session_title_generation");
        assert.equal(observation.completed, true);
        assert.equal(observation.hasInvocation, false);
        assert.equal(observation.resultUsage.totalTokens > 0, true);
        assert.equal(matched.length, 1);
        assert.equal(receiptRequests.includes(matched[0]), false);
        assert.equal(providerPosts.length, 2);
        titleObservation = { ...observation, matchesUnreceiptedPostBySystemPrompt: true };
      } else {
        assert.equal(observation.generateCalled, true);
        assert.equal(observation.modelCalls, 0);
        assert.equal(providerPosts.length, 1);
        titleObservation = observation;
      }
    }
    let appendGateRecovery;
    let coldOperationObservation;
    if (appendCrashMode) {
      const { readTranscript } = await import("../../../../src/session/transcript/TranscriptReader.ts");
      const { replayTranscriptEntries } = await import("../../../../src/session/transcript/TranscriptReplay.ts");
      const { getPilotProjectChatDir } = await import("../../../../src/pilot/paths.ts");
      const { sanitizeSessionIdForPath } = await import("../../../../src/session/storage/ProjectSessionStorage.ts");
      const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
      const before = await readFile(transcriptPath, "utf8");
      const history = await readTranscript(transcriptPath), replayed = replayTranscriptEntries(history.entries);
      const usages = responseFrames.map(frame => responsesProtocol ? frame.response?.usage : frame.usage).filter(Boolean);
      assert.equal(usages.length, 1);
      const usage = usages[0];
      const pending = Object.entries(filesAfter).filter(([path]) => path.includes("/.pending/")).map(([, body]) => JSON.parse(body));
      assert.equal(pending.length, killBeforeAppend ? 1 : 0);
      if (killBeforeAppend) {
        assert.equal(pending[0].requestLogId, receipt.requestLogId);
        assert.equal(pending[0].responseComplete, false);
        assert.equal(pending[0].responseBody, undefined);
      }
      assert.ok(usage.total_tokens > 0);
      assert.deepEqual(history.diagnostics, []);
      assert.deepEqual(replayed.diagnostics, [{ code: "transcript_entry_invalid", severity: "warning",
        message: `Skipping durable message for incomplete turn ${runId}.` }]);
      const usageEvents = history.entries.filter(e => e.type === "model_stream_event" && e.event.type === "usage").map(e => e.event.usage);
      assert.equal(usageEvents.length, 1); assert.equal(usageEvents[0].totalTokens, usage.total_tokens);
      assert.equal(usageEvents[0].inputTokens, responsesProtocol ? usage.input_tokens : usage.prompt_tokens);
      assert.equal(usageEvents[0].outputTokens, responsesProtocol ? usage.output_tokens : usage.completion_tokens);
      assert.equal(await readFile(transcriptPath, "utf8"), before);
      assert.equal(providerPosts.length, 1);
      appendGateRecovery = { mode: killBeforeAppend ? "before-append" : "after-append", heldRecordIsProbeEvidenceOnly: killBeforeAppend,
        rawUsage: usage, usageEvents, pendingRequestLogId: pending[0]?.requestLogId, pendingOutcome: pending[0]?.outcome,
        pendingResponseComplete: pending[0]?.responseComplete, entryCount: history.entries.length,
        readDiagnostics: history.diagnostics, replayDiagnostics: replayed.diagnostics, replayUsage: replayed.usage,
        turnResults: history.entries.filter(e => e.type === "turn_result").map(e => e.result),
        fileUnchangedDuringRead: true, newProviderPosts: providerPosts.filter(post => post.phase === "replacement").length };
      if (coldOperationRecovery) {
        const source = `
          import assert from "node:assert/strict";
          import { readFile } from "node:fs/promises";
          import { readTranscript } from "./src/session/transcript/TranscriptReader.ts";
          import { SessionAgentLoopOperationLedger } from "./src/agent/modules/transport/sessionOperationLedger.ts";
          const before = await readFile(process.argv[1], "utf8");
          const history = await readTranscript(process.argv[1]);
          const starts = history.entries.filter(entry => entry.type === "agent_loop_operation_started");
          const accepted = history.entries.filter(entry => entry.type === "agent_loop_operation_accepted");
          const terminals = history.entries.filter(entry => entry.type === "agent_loop_operation_terminal");
          assert.equal(starts.length, 1);
          let writes = 0;
          const ledger = new SessionAgentLoopOperationLedger({ sessionId: starts[0].sessionId,
            restoredEntries: history.entries, transcript: { recordSessionEvent() { writes++; throw Error("read only"); } } });
          const identity = starts[0];
          const recovered = ledger.recover(identity);
          const repeated = ledger.recover(identity);
          const changedRequest = ledger.recover({ ...identity, requestId: "c-audit-new-request" });
          const wrongRun = ledger.recover({ ...identity, runId: "c-audit-wrong-run" });
          assert.deepEqual(repeated, recovered);
          assert.deepEqual(changedRequest, recovered);
          assert.equal(wrongRun, undefined);
          let stdioRecovery, stdioHostReplay;
          if (${coldStdioRecovery}) {
            const { probeColdOperationStdioRecovery } = await import("./docs/architecture/runtime-review-20261016/C/cold-terminal-stdio-recovery-probe.mjs");
            stdioRecovery = await probeColdOperationStdioRecovery({ledger,identity,recovery:recovered});
            if (${coldStdioHostReplay}) {
              stdioHostReplay = await probeColdOperationStdioRecovery({ledger,identity,recovery:recovered,
                abortAfterHandshake:true,hostTurnReplay:{path:process.argv[1]}});
            }
          }
          assert.equal(writes, 0);
          assert.equal(await readFile(process.argv[1], "utf8"), before);
          console.log(JSON.stringify({ entryCount: history.entries.length, diagnostics: history.diagnostics,
            starts: starts.map(({ sessionId, turnId, runId, operationId, requestId, binding }) =>
              ({ sessionId, turnId, runId, operationId, requestId, binding })),
            accepted: accepted.map(({ operationId, requestId, streamId }) => ({ operationId, requestId, streamId })),
            terminals: terminals.map(({ operationId, outcome, code, lastAppliedSequence }) =>
              ({ operationId, outcome, code, lastAppliedSequence })),
            recovered, stdioRecovery, stdioHostReplay, repeatEqual: true, changedRequestEqual: true, wrongRunMissing: true, writes, fileUnchanged: true }));
        `;
        const reader = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source, transcriptPath],
          { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
        let output = "", error = "";
        const done = new Promise((resolve, reject) => {
          reader.once("error", reject); reader.once("close", resolve);
        });
        reader.stdout.on("data", chunk => { output += String(chunk); });
        reader.stderr.on("data", chunk => { error += String(chunk); });
        const timer = setTimeout(() => reader.kill("SIGKILL"), 30_000);
        try { assert.equal(await done, 0, error); } finally { clearTimeout(timer); }
        coldOperationObservation = JSON.parse(output);
        console.log(JSON.stringify({ coldOperationObservation }));
        assert.deepEqual(coldOperationObservation.diagnostics, []);
        assert.deepEqual(coldOperationObservation.recovered, { state: "incomplete" });
        assert.equal(coldOperationObservation.terminals.length, 0);
        assert.deepEqual(await readInvocationFiles(), filesBefore);
        assert.equal(providerPosts.filter(post => post.phase === "replacement").length, 0);
      }
    }
    identity = { firstProcessExit: await exits.get(child.handle), filesUnchanged: true, receiptCount: receipts.length,
      appendGateRecovery,
      coldOperationObservation,
      titleObservation,
      pendingCount: Object.keys(filesAfter).filter(path => path.includes("/.pending/")).length,
      requestLogId: receipt.requestLogId, providerRequestId: receipt.requestId, runId: receipt.runId,
      turnId: receipt.turnId, logicalCallId: receipt.logicalCallId, httpStatus: receipt.httpStatus,
      responseComplete: receipt.responseComplete, responseToolIds, accountingKeys, lateDecision, toolExecuted,
      recordSource: killBeforeAppend ? "probe-held-append-not-production-receipt" : "production-receipt",
      providerPosts: providerPosts.map(post => {
        const body = JSON.parse(post.body);
        return { phase: post.phase, path: post.path, status: post.status, stream: body.stream ?? false,
          messageCount: body.messages?.length, toolCount: body.tools?.length ?? 0,
          ...(killBeforeAppend ? { matchesHeldAppendRecord: receiptRequests.includes(post) }
            : { matchesInvocationReceipt: receiptRequests.includes(post) }) };
      }), observationEndsAfter: "replacement reads, stale rebind, permission list and old decision response" };
  }
  console.log(JSON.stringify({
    provider: "audit/Qwen3.5-27B",
    protocol: responsesProtocol ? "openai-responses" : "openai",
    identity,
    statsCrashObservation,
    retryObservation: responsesProtocol ? { ...retryObservation,
      duplicate: retryObservation.duplicate.map(event => ({ type: event.type, code: event.code })),
    } : retryObservation,
    firstBinding,
    permissionRequestId: request.requestId,
    firstProcess: { run: runBefore ? { state: runBefore.state, revision: runBefore.revision, lastSeq: runBefore.lastSeq } : null, eventTypes: eventsBefore.events.map((entry) => entry.event.type) },
    firstClientEvents: events.map((event) => ({ type: event.type, code: event.code, message: event.message })),
    replacement: { run: runAfter ? { state: runAfter.state, revision: runAfter.revision, lastSeq: runAfter.lastSeq, result: runAfter.result } : null, eventTypes: eventsAfter.events.map((entry) => ({ seq: entry.seq, type: entry.event.type, code: entry.event.code, finishReason: entry.event.finishReason })), replay, permissions },
  }, null, 2));
  assert.equal(replay.outcome, "stale_binding");
  assert.equal(replay.requests.length, 0);
  assert.deepEqual(permissions, { requests: [] });
  assert.ok(runAfter);
  assert.equal(runAfter.state, "interrupted");
  assert.equal(eventsAfter.events.some((entry) => entry.event.type === "permission_request"), true);
  assert.equal(eventsAfter.events.some((entry) => entry.event.type === "turn_completed" || entry.event.type === "error"), false);
  secondClient.close();
} finally {
  await stopProcess(child?.handle);
  await stopProcess(replacement?.handle);
  if (forwardingServer) {
    forwardingServer.closeAllConnections();
    await new Promise(resolve => forwardingServer.close(resolve));
  }
  if (ssh && ssh.exitCode === null) {
    ssh.kill("SIGTERM");
    await Promise.race([new Promise((resolve) => ssh.once("exit", resolve)), new Promise((resolve) => setTimeout(resolve, 2_000))]);
  }
  await rm(root, { recursive: true, force: true });
}
