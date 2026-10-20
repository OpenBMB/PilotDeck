import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-real-provider-retry-receipt-"));
let ssh;

try {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));

  let sshStderr = "";
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  ssh.stderr.on("data", (chunk) => { sshStderr += String(chunk); });
  const base = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${base}/models`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) { ready = true; break; }
    } catch {}
    if (ssh.exitCode !== null) throw new Error(`ssh exited: ${sshStderr}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, `real provider unavailable: ${sshStderr}`);

  const { parseModelConfig } = await import("../../../../src/model/config/parseModelConfig.ts");
  const { createModelRuntime } = await import("../../../../src/model/ModelRuntime.ts");
  const { JsonlInvocationLogSink, invocationLogPath } = await import("../../../../src/storage/invocationStorage.ts");
  const config = parseModelConfig({ providers: { audit: {
    protocol: "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 1, initialDelayMs: 0, maxDelayMs: 0 },
    extraBody: { chat_template_kwargs: { enable_thinking: false } },
    models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
  } } });
  const storageRoot = join(root, "storage");
  const sink = new JsonlInvocationLogSink({ root: storageRoot });
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  const runtime = createModelRuntime(config, { fetch: async (url, init) => {
    fetchCalls += 1;
    if (fetchCalls === 1) {
      return new Response(
        'data: {"choices":[{"delta":{"content":"partial"}}]}\n\n',
        { headers: { "content-type": "text/event-stream" } },
      );
    }
    return originalFetch(url, init);
  } });
  const events = [];
  for await (const event of runtime.stream({
    provider: "audit", model: "Qwen3.5-27B", stream: true, maxOutputTokens: 64,
    messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_REAL_RETRY_OK." }] }],
  }, {
    invocation: { sink, context: {
      workspaceId: "c-retry-workspace", sessionId: "c-retry-session", turnId: "c-retry-turn",
      runId: "c-retry-run", logicalCallId: "c-retry-run:model:1", caller: "agent",
    } },
  })) events.push(event);

  await new Promise((resolve) => setTimeout(resolve, 250));
  const path = invocationLogPath({ root: storageRoot }, "c-retry-workspace", "c-retry-session");
  const lines = (await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const receipts = lines.map((receipt) => ({
    requestLogId: receipt.requestLogId,
    attempt: receipt.attempt,
    outcome: receipt.outcome,
    responseComplete: receipt.responseComplete,
    responseBytes: receipt.responseBytes ?? null,
    hasUsage: receipt.usage !== undefined,
    hasNativeCost: receipt.nativeCost !== undefined,
    hasCostUsd: receipt.costUsd !== undefined,
  }));
  console.log(JSON.stringify({
    provider: "audit/Qwen3.5-27B",
    fetchCalls,
    eventTypes: events.map((event) => event.type),
    receiptCount: receipts.length,
    receipts,
  }, null, 2));
  assert.equal(fetchCalls, 2);
  assert.equal(receipts.length, 2);
  assert.equal(new Set(receipts.map((receipt) => receipt.requestLogId)).size, 2);
  assert.equal(receipts[0].outcome, "incomplete");
  assert.equal(receipts[0].responseComplete, false);
  assert.equal(receipts[1].outcome, "success");
  assert.equal(receipts[1].responseComplete, true);
  assert.equal(receipts.every((receipt) => !receipt.hasUsage && !receipt.hasNativeCost && !receipt.hasCostUsd), true);
} finally {
  if (ssh && ssh.exitCode === null) {
    ssh.kill("SIGTERM");
    await Promise.race([
      new Promise((resolve) => ssh.once("exit", resolve)),
      new Promise((resolve) => setTimeout(() => { ssh.kill("SIGKILL"); resolve(); }, 2_000)),
    ]);
  }
  await rm(root, { recursive: true, force: true });
}
