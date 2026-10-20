import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer as createTcpServer } from "node:net";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { createPilotDeckClient, createQueryWithTransport } from "../../../../packages/sdk/src/client.ts";
import { GatewayTransport } from "../../../../packages/sdk/src/transport.ts";
import { JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";
import { resolveAgentLoopDeploymentProfile } from "../../../../src/agent/modules/transport/AgentLoopDeploymentProfile.ts";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts";
import { createAgentLoopSidecarRuntimeFactory } from "../../../../src/agent/modules/transport/agentLoopSidecarClient.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/paths.ts";
import { sanitizeSessionIdForPath } from "../../../../src/session/storage/ProjectSessionStorage.ts";

const root = await mkdtemp(join(tmpdir(), "c-real-gateway-retry-usage-"));
const runId = "c-real-gateway-retry-usage";
const sessionKey = `web:${runId}`;
let ssh;
let sshExit;
let proxy;
let local;
let server;
let client;
let sidecarChild;
let sdk;
let sdkRunQuery;
const sdkMessages = [];
const appendBarrier = process.argv.includes("--append-barrier");
const appendBarrierReader = process.argv.includes("--append-barrier-reader");
assert.ok(!appendBarrierReader || appendBarrier, "Append barrier reader requires --append-barrier");
const appendBarrierDispose = process.argv.includes("--append-barrier-dispose");
assert.ok(!appendBarrierDispose || appendBarrier, "Append barrier dispose requires --append-barrier");
let disposeOperation;
let appendCompleted = 0;
let releaseAppend;
const appendGate = new Promise(resolve => { releaseAppend = resolve; });
const posts = [];
const settlements = [];
const events = [];
const appendWrites = [];
const sidecarFrames = [];
const sinkOnly = process.argv.includes("--sink-only");
const abortRetry = process.argv.includes("--abort-retry");
const noUsage = process.argv.includes("--no-usage");
const publicStats = process.argv.includes("--public-stats");
const sdkQuery = process.argv.includes("--sdk-query");
const responsesIncomplete = process.argv.includes("--responses-incomplete-control");
assert.ok(!responsesIncomplete || process.argv.slice(2).length === 1, "Responses incomplete control is an independent mode");
assert.ok(!sdkQuery || publicStats, "SDK Query comparison requires --public-stats");
const previousPilotHome = process.env.PILOT_HOME;
if (publicStats) process.env.PILOT_HOME = root;
const killRetry = process.argv.includes("--kill-retry");
const reopenAfterKill = process.argv.includes("--reopen-after-kill");
const coldStdioUnknown = process.argv.includes("--cold-stdio-unknown");
const coldStdioUnknownAbort = process.argv.includes("--cold-stdio-unknown-abort");
const coldStdioHostReplay = process.argv.includes("--cold-stdio-host-replay");
assert.ok(!coldStdioHostReplay || coldStdioUnknownAbort, "Cold host replay requires --cold-stdio-unknown-abort");
assert.ok(!coldStdioUnknownAbort || coldStdioUnknown, "Cold stdio unknown abort requires --cold-stdio-unknown");
assert.ok(!coldStdioUnknown || (reopenAfterKill && !process.argv.includes("--next-run-after-kill")),
  "Cold stdio unknown requires independent --reopen-after-kill without next run");
const nextRunAfterKill = process.argv.includes("--next-run-after-kill");
assert.ok(!nextRunAfterKill || reopenAfterKill, "Next run after kill requires --reopen-after-kill");
assert.ok(!reopenAfterKill || killRetry, "Reopen after kill requires --kill-retry");
const reopenAfterAbort = process.argv.includes("--reopen-after-abort");
assert.ok(!killRetry || (!abortRetry && !sinkOnly && !noUsage && !reopenAfterAbort), "Kill retry is an independent mode");
assert.ok(!noUsage || (!abortRetry && !sinkOnly), "No-usage mode requires default storage and normal completion");
assert.ok(!abortRetry || !sinkOnly, "Abort retry requires the default storage configuration");
assert.ok(!reopenAfterAbort || abortRetry, "Reopen requires --abort-retry");
assert.ok(!appendBarrier || !(sinkOnly || abortRetry || noUsage || killRetry || reopenAfterAbort || reopenAfterKill),
  "Append barrier is an independent mode");
assert.ok(!publicStats || !(appendBarrier || sinkOnly || noUsage || killRetry || reopenAfterAbort),
  "Public stats supports normal completion or independent --abort-retry");
let heldRetry;
let releaseRetry;
const retryGate = new Promise(resolve => { releaseRetry = resolve; });
let stageCount = 0;

async function waitFor(predicate, label) {
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw Error(`Timed out waiting for ${label}`);
}

async function pendingRecords(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await pendingRecords(path));
    else if (directory.endsWith("/.pending") && entry.name.endsWith(".json")) result.push(JSON.parse(await readFile(path, "utf8")));
  }
  return result;
}

function usageFrames(text) {
  return text.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
    .map(line => JSON.parse(line.slice(5).trim()));
}

function receiptSummary(record) {
  return { requestLogId: record.requestLogId, logicalCallId: record.logicalCallId, attempt: record.attempt,
    outcome: record.outcome, responseComplete: record.responseComplete, responseBytes: record.responseBytes,
    httpStatus: record.httpStatus, startedAt: record.startedAt, completedAt: record.completedAt,
    requestBytes: Buffer.byteLength(record.requestBody ?? ""),
    rawUsage: record.responseBody ? usageFrames(record.responseBody).filter(frame => frame.usage).map(frame => frame.usage) : [],
    accountingKeys: Object.keys(record).filter(key => /usage|cost|settle/i.test(key)) };
}

function observationSummary(observation) {
  if (!observation) return undefined;
  const summarize = snapshot => snapshot && { ...snapshot, receipts: snapshot.receipts.map(receiptSummary),
    pending: snapshot.pending.map(receiptSummary) };
  return { ...observation, before: summarize(observation.before), after: summarize(observation.after) };
}

function sdkQuerySummary(observation) {
  if (!observation) return undefined;
  return { ...observation, messages: { count: observation.messages.length,
    results: observation.messages.filter(event => event.type === "result") },
    observed: { count: observation.observed.length, firstSeq: observation.observed[0]?.seq,
      lastSeq: observation.observed.at(-1)?.seq, terminals: observation.observed.filter(entry => entry.event.type === "turn_completed") } };
}

async function readReceipts(directory) {
  const result = [];
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === "ENOENT") return result; throw error; }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await readReceipts(path));
    else if (entry.name === "invocations.jsonl") {
      result.push(...(await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse));
    }
  }
  return result;
}

