import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createServer as createHttpServer, request as httpRequest } from "node:http";

import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { createPilotDeckClient } from "../../../../packages/sdk/src/client.ts";
import { JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/paths.ts";
import { sanitizeSessionIdForPath } from "../../../../src/session/storage/ProjectSessionStorage.ts";

const root = await mkdtemp(join(tmpdir(), "c-ws-permission-reconnect-"));
let ssh;
let local;
let server;
let sdk;
let mismatchedSdk;
let watchSdk;
const watchStops = [];
const permissionWatches = { observerCorrect: [], observerDifferent: [], actorCorrect: [], actorDifferent: [], duplicateCorrect: [] };
let proxy;
const observeViaSdk = process.argv.includes("--sdk-observation");
const includeUsage = process.argv.includes("--include-usage");
const sdkControlAfterDisconnect = process.argv.includes("--sdk-control-after-disconnect");
const timeoutAfterDisconnect = process.argv.includes("--timeout-after-disconnect");
const pendingColdReader = process.argv.includes("--pending-cold-reader");
const projectScopeControl = process.argv.includes("--project-scope-control");
const permissionWatch = process.argv.includes("--permission-watch");
assert.ok(!permissionWatch || projectScopeControl, "Permission watch requires --project-scope-control");
assert.ok(!projectScopeControl || (sdkControlAfterDisconnect && !pendingColdReader && !timeoutAfterDisconnect),
  "Project scope control requires independent SDK control without cold reader or timeout");
const disposePending = process.argv.includes("--dispose-pending");
const disposeDiagnostics = process.argv.includes("--dispose-diagnostics");
assert.ok(!disposeDiagnostics || disposePending, "Dispose diagnostics requires --dispose-pending");
const unhandledRejections = [];
function recordUnhandledRejection(reason) {
  unhandledRejections.push(reason instanceof Error ? { message: reason.message, stack: reason.stack } : { message: String(reason) });
}
if (disposeDiagnostics) process.on("unhandledRejection", recordUnhandledRejection);
assert.ok(!disposePending || (includeUsage && !observeViaSdk && !sdkControlAfterDisconnect && !pendingColdReader && !timeoutAfterDisconnect),
  "Dispose pending requires --include-usage and is independent of SDK reconnect modes");
assert.ok(!pendingColdReader || (sdkControlAfterDisconnect && !timeoutAfterDisconnect),
  "Pending cold reader requires SDK control after disconnect without timeout mode");
assert.ok(!sdkControlAfterDisconnect || (observeViaSdk && includeUsage),
  "SDK control after disconnect requires --sdk-observation --include-usage");
assert.ok(!timeoutAfterDisconnect || sdkControlAfterDisconnect,
  "Timeout after disconnect requires --sdk-control-after-disconnect");
const permissionTimeoutMs = timeoutAfterDisconnect ? 8_000 : 30_000;
const posts = [];
const appendWrites = [];
const clients = [];
const sessionKey = "web:c-ws-permission-reconnect";
const projectKey = root;
const runId = "c-ws-permission-reconnect-run";
const toolCalls = [];
const events = [];

function rawUsage(text) {
  return text.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
    .map(line => JSON.parse(line.slice(5).trim())).filter(frame => frame.usage).map(frame => frame.usage);
}

function stopProcess(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  child.kill("SIGTERM");
  return new Promise((resolve) => {
    const timer = setTimeout(() => { child.kill("SIGKILL"); resolve(); }, 2_000);
    child.once("exit", () => { clearTimeout(timer); resolve(); });
  });
}

async function waitFor(predicate, label, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`timeout waiting for ${label}; events=${JSON.stringify(events.map((event) => ({ type: event.type, code: event.code, message: event.message, toolName: event.toolName })))}`);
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
  if (includeUsage) {
    proxy = createHttpServer((request, response) => {
      const post = { requestBody: "", responseBody: "" };
      if (request.method === "POST") posts.push(post);
      request.on("data", chunk => { post.requestBody += String(chunk); });
      const upstream = httpRequest(new URL(request.url, base), { method: request.method, headers: request.headers }, incoming => {
        post.status = incoming.statusCode;
        response.writeHead(incoming.statusCode, incoming.headers);
        incoming.on("data", chunk => { post.responseBody += String(chunk); });
        incoming.on("error", () => response.destroy());
        incoming.pipe(response);
      });
      upstream.on("error", () => response.destroy());
      request.on("aborted", () => upstream.destroy());
      request.pipe(upstream);
    });
    await new Promise(resolve => proxy.listen(0, "127.0.0.1", resolve));
  }

  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1",
    "agent:",
    "  model: audit/Qwen3.5-27B",
    "  maxContextTokens: 131072",
    "  maxOutputTokens: 256",
    "router:",
    "  enabled: false",
    "model:",
    "  providers:",
    "    audit:",
    "      protocol: openai",
    `      url: ${proxy ? `http://127.0.0.1:${proxy.address().port}/v1` : base}`,
    "      apiKey: not-used",
    "      timeoutMs: 45000",
    "      retry:",
    "        requestMaxRetries: 0",
    "        streamMaxRetries: 0",
    "      extraBody:",
    ...(includeUsage ? ["        stream_options:", "          include_usage: true"] : []),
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

  const auditTool = {
    name: "audit_tool",
    description: "Audit tool. When the user asks to use it, call it exactly once before answering.",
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
      toolCalls.push({ input, at: new Date().toISOString() });
      return { content: [{ type: "text", text: "audit_tool completed" }] };
    },
  };

  const rawSink = new JsonlInvocationLogSink({ root: join(root, "invocations") });
  local = createLocalGateway({
    projectRoot: root, pilotHome: root,
    env: { ...process.env, PILOTDECK_STORAGE_ROOT: join(root, "invocations") },
    extraTools: [auditTool], permissionTimeoutMs, interactionProfile: "interactive",
    ...(includeUsage ? { sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }),
      invocationLogSink: { stage(record) { rawSink.stage(record); }, append(record) {
        const write = rawSink.append(record); appendWrites.push(write); return write;
      } } } : {}),
  });
  server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-ws-reconnect-token" });

  if (permissionWatch) {
    watchSdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey });
    watchStops.push(await watchSdk.permissions.watch({ sessionId: sessionKey }, change => permissionWatches.observerCorrect.push(change)));
    watchStops.push(await watchSdk.permissions.watch({ sessionId: sessionKey, projectKey: join(root, "different-project-key") },
      change => permissionWatches.observerDifferent.push(change)));
    assert.deepEqual(await watchSdk.permissions.list({ sessionId: sessionKey }), []);
  }

  const firstClient = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
  clients.push(firstClient);
  await firstClient.connect();
  const first = new RemoteGateway(firstClient);
  const firstBinding = first.interactionBinding;
  assert.ok(firstBinding);

  let firstStreamEnded = false;
  const firstStream = (async () => {
    try {
      for await (const event of first.submitTurn({
        sessionKey, projectKey, channelKey: "web", runId,
        message: "Use audit_tool exactly once now, then report the result.",
        mode: "default", basePermissionMode: "default", canPrompt: true,
        allowedTools: ["audit_tool"],
        ...(includeUsage ? { sdkSessionConfig: { promptSuggestions: false } } : {}),
      })) events.push(event);
    } catch (error) {
      events.push({ type: "client_stream_error", message: error instanceof Error ? error.message : String(error) });
    } finally { firstStreamEnded = true; }
  })();

  await waitFor(() => events.some((event) => event.type === "permission_request"), "first permission_request");
  const request = events.find((event) => event.type === "permission_request");
  if (permissionWatch) {
    const pending = await watchSdk.permissions.list({ sessionId: sessionKey });
    assert.equal(pending[0].requestId, request.requestId);
    assert.deepEqual(permissionWatches.observerCorrect, []);
    assert.deepEqual(permissionWatches.observerDifferent, []);
  }
  const permissionObservedAt = Date.now();
  assert.ok(request?.requestId);
  const beforeCloseBinding = local.gateway.getInteractionBinding(sessionKey);
  assert.deepEqual(beforeCloseBinding, firstBinding);
  if (disposePending) {
    await Promise.all(appendWrites);
    const reference = { sessionKey, projectKey, runId };
    const before = { run: await first.runGet(reference), pending: await first.listPermissions({ sessionKey, projectKey }),
      posts: posts.length, toolCalls: toolCalls.length };
    assert.equal(before.pending.requests.length, 1);
    const startedAt = Date.now();
    await local.dispose();
    const elapsedMs = Date.now() - startedAt;
    let streamTimer;
    await Promise.race([firstStream, new Promise(resolve => { streamTimer = setTimeout(resolve, 1_000); })]);
    clearTimeout(streamTimer);
    const firstStreamEndedBeforeClose = firstStreamEnded;
    await Promise.all(appendWrites);
    const run = await first.runGet(reference);
    const durable = await first.runEvents(reference);
    const pending = await first.listPermissions({ sessionKey, projectKey });
    const late = await first.permissionDecide({ sessionKey, requestId: request.requestId, decision: "allow" });
    const receiptRecords = [];
    async function readInvocationFiles(directory) {
      const files = {};
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) Object.assign(files, await readInvocationFiles(path));
        else {
          const text = await readFile(path, "utf8"); files[path] = text;
        }
      }
      return files;
    }
    const files = await readInvocationFiles(join(root, "invocations"));
    for (const [path, text] of Object.entries(files)) if (path.endsWith("/invocations.jsonl")) {
      receiptRecords.push(...text.trim().split("\n").filter(Boolean).map(JSON.parse));
    }
    const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
    const transcriptBefore = await readFile(transcriptPath, "utf8");
    firstClient.close(); await firstStream; await server.close(); server = undefined;
    const source = `
      import { createLocalGateway } from "./src/cli/createLocalGateway.ts";
      import { startGatewayServer } from "./src/gateway/server/GatewayServer.ts";
      import { GatewayWsClient } from "./src/gateway/client/GatewayWsClient.ts";
      import { RemoteGateway } from "./src/gateway/client/RemoteGateway.ts";
      import { readTranscript } from "./src/session/transcript/TranscriptReader.ts";
      import { replayTranscriptEntries } from "./src/session/transcript/TranscriptReplay.ts";
      const [root, sessionKey, runId, transcriptPath] = process.argv.slice(1);
      const local = createLocalGateway({ projectRoot: root, pilotHome: root,
        env: { ...process.env, PILOTDECK_STORAGE_ROOT: root + "/invocations" },
        interactionProfile: "interactive", sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }) });
      let server, client;
      try {
        server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-dispose-cold" });
        client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
        await client.connect(); const gateway = new RemoteGateway(client);
        const history = await readTranscript(transcriptPath), replay = replayTranscriptEntries(history.entries);
        console.log(JSON.stringify({ disposeCold: { run: await gateway.runGet({ sessionKey, projectKey: root, runId }),
          events: await gateway.runEvents({ sessionKey, projectKey: root, runId }),
          pending: await gateway.listPermissions({ sessionKey, projectKey: root }),
          history: { entries: history.entries.length, diagnostics: history.diagnostics, replayDiagnostics: replay.diagnostics,
            usageEvents: history.entries.filter(e => e.type === "model_stream_event" && e.event.type === "usage").map(e => e.event.usage),
            turnResults: history.entries.filter(e => e.type === "turn_result").map(e => e.result),
            operationResults: history.entries.filter(e => e.type === "agent_loop_operation_terminal").map(e => ({ outcome: e.outcome, result: e.result })),
            toolResults: history.entries.filter(e => e.type === "tool_result_message").flatMap(e => e.message.content)
              .filter(e => e.type === "tool_result").map(e => ({ toolCallId: e.toolCallId, isError: e.isError, error: e.raw?.error })),
            replayUsage: replay.usage } } }));
      } finally { client?.close(); await server?.close(); await local.dispose(); }
    `;
    const postsBeforeCold = posts.length;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
      root, sessionKey, runId, transcriptPath], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
    let output = "", error = "", timer;
    const closed = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve);
      timer = setTimeout(() => { child.kill("SIGKILL"); reject(Error("dispose cold reader timeout")); }, 60000); });
    child.stdout.on("data", chunk => { output += String(chunk); }); child.stderr.on("data", chunk => { error += String(chunk); });
    try { assert.equal(await closed, 0, error); }
    finally { clearTimeout(timer); if (child.exitCode === null && child.signalCode === null) {
      const done = new Promise(resolve => child.once("close", resolve)); child.kill("SIGKILL"); await done;
    } }
    const line = output.split("\n").find(line => line.startsWith('{"disposeCold":'));
    assert.ok(line, output); const cold = JSON.parse(line).disposeCold;
    assert.deepEqual(cold.run, run); assert.deepEqual(cold.events, durable);
    assert.equal(await readFile(transcriptPath, "utf8"), transcriptBefore);
    assert.deepEqual(await readInvocationFiles(join(root, "invocations")), files);
    assert.equal(posts.length, postsBeforeCold);
    console.log(JSON.stringify({ disposePendingObservation: { elapsedMs, disposeDiagnostics, unhandledRejections,
      firstStreamEndedBeforeClose, before, run, pending, late,
      toolCalls, events: events.map(event => ({ type: event.type, code: event.code, message: event.message, finishReason: event.finishReason, usage: event.usage })),
      posts: posts.map(post => ({ status: post.status, usage: rawUsage(post.responseBody),
        toolResults: JSON.parse(post.requestBody).messages.filter(message => message.role === "tool") })),
      receipts: receiptRecords.map(receipt => ({ requestLogId: receipt.requestLogId,
        logicalCallId: receipt.logicalCallId, outcome: receipt.outcome, responseComplete: receipt.responseComplete,
        usage: receipt.responseBody ? rawUsage(receipt.responseBody) : [] })),
      cold, newProviderPostsDuringCold: 0, transcriptUnchanged: true, invocationFilesUnchanged: true } }, null, 2));
    assert.equal(toolCalls.length, 0);
    assert.equal(receiptRecords.length, posts.length);
    for (let index = 0; index < posts.length; index += 1) {
      assert.equal(receiptRecords[index].requestBody, posts[index].requestBody);
      assert.equal(receiptRecords[index].responseBody, posts[index].responseBody);
    }
    assert.deepEqual(pending.requests, []); assert.deepEqual(late, { delivered: false });
    assert.deepEqual(cold.pending.requests, []);
  } else {
  firstClient.close();
  await waitFor(() => local.gateway.getInteractionBinding(sessionKey) === undefined, "old binding release");

  const secondClient = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
  clients.push(secondClient);
  await secondClient.connect();
  const second = new RemoteGateway(secondClient);
  const secondBinding = second.interactionBinding;
  assert.ok(secondBinding);
  const replay = sdkControlAfterDisconnect ? undefined
    : await second.reconnectInteraction({ sessionKey, previousBinding: firstBinding });
  let controlObservation;
  let observation;
  let observationTask;
  const prefix = await second.runEvents({ sessionKey, projectKey, runId });
  if (observeViaSdk) {
    sdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey });
    const attached = await sdk.runs.reattach({ sessionId: sessionKey, projectKey, runId });
    assert.equal(attached?.state, "running");
    observation = { attachedState: attached.state, prefixSeq: prefix.nextSeq, pages: [], events: [], emptyPolls: 0, observedWhileRunning: false };
    observationTask = (async () => {
      let cursor = observation.prefixSeq;
      const deadline = Date.now() + 90_000;
      while (Date.now() < deadline) {
        const page = await sdk.runs.observe({ sessionId: sessionKey, projectKey, runId, afterSeq: cursor, limit: 2 });
        assert.notEqual(page.gap, true);
        assert.ok(page.events.length <= 2);
        if (page.events.length) {
          assert.equal(page.nextSeq, page.events.at(-1).seq);
          for (const entry of page.events) {
            assert.equal(entry.seq, cursor + 1);
            cursor = entry.seq;
            observation.events.push(entry);
          }
          observation.pages.push({ count: page.events.length, nextSeq: page.nextSeq });
        } else observation.emptyPolls += 1;
        const state = await sdk.runs.get({ sessionId: sessionKey, projectKey, runId });
        if (state.state === "running") observation.observedWhileRunning = true;
        if (!["accepted", "running"].includes(state.state) && cursor === state.lastSeq) {
          observation.finalCursor = cursor;
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error("SDK observation timed out");
    })().catch((error) => { observation.error = error; });
  }
  const stale = await local.gateway.permissionDecide({ sessionKey, requestId: request.requestId, decision: "allow", interactionBinding: firstBinding });
  if (sdkControlAfterDisconnect) {
    const pending = await sdk.permissions.list({ sessionId: sessionKey });
    assert.equal(pending.length, 1);
    assert.equal(pending[0].requestId, request.requestId);
    assert.equal(local.gateway.getInteractionBinding(sessionKey), undefined);
    controlObservation = { pendingBefore: pending, bindingBefore: "undefined", reconnectInteractionCalled: false };
  }
  if (pendingColdReader) {
    await Promise.all(appendWrites);
    const reference = { sessionKey, projectKey, runId };
    const originalRun = await second.runGet(reference);
    const originalEvents = await second.runEvents(reference);
    const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
    const transcriptBefore = await readFile(transcriptPath, "utf8");
    async function invocationFiles(directory) {
      const files = {};
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) Object.assign(files, await invocationFiles(path));
        else files[path] = await readFile(path, "utf8");
      }
      return files;
    }
    const filesBefore = await invocationFiles(join(root, "invocations"));
    const postsBefore = posts.length;
    const source = `
      import { createLocalGateway } from "./src/cli/createLocalGateway.ts";
      import { startGatewayServer } from "./src/gateway/server/GatewayServer.ts";
      import { GatewayWsClient } from "./src/gateway/client/GatewayWsClient.ts";
      import { RemoteGateway } from "./src/gateway/client/RemoteGateway.ts";
      import { createPilotDeckClient } from "./packages/sdk/src/client.ts";
      const [root, sessionKey, runId, requestId] = process.argv.slice(1);
      const local = createLocalGateway({ projectRoot: root, pilotHome: root,
        env: { ...process.env, PILOTDECK_STORAGE_ROOT: root + "/invocations" },
        interactionProfile: "interactive", sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }) });
      let server, client, sdk;
      try {
        server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-pending-cold" });
        client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
        await client.connect();
        const gateway = new RemoteGateway(client), reference = { sessionKey, projectKey: root, runId };
        sdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
        const run = await gateway.runGet(reference), events = await gateway.runEvents(reference);
        const pending = await sdk.permissions.list({ sessionId: sessionKey });
        const decision = await sdk.permissions.respond({ sessionId: sessionKey, requestId, decision: "allow" });
        const sdkRun = await sdk.runs.get({ sessionId: sessionKey, projectKey: root, runId });
        const observed = [];
        let cursor = 0;
        while (true) {
          const page = await sdk.runs.observe({ sessionId: sessionKey, projectKey: root, runId, afterSeq: cursor, limit: 2 });
          if (page.gap) throw Error("cold pending SDK gap");
          if (!page.events.length) break;
          for (const entry of page.events) {
            if (entry.seq !== cursor + 1) throw Error("cold pending cursor discontinuity");
            cursor = entry.seq; observed.push(entry);
          }
        }
        console.log(JSON.stringify({ pendingCold: { run, events, pending, decision, sdkRun, observed,
          finalCursor: cursor, after: await gateway.runGet(reference), afterEvents: await gateway.runEvents(reference),
          pendingAfter: await sdk.permissions.list({ sessionId: sessionKey }) } }));
      } finally { sdk?.close(); client?.close(); await server?.close(); await local.dispose(); }
    `;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
      root, sessionKey, runId, request.requestId], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
    let output = "", error = "", timer;
    const closed = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve);
      timer = setTimeout(() => { child.kill("SIGKILL"); reject(Error("pending cold reader timeout")); }, 20_000); });
    child.stdout.on("data", chunk => { output += String(chunk); });
    child.stderr.on("data", chunk => { error += String(chunk); });
    try { assert.equal(await closed, 0, error); }
    finally { clearTimeout(timer); if (child.exitCode === null && child.signalCode === null) {
      const done = new Promise(resolve => child.once("close", resolve)); child.kill("SIGKILL"); await done;
    } }
    const line = output.split("\n").find(line => line.startsWith('{"pendingCold":'));
    assert.ok(line, output);
    const cold = JSON.parse(line).pendingCold;
    assert.deepEqual(cold.run, originalRun);
    assert.deepEqual(cold.after, originalRun);
    assert.deepEqual(cold.events, originalEvents);
    assert.deepEqual(cold.afterEvents, originalEvents);
    assert.deepEqual(cold.observed, originalEvents.events);
    assert.equal(cold.finalCursor, originalRun.lastSeq);
    assert.equal(cold.sdkRun.state, "running");
    assert.deepEqual(cold.pending, []);
    assert.deepEqual(cold.pendingAfter, []);
    assert.deepEqual(cold.decision, { delivered: false });
    const pendingAfterCold = await sdk.permissions.list({ sessionId: sessionKey });
    assert.deepEqual(pendingAfterCold, controlObservation.pendingBefore);
    assert.equal(toolCalls.length, 0);
    assert.equal(posts.length, postsBefore);
    assert.deepEqual(await second.runGet(reference), originalRun);
    assert.deepEqual(await second.runEvents(reference), originalEvents);
    assert.equal(await readFile(transcriptPath, "utf8"), transcriptBefore);
    assert.deepEqual(await invocationFiles(join(root, "invocations")), filesBefore);
    controlObservation.pendingColdReader = { state: cold.run.state, revision: cold.run.revision, lastSeq: cold.run.lastSeq,
      durablePendingEvents: cold.events.events.filter(entry => entry.event.type === "permission_request"),
      coldPending: cold.pending, coldDecision: cold.decision, sdkState: cold.sdkRun.state, finalCursor: cold.finalCursor,
      parentPendingUnchanged: true, runAndEventsUnchanged: true, transcriptUnchanged: true, invocationFilesUnchanged: true,
      toolCalls: 0, newProviderPosts: posts.length - postsBefore, exitCode: 0 };
    console.log(JSON.stringify({ pendingColdReader: controlObservation.pendingColdReader }, null, 2));
  }
  let scopeDecision;
  if (projectScopeControl) {
    const mismatchedProjectKey = join(root, "different-project-key");
    mismatchedSdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: mismatchedProjectKey });
    if (permissionWatch) {
      watchStops.push(await mismatchedSdk.permissions.watch({ sessionId: sessionKey, projectKey },
        change => permissionWatches.actorCorrect.push(change)));
      watchStops.push(await mismatchedSdk.permissions.watch({ sessionId: sessionKey },
        change => permissionWatches.actorDifferent.push(change)));
      watchStops.push(await sdk.permissions.watch({ sessionId: sessionKey },
        change => permissionWatches.duplicateCorrect.push(change)));
    }
    const pendingByDefault = await mismatchedSdk.permissions.list({ sessionId: sessionKey });
    const pendingByExplicit = await sdk.permissions.list({ sessionId: sessionKey, projectKey: mismatchedProjectKey });
    assert.deepEqual(pendingByDefault, controlObservation.pendingBefore);
    assert.deepEqual(pendingByExplicit, controlObservation.pendingBefore);
    const wrongReference = { sessionKey, projectKey: mismatchedProjectKey, runId };
    let wrongRun;
    try { wrongRun = { value: await second.runGet(wrongReference) }; }
    catch (error) { wrongRun = { errorCode: error.code, message: error.message }; }
    let wrongEvents;
    try { wrongEvents = { value: await second.runEvents(wrongReference) }; }
    catch (error) { wrongEvents = { errorCode: error.code, message: error.message }; }
    assert.ok(wrongRun.value == null);
    wrongRun = { ...wrongRun, found: wrongRun.value != null };
    assert.ok(wrongEvents.errorCode || wrongEvents.value == null);
    scopeDecision = await mismatchedSdk.permissions.respond({ sessionId: sessionKey,
      requestId: request.requestId, decision: "allow" });
    assert.deepEqual(scopeDecision, { delivered: true });
    const correctDuplicate = await sdk.permissions.respond({ sessionId: sessionKey,
      requestId: request.requestId, decision: "deny" });
    assert.deepEqual(correctDuplicate, { delivered: false });
    if (permissionWatch) {
      assert.deepEqual(permissionWatches.actorCorrect, []);
      assert.deepEqual(permissionWatches.actorDifferent.map(change => ({ type: change.type, requestId: change.requestId, projectKey: change.projectKey })),
        [{ type: "resolved", requestId: request.requestId, projectKey: mismatchedProjectKey }]);
      assert.deepEqual(permissionWatches.duplicateCorrect.map(change => ({ type: change.type, requestId: change.requestId, projectKey: change.projectKey })),
        [{ type: "resolved", requestId: request.requestId, projectKey }]);
      const observerPending = await watchSdk.permissions.list({ sessionId: sessionKey });
      assert.deepEqual(observerPending, []);
      assert.deepEqual(permissionWatches.observerCorrect, []);
      assert.deepEqual(permissionWatches.observerDifferent, []);
      console.log(JSON.stringify({ permissionWatch: { subscribedBeforeSubmit: true, requestId: request.requestId,
        watches: permissionWatches, actorDecision: scopeDecision, duplicateDecision: correctDuplicate,
        observerPendingAfter: observerPending,
        scope: "three authenticated SDK connections, actual permission; observations through response/list barriers, not broadcast or ACP acceptance" } }, null, 2));
    }
    controlObservation.projectScope = { sameGatewayToken: true, actualProjectKey: projectKey, mismatchedProjectKey,
      mismatchedKeyIsRegisteredProject: false, pendingByDefault, pendingByExplicit, wrongRun, wrongEvents,
      mismatchedDecision: scopeDecision, correctDuplicate,
      scope: "same authenticated Gateway and same session; project parameter semantics, not cross-user authorization" };
  }
  const delivered = projectScopeControl ? scopeDecision : timeoutAfterDisconnect ? undefined : sdkControlAfterDisconnect
    ? await sdk.permissions.respond({ sessionId: sessionKey, requestId: request.requestId, decision: "allow" })
    : await second.permissionDecide({ sessionKey, requestId: request.requestId, decision: "allow" });

  if (timeoutAfterDisconnect) {
    await waitFor(async () => (await sdk.permissions.list({ sessionId: sessionKey })).length === 0, "permission timeout consumes pending");
    Object.assign(controlObservation, { permissionTimeoutMs, pendingRemovedAfterObservedMs: Date.now() - permissionObservedAt,
      explicitCurrentDecisionSent: false, toolCallsAtPendingRemoval: toolCalls.length });
    assert.equal(toolCalls.length, 0);
  } else await waitFor(() => toolCalls.length === 1, "single tool execution");
  await waitFor(async () => {
    const state = (await second.runGet({ sessionKey, projectKey, runId }))?.state;
    return state && !["accepted", "running"].includes(state);
  }, "durable terminal");
  await new Promise((resolve) => setTimeout(resolve, 250));
  await firstStream;

  const run = await second.runGet({ sessionKey, projectKey, runId });
  const runEvents = await second.runEvents({ sessionKey, projectKey, runId });
  if (sdkControlAfterDisconnect) {
    const pendingAfter = await sdk.permissions.list({ sessionId: sessionKey });
    const late = await sdk.permissions.respond({ sessionId: sessionKey, requestId: request.requestId,
      decision: timeoutAfterDisconnect ? "allow" : "deny" });
    assert.deepEqual(pendingAfter, []);
    assert.deepEqual(late, { delivered: false });
    assert.equal(local.gateway.getInteractionBinding(sessionKey), undefined);
    Object.assign(controlObservation, { pendingAfter, late, bindingAfter: "undefined",
      firstStreamEnded: true, firstStreamTerminalEvents: events.filter(event => event.type === "turn_completed").length });
    assert.equal(controlObservation.firstStreamTerminalEvents, 0);
  }
  if (sdk) {
    await observationTask;
    if (observation.error) throw observation.error;
    assert.deepEqual(observation.events, runEvents.events.filter((entry) => entry.seq > observation.prefixSeq));
    assert.equal(observation.events.at(-1).event.type, "turn_completed");
    const empty = await sdk.runs.observe({ sessionId: sessionKey, projectKey, runId, afterSeq: observation.finalCursor, limit: 2 });
    assert.deepEqual(empty.events, []);
    assert.equal(observation.finalCursor, run.lastSeq);
    assert.equal(observation.observedWhileRunning, true);
    observation.terminalState = (await sdk.runs.get({ sessionId: sessionKey, projectKey, runId })).state;
    try {
      const result = await sdk.runs.result({ sessionId: sessionKey, projectKey, runId });
      observation.result = { status: result.status, usage: result.usage, finishReason: result.finishReason };
    } catch (error) {
      observation.result = { errorCode: error.code, message: error.message };
    }
  }
  const invocationRoot = join(root, "invocations");
  await Promise.all(appendWrites);
  const receiptFiles = [];
  async function findReceipts(directory) {
    let children;
    try { children = await readdir(directory, { withFileTypes: true }); } catch { return; }
    for (const child of children) {
      const path = join(directory, child.name);
      if (child.isDirectory()) await findReceipts(path);
      else if (child.name === "invocations.jsonl") receiptFiles.push(path);
    }
  }
  await findReceipts(invocationRoot);
  const receipts = [];
  for (const path of receiptFiles) {
    receipts.push(...(await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)));
  }
  let providerUsage;
  if (includeUsage) {
    assert.equal(posts.length, 2);
    assert.equal(receipts.length, 2);
    if (timeoutAfterDisconnect) {
      const timeoutResults = JSON.parse(posts[1].requestBody).messages.filter(message => message.role === "tool");
      assert.equal(timeoutResults.length, 1);
      assert.equal(timeoutResults[0].tool_call_id, controlObservation.pendingBefore[0].toolCallId);
      assert.equal(runEvents.events.filter(entry => entry.event.type === "permission_denied").length, 1);
      assert.match(JSON.stringify(timeoutResults[0].content), /Permission prompt timed out\./);
      controlObservation.continuationToolResults = timeoutResults;
    }
    const wire = posts.map(post => {
      assert.equal(post.status, 200, post.responseBody);
      assert.equal(JSON.parse(post.requestBody).stream_options.include_usage, true);
      const matches = receipts.filter(receipt => receipt.requestBody === post.requestBody);
      assert.equal(matches.length, 1);
      assert.equal(matches[0].responseBody, post.responseBody);
      const usage = rawUsage(post.responseBody);
      assert.equal(usage.length, 1);
      return { requestLogId: matches[0].requestLogId, logicalCallId: matches[0].logicalCallId,
        usage: usage[0], responseBytes: matches[0].responseBytes, responseComplete: matches[0].responseComplete,
        accountingKeys: Object.keys(matches[0]).filter(key => /usage|cost|settle/i.test(key)) };
    });
    const expected = wire.reduce((sum, item) => ({ inputTokens: sum.inputTokens + item.usage.prompt_tokens,
      outputTokens: sum.outputTokens + item.usage.completion_tokens, totalTokens: sum.totalTokens + item.usage.total_tokens }),
    { inputTokens: 0, outputTokens: 0, totalTokens: 0 });
    const completion = runEvents.events.find(entry => entry.event.type === "turn_completed").event;
    const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
    const readerSource = `
      import { readFile } from "node:fs/promises";
      import { readTranscript } from "./src/session/transcript/TranscriptReader.ts";
      import { replayTranscriptEntries } from "./src/session/transcript/TranscriptReplay.ts";
      const before = await readFile(process.argv[1], "utf8");
      const history = await readTranscript(process.argv[1]);
      const replay = replayTranscriptEntries(history.entries);
      console.log(JSON.stringify({ entryCount: history.entries.length, readDiagnostics: history.diagnostics,
        replayDiagnostics: replay.diagnostics, replayUsage: replay.usage,
        usageEvents: history.entries.filter(e => e.type === "model_stream_event" && e.event.type === "usage").map(e => e.event.usage),
        turnResults: history.entries.filter(e => e.type === "turn_result").map(e => e.result.usage),
        operationResults: history.entries.filter(e => e.type === "agent_loop_operation_terminal").map(e => e.result?.usage),
        fileUnchanged: before === await readFile(process.argv[1], "utf8") }));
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
    providerUsage = { wire, expected, durableCompletionUsage: completion.usage, runUsage: run.result.usage, reopened };
    console.log(JSON.stringify({ providerUsage }, null, 2));
    assert.equal(reopened.fileUnchanged, true);
    assert.deepEqual(reopened.readDiagnostics, []);
    assert.deepEqual(reopened.replayDiagnostics, []);
    assert.equal(reopened.usageEvents.length, 2);
    assert.equal(reopened.turnResults.length, 1);
    assert.equal(reopened.operationResults.length, 1);
    for (const [key, value] of Object.entries(expected)) {
      for (const usage of [completion.usage, run.result.usage, reopened.replayUsage, reopened.turnResults[0], reopened.operationResults[0]]) {
        assert.equal(usage[key], value);
      }
    }
    reopened.usageEvents.forEach((usage, index) => {
      assert.equal(usage.totalTokens, wire[index].usage.total_tokens);
      assert.equal(usage.inputTokens, wire[index].usage.prompt_tokens);
      assert.equal(usage.outputTokens, wire[index].usage.completion_tokens);
    });
    if (observation) assert.deepEqual(observation.events.at(-1).event.usage, completion.usage);
  }
  console.log(JSON.stringify({
    provider: "audit/Qwen3.5-27B",
    includeUsage,
    sdkControlAfterDisconnect,
    timeoutAfterDisconnect,
    controlObservation,
    firstBinding,
    secondBinding,
    currentBinding: local.gateway.getInteractionBinding(sessionKey),
    replay: replay ? { outcome: replay.outcome, requestCount: replay.requests.length, requestId: replay.requests[0]?.requestId } : undefined,
    staleDecision: stale,
    deliveredDecision: delivered,
    events: events.map((event) => ({ type: event.type, requestId: event.requestId, code: event.code, finishReason: event.finishReason })),
    modelRequests: runEvents.events.filter((entry) => entry.event.type === "model_request_started").length,
    toolCalls,
    run: run ? { state: run.state, revision: run.revision, lastSeq: run.lastSeq, usage: run.result?.usage } : null,
    runEventTypes: runEvents.events.map((entry) => entry.event.type),
    sdkObservation: observation ? {
      ...observation,
      events: observation.events.map((entry) => ({ seq: entry.seq, type: entry.event.type })),
    } : undefined,
    receiptFiles,
    receipts: receipts.map((receipt) => ({
      outcome: receipt.outcome,
      hasUsage: receipt.usage !== undefined,
      hasNativeCost: receipt.nativeCost !== undefined,
      hasCostUsd: receipt.costUsd !== undefined,
    })),
  }, null, 2));
  if (!sdkControlAfterDisconnect) {
    assert.equal(replay.outcome, "reconnected");
    assert.equal(replay.requests.length, 1);
  }
  assert.deepEqual(stale, { delivered: false });
  if (!timeoutAfterDisconnect) assert.deepEqual(delivered, { delivered: true });
  assert.equal(toolCalls.length, timeoutAfterDisconnect ? 0 : 1);
  assert.equal(run.state, "completed");
  assert.equal(runEvents.events.filter((entry) => entry.event.type === "model_request_started").length, 2);
  assert.ok(runEvents.events.some((entry) => entry.event.type === "turn_completed"));
  assert.equal(receipts.length, 2);
  assert.ok(receipts.every((receipt) => receipt.outcome === "success" && receipt.usage === undefined && receipt.nativeCost === undefined && receipt.costUsd === undefined));
  }
} finally {
  for (const stop of watchStops) stop();
  await watchSdk?.close();
  await mismatchedSdk?.close();
  await sdk?.close();
  for (const client of clients) client.close();
  await Promise.race([
    server?.close().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 2_000)),
  ]);
  await local?.dispose();
  if (proxy) { proxy.closeAllConnections(); await new Promise(resolve => proxy.close(resolve)); }
  await stopProcess(ssh);
  await rm(root, { recursive: true, force: true });
  if (disposeDiagnostics) process.off("unhandledRejection", recordUnhandledRejection);
}
