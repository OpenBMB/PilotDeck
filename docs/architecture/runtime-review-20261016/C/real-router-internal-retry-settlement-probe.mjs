import assert from "node:assert/strict";
import { createServer } from "node:net";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-real-router-internal-retry-"));
let ssh;
let sshExit;
let deadlineTimer;
let router;
const deadlineRetrySignal = process.argv.includes("--deadline-retry-signal");
const deadlineRetry = process.argv.includes("--deadline-retry") || deadlineRetrySignal;
const reportedUsageRetry = process.argv.includes("--reported-usage-retry");
const responsesContinuation = process.argv.includes("--responses-continuation");
const persistedStats = process.argv.includes("--persisted-stats");
const statsSettlementRestart = process.argv.includes("--stats-settlement-restart");
const attemptCorrelation = process.argv.includes("--attempt-correlation");
assert.ok(!attemptCorrelation || (reportedUsageRetry && persistedStats && statsSettlementRestart),
  "Attempt correlation requires reported retry, persisted stats and cold Router query");
assert.ok(!statsSettlementRestart || persistedStats, "Stats settlement restart requires --persisted-stats");
assert.ok(!persistedStats || reportedUsageRetry || responsesContinuation,
  "Persisted stats comparison requires reported retry or Responses continuation");
const nonstreamRequestRetry = process.argv.includes("--nonstream-request-retry") || deadlineRetry;
assert.ok(!nonstreamRequestRetry || !reportedUsageRetry, "Choose stream continuation or nonstream request retry");
assert.ok(!responsesContinuation || (!nonstreamRequestRetry && !reportedUsageRetry && !attemptCorrelation),
  "Responses continuation cannot combine with Chat Completions retry or attempt correlation");