try {
  const listener = createTcpServer();
  await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L",
    `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  sshExit = new Promise(resolve => {
    ssh.once("error", error => resolve({ error: error.message }));
    ssh.once("close", (code, signal) => resolve({ code, signal }));
  });
  let sshError = "";
  ssh.stderr.on("data", chunk => { sshError += String(chunk); });
  const base = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      if ((await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; }
    } catch {}
    if (ssh.exitCode !== null) throw Error(`SSH exited: ${sshError}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, sshError);

  proxy = createServer((request, response) => {
    const post = { requestBody: "", upstreamResponse: "", deliveredResponse: "" };
    response.on("close", () => { post.downstreamClosed = true; });
    if (request.method === "POST") posts.push(post);
    request.on("data", chunk => { post.requestBody += String(chunk); });
    const upstream = httpRequest(new URL(request.url, base), { method: request.method, headers: request.headers }, incoming => {
      post.status = incoming.statusCode;
      incoming.on("data", chunk => { post.upstreamResponse += String(chunk); });
      incoming.on("end", async () => {
        if (incoming.statusCode !== 200) console.log(JSON.stringify({ providerFailure: { status: incoming.statusCode,
          response: post.upstreamResponse, toolCount: JSON.parse(post.requestBody).tools?.length } }));
        // Preserve real deltas and usage, but make the first delivery incomplete.
        if (responsesIncomplete && request.method === "POST" && incoming.statusCode === 200) {
          const original = usageFrames(post.upstreamResponse);
          let changed = 0;
          post.deliveredResponse = post.upstreamResponse.split(/\r?\n/).map(line => {
            if (line === "event: response.completed") return "event: response.incomplete";
            if (!line.startsWith("data:")) return line;
            const data = line.slice(5).trimStart();
            if (!data || data === "[DONE]") return line;
            const frame = JSON.parse(data);
            if (frame.type !== "response.completed") return line;
            assert.equal(frame.response.status, "incomplete");
            assert.ok(frame.response.usage.total_tokens > 0);
            changed++;
            return "data: " + JSON.stringify({ ...frame, type: "response.incomplete" });
          }).join("\n");
          assert.equal(changed, 1);
          assert.deepEqual(usageFrames(post.deliveredResponse).map(frame => frame.type === "response.incomplete"
            ? { ...frame, type: "response.completed" } : frame), original);
        } else post.deliveredResponse = posts[0] === post && incoming.statusCode === 200 ? usageFrames(post.upstreamResponse).flatMap(frame => {
          const choices = (frame.choices ?? []).filter(choice => !choice.finish_reason);
          return choices.length || frame.usage ? [{ ...frame, choices }] : [];
        }).map(frame => `data: ${JSON.stringify(frame)}\n\n`).join("") : post.upstreamResponse;
        if ((abortRetry || killRetry) && posts[1] === post) {
          heldRetry = post;
          await retryGate;
          if (response.destroyed) return;
        }
        response.writeHead(incoming.statusCode, { "content-type": incoming.headers["content-type"] ?? "text/event-stream" });
        response.end(post.deliveredResponse);
      });
      incoming.on("error", () => response.destroy());
    });
    upstream.on("error", () => response.destroy());
    request.on("aborted", () => upstream.destroy());
    request.pipe(upstream);
  });
  await new Promise(resolve => proxy.listen(0, "127.0.0.1", resolve));
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", "  model: audit/Qwen3.5-27B", `  maxOutputTokens: ${responsesIncomplete ? 32 : 128}`, "  maxContextTokens: 131072",
    "router:", "  enabled: true", "  scenarios:", "    default: audit/Qwen3.5-27B",
    "  fallback:", "    maxFallbacks: 0", "  transientRetry:", "    enabled: false", "  zeroUsageRetry:", "    enabled: false",
    "  stats:", `    enabled: ${publicStats}`,
    "  tokenSaver:", "    enabled: false", "  autoOrchestrate:", "    enabled: false",
    "model:", "  providers:", "    audit:", `      protocol: ${responsesIncomplete ? "openai-responses" : "openai"}`,
    `      url: http://127.0.0.1:${proxy.address().port}/v1`, "      apiKey: not-used", "      timeoutMs: 45000",
    "      retry:", "        requestMaxRetries: 0", `        streamMaxRetries: ${responsesIncomplete ? 0 : 1}`, "        initialDelayMs: 0", "        maxDelayMs: 0",
    "      extraBody:", ...(!noUsage && !responsesIncomplete ? ["        stream_options:", "          include_usage: true"] : []), "        chat_template_kwargs:", "          enable_thinking: false",
    "      models:", "        Qwen3.5-27B:", "          capabilities:", "            supportsStreaming: true",
    "            supportsToolUse: true", "            maxContextTokens: 131072", "            maxOutputTokens: 8192", "",
  ].join("\n"));
  const profile = resolveAgentLoopDeploymentProfile({ env: process.env, cwd: root });
  assert.equal(profile.transport, "stdio");
  const connect = createStdioAgentLoopSidecarConnectionFactory(profile);
  const agentLoopFactory = createAgentLoopSidecarRuntimeFactory({ connect: async input => {
    const connection = await connect(input);
    if (killRetry) {
      sidecarChild = connection.child;
      assert.ok(sidecarChild?.pid, "Observe only this factory-owned sidecar child");
    }
    return { send(message) {
      if (message.kind === "response" && message.payload?.accounting) settlements.push(structuredClone(message.payload.accounting));
      if ((abortRetry || killRetry) && (message.method === "cancel" || message.kind === "response")) sidecarFrames.push({ direction: "send",
        kind: message.kind, method: message.method, messageId: message.messageId, inReplyTo: message.inReplyTo,
        ok: message.ok, receipt: message.payload?.receipt });
      return connection.send(message);
    }, async *receive() {
      for await (const message of connection.receive()) {
        if ((abortRetry || killRetry) && (message.kind === "response" || message.method === "module_call" || message.final)) {
          sidecarFrames.push({ direction: "receive", kind: message.kind, method: message.method,
            messageId: message.messageId, inReplyTo: message.inReplyTo, operationId: message.operationId,
            requestId: message.requestId, module: message.module, operation: message.payload?.operation,
            ok: message.ok, control: message.kind === "response" ? message.payload : undefined,
            final: message.final, outcome: message.outcome, sequence: message.sequence,
            error: message.error, result: message.final ? message.payload?.result : undefined,
            hasMessages: message.final ? Array.isArray(message.payload?.messages) : undefined });
        }
        yield message;
      }
    }, close: reason => connection.close?.(reason) };
  } });
  const storageRoot = join(root, "invocations");
  const sink = new JsonlInvocationLogSink({ root: storageRoot });
  const gatewayEnv = { ...process.env };
  delete gatewayEnv.PILOTDECK_STORAGE_ROOT;
  if (!sinkOnly) gatewayEnv.PILOTDECK_STORAGE_ROOT = storageRoot;
  local = createLocalGateway({ projectRoot: root, pilotHome: root, agentLoopFactory,
    env: gatewayEnv,
    interactionProfile: "headless", sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }),
    invocationLogSink: { stage(record) { stageCount++; sink.stage(record); }, append(record) {
      const write = (async () => {
        if (appendBarrier) await appendGate;
        await sink.append(record);
        appendCompleted++;
      })();
      appendWrites.push(write); return write;
    } } });
  server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-retry-usage" });
  client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
  await client.connect();
  const gateway = new RemoteGateway(client);
  let submitError;
  const prompt = "Do not use tools. Reply with exactly C_GATEWAY_RETRY_OK.";
  if (sdkQuery) {
    const transport = new GatewayTransport({ url: server.wsUrl, token: server.token, requestTimeoutMs: 60_000 });
    sdkRunQuery = createQueryWithTransport(prompt, { sessionId: sessionKey, projectKey: root, channelKey: "web",
      permissionMode: "default", promptSuggestions: false, includePartialMessages: true }, {
      connect: () => transport.connect(), request: (method, params) => transport.request(method, params),
      stream: async function* (method, params) {
        for await (const event of transport.stream(method, params)) { events.push(event); yield event; }
      }, close: () => transport.close(),
    }, runId);
  }
  const submit = (async () => {
    if (sdkQuery) { for await (const event of sdkRunQuery) sdkMessages.push(event); return; }
    for await (const event of gateway.submitTurn({ sessionKey, projectKey: root, channelKey: "web", runId,
    message: "Do not use tools. Reply with exactly C_GATEWAY_RETRY_OK.", mode: "default", basePermissionMode: "default",
    canPrompt: false, sdkSessionConfig: { promptSuggestions: false } })) events.push(event);
  })().catch(error => {
      submitError = { code: error.code, message: error.message };
      if (!killRetry) throw error;
    });
  let killObservation;
  if (killRetry) {
    await waitFor(() => heldRetry, "completed second upstream response before sidecar kill");
    await Promise.all(appendWrites);
    const before = { stageCount, appendCount: appendWrites.length,
      receipts: (await readReceipts(storageRoot)).map(receiptSummary), pending: (await pendingRecords(storageRoot)).map(receiptSummary),
      upstreamUsage: posts.map(post => usageFrames(post.upstreamResponse).filter(frame => frame.usage).map(frame => frame.usage)) };
    const exited = new Promise((resolve, reject) => { sidecarChild.once("error", reject);
      sidecarChild.once("exit", (code, signal) => resolve({ code, signal })); });
    assert.equal(sidecarChild.kill("SIGKILL"), true);
    const exit = await exited;
    assert.deepEqual(exit, { code: null, signal: "SIGKILL" });
    releaseRetry();
    killObservation = { before, exit };
  }
  let abortObservation;
  if (abortRetry) {
    await waitFor(() => heldRetry, "completed real second response held at proxy");
    await Promise.all(appendWrites);
    const before = { stageCount, appendCount: appendWrites.length, receipts: await readReceipts(storageRoot),
      pending: await pendingRecords(storageRoot), completedUpstreamUsage: usageFrames(heldRetry.upstreamResponse).filter(frame => frame.usage).map(frame => frame.usage) };
    assert.equal(before.stageCount, 2);
    assert.equal(before.appendCount, 1);
    assert.equal(before.receipts.length, 1);
    assert.equal(before.pending.length, 1);
    assert.equal(before.pending[0].attempt, 2);
    assert.deepEqual(JSON.parse(before.pending[0].requestBody), JSON.parse(heldRetry.requestBody));
    const abort = gateway.abortTurn({ sessionKey, runId, reason: "c-audit-retry-abort" });
    await waitFor(() => heldRetry.downstreamClosed, "second downstream closed before release");
    releaseRetry();
    await abort;
    abortObservation = { before, downstreamClosedBeforeRelease: true, abortResolved: true };
  }
  await submit;
  if (responsesIncomplete) {
    await Promise.all(appendWrites);
    const run = await gateway.runGet({ sessionKey, projectKey: root, runId });
    const receipts = await readReceipts(storageRoot);
    const completion = events.find(event => event.type === "turn_completed");
    assert.equal(posts.length, 1);
    assert.equal(receipts.length, 1);
    assert.equal(posts[0].status, 200);
    assert.equal(JSON.parse(posts[0].requestBody).stream, true);
    assert.equal(JSON.parse(posts[0].requestBody).max_output_tokens, 32);
    assert.equal(receipts[0].protocol, "openai-responses");
    assert.deepEqual(JSON.parse(receipts[0].requestBody), JSON.parse(posts[0].requestBody));
    assert.equal(receipts[0].responseBody, posts[0].deliveredResponse);
    assert.equal(settlements.length, 1);
    assert.equal(settlements[0].attempts[0].usageSource, "estimated");
    const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
    const source = `
      import {readFile} from "node:fs/promises";
      import {readTranscript} from "./src/session/transcript/TranscriptReader.ts";
      import {replayTranscriptEntries} from "./src/session/transcript/TranscriptReplay.ts";
      import {SessionAgentLoopOperationLedger} from "./src/agent/modules/transport/sessionOperationLedger.ts";
      const before = await readFile(process.argv[1], "utf8");
      const history = await readTranscript(process.argv[1]);
      const replay = replayTranscriptEntries(history.entries);
      const started = history.entries.find(e => e.type === "agent_loop_operation_started");
      const ledger = new SessionAgentLoopOperationLedger({sessionId:started.sessionId, restoredEntries:history.entries,
        transcript:{recordSessionEvent(){throw Error("read only");}}});
      const recovery = ledger.recover({sessionId:started.sessionId,turnId:started.turnId,runId:started.runId,
        operationId:started.operationId,requestId:started.requestId,binding:started.binding});
      console.log(JSON.stringify({entryCount:history.entries.length,diagnostics:history.diagnostics,replayDiagnostics:replay.diagnostics,
        usageEvents:history.entries.filter(e=>e.type === "model_stream_event" && e.event.type === "usage"),
        ends:history.entries.filter(e=>e.type === "model_stream_event" && e.event.type === "message_end").map(e=>({seq:e.seq,finishReason:e.event.finishReason})),
        turns:history.entries.filter(e=>e.type === "turn_result").map(e=>({seq:e.seq,result:e.result})),
        operations:history.entries.filter(e=>e.type === "agent_loop_operation_terminal").map(e=>({seq:e.seq,outcome:e.outcome,result:e.result})),
        recovered:{state:recovery?.state,outcome:recovery?.resolution?.outcome,result:recovery?.resolution?.result},
        replayUsage:replay.usage,unchanged:before === await readFile(process.argv[1],"utf8")}));
    `;
    const reader = spawn(process.execPath, ["--import","tsx","--input-type=module","-e",source,transcriptPath],
      {cwd:process.cwd(),stdio:["ignore","pipe","pipe"]});
    const exit = new Promise((resolve,reject)=>{reader.once("error",reject);reader.once("close",resolve)});
    let output="", error="";
    reader.stdout.on("data",chunk=>{output+=String(chunk)});reader.stderr.on("data",chunk=>{error+=String(chunk)});
    assert.equal(await exit,0,error);
    const cold=JSON.parse(output);
    const originalTerminal = usageFrames(posts[0].upstreamResponse).find(frame=>frame.type === "response.completed");
    console.log(JSON.stringify({responsesIncompleteObservation:{providerPosts:posts.length,
      originalTerminal:{type:originalTerminal.type,sequence_number:originalTerminal.sequence_number,
        response:{id:originalTerminal.response.id,status:originalTerminal.response.status,
          incomplete_details:originalTerminal.response.incomplete_details,usage:originalTerminal.response.usage}},
      onlyTerminalTypeChanged:true,receipt:{...receiptSummary(receipts[0]),requestId:receipts[0].requestId,
        rawUsage:usageFrames(receipts[0].responseBody).map(frame=>frame.response?.usage).filter(Boolean),matchesDeliveredBody:true,matchesOriginalUpstream:false},
      settlements,completion,run:{state:run.state,revision:run.revision,lastSeq:run.lastSeq,result:run.result},cold}},null,2));
    assert.deepEqual(completion.usage,{});
    assert.deepEqual(run.result.usage,{});
    assert.equal(run.state,"completed");
    assert.equal(cold.unchanged,true);
    assert.deepEqual(cold.diagnostics,[]);assert.deepEqual(cold.replayDiagnostics,[]);
    assert.deepEqual(cold.usageEvents,[]);
    assert.deepEqual(cold.ends.map(end=>end.finishReason),["length"]);
    assert.equal(cold.turns.length,1);assert.equal(cold.operations.length,1);
    assert.deepEqual(cold.turns[0].result.usage,{});assert.deepEqual(cold.operations[0].result.usage,{});
    assert.deepEqual(cold.recovered.result.usage,{});assert.deepEqual(cold.replayUsage,{});
  } else {
  if (appendBarrier) {
    sdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
    const reference = { sessionId: sessionKey, projectKey: root, runId };
    const record = await sdk.runs.get(reference);
    let result;
    try { result = await sdk.runs.result(reference); }
    catch (error) { result = { errorCode: error.code, message: error.message }; }
    const durable = await gateway.runEvents({ sessionKey, projectKey: root, runId });
    const before = { state: record.state, runUsage: record.result.usage, sdkResult: result,
      lastSeq: record.lastSeq, eventCount: durable.events.length,
      providerPosts: posts.length, stageCount, appendCount: appendWrites.length,
      receipts: (await readReceipts(storageRoot)).map(receiptSummary),
      pending: (await pendingRecords(storageRoot)).map(receiptSummary), settlements };
    assert.equal(before.state, "completed");
    if (result.errorCode) assert.equal(result.errorCode, "run_not_found");
    else {
      assert.equal(result.status, "completed");
      assert.deepEqual(result.usage, record.result.usage);
    }
    assert.equal(before.providerPosts, 2);
    assert.equal(before.appendCount, 2);
    assert.equal(before.receipts.length, 0);
    assert.equal(before.pending.length, 2);
    assert.equal(settlements.length, 1);
    assert.ok(durable.events.some(entry => entry.event.type === "turn_completed"));
    let concurrentReader;
    if (appendBarrierReader) {
      const originalRun = await gateway.runGet({ sessionKey, projectKey: root, runId });
      const originalPending = await pendingRecords(storageRoot);
      const postsBefore = posts.length;
      const childSource = `
        import { createLocalGateway } from ${JSON.stringify(new URL("../../../../src/cli/createLocalGateway.ts", import.meta.url).href)};
        import { startGatewayServer } from ${JSON.stringify(new URL("../../../../src/gateway/server/GatewayServer.ts", import.meta.url).href)};
        import { GatewayWsClient } from ${JSON.stringify(new URL("../../../../src/gateway/client/GatewayWsClient.ts", import.meta.url).href)};
        import { RemoteGateway } from ${JSON.stringify(new URL("../../../../src/gateway/client/RemoteGateway.ts", import.meta.url).href)};
        import { createPilotDeckClient } from ${JSON.stringify(new URL("../../../../packages/sdk/src/client.ts", import.meta.url).href)};
        const root = process.env.C_APPEND_READER_ROOT;
        const sessionKey = process.env.C_APPEND_READER_SESSION, runId = process.env.C_APPEND_READER_RUN;
        const local = createLocalGateway({ projectRoot: root, pilotHome: root,
          env: { ...process.env, PILOTDECK_STORAGE_ROOT: root + "/invocations" }, interactionProfile: "headless",
          sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }) });
        const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-append-reader" });
        const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
        const sdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
        try {
          await client.connect();
          const gateway = new RemoteGateway(client), query = { sessionKey, projectKey: root, runId };
          const before = await gateway.runGet(query), events = await gateway.runEvents(query);
          const reference = { sessionId: sessionKey, projectKey: root, runId };
          const sdkRun = await sdk.runs.get(reference);
          let result;
          try { result = await sdk.runs.result(reference); }
          catch (error) { result = { errorCode: error.code, message: error.message }; }
          const duplicate = [];
          for await (const event of gateway.submitTurn({ ...query, channelKey: "web",
            message: "Do not use tools. Reply with exactly C_GATEWAY_RETRY_OK.", mode: "default",
            basePermissionMode: "default", canPrompt: false, sdkSessionConfig: { promptSuggestions: false } })) duplicate.push(event);
          const after = await gateway.runGet(query), afterEvents = await gateway.runEvents(query);
          console.log(JSON.stringify({ appendReader: { before, events, sdkRun, result, duplicate, after, afterEvents } }));
        } finally { sdk.close(); client.close(); await server.close(); await local.dispose(); }
      `;
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", childSource], {
        cwd: process.cwd(), env: { ...process.env, C_APPEND_READER_ROOT: root,
          C_APPEND_READER_SESSION: sessionKey, C_APPEND_READER_RUN: runId }, stdio: ["ignore", "pipe", "pipe"] });
      const childExit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
      let output = "", error = "";
      child.stdout.on("data", chunk => { output += String(chunk); });
      child.stderr.on("data", chunk => { error += String(chunk); });
      const timer = setTimeout(() => child.kill("SIGKILL"), 60000);
      let code;
      try { code = await childExit; } finally { clearTimeout(timer); }
      assert.equal(code, 0, error);
      const reader = output.trim().split("\n").map(line => {
        try { return JSON.parse(line).appendReader; } catch {}
      }).find(Boolean);
      assert.ok(reader, output);
      assert.deepEqual(reader.before, originalRun);
      assert.deepEqual(reader.after, originalRun);
      assert.deepEqual(reader.events, durable);
      assert.deepEqual(reader.afterEvents, durable);
      assert.deepEqual(reader.duplicate, durable.events.map(entry => entry.event));
      assert.equal(reader.sdkRun.state, "completed");
      assert.deepEqual(reader.sdkRun.result.usage, record.result.usage);
      assert.equal(posts.length, postsBefore);
      assert.deepEqual(await readReceipts(storageRoot), []);
      assert.deepEqual(await pendingRecords(storageRoot), originalPending);
      concurrentReader = { exitCode: code, state: reader.before.state, runUsage: reader.before.result.usage,
        sdkState: reader.sdkRun.state, sdkResult: reader.result, eventCount: reader.events.events.length,
        duplicateCount: reader.duplicate.length, newProviderPosts: posts.length - postsBefore,
        receipts: 0, pending: originalPending.length, pendingUnchanged: true,
        runAndEventsUnchanged: true };
    }
    let disposeObservation;
    if (appendBarrierDispose) {
      const startedAt = Date.now();
      let disposeSettled = false;
      disposeOperation = local.dispose().then(() => { disposeSettled = true; });
      await new Promise(resolve => setTimeout(resolve, 200));
      disposeObservation = { elapsedMs: Date.now() - startedAt, disposeSettled,
        appendCompleted, receipts: (await readReceipts(storageRoot)).length,
        pending: (await pendingRecords(storageRoot)).length };
      assert.equal(appendCompleted, 0);
      assert.equal(disposeObservation.receipts, 0);
      assert.equal(disposeObservation.pending, 2);
    }
    releaseAppend();
    await Promise.all(appendWrites);
    if (disposeOperation) { await disposeOperation; local = undefined; }
    const after = { run: await sdk.runs.get(reference),
      receipts: (await readReceipts(storageRoot)).map(receiptSummary),
      pending: (await pendingRecords(storageRoot)).map(receiptSummary) };
    assert.deepEqual(after.run, record);
    assert.equal(after.receipts.length, 2);
    assert.equal(after.pending.length, 0);
    console.log(JSON.stringify({ appendBarrier: { before, concurrentReader, disposeObservation, after,
      scope: "real WS Gateway/Session/native stdio sidecar retry; controlled sink append delay, not OS crash, persistent settlement recovery or billed cost" } }, null, 2));
    sdk.close(); sdk = undefined;
  }
  await Promise.all(appendWrites);
  const run = await gateway.runGet({ sessionKey, projectKey: root, runId });
  const receipts = (await readReceipts(storageRoot)).sort((a, b) => a.attempt - b.attempt);
  if (killRetry) {
    const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
    const readerSource = `
      import { readFile } from "node:fs/promises";
      import { readTranscript } from "./src/session/transcript/TranscriptReader.ts";
      import { replayTranscriptEntries } from "./src/session/transcript/TranscriptReplay.ts";
      import { SessionAgentLoopOperationLedger } from "./src/agent/modules/transport/sessionOperationLedger.ts";
      const before = await readFile(process.argv[1], "utf8");
      const history = await readTranscript(process.argv[1]);
      const replay = replayTranscriptEntries(history.entries);
      const started = history.entries.find(e => e.type === "agent_loop_operation_started");
      const ledger = new SessionAgentLoopOperationLedger({ sessionId: started.sessionId, restoredEntries: history.entries,
        transcript: { recordSessionEvent() { throw Error("reader must not write"); } } });
      const recovery = ledger.recover(started);
      console.log(JSON.stringify({ entryCount: history.entries.length, readDiagnostics: history.diagnostics, replayDiagnostics: replay.diagnostics,
        usageEvents: history.entries.filter(e => e.type === "model_stream_event" && e.event.type === "usage").map(e => e.event.usage),
        turnResults: history.entries.filter(e => e.type === "turn_result").map(e => e.result),
        operations: history.entries.filter(e => e.type === "agent_loop_operation_terminal").map(e => ({ outcome: e.outcome,
          code: e.code, error: e.error, result: e.result, operationId: e.operationId, requestId: e.requestId, lastAppliedSequence: e.lastAppliedSequence })),
        recovery, replayUsage: replay.usage, fileUnchanged: before === await readFile(process.argv[1], "utf8") }));
    `;
    const reader = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", readerSource, transcriptPath],
      { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
    const readerExit = new Promise((resolve, reject) => { reader.once("error", reject); reader.once("close", resolve); });
    let output = "", error = "";
    reader.stdout.on("data", chunk => { output += String(chunk); });
    reader.stderr.on("data", chunk => { error += String(chunk); });
    assert.equal(await readerExit, 0, error);
    const reopened = JSON.parse(output);
    console.log(JSON.stringify({ killRetry: true, killObservation, submitError, run,
      posts: posts.map(post => ({ status: post.status, downstreamClosed: post.downstreamClosed,
        upstreamUsage: usageFrames(post.upstreamResponse).filter(frame => frame.usage).map(frame => frame.usage) })),
      stageCount, appendCount: appendWrites.length, receipts: receipts.map(receiptSummary),
      pending: (await pendingRecords(storageRoot)).map(receiptSummary), settlements,
      finals: sidecarFrames.filter(frame => frame.final), events, reopened }, null, 2));
    assert.equal(posts.length, 2);
    assert.ok(posts.every(post => post.status === 200));
    for (const receipt of receipts) assert.deepEqual(JSON.parse(receipt.requestBody), JSON.parse(posts[receipt.attempt - 1].requestBody));
    assert.equal(reopened.fileUnchanged, true);
    assert.deepEqual(reopened.readDiagnostics, []);
    assert.deepEqual(reopened.replayDiagnostics, []);
    assert.equal(sidecarFrames.filter(frame => frame.final).length, 0);
    assert.equal(killObservation.before.stageCount, 2);
    assert.equal(killObservation.before.appendCount, 1);
    assert.equal(killObservation.before.pending.length, 1);
    assert.equal(reopened.operations.length, 1);
    assert.equal(reopened.operations[0].outcome, "result_unknown");
    assert.equal(reopened.operations[0].code, "TRANSPORT_INTERRUPTED");
    assert.equal(reopened.recovery.state, "result_unknown");
    assert.equal(reopened.turnResults.length, 1);
    assert.equal(reopened.turnResults[0].type, "error");
    assert.equal(reopened.turnResults[0].errors[0].code, "agent_invalid_state");
    assert.equal(run.state, "completed");
    assert.equal(run.result.finishReason, "model_error");
    await local.dispose(); local = undefined;
    await Promise.all(appendWrites);
    assert.equal(appendWrites.length, 1);
    assert.equal((await readReceipts(storageRoot)).length, 1);
    assert.equal((await pendingRecords(storageRoot)).length, 1);
    assert.equal(settlements.length, 0);
    assert.equal(receipts[0].responseBody, posts[0].deliveredResponse);
    console.log(JSON.stringify({ afterGatewayDispose: { stageCount, appendCount: appendWrites.length,
      receipts: (await readReceipts(storageRoot)).map(receiptSummary), pending: (await pendingRecords(storageRoot)).map(receiptSummary),
      settlements } }, null, 2));
    if (reopenAfterKill) {
      client.close(); client = undefined;
      await server.close(); server = undefined;
      const restartSource = `
        import { readFile } from "node:fs/promises";
        import { createLocalGateway } from ${JSON.stringify(new URL("../../../../src/cli/createLocalGateway.ts", import.meta.url).href)};
        import { startGatewayServer } from ${JSON.stringify(new URL("../../../../src/gateway/server/GatewayServer.ts", import.meta.url).href)};
        import { GatewayWsClient } from ${JSON.stringify(new URL("../../../../src/gateway/client/GatewayWsClient.ts", import.meta.url).href)};
        import { RemoteGateway } from ${JSON.stringify(new URL("../../../../src/gateway/client/RemoteGateway.ts", import.meta.url).href)};
        import { readTranscript } from ${JSON.stringify(new URL("../../../../src/session/transcript/TranscriptReader.ts", import.meta.url).href)};
        import { SessionAgentLoopOperationLedger } from ${JSON.stringify(new URL("../../../../src/agent/modules/transport/sessionOperationLedger.ts", import.meta.url).href)};
        const root = process.env.C_KILL_REOPEN_ROOT;
        const sessionKey = process.env.C_KILL_REOPEN_SESSION;
        const runId = process.env.C_KILL_REOPEN_RUN;
        const transcriptPath = process.env.C_KILL_REOPEN_TRANSCRIPT;
        const before = await readFile(transcriptPath, "utf8");
        const local = createLocalGateway({ projectRoot: root, pilotHome: root,
          env: { ...process.env, PILOTDECK_STORAGE_ROOT: root + "/invocations" }, interactionProfile: "headless",
          sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }) });
        const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-kill-reopen" });
        const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
        try {
          await client.connect();
          const gateway = new RemoteGateway(client);
          const query = { sessionKey, projectKey: root, runId };
          const oldRun = await gateway.runGet(query);
          const originalEvents = await gateway.runEvents(query);
          const input = { ...query, channelKey: "web", message: "Do not use tools. Reply with exactly C_GATEWAY_RETRY_OK.",
            mode: "default", basePermissionMode: "default", canPrompt: false, sdkSessionConfig: { promptSuggestions: false } };
          const duplicate = [];
          for await (const event of gateway.submitTurn(input)) duplicate.push(event);
          const conflict = [];
          for await (const event of gateway.submitTurn({ ...input, message: "Changed request for same run." })) conflict.push(event);
          const afterRun = await gateway.runGet(query);
          const afterEvents = await gateway.runEvents(query);
          const history = await readTranscript(transcriptPath);
          const started = history.entries.find(e => e.type === "agent_loop_operation_started");
          const ledger = new SessionAgentLoopOperationLedger({ sessionId: started.sessionId, restoredEntries: history.entries,
            transcript: { recordSessionEvent() { throw Error("reader must not write"); } } });
          let stdioRecovery, stdioRecoveryAbort, stdioHostReplay;
          if (${coldStdioUnknown}) {
            const { probeColdOperationStdioRecovery } = await import("./docs/architecture/runtime-review-20261016/C/cold-terminal-stdio-recovery-probe.mjs");
            stdioRecovery = await probeColdOperationStdioRecovery({ledger,identity:started,recovery:ledger.recover(started)});
            if (${coldStdioUnknownAbort}) {
              stdioRecoveryAbort = await probeColdOperationStdioRecovery({ledger,identity:started,
                recovery:ledger.recover(started),abortAfterHandshake:true});
              if (${coldStdioHostReplay}) {
                stdioHostReplay = await probeColdOperationStdioRecovery({ledger,identity:started,
                  recovery:ledger.recover(started),abortAfterHandshake:true,hostTurnReplay:{path:transcriptPath}});
              }
            }
          }
          let next;
          if (process.env.C_KILL_REOPEN_NEXT === "1") {
            const nextRunId = runId + "-next-independent-turn";
            const nextEvents = [];
            for await (const event of gateway.submitTurn({ ...input, runId: nextRunId,
              message: "Do not use tools. This is a new independent turn. Reply with exactly C_AFTER_UNKNOWN_OK." })) nextEvents.push(event);
            const nextHistory = await readTranscript(transcriptPath);
            const restored = new SessionAgentLoopOperationLedger({ sessionId: started.sessionId, restoredEntries: nextHistory.entries,
              transcript: { recordSessionEvent() { throw Error("reader must not write"); } } });
            next = { run: await gateway.runGet({ ...query, runId: nextRunId }), events: nextEvents,
              durableEvents: await gateway.runEvents({ ...query, runId: nextRunId }),
              oldRun: await gateway.runGet(query), oldEvents: await gateway.runEvents(query),
              oldRecovery: restored.recover(started),
              originalEntriesUnchanged: JSON.stringify(nextHistory.entries.slice(0, history.entries.length)) === JSON.stringify(history.entries),
              diagnostics: nextHistory.diagnostics,
              nextOperations: nextHistory.entries.filter(e => e.type === "agent_loop_operation_terminal" && e.turnId === nextRunId)
                .map(e => ({ outcome: e.outcome, result: e.result, operationId: e.operationId })) };
          }
          console.log(JSON.stringify({ killReopen: { oldRun, afterRun, originalEvents, afterEvents, duplicate, conflict,
            recovery: ledger.recover(started), stdioRecovery, stdioRecoveryAbort, stdioHostReplay, entryCount: history.entries.length, readDiagnostics: history.diagnostics,
            transcriptUnchanged: before === await readFile(transcriptPath, "utf8"), next } }));
        } finally { client.close(); await server.close(); await local.dispose(); }
      `;
      const beforePosts = posts.length;
      const beforeReceipts = await readReceipts(storageRoot);
      const beforePending = await pendingRecords(storageRoot);
      const replacement = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", restartSource], {
        cwd: process.cwd(), env: { ...process.env, C_KILL_REOPEN_ROOT: root, C_KILL_REOPEN_SESSION: sessionKey,
          C_KILL_REOPEN_RUN: runId, C_KILL_REOPEN_TRANSCRIPT: transcriptPath,
          C_KILL_REOPEN_NEXT: nextRunAfterKill ? "1" : "0" }, stdio: ["ignore", "pipe", "pipe"] });
      const replacementExit = new Promise((resolve, reject) => { replacement.once("error", reject); replacement.once("close", resolve); });
      let output = "", error = "";
      replacement.stdout.on("data", chunk => { output += String(chunk); });
      replacement.stderr.on("data", chunk => { error += String(chunk); });
      const timer = setTimeout(() => replacement.kill("SIGKILL"), 60000);
      let code;
      try { code = await replacementExit; } finally { clearTimeout(timer); }
      assert.equal(code, 0, error);
      const result = output.trim().split("\n").map(line => { try { return JSON.parse(line).killReopen; } catch {} }).find(Boolean);
      assert.ok(result, output);
      console.log(JSON.stringify({ killReopen: { ...result,
        next: result.next ? { run: result.next.run, oldRecovery: result.next.oldRecovery,
          originalEntriesUnchanged: result.next.originalEntriesUnchanged, diagnostics: result.next.diagnostics,
          nextOperationOutcomes: result.next.nextOperations.map(e => e.outcome) } : undefined,
        originalEvents: { count: result.originalEvents.events.length, nextSeq: result.originalEvents.nextSeq },
        afterEvents: { count: result.afterEvents.events.length, nextSeq: result.afterEvents.nextSeq },
        duplicate: result.duplicate.map(event => ({ type: event.type, code: event.code, finishReason: event.finishReason })),
        providerPosts: posts.length - beforePosts, replacementExitCode: code } }, null, 2));
      assert.deepEqual(result.oldRun, run);
      assert.deepEqual(result.afterRun, run);
      assert.deepEqual(result.afterEvents, result.originalEvents);
      assert.deepEqual(result.duplicate, result.originalEvents.events.map(entry => entry.event));
      assert.equal(result.conflict.length, 1);
      assert.equal(result.conflict[0].code, "conflict");
      assert.equal(result.recovery.state, "result_unknown");
      assert.equal(result.transcriptUnchanged, !nextRunAfterKill);
      assert.deepEqual(result.readDiagnostics, []);
      if (nextRunAfterKill) {
        assert.equal(posts.length, beforePosts + 1);
        assert.equal(result.next.run.state, "completed");
        assert.equal(result.next.run.result.finishReason, "completed");
        assert.deepEqual(result.next.oldRun, run);
        assert.deepEqual(result.next.oldEvents, result.originalEvents);
        assert.deepEqual(result.next.oldRecovery, result.recovery);
        assert.equal(result.next.originalEntriesUnchanged, true);
        assert.deepEqual(result.next.diagnostics, []);
        assert.equal(result.next.nextOperations.length, 1);
        assert.equal(result.next.nextOperations[0].outcome, "completed");
        const all = await readReceipts(storageRoot);
        assert.equal(all.length, beforeReceipts.length + 1);
        for (const receipt of beforeReceipts) assert.deepEqual(all.find(r => r.requestLogId === receipt.requestLogId), receipt);
        const added = all.find(r => !beforeReceipts.some(old => old.requestLogId === r.requestLogId));
        assert.equal(added.responseBody, posts.at(-1).deliveredResponse);
        assert.equal(added.requestBody, posts.at(-1).requestBody);
        assert.equal(added.outcome, "success"); assert.equal(added.responseComplete, true);
        const usage = usageFrames(added.responseBody).find(frame => frame.usage).usage;
        assert.equal(result.next.run.result.usage.totalTokens, usage.total_tokens);
        const transcriptBeforeCold = await readFile(transcriptPath, "utf8");
        const coldPostsBefore = posts.length;
        const coldReader = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", readerSource, transcriptPath],
          { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
        const coldExit = new Promise((resolve, reject) => { coldReader.once("error", reject); coldReader.once("close", resolve); });
        let coldOutput = "", coldError = "";
        coldReader.stdout.on("data", chunk => { coldOutput += String(chunk); });
        coldReader.stderr.on("data", chunk => { coldError += String(chunk); });
        const coldTimer = setTimeout(() => coldReader.kill("SIGKILL"), 60000);
        let coldCode;
        try { coldCode = await coldExit; } finally { clearTimeout(coldTimer); }
        assert.equal(coldCode, 0, coldError);
        const combined = JSON.parse(coldOutput);
        assert.equal(combined.fileUnchanged, true);
        assert.deepEqual(combined.readDiagnostics, []);
        assert.deepEqual(combined.replayDiagnostics, []);
        assert.deepEqual(combined.recovery, result.recovery);
        assert.equal(combined.operations.length, 2);
        assert.deepEqual(combined.operations[0], reopened.operations[0]);
        assert.equal(combined.operations[1].outcome, "completed");
        assert.equal(combined.turnResults.length, 2);
        assert.deepEqual(combined.turnResults[0], reopened.turnResults[0]);
        assert.equal(combined.usageEvents.length, 2);
        assert.deepEqual(combined.usageEvents[0], reopened.usageEvents[0]);
        for (const [key, rawKey] of [["inputTokens", "prompt_tokens"], ["outputTokens", "completion_tokens"], ["totalTokens", "total_tokens"]]) {
          assert.equal(combined.usageEvents[1][key], usage[rawKey]);
          assert.equal(combined.turnResults[1].usage[key], usage[rawKey]);
          assert.equal(combined.operations[1].result.usage[key], usage[rawKey]);
          assert.equal(combined.replayUsage[key], usage[rawKey]);
        }
        assert.equal(await readFile(transcriptPath, "utf8"), transcriptBeforeCold);
        assert.deepEqual(await readReceipts(storageRoot), all);
        assert.deepEqual(await pendingRecords(storageRoot), beforePending);
        assert.equal(posts.length, coldPostsBefore);
        console.log(JSON.stringify({ nextRunCombinedCold: { ...combined, readerExitCode: coldCode,
          additionalProviderPosts: posts.length - coldPostsBefore, receiptRecordsUnchanged: true, pendingUnchanged: true,
          scope: "independent read-only transcript replay after replacement exits; no old settlement recovery" } }, null, 2));
        console.log(JSON.stringify({ nextRunAfterUnknown: { run: result.next.run, oldRunUnchanged: true,
          oldEventsUnchanged: true, oldRecovery: result.next.oldRecovery, originalEntriesUnchanged: true,
          newProviderPosts: 1, receipt: receiptSummary(added), pendingStillUnchanged: true,
          scope: "explicit different runId independent prompt; not automatic retry or resolution of old unknown" } }, null, 2));
      } else {
        assert.equal(posts.length, beforePosts);
        assert.deepEqual(await readReceipts(storageRoot), beforeReceipts);
      }
      assert.deepEqual(await pendingRecords(storageRoot), beforePending);
    }
  } else {
  console.log(JSON.stringify({ initial: { posts: posts.map(post => ({ status: post.status })), run,
    sinkOnly, abortRetry, noUsage, abortObservation: observationSummary(abortObservation), stageCount, appendCount: appendWrites.length, receiptCount: receipts.length, settlements,
    events: events.map(event => ({ type: event.type, code: event.code, message: event.message, finishReason: event.finishReason })) } }, null, 2));
  assert.equal(posts.length, 2);
  if (!abortRetry) assert.equal(receipts.length, sinkOnly ? 0 : 2);
  assert.equal(stageCount, sinkOnly ? 0 : 2);
  if (!abortRetry) assert.equal(appendWrites.length, sinkOnly ? 0 : 2);
  const attempts = posts.map((post, index) => {
    assert.equal(post.status, 200);
    if (receipts[index]) assert.deepEqual(JSON.parse(post.requestBody), JSON.parse(receipts[index].requestBody));
    if (noUsage) assert.equal(JSON.parse(post.requestBody).stream_options, undefined);
    else assert.equal(JSON.parse(post.requestBody).stream_options.include_usage, true);
    if (!sinkOnly && !abortRetry) assert.equal(post.deliveredResponse, receipts[index].responseBody);
    if (abortRetry && index === 0) assert.equal(post.deliveredResponse, receipts[index].responseBody);
    const usage = usageFrames(post.upstreamResponse).filter(frame => frame.usage).map(frame => frame.usage);
    assert.equal(usage.length, noUsage ? 0 : 1);
    if (receipts[index] && (!abortRetry || index === 0)) assert.deepEqual(usageFrames(receipts[index].responseBody).filter(frame => frame.usage).map(frame => frame.usage), usage);
    return { requestLogId: receipts[index]?.requestLogId, logicalCallId: receipts[index]?.logicalCallId,
      attempt: receipts[index]?.attempt, outcome: receipts[index]?.outcome, responseComplete: receipts[index]?.responseComplete,
      usage: usage[0], accountingKeys: receipts[index] ? Object.keys(receipts[index]).filter(key => /usage|cost|settle/i.test(key)) : null };
  });
  if (!sinkOnly && !abortRetry) {
    assert.equal(attempts[0].logicalCallId, attempts[1].logicalCallId);
    assert.notEqual(attempts[0].requestLogId, attempts[1].requestLogId);
    assert.equal(attempts[0].outcome, "incomplete");
    assert.equal(attempts[1].outcome, "success");
  }
  const upstreamUsageTotal = noUsage ? undefined : attempts.reduce((sum, attempt) => ({ inputTokens: sum.inputTokens + attempt.usage.prompt_tokens,
    outputTokens: sum.outputTokens + attempt.usage.completion_tokens, totalTokens: sum.totalTokens + attempt.usage.total_tokens }),
  { inputTokens: 0, outputTokens: 0, totalTokens: 0 });
  const terminal = events.find(event => event.type === "turn_completed");
  if (!abortRetry) {
    assert.equal(run.state, "completed");
    assert.equal(terminal.finishReason, "completed");
    assert.equal(settlements.length, 1);
    assert.equal(settlements[0].attempts.length, 1);
    if (noUsage) {
      const estimate = settlements[0].attempts[0];
      assert.equal(estimate.status, "completed");
      assert.equal(estimate.usageSource, "estimated");
      assert.equal(estimate.costSource, "built_in_estimate");
      assert.ok(estimate.usage.totalTokens > 0);
      assert.ok(settlements[0].knownCostUsd > 0);
      assert.deepEqual(terminal.usage, {});
      assert.deepEqual(run.result.usage, {});
    } else {
      assert.equal(settlements[0].attempts[0].usage.totalTokens, attempts[1].usage.total_tokens);
      for (const key of Object.keys(upstreamUsageTotal)) {
        assert.equal(terminal.usage[key], upstreamUsageTotal[key]);
        assert.equal(run.result.usage[key], upstreamUsageTotal[key]);
      }
    }
  } else {
    assert.equal(run.state, "aborted");
    assert.equal(terminal.finishReason, "aborted_streaming");
    abortObservation.after = { pending: await pendingRecords(storageRoot), receipts };
    for (const receipt of receipts) {
      assert.deepEqual(JSON.parse(receipt.requestBody), JSON.parse(posts[receipt.attempt - 1].requestBody));
    }
  }
  const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
  const readerSource = `
    import { readFile } from "node:fs/promises";
    import { readTranscript } from "./src/session/transcript/TranscriptReader.ts";
    import { replayTranscriptEntries } from "./src/session/transcript/TranscriptReplay.ts";
    import { SessionAgentLoopOperationLedger } from "./src/agent/modules/transport/sessionOperationLedger.ts";
    const before = await readFile(process.argv[1], "utf8");
    const history = await readTranscript(process.argv[1]);
    const replay = replayTranscriptEntries(history.entries);
    const started = history.entries.find(entry => entry.type === "agent_loop_operation_started");
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: started.sessionId, restoredEntries: history.entries,
      transcript: { recordSessionEvent() { throw Error("cold reader must not write"); } } });
    const recovery = ledger.recover({ sessionId: started.sessionId, turnId: started.turnId,
      runId: started.runId, operationId: started.operationId, requestId: started.requestId, binding: started.binding });
    console.log(JSON.stringify({ entryCount: history.entries.length, readDiagnostics: history.diagnostics,
      replayDiagnostics: replay.diagnostics, usageEvents: history.entries.filter(e => e.type === "model_stream_event" && e.event.type === "usage").map(e => e.event.usage),
      turnResults: history.entries.filter(e => e.type === "turn_result").map(e => e.result),
      operationResults: history.entries.filter(e => e.type === "agent_loop_operation_terminal").map(e => e.result),
      recoveredOperation: { state: recovery?.state, outcome: recovery?.resolution?.outcome, result: recovery?.resolution?.result },
      replayUsage: replay.usage, fileUnchanged: before === await readFile(process.argv[1], "utf8") }));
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
  assert.equal(reopened.fileUnchanged, true);
  assert.equal(reopened.usageEvents.length, noUsage ? 0 : abortRetry ? 1 : 2);
  assert.equal(reopened.turnResults.length, 1);
  assert.equal(reopened.operationResults.length, 1);
  assert.deepEqual(reopened.readDiagnostics, []);
  assert.deepEqual(reopened.replayDiagnostics, []);
  assert.equal(reopened.recoveredOperation.state, "terminal");
  assert.deepEqual(reopened.recoveredOperation.result, reopened.operationResults[0]);
  reopened.usageEvents.forEach((usage, index) => {
    assert.equal(usage.inputTokens, attempts[index].usage.prompt_tokens);
    assert.equal(usage.outputTokens, attempts[index].usage.completion_tokens);
    assert.equal(usage.totalTokens, attempts[index].usage.total_tokens);
  });
  if (noUsage) {
    assert.deepEqual(reopened.turnResults[0].usage, {});
    assert.deepEqual(reopened.operationResults[0].usage, {});
    assert.deepEqual(reopened.recoveredOperation.result.usage, {});
    assert.deepEqual(reopened.replayUsage, {});
  } else if (!abortRetry) {
    for (const key of Object.keys(upstreamUsageTotal)) {
      assert.equal(reopened.turnResults[0].usage[key], upstreamUsageTotal[key]);
      assert.equal(reopened.replayUsage[key], upstreamUsageTotal[key]);
      assert.equal(reopened.operationResults[0].usage[key], upstreamUsageTotal[key]);
    }
  } else {
    assert.deepEqual(terminal.usage, {});
    assert.deepEqual(run.result.usage, {});
    assert.deepEqual(reopened.turnResults[0].usage, {});
    assert.deepEqual(reopened.operationResults[0].usage, {});
    assert.deepEqual(reopened.replayUsage, {});
    assert.equal(reopened.recoveredOperation.outcome, "cancelled");
    const finals = sidecarFrames.filter(frame => frame.final);
    assert.equal(finals.length, 1);
    assert.equal(finals[0].hasMessages, true);
    assert.equal(finals[0].result.type, "aborted");
    assert.equal(finals[0].result.turns, 1);
    assert.deepEqual(finals[0].result.usage, {});
  }
  const cancelIndex = sidecarFrames.findIndex(frame => frame.direction === "send" && frame.method === "cancel");
  console.log(JSON.stringify({ attempts, upstreamUsageTotal, liveUsage: terminal.usage, runUsage: run.result.usage,
    settlements, abortObservation: observationSummary(abortObservation),
    sidecar: abortRetry ? { frameCount: sidecarFrames.length, cancelIndex, fromCancel: sidecarFrames.slice(cancelIndex) } : undefined, reopened }, null, 2));
  if (publicStats) {
    const reference = { projectKey: root, sessionKey };
    const usage = await gateway.usageSnapshot(reference);
    const modelUsage = await gateway.modelUsageSnapshot(reference);
    assert.equal(usage.scope, "session");
    assert.equal(modelUsage.scope, "session");
    assert.equal(usage.aggregate.totalRequests, 1);
    assert.equal(modelUsage.models.length, 1);
    const reported = attempts[abortRetry ? 0 : 1].usage;
    assert.equal(settlements.length, 1);
    assert.equal(settlements[0].attempts.length, 1);
    const accounting = settlements[0].attempts[0];
    assert.equal(accounting.status, abortRetry ? "cancelled" : "completed");
    assert.equal(accounting.usageSource, "provider");
    assert.equal(accounting.usage.totalTokens, reported.total_tokens);
    assert.equal(usage.aggregate.totalInputTokens, reported.prompt_tokens);
    assert.equal(usage.aggregate.totalOutputTokens, reported.completion_tokens);
    assert.equal(modelUsage.models[0].totalTokens, reported.total_tokens);
    assert.equal(usage.aggregate.totalCost, settlements[0].knownCostUsd);
    if (abortRetry) assert.deepEqual(run.result.usage, {});
    else assert.ok(modelUsage.models[0].totalTokens < run.result.usage.totalTokens);
    const statsPath = join(root, "router", "stats.jsonl");
    const statsBefore = await readFile(statsPath, "utf8");
    const statsRecords = statsBefore.trim().split("\n").filter(Boolean).map(JSON.parse);
    assert.equal(statsRecords.length, 1);
    assert.equal(statsRecords[0].attemptId, accounting.attemptId);
    assert.equal(statsRecords[0].status, accounting.status);
    assert.equal(statsRecords[0].usageSource, "provider");
    assert.equal(statsRecords[0].usage.totalTokens, reported.total_tokens);
    let sdkObservation;
    if (sdkQuery) {
      const queryUsage = await sdkRunQuery.usage();
      const queryModelUsage = await sdkRunQuery.modelUsage();
      const result = await sdkRunQuery.result();
      const expectedUsage = { ...usage.aggregate, scope: usage.scope, inputTokens: usage.aggregate.totalInputTokens,
        outputTokens: usage.aggregate.totalOutputTokens, totalCostUsd: usage.aggregate.totalCost };
      assert.deepEqual(queryUsage, expectedUsage);
      assert.deepEqual(queryModelUsage, modelUsage);
      const results = sdkMessages.filter(event => event.type === "result");
      assert.equal(results.length, 1);
      assert.deepEqual(results[0].usage, terminal.usage);
      assert.deepEqual(result.usage, terminal.usage);
      sdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
      const reference = { sessionId: sessionKey, projectKey: root, runId };
      const sdkRecord = await sdk.runs.get(reference);
      assert.equal(sdkRecord.state, run.state);
      assert.deepEqual(sdkRecord.result, run.result);
      const observed = [];
      let cursor = 0;
      while (true) {
        const page = await sdk.runs.observe({ ...reference, afterSeq: cursor, limit: 2 });
        assert.notEqual(page.gap, true);
        if (!page.events.length) break;
        for (const entry of page.events) { assert.equal(entry.seq, cursor + 1); cursor = entry.seq; observed.push(entry); }
        assert.equal(page.nextSeq, cursor);
      }
      const durable = await gateway.runEvents({ projectKey: root, sessionKey, runId });
      assert.deepEqual(observed, durable.events);
      assert.equal(cursor, run.lastSeq);
      let resourceResult;
      try { resourceResult = await sdk.runs.result(reference); }
      catch (error) { resourceResult = { errorCode: error.code, message: error.message }; }
      sdkObservation = { queryUsage, queryModelUsage, result, messages: sdkMessages, sdkRecord, resourceResult,
        observed, finalCursor: cursor, gap: false, emptyTail: true };
      console.log(JSON.stringify({ sdkQueryLive: sdkQuerySummary(sdkObservation) }, null, 2));
      sdkRunQuery.close(); sdkRunQuery = undefined;
      sdk.close(); sdk = undefined;
    }
    const receiptsBefore = await readReceipts(storageRoot);
    const transcriptBefore = await readFile(transcriptPath, "utf8");
    const beforePosts = posts.length;
    client.close(); client = undefined;
    await server.close(); server = undefined;
    await local.dispose(); local = undefined;
    const source = `
      import { createLocalGateway } from "./src/cli/createLocalGateway.ts";
      import { startGatewayServer } from "./src/gateway/server/GatewayServer.ts";
      import { GatewayWsClient } from "./src/gateway/client/GatewayWsClient.ts";
      import { RemoteGateway } from "./src/gateway/client/RemoteGateway.ts";
      import { createQuery, createPilotDeckClient } from "./packages/sdk/src/client.ts";
      const [root, storageRoot, sessionKey, runId, sdkQuery] = process.argv.slice(1);
      const local = createLocalGateway({ projectRoot: root, pilotHome: root,
        env: { ...process.env, PILOTDECK_STORAGE_ROOT: storageRoot } });
      let server, client, query, sdk;
      try {
        server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-stats-cold" });
        client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
        await client.connect();
        const gateway = new RemoteGateway(client);
        const reference = { projectKey: root, sessionKey };
        let sdkObservation;
        if (sdkQuery === "true") {
          query = createQuery("Do not use tools. Reply with exactly C_GATEWAY_RETRY_OK.", {
            gatewayUrl: server.wsUrl, authToken: server.token, sessionId: sessionKey, projectKey: root,
            channelKey: "web", permissionMode: "default", promptSuggestions: false, includePartialMessages: true }, runId);
          const messages = [];
          for await (const event of query) messages.push(event);
          sdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
          const observed = [];
          let cursor = 0;
          while (true) {
            const page = await sdk.runs.observe({ sessionId: sessionKey, projectKey: root, runId, afterSeq: cursor, limit: 2 });
            if (page.gap) throw Error("cold SDK cursor gap");
            if (!page.events.length) break;
            for (const entry of page.events) {
              if (entry.seq !== cursor + 1) throw Error("cold SDK cursor discontinuity");
              cursor = entry.seq; observed.push(entry);
            }
            if (page.nextSeq !== cursor) throw Error("cold SDK next cursor mismatch");
          }
          sdkObservation = { queryUsage: await query.usage(), queryModelUsage: await query.modelUsage(),
            result: await query.result(), messages, observed, finalCursor: cursor, gap: false, emptyTail: true };
        }
        console.log(JSON.stringify({ publicStatsCold: { usage: await gateway.usageSnapshot(reference),
          modelUsage: await gateway.modelUsageSnapshot(reference),
          run: await gateway.runGet({ ...reference, runId }), sdkObservation } }));
      } finally { query?.close(); sdk?.close(); client?.close(); await server?.close(); await local.dispose(); }
    `;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
      root, storageRoot, sessionKey, runId, String(sdkQuery)], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
    let output = "", error = "", timer;
    const closed = new Promise((resolve, reject) => {
      child.once("error", reject); child.once("close", resolve);
      timer = setTimeout(() => { child.kill("SIGKILL"); reject(Error("public stats cold reader timeout")); }, 60_000);
    });
    child.stdout.on("data", chunk => { output += String(chunk); });
    child.stderr.on("data", chunk => { error += String(chunk); });
    try { assert.equal(await closed, 0, error); }
    finally {
      clearTimeout(timer);
      if (child.exitCode === null && child.signalCode === null) {
        const done = new Promise(resolve => child.once("close", resolve)); child.kill("SIGKILL"); await done;
      }
    }
    const line = output.split("\n").find(line => line.startsWith('{"publicStatsCold":'));
    assert.ok(line, output);
    const cold = JSON.parse(line).publicStatsCold;
    assert.deepEqual(cold.usage, usage);
    assert.deepEqual(cold.modelUsage, modelUsage);
    assert.deepEqual(cold.run, run);
    if (sdkQuery) {
      for (const key of ["queryUsage", "queryModelUsage", "result", "messages", "observed", "finalCursor", "gap", "emptyTail"]) {
        assert.deepEqual(cold.sdkObservation[key], JSON.parse(JSON.stringify(sdkObservation[key])), key);
      }
    }
    assert.equal(await readFile(statsPath, "utf8"), statsBefore);
    assert.deepEqual(await readReceipts(storageRoot), receiptsBefore);
    assert.equal(await readFile(transcriptPath, "utf8"), transcriptBefore);
    assert.equal(posts.length, beforePosts);
    console.log(JSON.stringify({ publicStatsObservation: { abortRetry, statsRecords, usage, modelUsage,
      cold: { ...cold, sdkObservation: sdkQuerySummary(cold.sdkObservation) },
      newProviderPosts: posts.length - beforePosts, statsFileUnchanged: true, receiptsUnchanged: true,
      transcriptUnchanged: true } }, null, 2));
  }
  if (reopenAfterAbort) {
    client.close(); client = undefined;
    await server.close(); server = undefined;
    await local.dispose(); local = undefined;
    const restartSource = `
      import { createLocalGateway } from ${JSON.stringify(new URL("../../../../src/cli/createLocalGateway.ts", import.meta.url).href)};
      import { startGatewayServer } from ${JSON.stringify(new URL("../../../../src/gateway/server/GatewayServer.ts", import.meta.url).href)};
      import { GatewayWsClient } from ${JSON.stringify(new URL("../../../../src/gateway/client/GatewayWsClient.ts", import.meta.url).href)};
      import { RemoteGateway } from ${JSON.stringify(new URL("../../../../src/gateway/client/RemoteGateway.ts", import.meta.url).href)};
      import { JsonlInvocationLogSink } from ${JSON.stringify(new URL("../../../../src/storage/invocationStorage.ts", import.meta.url).href)};
      import { readTranscript } from ${JSON.stringify(new URL("../../../../src/session/transcript/TranscriptReader.ts", import.meta.url).href)};
      import { replayTranscriptEntries } from ${JSON.stringify(new URL("../../../../src/session/transcript/TranscriptReplay.ts", import.meta.url).href)};
      const root = process.env.C_RETRY_REOPEN_ROOT;
      const sessionKey = process.env.C_RETRY_REOPEN_SESSION;
      const oldRunId = process.env.C_RETRY_REOPEN_RUN;
      const local = createLocalGateway({ projectRoot: root, pilotHome: root,
        env: { ...process.env, PILOTDECK_STORAGE_ROOT: root + "/invocations" },
        invocationLogSink: new JsonlInvocationLogSink({ root: root + "/invocations" }),
        interactionProfile: "headless", sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }) });
      const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-retry-reopen" });
      const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
      try {
        await client.connect();
        const gateway = new RemoteGateway(client);
        const oldRun = await gateway.runGet({ sessionKey, projectKey: root, runId: oldRunId });
        const pending = await gateway.listPermissions({ sessionKey, projectKey: root });
        const runId = oldRunId + "-cold-reopen";
        const events = [];
        for await (const event of gateway.submitTurn({ sessionKey, projectKey: root, channelKey: "web", runId,
          message: "Do not use tools. Reply with exactly C_RETRY_REOPEN_OK.", mode: "default",
          basePermissionMode: "default", canPrompt: false, sdkSessionConfig: { promptSuggestions: false } })) events.push(event);
        const run = await gateway.runGet({ sessionKey, projectKey: root, runId });
        const oldRunAfter = await gateway.runGet({ sessionKey, projectKey: root, runId: oldRunId });
        const history = await readTranscript(process.env.C_RETRY_REOPEN_TRANSCRIPT);
        const replay = replayTranscriptEntries(history.entries);
        console.log(JSON.stringify({ coldReopen: { oldRun, oldRunAfter, pendingPermissions: pending.requests.length, run,
          events: events.map(event => ({ type: event.type, code: event.code, message: event.message, finishReason: event.finishReason, usage: event.usage })),
          history: { entryCount: history.entries.length, readDiagnostics: history.diagnostics, replayDiagnostics: replay.diagnostics,
            usageEvents: history.entries.filter(e => e.type === "model_stream_event" && e.event.type === "usage").map(e => ({ turnId: e.turnId, usage: e.event.usage })),
            turnResults: history.entries.filter(e => e.type === "turn_result").map(e => e.result), replayUsage: replay.usage } } }));
      } finally { client.close(); await server.close(); await local.dispose(); }
    `;
    const beforePostCount = posts.length;
    const replacement = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", restartSource], {
      cwd: process.cwd(), env: { ...process.env, C_RETRY_REOPEN_ROOT: root, C_RETRY_REOPEN_SESSION: sessionKey,
        C_RETRY_REOPEN_RUN: runId, C_RETRY_REOPEN_TRANSCRIPT: transcriptPath }, stdio: ["ignore", "pipe", "pipe"],
    });
    const replacementExit = new Promise((resolve, reject) => { replacement.once("error", reject); replacement.once("close", resolve); });
    let restartOutput = "";
    let restartError = "";
    replacement.stdout.on("data", chunk => { restartOutput += String(chunk); });
    replacement.stderr.on("data", chunk => { restartError += String(chunk); });
    const timer = setTimeout(() => replacement.kill("SIGKILL"), 90000);
    let code;
    try { code = await replacementExit; } finally { clearTimeout(timer); }
    assert.equal(code, 0, restartError);
    const coldReopen = restartOutput.trim().split("\n").map(line => { try { return JSON.parse(line).coldReopen; } catch {} }).find(Boolean);
    assert.ok(coldReopen, restartOutput);
    const newPosts = posts.slice(beforePostCount);
    const nextRunId = `${runId}-cold-reopen`;
    const nextReceipts = (await readReceipts(storageRoot)).filter(receipt => receipt.logicalCallId.startsWith(`${nextRunId}:`));
    const observation = { ...coldReopen, providerPosts: newPosts.map(post => ({ status: post.status,
      usage: usageFrames(post.upstreamResponse).filter(frame => frame.usage).map(frame => frame.usage) })),
      receipts: nextReceipts.map(receiptSummary), pending: (await pendingRecords(storageRoot)).map(receiptSummary), replacementExitCode: code };
    console.log(JSON.stringify({ coldReopen: observation }, null, 2));
    assert.equal(coldReopen.oldRun.state, "aborted");
    assert.deepEqual(coldReopen.oldRun.result.usage, {});
    assert.deepEqual(coldReopen.oldRunAfter, coldReopen.oldRun);
    assert.equal(coldReopen.pendingPermissions, 0);
    assert.equal(coldReopen.run.state, "completed");
    assert.equal(coldReopen.events.some(event => event.type === "error"), false);
    assert.equal(newPosts.length, 1);
    assert.equal(newPosts[0].status, 200);
    assert.equal(nextReceipts.length, 1);
    assert.equal(nextReceipts[0].outcome, "success");
    assert.equal(nextReceipts[0].responseComplete, true);
    assert.deepEqual(JSON.parse(nextReceipts[0].requestBody), JSON.parse(newPosts[0].requestBody));
    assert.equal(nextReceipts[0].responseBody, newPosts[0].deliveredResponse);
    assert.deepEqual(observation.pending, []);
    assert.deepEqual(coldReopen.history.readDiagnostics, []);
    assert.deepEqual(coldReopen.history.replayDiagnostics, []);
    assert.equal(coldReopen.history.usageEvents.length, 2);
    assert.equal(coldReopen.history.turnResults.length, 2);
    const usage = observation.providerPosts[0].usage[0];
    assert.ok(usage);
    const expected = { inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens, totalTokens: usage.total_tokens };
    const nextCompletion = coldReopen.events.find(event => event.type === "turn_completed");
    const nextUsage = coldReopen.history.usageEvents.find(event => event.turnId === nextRunId)?.usage;
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(nextCompletion.usage[key], value);
      assert.equal(nextUsage[key], value);
      assert.equal(coldReopen.run.result.usage[key], value);
      assert.equal(coldReopen.history.replayUsage[key], value);
      assert.equal(coldReopen.history.turnResults[1].usage[key], value);
    }
    assert.deepEqual(coldReopen.history.turnResults[0].usage, {});
  }
  }
  }
} finally {
  releaseAppend();
  releaseRetry();
  await Promise.allSettled(appendWrites);
  await disposeOperation;
  sdk?.close();
  sdkRunQuery?.close();
  client?.close();
  await server?.close();
  await local?.dispose();
  if (proxy) { proxy.closeAllConnections(); await new Promise(resolve => proxy.close(resolve)); }
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
    ssh.kill("SIGTERM");
    const timer = setTimeout(() => ssh.kill("SIGKILL"), 2000);
    try { await sshExit; } finally { clearTimeout(timer); }
  }
  await rm(root, { recursive: true, force: true });
  if (publicStats) {
    if (previousPilotHome === undefined) delete process.env.PILOT_HOME;
    else process.env.PILOT_HOME = previousPilotHome;
  }
}
