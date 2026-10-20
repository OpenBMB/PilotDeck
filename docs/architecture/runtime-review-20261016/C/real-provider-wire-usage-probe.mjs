import assert from "node:assert/strict";
import { createServer } from "node:net";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-real-provider-wire-usage-"));
let ssh;
let sshExit;
const emptyTools = process.argv.includes("--empty-tools");
const includeUsage = process.argv.includes("--include-usage");
assert.ok(!includeUsage || !emptyTools, "Usage and empty-tools modes are independent");

try {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  let sshStderr = "";
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  sshExit = new Promise(resolve => {
    ssh.once("error", error => resolve({ error: error.message }));
    ssh.once("close", (code, signal) => resolve({ code, signal }));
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
  const { JsonlInvocationLogSink, invocationLogPath } = await import("../../../../src/storage/invocationStorage.ts");
  const config = parseModelConfig({ providers: { audit: {
    protocol: "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    extraBody: { chat_template_kwargs: { enable_thinking: false },
      ...(includeUsage ? { stream_options: { include_usage: true } } : {}) },
    models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
  } } });
  const runtime = createModelRuntime(config);
  const messages = [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_WIRE_USAGE_OK." }] }];

  if (includeUsage) {
    const sink = new JsonlInvocationLogSink({ root });
    const writes = [];
    const sends = [];
    const countedRuntime = createModelRuntime(config, { fetch: async (url, init) => {
      const response = await fetch(url, init);
      sends.push({ body: JSON.parse(init.body), status: response.status });
      return response;
    } });
    const events = [];
    for await (const event of countedRuntime.stream({ provider: "audit", model: "Qwen3.5-27B", maxOutputTokens: 32, messages },
      { invocation: { sink: { stage: record => sink.stage(record), append(record) {
        const write = sink.append(record); writes.push(write); return write;
      } }, context: { workspaceId: "c-wire-include-usage", sessionId: "session", turnId: "turn", runId: "run",
        logicalCallId: "c-wire-include-usage:model:1", caller: "agent" } } })) events.push(event);
    await Promise.all(writes);
    const path = invocationLogPath({ root }, "c-wire-include-usage", "session");
    const records = (await readFile(path, "utf8")).trim().split("\n").map(JSON.parse);
    assert.equal(sends.length, 1);
    assert.equal(sends[0].status, 200);
    assert.equal(sends[0].body.stream_options.include_usage, true);
    assert.equal(records.length, 1);
    const receipt = records[0];
    assert.deepEqual(JSON.parse(receipt.requestBody), sends[0].body);
    assert.equal(receipt.outcome, "success");
    assert.equal(receipt.responseComplete, true);
    const frames = receipt.responseBody.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
      .map(line => JSON.parse(line.slice(5).trim()));
    const wireUsage = frames.filter(frame => frame.usage != null).map(frame => frame.usage);
    const usages = events.filter(event => event.type === "usage").map(event => event.usage);
    assert.equal(wireUsage.length, 1);
    assert.equal(usages.length, 1);
    assert.ok(wireUsage[0].total_tokens > 0);
    assert.deepEqual({ inputTokens: wireUsage[0].prompt_tokens, outputTokens: wireUsage[0].completion_tokens,
      totalTokens: wireUsage[0].total_tokens }, { inputTokens: usages[0].inputTokens,
      outputTokens: usages[0].outputTokens, totalTokens: usages[0].totalTokens });
    const readerSource = `
      import { readFile } from "node:fs/promises";
      const records = (await readFile(process.argv[1], "utf8")).trim().split("\\n").map(JSON.parse);
      const record = records[0];
      const frames = record.responseBody.split("\\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
        .map(line => JSON.parse(line.slice(5).trim()));
      console.log(JSON.stringify({ count: records.length, requestLogId: record.requestLogId,
        accountingKeys: Object.keys(record).filter(key => /usage|cost|settle/i.test(key)),
        rawUsage: frames.filter(frame => frame.usage != null).map(frame => frame.usage) }));
    `;
    const child = spawn(process.execPath, ["--input-type=module", "-e", readerSource, path], { stdio: ["ignore", "pipe", "pipe"] });
    const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    let output = "";
    let error = "";
    child.stdout.on("data", chunk => { output += String(chunk); });
    child.stderr.on("data", chunk => { error += String(chunk); });
    assert.equal(await exit, 0, error);
    const reopened = JSON.parse(output);
    assert.equal(reopened.count, 1);
    assert.equal(reopened.requestLogId, receipt.requestLogId);
    assert.deepEqual(reopened.rawUsage, wireUsage);
    assert.deepEqual(reopened.accountingKeys, []);
    console.log(JSON.stringify({ mode: "include-usage", provider: "audit/Qwen3.5-27B", sends: sends.length,
      includeUsageOnWire: true, eventTypes: events.map(event => event.type), wireUsage, normalizedUsage: usages,
      receipt: { requestLogId: receipt.requestLogId, logicalCallId: receipt.logicalCallId, outcome: receipt.outcome,
        responseComplete: receipt.responseComplete }, reopened }, null, 2));
  } else if (emptyTools) {
    const cases = [];
    const requestBodies = new Map();
    for (const method of ["stream", "complete"]) {
      for (const toolsMode of ["empty", "omitted"]) {
        const workspaceId = `c-tools-${method}-${toolsMode}`;
        const sink = new JsonlInvocationLogSink({ root });
        const writes = [];
        const fetches = [];
        const countedRuntime = createModelRuntime(config, { fetch: async (url, init) => {
          const body = JSON.parse(init.body);
          const response = await fetch(url, init);
          fetches.push({ path: new URL(url).pathname, status: response.status, body });
          return response;
        } });
        const request = { provider: "audit", model: "Qwen3.5-27B", maxOutputTokens: 32, messages,
          ...(toolsMode === "empty" ? { tools: [] } : {}) };
        const options = { invocation: { sink: {
          stage(record) { return sink.stage(record); },
          append(record) { const write = sink.append(record); writes.push(write); return write; },
        }, context: { workspaceId, sessionId: "session", turnId: "turn", runId: workspaceId,
          logicalCallId: `${workspaceId}:model:1`, caller: "agent" } } };
        const events = [];
        let result;
        let caught;
        try {
          if (method === "stream") for await (const event of countedRuntime.stream(request, options)) events.push(event);
          else result = await countedRuntime.complete(request, options);
        } catch (error) { caught = { name: error.name, message: error.message, error: error.error }; }
        await Promise.all(writes);
        const records = (await readFile(invocationLogPath({ root }, workspaceId, "session"), "utf8"))
          .trim().split("\n").filter(Boolean).map(JSON.parse);
        assert.equal(fetches.length, 1);
        assert.equal(records.length, 1);
        const receipt = records[0];
        assert.deepEqual(JSON.parse(receipt.requestBody), fetches[0].body);
        assert.equal(Object.hasOwn(fetches[0].body, "tools"), toolsMode === "empty");
        requestBodies.set(`${method}:${toolsMode}`, fetches[0].body);
        const providerError = receipt.httpStatus === 400 ? JSON.parse(receipt.responseBody).error : undefined;
        const emptyToolsRejected = !!providerError?.message?.includes("`tools` must not be an empty array");
        const rawFailure = events.find(event => event.type === "error")?.error ?? caught;
        const normalizedFailure = rawFailure?.error ?? rawFailure;
        const failure = rawFailure ? { name: rawFailure.name, message: rawFailure.message,
          code: normalizedFailure.code, status: normalizedFailure.status,
          retryable: normalizedFailure.retryable } : undefined;
        if (toolsMode === "empty") {
          assert.equal(receipt.httpStatus, 400);
          assert.equal(receipt.outcome, "provider_error");
          assert.equal(receipt.responseComplete, false);
          assert.equal(emptyToolsRejected, true);
          assert.ok(failure);
        } else {
          assert.equal(receipt.httpStatus, 200);
          assert.equal(receipt.outcome, "success");
          assert.equal(receipt.responseComplete, true);
          assert.equal(caught, undefined);
          assert.equal(events.some(event => event.type === "error"), false);
          if (method === "complete") assert.ok(result.usage?.totalTokens > 0);
        }
        cases.push({ method, toolsMode, sends: fetches.length, path: fetches[0].path,
          status: receipt.httpStatus, eventTypes: events.map(event => event.type), failure,
          emptyToolsRejected, resultUsage: result?.usage,
          receipt: { requestLogId: receipt.requestLogId, logicalCallId: receipt.logicalCallId,
            outcome: receipt.outcome, responseComplete: receipt.responseComplete,
            accountingKeys: Object.keys(receipt).filter(key => /usage|cost|settle/i.test(key)) } });
      }
      const { tools, ...emptyBody } = requestBodies.get(`${method}:empty`);
      assert.deepEqual(tools, []);
      assert.deepEqual(emptyBody, requestBodies.get(`${method}:omitted`));
    }
    console.log(JSON.stringify({ mode: "empty-tools", provider: "audit/Qwen3.5-27B",
      sameRequestExceptTools: true, retriesConfigured: 0, cases }, null, 2));
  } else {
  const streamSink = new JsonlInvocationLogSink({ root });
  const streamEvents = [];
  for await (const event of runtime.stream({
    provider: "audit", model: "Qwen3.5-27B", stream: true, maxOutputTokens: 32, messages,
  }, { invocation: { sink: streamSink, context: {
    workspaceId: "c-wire-stream", sessionId: "session", turnId: "turn", runId: "run",
    logicalCallId: "c-wire-stream:model:1", caller: "agent",
  } } })) streamEvents.push(event);

  const completeSink = new JsonlInvocationLogSink({ root });
  const completeResult = await runtime.complete({
    provider: "audit", model: "Qwen3.5-27B", maxOutputTokens: 32, messages,
  }, { invocation: { sink: completeSink, context: {
    workspaceId: "c-wire-complete", sessionId: "session", turnId: "turn", runId: "run",
    logicalCallId: "c-wire-complete:model:1", caller: "agent",
  } } });
  await new Promise(resolve => setTimeout(resolve, 250));

  const readReceipts = async workspaceId => {
    const path = invocationLogPath({ root }, workspaceId, "session");
    return (await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  };
  const streamReceipts = await readReceipts("c-wire-stream");
  const completeReceipts = await readReceipts("c-wire-complete");
  const streamUsageEvents = streamEvents.filter(event => event.usage !== undefined || event.inputTokens !== undefined || event.outputTokens !== undefined);
  const summary = {
    provider: "audit/Qwen3.5-27B",
    stream: {
      eventTypes: streamEvents.map(event => event.type),
      usageEventTypes: streamUsageEvents.map(event => event.type),
      receiptCount: streamReceipts.length,
      receiptHasUsage: streamReceipts[0]?.usage !== undefined,
      receiptHasCost: streamReceipts[0]?.nativeCost !== undefined || streamReceipts[0]?.costUsd !== undefined,
    },
    complete: {
      resultUsage: completeResult.usage ?? null,
      receiptCount: completeReceipts.length,
      receiptHasUsage: completeReceipts[0]?.usage !== undefined,
      receiptHasCost: completeReceipts[0]?.nativeCost !== undefined || completeReceipts[0]?.costUsd !== undefined,
    },
  };
  console.log(JSON.stringify(summary, null, 2));
  assert.equal(streamReceipts.length, 1);
  assert.equal(completeReceipts.length, 1);
  assert.equal(streamUsageEvents.length, 0);
  assert.equal(completeResult.usage?.totalTokens > 0, true);
  assert.equal(summary.stream.receiptHasUsage, false);
  assert.equal(summary.stream.receiptHasCost, false);
  assert.equal(summary.complete.receiptHasUsage, false);
  assert.equal(summary.complete.receiptHasCost, false);
  }
} finally {
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
    ssh.kill("SIGTERM");
    const timer = setTimeout(() => ssh.kill("SIGKILL"), 2_000);
    try { await sshExit; } finally { clearTimeout(timer); }
  }
  await rm(root, { recursive: true, force: true });
}
