import assert from "node:assert/strict";
import { createServer } from "node:net";
import { access, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const loopStageError = process.argv.includes("--loop-stage-error");
const stageError = process.argv.includes("--stage-error") || loopStageError;
const appendError = process.argv.includes("--append-error");
const loopPreAbort = process.argv.includes("--loop-pre-abort");
const preAbort = process.argv.includes("--pre-abort") || loopPreAbort;
const loopMode = loopPreAbort || loopStageError;
const hookCostLimit = process.argv.includes("--hook-cost-limit");
assert.ok(!hookCostLimit || loopStageError, "Hook cost limit requires --loop-stage-error");
const costLimitArgument = process.argv.find(argument => argument.startsWith("--hook-cost-limit-usd="));
const costLimitUsd = costLimitArgument ? Number(costLimitArgument.split("=")[1]) : 0.000001;
assert.ok(Number.isFinite(costLimitUsd) && costLimitUsd >= 0, "Cost limit must be nonnegative and finite");
assert.ok(!costLimitArgument || hookCostLimit, "Cost limit value requires --hook-cost-limit");
assert.ok([stageError, appendError, preAbort].filter(Boolean).length <= 1, "Choose one failure mode");
const root = await mkdtemp(join(tmpdir(), "c-real-router-settlement-barrier-"));
let ssh;
let sshExit;
let router;
let lifecycleRuntime;
let releaseAppend;
const originalConsoleError = console.error;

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
    ssh.once("close", resolve);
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
  let providerFetchCalls = 0;
  const modelRuntime = createModelRuntime(modelConfig, { fetch: (...args) => { providerFetchCalls += 1; return fetch(...args); } });
  router = createRouterRuntime({
    enabled: true,
    scenarios: { default: { id: "audit/Qwen3.5-27B", provider: "audit", model: "Qwen3.5-27B" } },
    fallback: { default: [], maxFallbacks: 0 },
    transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 },
    stats: { enabled: false },
  }, { modelRuntime });
  const nativeAttempts = [];
  const portAdapter = createRouterModelInvokerPort(preAbort || loopStageError ? {
    ...router,
    execute(decision, request, context) {
      return router.execute(decision, request, { ...context, onAttemptAccounting(attempt) {
        nativeAttempts.push(structuredClone(attempt));
        context.onAttemptAccounting?.(attempt);
      } });
    },
  } : router);
  const storageRoot = join(root, "storage");
  if (stageError) await writeFile(storageRoot, "storage root is deliberately a file");
  const rawSink = new JsonlInvocationLogSink({ root: storageRoot });
  const receiptPath = invocationLogPath({ root: storageRoot }, "c-router-barrier-workspace", "c-router-barrier-session");
  let appendStarted = false;
  const appendGate = new Promise(resolve => { releaseAppend = resolve; });
  const counts = { stage: 0, append: 0 };
  let stagedRecord;
  let terminalRecord;
  let rawAppendError;
  let notifyDiagnostic;
  const diagnosticReady = new Promise(resolve => { notifyDiagnostic = resolve; });
  const diagnostics = [];
  console.error = (...args) => {
    if (String(args[0]).startsWith("[PilotDeck] failed to persist model invocation audit")) {
      diagnostics.push(args.map(String));
      notifyDiagnostic();
    } else originalConsoleError(...args);
  };
  const delayedSink = {
    stage(record) {
      counts.stage += 1;
      stagedRecord = structuredClone(record);
      rawSink.stage(record);
      if (appendError) mkdirSync(receiptPath);
    },
    async append(record) {
      counts.append += 1;
      terminalRecord = structuredClone(record);
      appendStarted = true;
      if (!appendError) await appendGate;
      try { await rawSink.append(record); }
      catch (error) { rawAppendError = { code: error.code, message: error.message }; throw error; }
    },
  };
  const context = {
    sessionId: "c-router-barrier-session",
    turnId: "turn",
    runId: "run",
    invocationId: "c-router-barrier:model:1",
    workspaceId: "c-router-barrier-workspace",
    invocationLogSink: delayedSink,
    modelOverride: { provider: "audit", model: "Qwen3.5-27B" },
  };
  const abortController = new AbortController();
  if (preAbort) context.abortSignal = abortController.signal;
  const request = {
    provider: "audit", model: "Qwen3.5-27B", stream: true, maxOutputTokens: 32,
    messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_ROUTER_BARRIER_OK." }] }],
  };

  const prepared = loopMode ? undefined : await portAdapter.prepare({ request, context });
  const events = [];
  if (loopMode) {
    const { AgentLoop } = await import("../../../../src/agent/loop/AgentLoop.ts");
    const { createSidecarAgentTurnCapabilities } = await import("../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts");
    const { createDefaultPermissionContext } = await import("../../../../src/permission/index.ts");
    const observedSettlements = [];
    const hookCalls = [];
    const lifecycleCalls = [];
    const hookAccounting = [];
    const lifecycleAccounting = [];
    const callbackInputs = [];
    const unitEvents = [];
    let streamEntries = 0;
    const plugin = { id: "c-pre-abort-observer", apiVersion: 2, create: () => ({ hooks: {
      afterModel: view => { hookCalls.push("afterModel"); hookAccounting.push({ stage: "afterModel", accounting: structuredClone(view.accounting) }); return {}; },
      afterInvocation: view => { hookCalls.push("afterInvocation"); hookAccounting.push({ stage: "afterInvocation", accounting: structuredClone(view.accounting) }); return {}; },
    } }) };
    const config = { provider: "audit", model: "Qwen3.5-27B", cwd: root, permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: root, mode: "default" }),
      agentLoop: { plugins: [{ id: plugin.id }] } };
    const model = { ...portAdapter,
      stream(input) {
        streamEntries += 1;
        if (loopPreAbort) abortController.abort(new Error("C audit cancelled at Loop model port entry before Router consumption"));
        return portAdapter.stream(input);
      },
      async settleInvocation(input) {
        const settlement = await portAdapter.settleInvocation(input);
        observedSettlements.push(structuredClone(settlement));
        return settlement;
      },
    };
    if (hookCostLimit) {
      const { HookRuntime } = await import("../../../../src/extension/hooks/execution/HookRuntime.ts");
      const { LifecycleRuntime } = await import("../../../../src/lifecycle/index.ts");
      const hooks = new HookRuntime({ PostModelInvocation: [{ hooks: [{ type: "callback", name: "c-audit-cost-limit" }] }] });
      hooks.getCallbackExecutor().register("c-audit-cost-limit", async ({ hookInput }) => {
        callbackInputs.push(structuredClone(hookInput));
        return JSON.stringify(hookInput.accounting?.knownCostUsd > costLimitUsd
          ? { continue: false, stopReason: "C_AUDIT_ESTIMATED_COST_LIMIT" } : {});
      });
      lifecycleRuntime = new LifecycleRuntime(hooks);
    }
    const capabilities = createSidecarAgentTurnCapabilities(config, {
      ports: { model, toolExecution: { list: () => [], executeAll: async () => [] } },
      context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
        systemPromptParts: [], diagnostics: [], boundaries: [] }) },
      lifecycle: { async dispatch(input) {
        lifecycleCalls.push(input.event);
        if (input.event === "PostModelInvocation") lifecycleAccounting.push(structuredClone(input.payload.accounting));
        if (lifecycleRuntime) return lifecycleRuntime.dispatch(input);
        return { effects: [], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] };
      } },
    });
    const loop = new AgentLoop(config, capabilities, [plugin]);
    const unsubscribe = loop.subscribeUnitEvents(event => unitEvents.push(structuredClone(event)));
    const iterator = loop.run({ turn: { sessionId: context.sessionId, turnId: context.turnId, messages: request.messages },
      execution: { workspaceId: context.workspaceId, abortSignal: abortController.signal },
      host: { invocationLogSink: delayedSink } });
    let result;
    try {
      while (true) {
        const next = await iterator.next();
        if (next.done) { result = next.value; break; }
        events.push(next.value);
      }
    } finally { unsubscribe(); }
    assert.equal(streamEntries, 1);
    assert.equal(providerFetchCalls, 0);
    assert.equal(observedSettlements.length, 1);
    assert.ok(observedSettlements[0].knownCostUsd > 0);
    assert.deepEqual(result.result.usage, {});
    const afterModelUnits = unitEvents.filter(event => event.stage === "afterModel");
    if (loopPreAbort) {
      assert.deepEqual(counts, { stage: 0, append: 0 });
      assert.deepEqual(nativeAttempts, []);
      assert.deepEqual(hookCalls, []);
      assert.ok(!lifecycleCalls.includes("PostModelInvocation"));
      assert.equal(observedSettlements[0].coverage, "single_attempt_estimate");
      assert.equal(result.result.type, "aborted");
      assert.equal(afterModelUnits.length, 1);
      assert.equal(afterModelUnits[0].type, "skipped");
      assert.equal(afterModelUnits[0].reason, "cancelled");
    } else {
      const costLimitShouldBlock = hookCostLimit && observedSettlements[0].knownCostUsd > costLimitUsd;
      assert.deepEqual(counts, { stage: 1, append: 0 });
      assert.equal(nativeAttempts.length, 1);
      assert.deepEqual(hookCalls, costLimitShouldBlock ? ["afterModel"] : ["afterModel", "afterInvocation"]);
      assert.equal(lifecycleAccounting.length, 1);
      for (const entry of hookAccounting) assert.deepEqual(entry.accounting, observedSettlements[0]);
      assert.deepEqual(lifecycleAccounting[0], observedSettlements[0]);
      assert.equal(observedSettlements[0].coverage, "attempts");
      assert.equal(observedSettlements[0].attempts[0].status, "failed");
      assert.equal(result.result.type, "error");
      if (hookCostLimit) {
        assert.equal(callbackInputs.length, 1);
        assert.deepEqual(callbackInputs[0].accounting, observedSettlements[0]);
        assert.equal(callbackInputs[0].hookEventName, "PostModelInvocation");
      }
      if (costLimitShouldBlock) {
        assert.equal(result.result.stopReason, "tool_error");
        assert.equal(result.result.errors[0].message, "C_AUDIT_ESTIMATED_COST_LIMIT");
        assert.ok(!lifecycleCalls.includes("StopFailure"));
      } else assert.ok(/ENOTDIR/.test(JSON.stringify(result.result.errors)));
    }
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    console.log(JSON.stringify({ mode: loopPreAbort ? "loop-pre-abort" : "loop-stage-error", providerReady: true, streamEntries, providerFetchCalls, counts,
      nativeAttempts, observedSettlements, hookCalls, lifecycleCalls, hookAccounting, lifecycleAccounting,
      hookCostLimit, costLimitUsd: hookCostLimit ? costLimitUsd : undefined, callbackInputs,
      requestLogId: stagedRecord?.requestLogId,
      afterModelUnits,
      eventTypes: events.map(event => event.type), turnResult: result.result }, null, 2));
  } else if (preAbort) {
    abortController.abort(new Error("C audit cancelled before stream consumption"));
    let failure;
    try { for await (const event of portAdapter.stream({ prepared, context })) events.push(event); }
    catch (error) { failure = { code: error.code, message: error.message }; }
    const accounting = await portAdapter.settleInvocation({ prepared, context });
    const repeatedAccounting = await portAdapter.settleInvocation({ prepared, context });
    assert.deepEqual(repeatedAccounting, accounting);
    assert.equal(providerFetchCalls, 0);
    assert.deepEqual(counts, { stage: 0, append: 0 });
    assert.deepEqual(nativeAttempts, []);
    assert.equal(failure, undefined);
    assert.deepEqual(events, []);
    assert.equal(accounting.coverage, "single_attempt_estimate");
    assert.equal(accounting.attempts.length, 1);
    assert.equal(accounting.attempts[0].status, "cancelled");
    assert.equal(accounting.attempts[0].usageSource, "estimated");
    assert.equal(accounting.attempts[0].costSource, "compatibility_estimate");
    assert.ok(accounting.attempts[0].usage.inputTokens > 0);
    assert.ok(accounting.knownCostUsd > 0);
    let storageRootExists = true;
    try { await access(storageRoot); } catch (error) {
      if (error.code !== "ENOENT") throw error;
      storageRootExists = false;
    }
    assert.equal(storageRootExists, false);
    console.log(JSON.stringify({ mode: "pre-abort", providerReady: true, abortBeforeStream: abortController.signal.aborted,
      providerFetchCalls, counts, nativeAttempts, failure: failure ?? null, eventTypes: events.map(event => event.type),
      settlement: accounting, repeatedSettlementEqual: true, storageRootExists, diagnostics }, null, 2));
  } else if (stageError) {
    let failure;
    try { for await (const event of portAdapter.stream({ prepared, context })) events.push(event); }
    catch (error) { failure = { code: error.code, message: error.message }; }
    const errorEvents = events.filter(event => event.type === "error");
    assert.ok(failure || errorEvents.length > 0);
    assert.equal(providerFetchCalls, 0);
    assert.deepEqual(counts, { stage: 1, append: 0 });
    assert.ok(/ENOTDIR|EEXIST/.test(JSON.stringify({ failure, errorEvents })));
    const accounting = await portAdapter.settleInvocation({ prepared, context });
    const repeatedAccounting = await portAdapter.settleInvocation({ prepared, context });
    assert.deepEqual(repeatedAccounting, accounting);
    assert.equal(accounting.coverage, "attempts");
    assert.equal(accounting.attempts.length, 1);
    assert.equal(accounting.attempts[0].status, "failed");
    assert.equal(accounting.attempts[0].usageSource, "estimated");
    assert.equal(accounting.attempts[0].costSource, "built_in_estimate");
    assert.ok(accounting.attempts[0].usage.inputTokens > 0);
    assert.ok(accounting.knownCostUsd > 0);
    assert.equal(providerFetchCalls, 0);
    console.log(JSON.stringify({ mode: "stage-error", providerReady: true, providerFetchCalls, counts,
      failure: failure ?? null, errorEvents, eventTypes: events.map(event => event.type), diagnostics,
      settlement: accounting, repeatedSettlementEqual: true,
      storageRootKind: "regular file; actual raw sink stage error", requestLogId: stagedRecord.requestLogId }, null, 2));
  } else {
  for await (const event of portAdapter.stream({ prepared, context })) events.push(event);
  if (appendError) {
    let timer;
    try {
      await Promise.race([diagnosticReady, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("append failure diagnostic not emitted")), 5_000);
      })]);
    } finally { clearTimeout(timer); }
    const accounting = await portAdapter.settleInvocation({ prepared, context });
    const pendingDir = join(dirname(receiptPath), ".pending");
    const pendingNames = await readdir(pendingDir);
    assert.equal(pendingNames.length, 1);
    const pending = JSON.parse(await readFile(join(pendingDir, pendingNames[0]), "utf8"));
    assert.equal(rawAppendError.code, "EISDIR");
    assert.equal(providerFetchCalls, 1);
    assert.deepEqual(counts, { stage: 1, append: 1 });
    assert.equal(terminalRecord.outcome, "success");
    assert.equal(terminalRecord.responseComplete, true);
    assert.equal(pending.requestLogId, terminalRecord.requestLogId);
    assert.equal(pending.responseComplete, false);
    assert.equal(diagnostics.length, 1);
    assert.ok(diagnostics[0][0].includes(`requestLogId=${pending.requestLogId}`));
    assert.ok(diagnostics[0][0].includes("run=run turn=turn"));
    assert.equal(accounting.attempts.length, 1);
    assert.equal(accounting.attempts[0].status, "completed");
    console.log(JSON.stringify({ mode: "append-error", provider: "audit/Qwen3.5-27B", providerFetchCalls, counts,
      rawAppendError, diagnostics,
      terminal: { requestLogId: terminalRecord.requestLogId, logicalCallId: terminalRecord.logicalCallId,
        outcome: terminalRecord.outcome, responseComplete: terminalRecord.responseComplete },
      pending: { requestLogId: pending.requestLogId, logicalCallId: pending.logicalCallId, responseComplete: pending.responseComplete },
      receiptPathKind: "directory; no JSONL receipt", settlement: accounting,
      eventTypes: events.map(event => event.type) }, null, 2));
  } else {
  for (let attempt = 0; attempt < 30 && !appendStarted; attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.equal(appendStarted, true);
  let receiptBeforeRelease = true;
  try { await access(receiptPath); } catch { receiptBeforeRelease = false; }

  const settlementStartedAt = Date.now();
  const accounting = await portAdapter.settleInvocation({ prepared, context });
  const settlementElapsedMs = Date.now() - settlementStartedAt;
  let receiptAfterSettlement = true;
  try { await access(receiptPath); } catch { receiptAfterSettlement = false; }

  releaseAppend();
  for (let attempt = 0; attempt < 50 && !receiptAfterSettlement; attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 10));
    try { await access(receiptPath); receiptAfterSettlement = true; } catch {}
  }
  const receipts = receiptAfterSettlement
    ? (await readFile(receiptPath, "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line))
    : [];
  const summary = {
    provider: "audit/Qwen3.5-27B",
    eventTypes: events.map(event => event.type),
    appendStarted,
    receiptBeforeRelease,
    settlementReturnedBeforeRelease: !receiptBeforeRelease,
    settlementElapsedMs,
    receiptAfterSettlement,
    receiptCount: receipts.length,
    settlement: {
      invocationId: accounting.invocationId,
      attemptCount: accounting.attempts.length,
      knownCostUsd: accounting.knownCostUsd,
      usageSources: accounting.attempts.map(attempt => attempt.usageSource),
      costSources: accounting.attempts.map(attempt => attempt.costSource),
    },
  };
  console.log(JSON.stringify(summary, null, 2));

  assert.equal(receiptBeforeRelease, false);
  assert.equal(summary.settlementReturnedBeforeRelease, true);
  assert.equal(accounting.attempts.length, 1);
  assert.equal(receiptAfterSettlement, true);
  assert.equal(receipts.length, 1);
  }
  }
} finally {
  console.error = originalConsoleError;
  releaseAppend?.();
  await lifecycleRuntime?.dispose();
  await router?.shutdown();
  if (ssh && ssh.exitCode === null) {
    ssh.kill("SIGTERM");
    const timer = setTimeout(() => ssh.kill("SIGKILL"), 2_000);
    try { await sshExit; } finally { clearTimeout(timer); }
  }
  await rm(root, { recursive: true, force: true });
}
