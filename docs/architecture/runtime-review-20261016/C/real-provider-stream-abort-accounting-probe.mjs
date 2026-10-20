import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-real-stream-abort-"));
let ssh;
const consumerReturn = process.argv.includes("--consumer-return");

try {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  let sshStderr = "";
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
  const { JsonlInvocationLogSink, invocationLogPath } = await import("../../../../src/storage/invocationStorage.ts");
  const config = parseModelConfig({ providers: { audit: {
    protocol: "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    extraBody: { chat_template_kwargs: { enable_thinking: false } },
    models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
  } } });
  const sink = new JsonlInvocationLogSink({ root });
  const counts = { fetch: 0, stage: 0, append: 0, readerCancel: 0, responseBytesRead: 0 };
  const countedSink = {
    stage(record) { counts.stage += 1; return sink.stage(record); },
    append(record) { counts.append += 1; return sink.append(record); },
  };
  const runtime = createModelRuntime(config, { fetch: async (...args) => {
    counts.fetch += 1;
    const response = await fetch(...args);
    const body = response.body;
    const getReader = body.getReader.bind(body);
    body.getReader = (...readerArgs) => {
      const reader = getReader(...readerArgs);
      return {
        async read() {
          const result = await reader.read();
          counts.responseBytesRead += result.value?.byteLength ?? 0;
          return result;
        },
        cancel(reason) { counts.readerCancel += 1; return reader.cancel(reason); },
      };
    };
    return response;
  } });
  const controller = new AbortController();
  const events = [];
  let caught;
  try {
    for await (const event of runtime.stream({
      provider: "audit", model: "Qwen3.5-27B", stream: true, maxOutputTokens: 512,
      messages: [{ role: "user", content: [{ type: "text", text: "Write a long numbered list from 1 to 200, one item per line. Do not stop early." }] }],
    }, {
      signal: controller.signal,
      invocation: { sink: countedSink, context: {
        workspaceId: "c-abort-workspace", sessionId: "c-abort-session", turnId: "c-abort-turn",
        runId: "c-abort-run", logicalCallId: "c-abort-run:model:1", caller: "agent",
      } },
    })) {
      events.push(event);
      if (event.type === "text_delta" && consumerReturn) break;
      if (event.type === "text_delta" && !controller.signal.aborted) controller.abort("audit-abort-after-first-delta");
    }
  } catch (error) {
    caught = { name: error?.name, message: error?.message };
  }
  await new Promise(resolve => setTimeout(resolve, 250));
  const path = invocationLogPath({ root }, "c-abort-workspace", "c-abort-session");
  let receiptText = "";
  try { receiptText = await readFile(path, "utf8"); } catch (error) { if (error.code !== "ENOENT") throw error; }
  const lines = receiptText.trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  let pendingNames = [];
  try { pendingNames = await readdir(join(dirname(path), ".pending")); } catch (error) { if (error.code !== "ENOENT") throw error; }
  const pending = [];
  for (const name of pendingNames) {
    const record = JSON.parse(await readFile(join(dirname(path), ".pending", name), "utf8"));
    pending.push({ requestLogId: record.requestLogId, responseComplete: record.responseComplete,
      outcome: record.outcome ?? null, responseBytes: record.responseBytes ?? null });
  }
  const receipt = lines[0];
  console.log(JSON.stringify({
    eventTypes: events.map(event => event.type),
    mode: consumerReturn ? "consumer-return-without-abort" : "signal-abort",
    counts,
    pending,
    textDeltaCount: events.filter(event => event.type === "text_delta").length,
    signalAborted: controller.signal.aborted,
    caught,
    receiptCount: lines.length,
    receipt: receipt ? {
      attempt: receipt.attempt, outcome: receipt.outcome, responseComplete: receipt.responseComplete,
      responseBytes: receipt.responseBytes ?? null,
      hasUsage: receipt.usage !== undefined,
      hasNativeCost: receipt.nativeCost !== undefined,
      hasCostUsd: receipt.costUsd !== undefined,
    } : null,
  }, null, 2));
  assert.equal(events.some(event => event.type === "text_delta"), true);
  assert.equal(counts.fetch, 1);
  assert.equal(counts.stage, 1);
  assert.ok(counts.readerCancel >= 1);
  assert.ok(counts.responseBytesRead > 0);
  if (consumerReturn) {
    assert.equal(controller.signal.aborted, false);
    assert.equal(caught, undefined);
    assert.equal(lines.length, 0);
    assert.equal(counts.append, 0);
    assert.equal(pending.length, 1);
    assert.equal(pending[0].responseComplete, false);
  } else {
    assert.equal(controller.signal.aborted, true);
    assert.equal(lines.length, 1);
    assert.equal(receipt.outcome, "aborted");
    assert.equal(receipt.responseComplete, false);
    assert.equal(receipt.usage, undefined);
    assert.equal(pending.length, 0);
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
