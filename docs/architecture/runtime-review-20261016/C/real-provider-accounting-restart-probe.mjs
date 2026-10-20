import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const responsesProtocol = process.argv.includes("--responses-protocol");
const responsesStream = process.argv.includes("--responses-stream");
const incompleteControl = process.argv.includes("--responses-incomplete-control");
assert.equal(!responsesStream || responsesProtocol, true, "--responses-stream requires --responses-protocol");
assert.equal(!incompleteControl || responsesStream, true, "--responses-incomplete-control requires --responses-stream");
const root = await mkdtemp(join(tmpdir(), "c-real-accounting-restart-"));
let ssh;
const childSource = `
import { readFile } from "node:fs/promises";
import { parseModelConfig } from "${new URL("../../../../src/model/config/parseModelConfig.ts", import.meta.url).href}";
import { createModelRuntime } from "${new URL("../../../../src/model/ModelRuntime.ts", import.meta.url).href}";
import { JsonlInvocationLogSink, invocationLogPath } from "${new URL("../../../../src/storage/invocationStorage.ts", import.meta.url).href}";
import { createOpenAIResponsesStreamState, normalizeOpenAIResponsesStreamEvent } from "${new URL("../../../../src/model/providers/openai-responses/stream.ts", import.meta.url).href}";
const base = process.env.C_ACCOUNTING_BASE;
const storageRoot = process.env.C_ACCOUNTING_ROOT;
const responsesProtocol = process.env.C_ACCOUNTING_RESPONSES === "1";
const responsesStream = process.env.C_ACCOUNTING_RESPONSES_STREAM === "1";
const incompleteControl = process.env.C_ACCOUNTING_INCOMPLETE_CONTROL === "1";
const config = parseModelConfig({ providers: { audit: {
  protocol: responsesProtocol ? "openai-responses" : "openai", url: base, apiKey: "not-used", timeoutMs: 45000,
  retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  extraBody: { chat_template_kwargs: { enable_thinking: false } },
  models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
} } });
const sink = new JsonlInvocationLogSink({ root: storageRoot });
const writes = [], captures = [], wire = [], events = [];
const runtime = createModelRuntime(config, responsesProtocol ? { fetch: async (url, options) => {
  const response = await fetch(url, options);
  const captured = { url: String(url), requestBody: options.body, status: response.status };
  wire.push(captured);
  if (incompleteControl) {
    captured.responseBody = await response.text();
    const originalFrames = [];
    let terminalChanges = 0;
    const deliveredBody = captured.responseBody.split(/\\r?\\n/).map(line => {
      if (line === "event: response.completed") return "event: response.incomplete";
      if (!line.startsWith("data:")) return line;
      const data = line.slice(5).trimStart();
      if (!data || data === "[DONE]") return line;
      const frame = JSON.parse(data);
      originalFrames.push(frame);
      if (frame.type !== "response.completed") return line;
      if (frame.response?.status !== "incomplete" || !(frame.response?.usage?.total_tokens > 0)) {
        throw new Error("controlled terminal requires real incomplete status and positive usage");
      }
      terminalChanges += 1;
      return "data: " + JSON.stringify({ ...frame, type: "response.incomplete" });
    }).join("\\n");
    if (terminalChanges !== 1) throw new Error("expected exactly one real completed terminal");
    const state = createOpenAIResponsesStreamState();
    captured.originalCanonical = originalFrames.flatMap(frame => normalizeOpenAIResponsesStreamEvent(frame, state));
    captured.deliveredBody = deliveredBody;
    captured.terminalChanges = terminalChanges;
    return new Response(deliveredBody, { status: response.status, headers: response.headers });
  }
  captures.push(response.clone().text().then(body => { captured.responseBody = body; }));
  return response;
} } : undefined);
let result, callError;
const request = {
  provider: "audit", model: "Qwen3.5-27B",
  messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_ACCOUNTING_RESTART_OK." }] }],
  maxOutputTokens: 32,
};
const options = {
  invocation: { sink: responsesProtocol ? { stage: record => sink.stage(record), append: record => {
    const write = sink.append(record); writes.push(write); return write;
  } } : sink, context: {
    workspaceId: "c-accounting-workspace", sessionId: "c-accounting-session",
    turnId: "c-accounting-turn", runId: "c-accounting-run",
    logicalCallId: "c-accounting-run:model:1", caller: "agent",
  } },
};
try {
  if (responsesStream) {
    for await (const event of runtime.stream(request, options)) events.push(event);
  } else result = await runtime.complete(request, options);
} catch (error) {
  if (!responsesProtocol) throw error;
  callError = { name: error.name, code: error.code, message: error.message };
}
await Promise.all(writes);
await Promise.all(captures);
await new Promise(resolve => setTimeout(resolve, 100));
const path = invocationLogPath({ root: storageRoot }, "c-accounting-workspace", "c-accounting-session");
const lines = (await readFile(path, "utf8")).trim().split("\\n").filter(Boolean).map(line => JSON.parse(line));
console.log(JSON.stringify({ resultUsage: result?.usage ?? null, resultFinishReason: result?.finishReason ?? null,
  resultContent: responsesProtocol ? result?.content : undefined, callError, wire, events,
  receiptCount: lines.length, receipt: lines[0] ?? null }));
`;

