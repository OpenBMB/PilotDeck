import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer as createTcpServer } from "node:net";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";

const root = await mkdtemp(join(tmpdir(), "c-public-host-accounting-"));
let ssh, sshExit, proxy, local, server;
const posts = [], calls = [], writes = [];
const disconnect = process.argv.includes("--disconnect");
const idleTimeout = process.argv.includes("--idle-timeout");
const providerError = process.argv.includes("--provider-error");
assert.ok([disconnect, idleTimeout, providerError].filter(Boolean).length <= 1, "Choose one probe mode");
const gated = disconnect || idleTimeout;
const observed = gated || providerError;
const selectedModel = providerError ? "C_AUDIT_MISSING_MODEL" : "Qwen3.5-27B";
const streamTimeoutMs = idleTimeout ? 5000 : 45000;
let releaseTail;
const tailGate = new Promise(resolve => { releaseTail = resolve; });
let stages = 0;
async function waitFor(predicate, label) {
  const deadline = Date.now() + 15000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw Error(`Timed out waiting for ${label}`);
    await new Promise(resolve => setTimeout(resolve, 25));
  }
}
async function records(directory) {
  const result = [];
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === "ENOENT") return result; throw error; }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await records(path));
    else if (entry.name === "invocations.jsonl") result.push(...(await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse));
  }
  return result;
}
function wireUsage(text) {
  return text.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
    .map(line => JSON.parse(line.slice(5).trim())).filter(frame => frame.usage).map(frame => frame.usage);
}
try {
  const listener = createTcpServer();
  await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L",
    `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  sshExit = new Promise(resolve => { ssh.once("error", error => resolve({ error: error.message }));
    ssh.once("close", (code, signal) => resolve({ code, signal })); });
  let sshError = "";
  ssh.stderr.on("data", chunk => { sshError += String(chunk); });
  const base = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; } } catch {}
    if (ssh.exitCode !== null) throw Error(sshError);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, sshError);
  proxy = createServer((request, response) => {
    const post = { requestBody: "", responseBody: "" };
    response.on("close", () => { post.downstreamClosed = true; });
    if (request.method === "POST") posts.push(post);
    request.on("data", chunk => { post.requestBody += String(chunk); });
    const upstream = httpRequest(new URL(request.url, base), { method: request.method, headers: request.headers }, incoming => {
      post.status = incoming.statusCode;
      incoming.on("data", chunk => { post.responseBody += String(chunk); });
      if (gated) {
        incoming.on("end", async () => {
          const frames = post.responseBody.split("\n\n");
          const index = frames.findIndex(frame => frame.split("\n").some(line => {
            if (!line.startsWith("data:") || line.slice(5).trim() === "[DONE]") return false;
            return JSON.parse(line.slice(5).trim()).choices?.some(choice => choice.delta?.content);
          }));
          assert.ok(index >= 0, "Real upstream must contain text before interruption");
          post.heldTail = true;
          post.deliveredPrefix = frames.slice(0, index + 1).join("\n\n") + "\n\n";
          response.writeHead(incoming.statusCode, { "content-type": incoming.headers["content-type"] });
          response.write(post.deliveredPrefix);
          await tailGate;
          if (!response.destroyed) response.end(frames.slice(index + 1).join("\n\n"));
        });
      } else {
        response.writeHead(incoming.statusCode, incoming.headers);
        incoming.pipe(response);
      }
      incoming.on("error", () => response.destroy());
    });
    upstream.on("error", () => response.destroy());
    request.on("aborted", () => upstream.destroy());
    request.pipe(upstream);
  });
  await new Promise(resolve => proxy.listen(0, "127.0.0.1", resolve));
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", `  model: audit/${selectedModel}`, "  maxOutputTokens: 64", "  maxContextTokens: 131072",
    "router:", "  enabled: false", "model:", "  providers:", "    audit:", "      protocol: openai",
    `      url: http://127.0.0.1:${proxy.address().port}/v1`, "      apiKey: not-used", "      timeoutMs: 45000",
    "      retry:", "        requestMaxRetries: 0", "        streamMaxRetries: 0",
    "      extraBody:", "        stream_options:", "          include_usage: true", "        chat_template_kwargs:", "          enable_thinking: false",
    "      models:", `        ${selectedModel}:`, "          capabilities:", "            supportsStreaming: true",
    "            maxContextTokens: 131072", "            maxOutputTokens: 8192", ""
  ].join("\n"));
  const storageRoot = join(root, "invocations");
  const sink = new JsonlInvocationLogSink({ root: storageRoot });
  const countedSink = { stage(record) { stages++; return sink.stage(record); },
    append(record) { const write = sink.append(record); writes.push(write); return write; } };
  local = createLocalGateway({ projectRoot: root, pilotHome: root,
    env: { ...process.env, PILOTDECK_STORAGE_ROOT: storageRoot }, invocationLogSink: countedSink,
    interactionProfile: "headless", sessionTitleProviderFactory: () => ({ providerId: "c-audit-no-title", generate: async () => null }) });
  const runtime = local.registry.resolve();
  const originalStream = runtime.model.stream.bind(runtime.model);
  runtime.model.stream = (request, options = {}) => {
    const call = { request, hasInvocation: options.invocation !== undefined,
      hasSignal: options.signal instanceof AbortSignal, streamTimeoutMs: options.streamTimeoutMs };
    calls.push(call);
    const stream = originalStream(request, options);
    if (!observed) return stream;
    options.signal?.addEventListener("abort", () => { call.signalAborted = true; }, { once: true });
    return (async function* () {
      call.eventTypes = []; call.errors = [];
      try { for await (const event of stream) {
        call.eventTypes.push(event.type);
        if (event.type === "error") call.errors.push(event.error);
        yield event;
      } }
      catch (error) { call.error = { name: error.name, message: error.message }; throw error; }
      finally { call.iteratorClosed = true; call.signalAbortedAtClose = options.signal?.aborted; }
    })();
  };
  server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-public-host",
    publicHostCapabilities: () => local.getPublicHostCapabilities() });
  const principal = { pilotDeckUserId: "c-user", tenantId: "c-tenant", actorUserId: "c-actor", agentId: "c-agent" };
  const clientController = new AbortController();
  const response = await fetch(`${server.url}/api/module-host/call`, {
    method: "POST", headers: { authorization: `Bearer ${server.token}`, "content-type": "application/json" },
    body: JSON.stringify({ principal, operation: "model_stream", input: { requestId: "c-public-host-request",
      modelId: `audit/${selectedModel}`, budget: { timeoutMs: streamTimeoutMs, maxOutputTokens: 32 },
      request: { messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_PUBLIC_HOST_OK." }] }] } } }),
    signal: AbortSignal.any([clientController.signal, AbortSignal.timeout(60000)])
  });
  if (providerError) {
    const body = await response.text();
    assert.equal(response.status, 200, body);
    const events = body.trim().split("\n").map(JSON.parse);
    await waitFor(() => calls[0].iteratorClosed && posts[0].downstreamClosed, "provider error local completion");
    await Promise.all(writes);
    const receipts = await records(storageRoot);
    assert.equal(posts.length, 1);
    assert.equal(posts[0].status, 404);
    assert.equal(JSON.parse(posts[0].requestBody).model, selectedModel);
    const raw = JSON.parse(posts[0].responseBody);
    assert.equal(raw.error?.type, "NotFoundError");
    assert.deepEqual(events.map(event => event.type), ["request_started", "error"]);
    assert.equal(events[1].error.code, "model_not_found");
    assert.equal(events[1].error.retryable, false);
    assert.deepEqual(events.map(event => event.type), calls[0].eventTypes);
    assert.equal(calls[0].hasInvocation, false);
    assert.equal(clientController.signal.aborted, false);
    assert.equal(stages, 0);
    assert.equal(writes.length, 0);
    assert.equal(receipts.length, 0);
    await server.close(); server = undefined;
    await local.dispose(); local = undefined;
    await Promise.all(writes);
    assert.equal(stages, 0);
    assert.equal(writes.length, 0);
    assert.deepEqual(await records(storageRoot), []);
    console.log(JSON.stringify({ mode: "provider-error", gatewayHttpStatus: response.status,
      clientEventTypes: events.map(event => event.type), errors: events.filter(event => event.type === "error"),
      calls: calls.map(({ request, ...call }) => call), providerPosts: posts.length,
      upstreamStatus: posts[0].status, upstreamError: raw,
      stage: stages, append: writes.length, receipts: receipts.length,
      afterDispose: { stage: stages, append: writes.length, receipts: 0 },
      scope: "real upstream rejection for configured but nonexistent model; no synthetic error, usage, cost or settlement recovery claim" }, null, 2));
  } else if (idleTimeout) {
    assert.equal(response.status, 200);
    const body = await response.text();
    const events = body.trim().split("\n").map(JSON.parse);
    await waitFor(() => calls[0].iteratorClosed && posts[0].downstreamClosed,
      "idle timeout iterator cleanup and provider downstream close before tail release");
    await Promise.all(writes);
    const receipts = await records(storageRoot);
    assert.equal(clientController.signal.aborted, false);
    assert.equal(calls[0].hasInvocation, false);
    assert.equal(calls[0].streamTimeoutMs, streamTimeoutMs);
    assert.equal(posts[0].heldTail, true);
    assert.ok(events.some(event => event.type === "text_delta"));
    assert.equal(events.filter(event => event.type === "error").length, 1);
    assert.equal(events.some(event => event.type === "usage" || event.type === "message_end"), false);
    assert.deepEqual(events.map(event => event.type), calls[0].eventTypes);
    assert.equal(posts.length, 1);
    assert.equal(posts[0].status, 200);
    assert.equal(wireUsage(posts[0].responseBody).length, 1);
    assert.deepEqual(wireUsage(posts[0].deliveredPrefix), []);
    assert.equal(stages, 0);
    assert.equal(writes.length, 0);
    assert.equal(receipts.length, 0);
    const beforeRelease = { iteratorClosed: calls[0].iteratorClosed, downstreamClosed: posts[0].downstreamClosed,
      clientSignalAborted: clientController.signal.aborted };
    releaseTail();
    await server.close(); server = undefined;
    await local.dispose(); local = undefined;
    await Promise.all(writes);
    assert.equal(stages, 0);
    assert.equal(writes.length, 0);
    assert.deepEqual(await records(storageRoot), []);
    console.log(JSON.stringify({ mode: "idle-timeout", httpStatus: response.status,
      clientEventTypes: events.map(event => event.type), errors: events.filter(event => event.type === "error"),
      calls: calls.map(({ request, ...call }) => call), beforeRelease,
      providerPosts: posts.length, upstreamStatus: posts[0].status, upstreamUsage: wireUsage(posts[0].responseBody),
      deliveredUsage: wireUsage(posts[0].deliveredPrefix), stage: stages, append: writes.length, receipts: receipts.length,
      afterDispose: { stage: stages, append: writes.length, receipts: 0 },
      scope: "controlled idle gap after real upstream completion; no client abort, remote cancellation or settlement recovery claim" }, null, 2));
  } else if (disconnect) {
    assert.equal(response.status, 200);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    const events = [];
    while (!events.some(event => event.type === "text_delta")) {
      const next = await reader.read();
      assert.equal(next.done, false, "Must receive text before aborting client");
      buffered += decoder.decode(next.value, { stream: true });
      const lines = buffered.split("\n");
      buffered = lines.pop();
      for (const line of lines) if (line.trim()) events.push(JSON.parse(line));
    }
    assert.equal(posts[0].heldTail, true);
    assert.equal(events.some(event => event.type === "usage" || event.type === "message_end"), false);
    clientController.abort();
    let readerError;
    try { while (!(await reader.read()).done) {} }
    catch (error) { readerError = { name: error.name, message: error.message }; }
    await waitFor(() => calls[0].signalAborted && calls[0].iteratorClosed && posts[0].downstreamClosed,
      "host signal, iterator cleanup and provider downstream close before tail release");
    await Promise.all(writes);
    const receipts = await records(storageRoot);
    const upstreamUsage = wireUsage(posts[0].responseBody);
    assert.equal(upstreamUsage.length, 1);
    assert.equal(calls[0].hasInvocation, false);
    assert.equal(calls[0].signalAbortedAtClose, true);
    assert.equal(calls[0].eventTypes.includes("usage"), false);
    assert.equal(calls[0].eventTypes.includes("message_end"), false);
    assert.equal(posts.length, 1);
    assert.equal(posts[0].status, 200);
    assert.equal(stages, 0);
    assert.equal(writes.length, 0);
    assert.equal(receipts.length, 0);
    const beforeRelease = { hostSignalAborted: calls[0].signalAborted, iteratorClosed: calls[0].iteratorClosed,
      downstreamClosed: posts[0].downstreamClosed };
    releaseTail();
    await server.close(); server = undefined;
    await local.dispose(); local = undefined;
    await Promise.all(writes);
    assert.equal(stages, 0);
    assert.equal(writes.length, 0);
    assert.deepEqual(await records(storageRoot), []);
    console.log(JSON.stringify({ mode: "disconnect", httpStatus: response.status, readerError,
      clientEventTypes: events.map(event => event.type), calls: calls.map(({ request, ...call }) => call),
      beforeRelease, providerPosts: posts.length, upstreamStatus: posts[0].status, upstreamUsage,
      deliveredUsage: wireUsage(posts[0].deliveredPrefix), stage: stages, append: writes.length, receipts: receipts.length,
      afterDispose: { stage: stages, append: writes.length, receipts: 0 },
      scope: "controlled tail gate after real upstream completion; client disconnect and local cleanup only; no remote cancellation or M13 settlement recovery claim" }, null, 2));
  } else {
  const body = await response.text();
  assert.equal(response.status, 200, body);
  assert.equal(response.headers.get("content-type"), "application/x-ndjson");
  const events = body.trim().split("\n").map(JSON.parse);
  assert.ok(events.some(event => event.type === "text_delta"));
  assert.equal(events.some(event => event.type === "error"), false);
  await Promise.all(writes);
  const publicRecords = await records(storageRoot);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].hasInvocation, false);
  assert.equal(calls[0].hasSignal, true);
  assert.equal(calls[0].streamTimeoutMs, 45000);
  assert.equal(posts.length, 1);
  assert.equal(stages, 0);
  assert.equal(writes.length, 0);
  assert.equal(publicRecords.length, 0);
  const usage = events.find(event => event.type === "usage")?.usage;
  const wire = wireUsage(posts[0].responseBody);
  assert.equal(wire.length, 1);
  for (const [key, value] of Object.entries({ inputTokens: wire[0].prompt_tokens,
    outputTokens: wire[0].completion_tokens, totalTokens: wire[0].total_tokens })) assert.equal(usage[key], value);
  const publicObservation = { status: response.status, contentType: response.headers.get("content-type"),
    modelHeader: response.headers.get("x-pilotdeck-model-id"), providerHeader: response.headers.get("x-pilotdeck-provider-id"),
    events: events.map(event => event.type), usage, wireUsage: wire, calls: calls.map(({ request, ...call }) => call),
    stage: stages, append: writes.length, receipts: publicRecords.length };
  const controlEvents = [];
  for await (const event of runtime.model.stream(calls[0].request, { invocation: { sink: countedSink, context: {
    workspaceId: "c-public-control-workspace", sessionId: "c-public-control-session", turnId: "control", runId: "control",
    logicalCallId: "c-public-control:model:1", caller: "agent" } } })) controlEvents.push(event);
  await Promise.all(writes);
  const controlRecords = await records(storageRoot);
  assert.equal(posts.length, 2);
  assert.ok(posts.every(post => post.status === 200));
  assert.equal(stages, 1);
  assert.equal(writes.length, 1);
  assert.equal(controlRecords.length, 1);
  assert.equal(controlRecords[0].requestBody, posts[1].requestBody);
  assert.equal(controlRecords[0].responseBody, posts[1].responseBody);
  assert.equal(controlRecords[0].outcome, "success");
  assert.equal(controlRecords[0].responseComplete, true);
  assert.equal(posts[0].requestBody, posts[1].requestBody);
  console.log(JSON.stringify({ publicObservation, control: { usage: controlEvents.find(event => event.type === "usage")?.usage,
    stage: stages, append: writes.length, receipts: controlRecords.map(record => ({ requestLogId: record.requestLogId,
      logicalCallId: record.logicalCallId, outcome: record.outcome, responseComplete: record.responseComplete,
      accountingKeys: Object.keys(record).filter(key => /usage|cost|settle/i.test(key)) })),
    requestAndResponseMatchWire: true, requestBodyEqualPublic: true },
    providerPosts: posts.map(post => ({ status: post.status, usage: wireUsage(post.responseBody) })),
    scope: "production Gateway HTTP/public provider/active model; resolver explicitly supplied; no Session turn or sidecar execution; no settlement query exposed" }, null, 2));
  }
} finally {
  releaseTail();
  await server?.close();
  await local?.dispose();
  if (proxy) { proxy.closeAllConnections(); await new Promise(resolve => proxy.close(resolve)); }
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
    ssh.kill("SIGTERM");
    const timer = setTimeout(() => ssh.kill("SIGKILL"), 2000);
    try { await sshExit; } finally { clearTimeout(timer); }
  }
  await rm(root, { recursive: true, force: true });
}
