import assert from "node:assert/strict";
import { createServer } from "node:net";
import { access, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-real-router-stream-abort-"));
let ssh;
const consumerReturn = process.argv.includes("--consumer-return");

try {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  let sshStderr = "";
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  ssh.stderr.on("data", chunk => { sshStderr += String(chunk); });
  const base = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${base}/models`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) { ready = true; break; }
    } catch {}
    if (ssh.exitCode !== null) throw new Error(`ssh exited: ${sshStderr}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, `real provider unavailable: ${sshStderr}`);

  const { parseModelConfig } = await import("../../../../src/model/config/parseModelConfig.ts");
  const { createModelRuntime } = await import("../../../../src/model/ModelRuntime.ts");
  const { createRouterRuntime } = await import("../../../../src/router/index.ts");
  const { createRouterModelInvokerPort } = await import("../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts");
  const { JsonlInvocationLogSink, invocationLogPath } = await import("../../../../src/storage/invocationStorage.ts");

  const modelConfig = parseModelConfig({ providers: { audit: {
    protocol: "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    extraBody: { chat_template_kwargs: { enable_thinking: false } },
    models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
  } } });
  const modelRuntime = createModelRuntime(modelConfig);
  const router = createRouterRuntime({
    enabled: true,
    scenarios: { default: { id: "audit/Qwen3.5-27B", provider: "audit", model: "Qwen3.5-27B" } },
    fallback: { default: [], maxFallbacks: 0 },
    transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 },
    stats: { enabled: false },
  }, { modelRuntime });
  const portAdapter = createRouterModelInvokerPort(router);
  const controller = new AbortController();
  const workspaceId = "c-router-abort-workspace";
  const sessionId = "c-router-abort-session";
  const invocationId = "c-router-abort:model:1";
  const sink = new JsonlInvocationLogSink({ root });
  const sinkCounts = { stage: 0, append: 0 };
  const countedSink = {
    stage(record) { sinkCounts.stage += 1; return sink.stage(record); },
    append(record) { sinkCounts.append += 1; return sink.append(record); },
  };
  const context = {
    sessionId, turnId: "turn", runId: "run", invocationId, workspaceId,
    invocationLogSink: countedSink, abortSignal: controller.signal,
    modelOverride: { provider: "audit", model: "Qwen3.5-27B" },
  };
  const request = {
    provider: "audit", model: "Qwen3.5-27B", stream: true, maxOutputTokens: 512,
    messages: [{ role: "user", content: [{ type: "text", text: "Write a long numbered list from 1 to 200, one item per line. Do not stop early." }] }],
  };
  const prepared = await portAdapter.prepare({ request, context });
  const events = [];
  let caught;
  try {
    for await (const event of portAdapter.stream({ prepared, context })) {
      events.push(event);
      if (event.type === "text_delta" && consumerReturn) break;
      if (event.type === "text_delta" && !controller.signal.aborted) controller.abort("audit-router-abort-after-first-delta");
    }
  } catch (error) {
    caught = { name: error?.name, message: error?.message };
  }
  const accounting = await portAdapter.settleInvocation({ prepared, context });
  await new Promise(resolve => setTimeout(resolve, 250));
  const path = invocationLogPath({ root }, workspaceId, sessionId);
  let receiptPathExists = true;
  try { await access(path); } catch { receiptPathExists = false; }
  const receipts = receiptPathExists
    ? (await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line))
    : [];
  const receipt = receipts[0];
  let pendingNames = [];
  try { pendingNames = await readdir(join(dirname(path), ".pending")); } catch (error) { if (error.code !== "ENOENT") throw error; }
  const pending = [];
  for (const name of pendingNames) {
    const record = JSON.parse(await readFile(join(dirname(path), ".pending", name), "utf8"));
    pending.push({ requestLogId: record.requestLogId, responseComplete: record.responseComplete, outcome: record.outcome });
  }
  const summary = {
    provider: "audit/Qwen3.5-27B",
    mode: consumerReturn ? "consumer-return-without-abort" : "signal-abort",
    sinkCounts,
    pending,
    eventTypes: events.map(event => event.type),
    textDeltaCount: events.filter(event => event.type === "text_delta").length,
    signalAborted: controller.signal.aborted,
    caught,
    settlement: {
      invocationId: accounting.invocationId,
      coverage: accounting.coverage,
      attemptCount: accounting.attempts.length,
      attempts: accounting.attempts.map(attempt => ({
        attemptId: attempt.attemptId,
        status: attempt.status,
        usage: attempt.usage ?? null,
        usageSource: attempt.usageSource,
        costUsd: attempt.costUsd ?? null,
        costSource: attempt.costSource,
      })),
      knownCostUsd: accounting.knownCostUsd,
    },
    durableReceipt: receipt ? {
      count: receipts.length,
      logicalCallId: receipt.logicalCallId,
      attempt: receipt.attempt,
      outcome: receipt.outcome,
      responseComplete: receipt.responseComplete,
      responseBytes: receipt.responseBytes ?? null,
      hasUsage: receipt.usage !== undefined,
      hasNativeCost: receipt.nativeCost !== undefined,
      hasCostUsd: receipt.costUsd !== undefined,
    } : { count: receipts.length, pathExists: receiptPathExists },
  };
  console.log(JSON.stringify(summary, null, 2));
  assert.equal(controller.signal.aborted, !consumerReturn);
  assert.ok(events.some(event => event.type === "text_delta"));
  assert.equal(accounting.attempts.length, 1);
  assert.equal(accounting.attempts[0]?.status, "cancelled");
  if (consumerReturn) {
    assert.equal(caught, undefined);
    assert.deepEqual(sinkCounts, { stage: 1, append: 0 });
    assert.equal(receipts.length, 0);
    assert.equal(pending.length, 1);
  }
  assert.ok(receipts.length === 0 || receipts.length === 1);
  if (receipt) {
    assert.equal(receipt.logicalCallId, invocationId);
    assert.equal(receipt.outcome, "aborted");
    assert.equal(receipt.responseComplete, false);
    assert.equal(receipt.usage, undefined);
  }
} finally {
  if (ssh && ssh.exitCode === null) {
    ssh.kill("SIGTERM");
    await Promise.race([
      new Promise(resolve => ssh.once("exit", resolve)),
      new Promise(resolve => setTimeout(() => { ssh.kill("SIGKILL"); resolve(); }, 2_000)),
    ]);
  }
  await rm(root, { recursive: true, force: true });
}