function runChild(base, storageRoot) {
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module"], {
    env: { ...process.env, C_ACCOUNTING_BASE: base, C_ACCOUNTING_ROOT: storageRoot, C_ACCOUNTING_RESPONSES: responsesProtocol ? "1" : "0", C_ACCOUNTING_RESPONSES_STREAM: responsesStream ? "1" : "0", C_ACCOUNTING_INCOMPLETE_CONTROL: incompleteControl ? "1" : "0" },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const exit = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
  child.stdin.end(childSource);
  return { child, exit, get stdout() { return stdout; }, get stderr() { return stderr; } };
}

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

  const child = runChild(base, root);
  const status = await child.exit;
  assert.deepEqual(status, { code: 0, signal: null }, child.stderr);
  const childOutput = child.stdout.trim().split("\n").filter(Boolean).at(-1);
  const childResult = JSON.parse(childOutput);
  assert.equal(childResult.receiptCount, 1);

  const path = join(root, "workspaces", "c-accounting-workspace", "sessions", "c-accounting-session", "llm", "invocations.jsonl");
  const restartedReader = JSON.parse((await readFile(path, "utf8")).trim().split("\n")[0]);
  const usageKeys = Object.keys(restartedReader).filter(key => /usage|cost|settle/i.test(key));
  const durableSettlement = ["usage", "nativeCost", "costUsd", "settlementId"].some(key => restartedReader[key] !== undefined);
  if (responsesProtocol) {
    assert.equal(childResult.wire.length, 1);
    const wire = childResult.wire[0];
    assert.equal(new URL(wire.url).pathname, "/v1/responses");
    assert.equal(restartedReader.requestBody, wire.requestBody);
    assert.equal(restartedReader.responseBody, incompleteControl ? wire.deliveredBody : wire.responseBody);
    assert.equal(restartedReader.httpStatus, wire.status);
    let streamComparison;
    if (responsesStream) {
      const frames = (incompleteControl ? wire.deliveredBody : wire.responseBody).split(/\r?\n\r?\n/).map(frame => {
        const data = frame.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
        return data && data !== "[DONE]" ? JSON.parse(data) : null;
      }).filter(Boolean);
      const terminal = frames.filter(frame => ["response.incomplete", "response.completed", "response.failed"].includes(frame.type));
      const usageEvents = childResult.events.filter(event => event.type === "usage");
      const endEvents = childResult.events.filter(event => event.type === "message_end");
      streamComparison = { frameCount: frames.length, frameTypes: frames.map(frame => frame.type),
        terminal, eventTypes: childResult.events.map(event => event.type), usageEvents, endEvents };
      if (incompleteControl) {
        const originalFrames = wire.responseBody.split(/\r?\n\r?\n/).map(frame => {
          const data = frame.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
          return data && data !== "[DONE]" ? JSON.parse(data) : null;
        }).filter(Boolean);
        assert.equal(wire.terminalChanges, 1);
        assert.deepEqual(frames.map(frame => frame.type === "response.incomplete" ? { ...frame, type: "response.completed" } : frame), originalFrames);
        const originalUsage = wire.originalCanonical.filter(event => event.type === "usage");
        assert.equal(originalUsage.length, 1);
        assert.equal(originalUsage[0].usage.totalTokens, terminal[0].response.usage.total_tokens);
        assert.equal(usageEvents.length, 0);
        streamComparison.originalCanonical = { usage: originalUsage.map(event => event.usage),
          ends: wire.originalCanonical.filter(event => event.type === "message_end").map(event => event.finishReason) };
        streamComparison.onlyTerminalTypeChanged = true;
      }
    }
    console.log(JSON.stringify({ responsesProtocol: { provider: "Qwen3.5-27B/vLLM-compatible-service",
      responsesStream, incompleteControl, streamComparison,
      childExit: status, callError: childResult.callError, resultUsage: childResult.resultUsage,
      resultContent: childResult.resultContent, resultFinishReason: childResult.resultFinishReason,
      wire: incompleteControl ? { url: wire.url, status: wire.status, requestBody: wire.requestBody,
        terminalChanges: wire.terminalChanges, upstreamBytes: Buffer.byteLength(wire.responseBody),
        deliveredBytes: Buffer.byteLength(wire.deliveredBody) } : wire,
      receipt: { requestLogId: restartedReader.requestLogId, protocol: restartedReader.protocol,
        outcome: restartedReader.outcome, responseComplete: restartedReader.responseComplete,
        httpStatus: restartedReader.httpStatus, usageKeys },
      receiptMatchesDeliveredBody: true, receiptMatchesOriginalUpstream: !incompleteControl,
      scope: incompleteControl ? "controlled terminal type rewrite of one real response; not a naturally observed incomplete event" : "real compatible endpoint, not official OpenAI service or SDK acceptance" } }, null, 2));
    if (responsesStream) {
      const { terminal, usageEvents, endEvents } = streamComparison;
      assert.equal(childResult.callError, undefined);
      assert.equal(terminal.length, 1);
      assert.equal(terminal[0].response.usage.total_tokens > 0, true);
      assert.equal(endEvents.length, 1);
      if (terminal[0].type === "response.incomplete") {
        assert.equal(usageEvents.length, 0);
        assert.equal(endEvents[0].finishReason, "length");
      } else {
        assert.equal(terminal[0].type, "response.completed");
        assert.equal(usageEvents.length, 1);
        assert.equal(usageEvents[0].usage.inputTokens, terminal[0].response.usage.input_tokens);
        assert.equal(usageEvents[0].usage.outputTokens, terminal[0].response.usage.output_tokens);
        assert.equal(usageEvents[0].usage.totalTokens, terminal[0].response.usage.total_tokens);
      }
    }
  }
  console.log(JSON.stringify({
    child: { resultUsage: childResult.resultUsage, receiptCount: childResult.receiptCount },
    restartedReader: {
      requestLogId: restartedReader.requestLogId,
      requestId: restartedReader.requestId,
      logicalCallId: restartedReader.logicalCallId,
      attempt: restartedReader.attempt,
      outcome: restartedReader.outcome,
      responseComplete: restartedReader.responseComplete,
      usageKeys,
      hasUsage: restartedReader.usage !== undefined,
      hasNativeCost: restartedReader.nativeCost !== undefined,
      hasCostUsd: restartedReader.costUsd !== undefined,
      hasSettlementId: restartedReader.settlementId !== undefined,
    },
    durableSettlement,
    sshCleanup: { exitCode: ssh.exitCode, signalCode: ssh.signalCode },
  }, null, 2));
  assert.equal(durableSettlement, false);
  if (!responsesStream && (!responsesProtocol || !childResult.callError)) assert.equal(childResult.resultUsage?.totalTokens > 0, true);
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
