import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";

const root = await mkdtemp(join(tmpdir(), "c-real-gateway-abort-"));
let ssh;
let local;
let server;
const clients = [];
const sessionKey = "web:c-real-gateway-abort";
const projectKey = root;
const runId = "c-real-gateway-abort-run";
const events = [];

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
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`timeout waiting for ${label}; events=${JSON.stringify(events.map((event) => ({ type: event.type, code: event.code, finishReason: event.finishReason })))}`);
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

  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1",
    "agent:",
    "  model: audit/Qwen3.5-27B",
    "  maxContextTokens: 131072",
    "  maxOutputTokens: 512",
    "router:",
    "  enabled: false",
    "model:",
    "  providers:",
    "    audit:",
    "      protocol: openai",
    `      url: ${base}`,
    "      apiKey: not-used",
    "      timeoutMs: 45000",
    "      retry:",
    "        requestMaxRetries: 0",
    "        streamMaxRetries: 0",
    "      extraBody:",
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

  const invocationRoot = join(root, "invocations");
  local = createLocalGateway({
    projectRoot: root,
    pilotHome: root,
    invocationLogSink: new JsonlInvocationLogSink({ root: invocationRoot }),
    interactionProfile: "headless",
  });
  server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-real-gateway-abort-token" });

  const submitClient = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
  const controlClient = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
  clients.push(submitClient, controlClient);
  await Promise.all([submitClient.connect(), controlClient.connect()]);
  const submitGateway = new RemoteGateway(submitClient);
  const controlGateway = new RemoteGateway(controlClient);
  const abortPromise = (async () => {
    await waitFor(() => events.some((event) => event.type === "model_request_started"), "model_request_started");
    const deltaDeadline = Date.now() + 20_000;
    while (!events.some((event) => event.type === "assistant_text_delta") && Date.now() < deltaDeadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    await controlGateway.abortTurn({ sessionKey, runId, reason: "audit-gateway-abort" });
  })();
  const submitPromise = (async () => {
    try {
      for await (const event of submitGateway.submitTurn({
        sessionKey,
        projectKey,
        channelKey: "web",
        runId,
        message: "Write a long numbered list from 1 to 200, one item per line. Do not stop early.",
        mode: "default",
        basePermissionMode: "default",
        canPrompt: false,
      })) events.push(event);
    } catch (error) {
      events.push({ type: "client_stream_error", message: error instanceof Error ? error.message : String(error) });
    }
  })();

  await abortPromise;
  await submitPromise;
  await waitFor(() => events.some((event) => event.type === "turn_completed" || event.type === "error"), "wire terminal event");
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  const run = await controlGateway.runGet({ sessionKey, projectKey, runId });
  const runEvents = await controlGateway.runEvents({ sessionKey, projectKey, runId });
  const receiptPaths = await findInvocationLogs(invocationRoot);
  const receiptLines = [];
  for (const receiptPath of receiptPaths) {
    receiptLines.push(...(await readFile(receiptPath, "utf8")).trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)));
  }
  console.log(JSON.stringify({
    provider: "audit/Qwen3.5-27B",
    events: events.map((event) => ({ type: event.type, code: event.code, finishReason: event.finishReason })),
    run: run ? { state: run.state, revision: run.revision, lastSeq: run.lastSeq, result: run.result } : null,
    runEventTypes: runEvents.events.map((entry) => ({ seq: entry.seq, type: entry.event.type, code: entry.event.code, finishReason: entry.event.finishReason })),
    receiptCount: receiptLines.length,
    receipts: receiptLines.map((receipt) => ({
      attempt: receipt.attempt,
      outcome: receipt.outcome,
      responseComplete: receipt.responseComplete,
      responseBytes: receipt.responseBytes ?? null,
      hasUsage: receipt.usage !== undefined,
      hasNativeCost: receipt.nativeCost !== undefined,
      hasCostUsd: receipt.costUsd !== undefined,
    })),
    invocationPaths: receiptPaths,
  }, null, 2));
  assert.ok(run);
  assert.equal(run.state, "aborted");
  assert.equal(run.result?.type, "turn_completed");
  assert.equal(run.result?.finishReason, "aborted_streaming");
  assert.equal(runEvents.events.at(-1)?.event.type, "turn_completed");
  assert.equal(runEvents.events.at(-1)?.event.finishReason, "aborted_streaming");
  if (receiptLines.length > 0) {
    assert.equal(receiptLines.length, 1);
    assert.equal(receiptLines[0].outcome, "aborted");
    assert.equal(receiptLines[0].responseComplete, false);
    assert.equal(receiptLines[0].usage, undefined);
  }
} finally {
  for (const client of clients) client.close();
  await Promise.race([
    server?.close().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 2_000)),
  ]);
  await local?.dispose();
  await stopProcess(ssh);
  await rm(root, { recursive: true, force: true });
}