try {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));

  let sshStderr = "";
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], {
    stdio: ["ignore", "ignore", "pipe"],
  });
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
  const { createRouterRuntime } = await import("../../../../src/router/index.ts");
  const { createRouterModelInvokerPort } = await import("../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts");
  const { JsonlInvocationLogSink, invocationLogPath } = await import("../../../../src/storage/invocationStorage.ts");
  const { RuntimeObservation } = await import("../../../../src/agent/runtime/observation/RuntimeObservation.ts");
  const observationRecords = [];
  const observation = attemptCorrelation ? new RuntimeObservation({ sessionId: "c-router-retry-session", turnId: "turn", runId: "run" },
    { emit(record) { observationRecords.push(structuredClone(record)); } }) : undefined;

  const modelConfig = parseModelConfig({ providers: { audit: {
    protocol: responsesContinuation ? "openai-responses" : "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
    retry: { requestMaxRetries: nonstreamRequestRetry ? 1 : 0, streamMaxRetries: nonstreamRequestRetry ? 0 : 1, initialDelayMs: 0, maxDelayMs: 0 },
    extraBody: { chat_template_kwargs: { enable_thinking: false },
      ...(reportedUsageRetry ? { stream_options: { include_usage: true } } : {}) },
    models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
  } } });
  const originalFetch = globalThis.fetch;
  let deadlineAt;
  const controller = new AbortController();
  let fetchCalls = 0;
  const upstreamCalls = [];
  const modelRuntime = createModelRuntime(modelConfig, { fetch: async (url, init) => {
    fetchCalls += 1;
    const startedAt = Date.now();
    if (responsesContinuation) {
      const response = await originalFetch(url, init);
      const text = await response.text();
      const frames = text.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
        .map(line => JSON.parse(line.slice(5).trim()));
      const terminal = frames.filter(frame => ["response.completed", "response.incomplete", "response.failed"].includes(frame.type));
      const delivered = fetchCalls === 1 ? frames.filter(frame => !terminal.includes(frame))
        .map(frame => `event: ${frame.type}\ndata: ${JSON.stringify(frame)}\n\n`).join("") : text;
      upstreamCalls.push({ url: String(url), status: response.status, body: JSON.parse(init.body),
        responseBody: text, deliveredBody: delivered, terminal,
        partialText: frames.filter(frame => frame.type === "response.output_text.delta").map(frame => frame.delta).join("") });
      return new Response(delivered, { status: response.status, headers: { "content-type": "text/event-stream" } });
    }
    if (nonstreamRequestRetry) {
      const response = await originalFetch(url, init);
      const text = await response.text();
      const raw = JSON.parse(text);
      assert.equal(response.status, 200);
      assert.ok(raw.usage?.total_tokens > 0);
      upstreamCalls.push({ status: response.status, body: JSON.parse(init.body), usage: raw.usage,
        responseBody: text, startedAt, observedAt: Date.now() });
      if (fetchCalls === 1) {
        if (deadlineRetry) await new Promise(resolve => setTimeout(resolve, Math.max(0, deadlineAt - Date.now() + 100)));
        throw new TypeError("fetch failed");
      }
      return new Response(text, { status: response.status, headers: { "content-type": "application/json" } });
    }
    if (reportedUsageRetry) {
      const response = await originalFetch(url, init);
      const text = await response.text();
      const frames = text.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
        .map(line => JSON.parse(line.slice(5).trim()));
      const usage = frames.filter(frame => frame.usage != null).map(frame => frame.usage);
      assert.equal(response.status, 200);
      assert.equal(usage.length, 1);
      assert.ok(usage[0].total_tokens > 0);
      upstreamCalls.push({ status: response.status, body: JSON.parse(init.body), usage: usage[0] });
      const delivered = fetchCalls === 1 ? frames.flatMap(frame => {
        const choices = (frame.choices ?? []).filter(choice => !choice.finish_reason);
        return choices.length || frame.usage ? [{ ...frame, choices }] : [];
      }).map(frame => `data: ${JSON.stringify(frame)}\n\n`).join("") : text;
      return new Response(delivered, { status: response.status, headers: { "content-type": "text/event-stream" } });
    }
    if (fetchCalls === 1) {
      return new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n', {
        headers: { "content-type": "text/event-stream" },
      });
    }
    return originalFetch(url, init);
  } });
  const statsConfig = { enabled: persistedStats, filePath: join(root, "router-stats", "stats.json") };
  const routerConfig = {
    enabled: true,
    scenarios: { default: { id: "audit/Qwen3.5-27B", provider: "audit", model: "Qwen3.5-27B" } },
    fallback: { default: [], maxFallbacks: 0 },
    transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 },
    stats: statsConfig,
  };
  router = createRouterRuntime(routerConfig, { modelRuntime });
  const portAdapter = createRouterModelInvokerPort(router);
  const storageRoot = join(root, "storage");
  const sink = new JsonlInvocationLogSink({ root: storageRoot });
  const workspaceId = "c-router-retry-workspace";
  const sessionId = "c-router-retry-session";
  const invocationId = "c-router-retry:model:1";
  const appendWrites = [];
  const context = {
    sessionId, turnId: "turn", runId: "run", invocationId, workspaceId,
    invocationLogSink: { stage: record => sink.stage(record), append(record) {
      const write = sink.append(record); appendWrites.push(write); return write;
    } },
    modelOverride: { provider: "audit", model: "Qwen3.5-27B" },
  };
  const request = {
    provider: "audit", model: "Qwen3.5-27B", stream: !nonstreamRequestRetry, maxOutputTokens: 64,
    messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_ROUTER_RETRY_OK." }] }],
  };

  const prepared = await portAdapter.prepare({ request, context });
  if (deadlineRetry) {
    deadlineAt = Date.now() + 20000;
    context.operationDeadline = new Date(deadlineAt).toISOString();
    if (deadlineRetrySignal) {
      context.abortSignal = controller.signal;
      deadlineTimer = setTimeout(() => controller.abort(new Error("C audit operation deadline reached")), 20000);
    }
  }
  const events = [];
  let streamError;
  const consume = async () => { for await (const event of portAdapter.stream({ prepared, context })) events.push(event); };
  try { if (observation) await observation.run(consume); else await consume(); }
  catch (error) { streamError = { name: error.name, message: error.message }; }
  if (!deadlineRetrySignal && streamError) throw new Error(JSON.stringify(streamError));
  const accounting = await portAdapter.settleInvocation({ prepared, context });
  const repeatedAccounting = await portAdapter.settleInvocation({ prepared, context });
  assert.deepEqual(repeatedAccounting, accounting);
  await Promise.all(appendWrites);

  const path = invocationLogPath({ root: storageRoot }, workspaceId, sessionId);
  const receiptText = await readFile(path, "utf8");
  const receipts = receiptText.trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  const receiptSummary = receipts.map(receipt => ({
    requestLogId: receipt.requestLogId,
    requestId: receipt.requestId,
    logicalCallId: receipt.logicalCallId,
    attempt: receipt.attempt,
    outcome: receipt.outcome,
    responseComplete: receipt.responseComplete,
    responseBytes: receipt.responseBytes ?? null,
    hasUsage: receipt.usage !== undefined,
    hasNativeCost: receipt.nativeCost !== undefined,
    hasCostUsd: receipt.costUsd !== undefined,
  }));
  let requestRetryEvidence;
  let responsesContinuationEvidence;
  if (responsesContinuation) {
    responsesContinuationEvidence = { scope: "real upstream responses; first terminal removed by buffered fetch wrapper, not natural network failure",
      upstream: upstreamCalls.map(call => ({ url: call.url, status: call.status, body: call.body, terminal: call.terminal,
        partialText: call.partialText })), runtimeUsage: events.filter(event => event.type === "usage").map(event => event.usage),
      endEvents: events.filter(event => event.type === "message_end"), receipts: receiptSummary, accounting };
    console.log(JSON.stringify({ responsesContinuationEvidence }, null, 2));
    assert.equal(upstreamCalls.length, 2);
    for (let index = 0; index < 2; index++) {
      assert.equal(upstreamCalls[index].status, 200);
      assert.equal(new URL(upstreamCalls[index].url).pathname, "/v1/responses");
      assert.equal(receipts[index].requestBody, JSON.stringify(upstreamCalls[index].body));
      assert.equal(receipts[index].responseBody, upstreamCalls[index].deliveredBody);
      assert.equal(receipts[index].attempt, index + 1);
    }
    assert.equal(receipts[0].outcome, "incomplete");
    assert.equal(receipts[1].outcome, "success");
    const nextInput = upstreamCalls[1].body.input;
    assert.equal(nextInput.at(-2).role, "assistant");
    assert.equal(nextInput.at(-2).content[0].text, upstreamCalls[0].partialText);
    assert.equal(nextInput.at(-1).role, "user");
    assert.equal(responsesContinuationEvidence.runtimeUsage.length, 1);
    const lastUsage = upstreamCalls[1].terminal[0].response.usage;
    assert.equal(accounting.attempts[0].usage.totalTokens, lastUsage.total_tokens);
  }
  if (nonstreamRequestRetry && !deadlineRetrySignal) {
    assert.equal(upstreamCalls.length, 2);
    for (let index = 0; index < 2; index++) {
      assert.equal(upstreamCalls[index].body.stream, false);
      assert.deepEqual(JSON.parse(receipts[index].requestBody), upstreamCalls[index].body);
      assert.equal(receipts[index].attempt, index + 1);
    }
    assert.deepEqual(upstreamCalls[0].body, upstreamCalls[1].body);
    assert.equal(receipts[0].responseBody, undefined);
    assert.equal(receipts[0].httpStatus, undefined);
    assert.equal(receipts[1].responseBody, upstreamCalls[1].responseBody);
    assert.equal(receipts[1].httpStatus, 200);
    const usageEvents = events.filter(event => event.type === "usage").map(event => event.usage);
    assert.equal(usageEvents.length, 1);
    const expected = { inputTokens: upstreamCalls[1].usage.prompt_tokens,
      outputTokens: upstreamCalls[1].usage.completion_tokens, totalTokens: upstreamCalls[1].usage.total_tokens };
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(usageEvents[0][key], value);
      assert.equal(accounting.attempts[0].usage[key], value);
    }
    assert.equal(accounting.attempts[0].usageSource, "provider");
    assert.equal(accounting.attempts[0].status, "completed");
    assert.ok(receipts.every(receipt => receipt.logicalCallId === accounting.invocationId));
    assert.equal(receipts.some(receipt => "attemptId" in receipt), false);
    assert.equal(accounting.attempts.some(attempt => "requestLogId" in attempt || "requestId" in attempt), false);
    requestRetryEvidence = { mode: "nonstream-request-retry", firstRealResponseWithheldByFetchWrapper: true,
      actualProviderPosts: upstreamCalls.length, statuses: upstreamCalls.map(call => call.status),
      upstreamUsage: upstreamCalls.map(call => call.usage), secondRequestBodyEqualFirst: true,
      runtimeUsageEvents: usageEvents, firstReceiptResponseAbsent: true,
      identity: { sharedLogicalCallId: accounting.invocationId,
        providerRequestIds: receipts.map(receipt => receipt.requestId),
        providerRequestLogIds: receipts.map(receipt => receipt.requestLogId),
        routerAttemptIds: accounting.attempts.map(attempt => attempt.attemptId), explicitAttemptCrossReference: false },
      limitation: "first usage observed only by wrapper; not delivered to ModelRuntime, not billed cost or natural network fault" };
  }
  let reportedUsageEvidence;
  if (reportedUsageRetry) {
    assert.equal(upstreamCalls.length, 2);
    const receiptUsages = receipts.map((receipt, index) => {
      assert.deepEqual(JSON.parse(receipt.requestBody), upstreamCalls[index].body);
      assert.equal(upstreamCalls[index].body.stream_options.include_usage, true);
      return receipt.responseBody.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
        .map(line => JSON.parse(line.slice(5).trim())).filter(frame => frame.usage != null).map(frame => frame.usage);
    });
    assert.deepEqual(receiptUsages, upstreamCalls.map(call => [call.usage]));
    const usageEvents = events.filter(event => event.type === "usage").map(event => event.usage);
    assert.equal(usageEvents.length, 2);
    for (let index = 0; index < 2; index++) {
      assert.equal(usageEvents[index].totalTokens, upstreamCalls[index].usage.total_tokens);
    }
    assert.equal(accounting.attempts[0].usageSource, "provider");
    assert.equal(accounting.attempts[0].usage.totalTokens, upstreamCalls[1].usage.total_tokens);
    const totalReportedTokens = upstreamCalls.reduce((sum, call) => sum + call.usage.total_tokens, 0);
    assert.ok(totalReportedTokens > accounting.attempts[0].usage.totalTokens);
    reportedUsageEvidence = { actualProviderPosts: upstreamCalls.length, statuses: upstreamCalls.map(call => call.status),
      firstResponseEndMarkersRemoved: true, receiptUsages, usageEvents, totalReportedTokens,
      settlementReportedTokens: accounting.attempts[0].usage.totalTokens,
      omittedReportedTokens: totalReportedTokens - accounting.attempts[0].usage.totalTokens };
  }
  let statsEvidence;
  let correlationEvidence;
  if (persistedStats) {
    await router.stats.flush();
    const statsPath = join(root, "router-stats", "stats.jsonl");
    const before = await readFile(statsPath, "utf8");
    const records = before.trim().split("\n").filter(Boolean).map(JSON.parse);
    if (attemptCorrelation) {
      await observation.flush();
      const starts = observationRecords.filter(record => record.name === "provider.attempt.started");
      const identities = observationRecords.filter(record => record.name === "model.identity");
      assert.equal(observation.droppedRecords, 0);
      assert.equal(starts.length, 2);
      assert.equal(identities.length, 1);
      const receiptJoins = receipts.map(receipt => {
        const matches = starts.filter(record => record.data.requestLogId === receipt.requestLogId
          && record.correlation.requestId === receipt.requestId && record.correlation.attempt === receipt.attempt
          && record.correlation.logicalCallId === receipt.logicalCallId);
        assert.equal(matches.length, 1);
        return { requestLogId: receipt.requestLogId, requestId: receipt.requestId, attempt: receipt.attempt,
          logicalCallId: receipt.logicalCallId, observationEventId: matches[0].eventId,
          observationCorrelation: matches[0].correlation };
      });
      const accountingAttemptId = accounting.attempts[0].attemptId;
      const recordsWithAccountingAttempt = observationRecords.filter(record => JSON.stringify(record).includes(accountingAttemptId));
      assert.equal(recordsWithAccountingAttempt.length, 0);
      assert.ok(starts.every(record => record.correlation.logicalCallId === invocationId));
      assert.equal(records.length, 1);
      assert.equal(records[0].attemptId, accountingAttemptId);
      assert.ok(receipts.every(receipt => !Object.hasOwn(receipt, "attemptId")));
      assert.ok(records.every(record => !Object.hasOwn(record, "requestLogId") && !Object.hasOwn(record, "requestId")));
      correlationEvidence = { records: observationRecords, droppedRecords: observation.droppedRecords, receiptJoins,
        contextRuntimeCorrelationProvided: Boolean(context.runtimeCorrelation),
        accountingAttemptId, accountingAttemptObservationCount: recordsWithAccountingAttempt.length,
        providerReceiptCount: receipts.length, statsRecordCount: records.length,
        scope: "Passive production RuntimeObservation captures exact provider-receipt identity; no explicit Router attempt to provider request join, not an authoritative settlement repair" };
    }
    const snapshot = router.stats.snapshot();
    const session = JSON.parse(JSON.stringify(router.stats.sessionSnapshot(sessionId)));
    const models = router.stats.modelUsageSnapshot(sessionId);
    assert.equal(records.length, 1);
    assert.equal(records[0].invocationId, invocationId);
    assert.equal(records[0].attemptId, accounting.attempts[0].attemptId);
    assert.deepEqual(records[0].usage, JSON.parse(JSON.stringify(accounting.attempts[0].usage)));
    assert.equal(records[0].cost.total, accounting.knownCostUsd);
    assert.equal(records[0].costSource, accounting.attempts[0].costSource);
    assert.equal(snapshot.totalRequests, 1);
    const lastWireUsage = responsesContinuation ? upstreamCalls[1].terminal[0].response.usage : upstreamCalls[1].usage;
    const totalWireTokens = responsesContinuation
      ? upstreamCalls.reduce((sum, call) => sum + call.terminal[0].response.usage.total_tokens, 0)
      : reportedUsageEvidence.totalReportedTokens;
    assert.equal(snapshot.totalInputTokens, responsesContinuation ? lastWireUsage.input_tokens : lastWireUsage.prompt_tokens);
    assert.equal(snapshot.totalOutputTokens, responsesContinuation ? lastWireUsage.output_tokens : lastWireUsage.completion_tokens);
    assert.equal(models.length, 1);
    assert.equal(models[0].totalTokens, lastWireUsage.total_tokens);
    assert.ok(models[0].totalTokens < totalWireTokens);
    await router.shutdown();
    router = undefined;
    const source = `
      import { readFile } from "node:fs/promises";
      import { TokenStatsCollector } from "./src/router/stats/TokenStatsCollector.ts";
      import { createModelRuntime } from "./src/model/ModelRuntime.ts";
      import { createRouterRuntime } from "./src/router/index.ts";
      import { createRouterModelInvokerPort } from "./src/agent/modules/llm/routerModelInvokerAdapter.ts";
      import { JsonlInvocationLogSink } from "./src/storage/invocationStorage.ts";
      const config = JSON.parse(process.argv[1]);
      const path = process.argv[2];
      const before = await readFile(path, "utf8");
      const input = JSON.parse(process.env.C_STATS_SETTLEMENT_INPUT || "null");
      let router;
      let fetchCalls = 0, stageCalls = 0, appendCalls = 0;
      if (input) router = createRouterRuntime(input.routerConfig, { modelRuntime: createModelRuntime(input.modelConfig, {
        fetch: async () => { fetchCalls++; throw Error("cold settlement query must not send"); },
      }) });
      const stats = router?.stats ?? new TokenStatsCollector(config);
      try {
        let queries;
        if (input) {
          const receiptBefore = await readFile(input.receiptPath, "utf8");
          const sink = new JsonlInvocationLogSink({ root: input.storageRoot });
          const context = { ...input.context, invocationLogSink: {
            stage(record) { stageCalls++; return sink.stage(record); },
            append(record) { appendCalls++; return sink.append(record); },
          } };
          const port = createRouterModelInvokerPort(router);
          const fresh = await port.prepare({ request: input.request, context });
          queries = [];
          for (const [kind, prepared] of [["serialized-original-prepared", input.prepared], ["fresh-prepared-same-request", fresh]]) {
            let error;
            try { await port.settleInvocation({ prepared, context }); }
            catch (failure) { error = failure.message; }
            queries.push({ kind, invocationId: context.invocationId, error });
          }
          if (receiptBefore !== await readFile(input.receiptPath, "utf8")) throw Error("cold query changed receipts");
        }
        console.log(JSON.stringify({ snapshot: stats.snapshot(), session: stats.sessionSnapshot(process.argv[3]),
          models: stats.modelUsageSnapshot(process.argv[3]), queries, fetchCalls, stageCalls, appendCalls,
          fileUnchanged: before === await readFile(path, "utf8") }));
      } finally { if (router) await router.shutdown(); else stats.dispose(); }
    `;
    const reader = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
      JSON.stringify(statsConfig), statsPath, sessionId], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, C_STATS_SETTLEMENT_INPUT: statsSettlementRestart ? JSON.stringify({
          modelConfig, routerConfig, storageRoot, receiptPath: path, request, prepared,
          context: { ...context, invocationLogSink: undefined },
        }) : "null" } });
    let output = "";
    let error = "";
    let timer;
    const readerExit = new Promise((resolve, reject) => {
      reader.once("error", reject);
      reader.once("close", resolve);
      timer = setTimeout(() => { reader.kill("SIGKILL"); reject(Error("stats cold reader timed out")); }, 60_000);
    });
    reader.stdout.on("data", chunk => { output += String(chunk); });
    reader.stderr.on("data", chunk => { error += String(chunk); });
    try { assert.equal(await readerExit, 0, error); }
    finally {
      clearTimeout(timer);
      if (reader.exitCode === null && reader.signalCode === null) {
        const closed = new Promise(resolve => reader.once("close", resolve));
        reader.kill("SIGKILL");
        await closed;
      }
    }
    const reopened = JSON.parse(output);
    assert.deepEqual(reopened.snapshot, snapshot);
    assert.deepEqual(reopened.session, session);
    assert.deepEqual(reopened.models, models);
    assert.equal(reopened.fileUnchanged, true);
    if (statsSettlementRestart) {
      assert.equal(reopened.queries.length, 2);
      for (const query of reopened.queries) assert.equal(query.error, "Model invocation must be closed before settlement.");
      assert.equal(reopened.fetchCalls, 0);
      assert.equal(reopened.stageCalls, 0);
      assert.equal(reopened.appendCalls, 0);
      assert.equal(await readFile(path, "utf8"), receiptText);
    }
    assert.equal(await readFile(statsPath, "utf8"), before);
    statsEvidence = { records, snapshot, session, models, reopened,
      actualProviderPosts: upstreamCalls.length,
      ...(responsesContinuation ? { wrapperVisibleTokens: totalWireTokens,
        runtimeDeliveredTokens: events.filter(event => event.type === "usage").reduce((sum, event) => sum + event.usage.totalTokens, 0),
        firstTerminalUsageWithheldTokens: totalWireTokens - models[0].totalTokens }
        : { reportedTokens: reportedUsageEvidence.totalReportedTokens,
          omittedReportedTokens: reportedUsageEvidence.omittedReportedTokens }),
      persistedTokens: models[0].totalTokens,
      limitation: "native persisted statistics projection, not a recovered ModelInvoker settlement or provider billed cost" };
  }
  const summary = {
    correlationEvidence,
    provider: "audit/Qwen3.5-27B",
    deadlineEvidence: deadlineRetry ? { operationDeadline: context.operationDeadline, hasHostSignal: deadlineRetrySignal,
      hostSignalAborted: controller.signal.aborted, completedAt: new Date().toISOString(), streamError,
      upstreamResponses: upstreamCalls.map(call => ({ status: call.status, usage: call.usage,
        startedAfterDeadlineMs: call.startedAt - deadlineAt,
        observedAfterDeadlineMs: call.observedAt - deadlineAt })),
      repeatedSettlementEqual: true,
      limitation: "source Router/Model port; first real response withheld then controlled fetch failure after deadline, not natural fault, Gateway outer deadline or billed cost" } : undefined,
    reportedUsageEvidence,
    statsEvidence,
    requestRetryEvidence,
    fetchCalls,
    eventTypes: events.map(event => event.type),
    routerSettlement: {
      invocationId: accounting.invocationId,
      coverage: accounting.coverage,
      attemptCount: accounting.attempts.length,
      attempts: accounting.attempts.map(attempt => ({
        attemptId: attempt.attemptId,
        provider: attempt.provider,
        model: attempt.model,
        status: attempt.status,
        usage: attempt.usage ?? null,
        usageSource: attempt.usageSource,
        costUsd: attempt.costUsd ?? null,
        costSource: attempt.costSource,
      })),
      knownCostUsd: accounting.knownCostUsd,
    },
    durableReceipts: receiptSummary,
    requestLogIdCount: new Set(receipts.map(receipt => receipt.requestLogId)).size,
    rawReceiptAccountingPresent: receipts.some(receipt => ["usage", "nativeCost", "costUsd", "settlementId"].some(key => receipt[key] !== undefined)),
  };
  console.log(JSON.stringify(summary, null, 2));

  assert.equal(fetchCalls, deadlineRetrySignal ? 1 : 2);
  assert.equal(accounting.attempts.length, 1);
  assert.equal(accounting.coverage, "attempts");
  assert.equal(receipts.length, deadlineRetrySignal ? 1 : 2);
  assert.equal(new Set(receipts.map(receipt => receipt.requestLogId)).size, deadlineRetrySignal ? 1 : 2);
  assert.equal(receipts[0]?.outcome, deadlineRetrySignal ? "aborted" : nonstreamRequestRetry ? "transport_error" : "incomplete");
  assert.equal(receipts[0]?.responseComplete, false);
  if (deadlineRetrySignal) {
    assert.equal(controller.signal.aborted, true);
    assert.equal(upstreamCalls.length, 1);
    assert.equal(accounting.attempts[0].status, "cancelled");
    assert.ok(upstreamCalls[0].startedAt < deadlineAt);
    assert.ok(upstreamCalls[0].observedAt < deadlineAt);
  } else {
    assert.equal(receipts[1]?.outcome, "success");
    assert.equal(receipts[1]?.responseComplete, true);
    if (deadlineRetry) {
      assert.ok(upstreamCalls[0].startedAt < deadlineAt);
      assert.ok(upstreamCalls[1].startedAt > deadlineAt);
    }
  }
  assert.equal(summary.rawReceiptAccountingPresent, false);
  await router?.shutdown();
  router = undefined;
} finally {
  if (deadlineTimer) clearTimeout(deadlineTimer);
  await router?.shutdown();
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
    ssh.kill("SIGTERM");
    const timer = setTimeout(() => ssh.kill("SIGKILL"), 2_000);
    try { await sshExit; } finally { clearTimeout(timer); }
  }
  await rm(root, { recursive: true, force: true });
}
