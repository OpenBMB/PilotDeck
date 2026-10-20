import assert from "node:assert/strict";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-real-qwen-budget-accounting-"));
const responsesCountControl = process.argv.includes("--responses-count-route-control");
const budgetCancelControl = process.argv.includes("--responses-budget-cancel-control");
const budgetLoopControl = process.argv.includes("--responses-budget-loop-cancel-control");
assert.ok(!(responsesCountControl || budgetCancelControl || budgetLoopControl) || process.argv.slice(2).length === 1, "Responses budget controls are independent");
let ssh;

try {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));

  let sshStderr = "";
  ssh = spawn("ssh", [
    "-o", "BatchMode=yes",
    "-o", "ExitOnForwardFailure=yes",
    "-o", "ConnectTimeout=10",
    "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40",
  ], { stdio: ["ignore", "ignore", "pipe"] });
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
  const { actualInputTokensFromUsage, TokenAccountingRuntime } = await import("../../../../src/context/budget/TokenAccountingRuntime.ts");
  const config = parseModelConfig({ providers: { audit: {
    protocol: responsesCountControl || budgetCancelControl || budgetLoopControl ? "openai-responses" : "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    extraBody: { chat_template_kwargs: { enable_thinking: false } },
    models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
  } } });
  const request = {
    provider: "audit",
    model: "Qwen3.5-27B",
    maxOutputTokens: 32,
    messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_QWEN_BUDGET_ACCOUNTING_OK." }] }],
  };

  if (budgetCancelControl || budgetLoopControl) {
    const { createHostModelBudgetPort } = await import("../../../../src/agent/modules/budget/hostModelBudgetPort.ts");
    const { createSidecarDefaultModuleDispatcher } = await import("../../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts");
    const { createSidecarModuleComposition } = await import("../../../../src/agent/modules/transport/sidecarHostModulePorts.ts");
    const { HostSteerCommit } = await import("../../../../src/agent/modules/steer/HostSteerCommit.ts");
    const { HostToolCheckpoint } = await import("../../../../src/agent/modules/checkpoint/hostToolCheckpoint.ts");
    const { createDefaultPermissionContext } = await import("../../../../src/permission/index.ts");
    const controlConfig = parseModelConfig({ providers: { audit: {
      ...config.providers.audit, url: "https://api.openai.com/v1", apiKey: "not-used",
    } } });
    const observations = [];
    for (const mode of budgetLoopControl ? ["loop-owner"] : ["direct-consumer", "bridge-consumer", "bridge-owner"]) {
      const consumer = new AbortController(), owner = new AbortController();
      let enter, release, transportSignal, dispatcher;
      const entered = new Promise(resolve => { enter = resolve; });
      const gate = new Promise(resolve => { release = resolve; });
      const calls = [], transport = [];
      const accounting = new TokenAccountingRuntime({ modelConfig: controlConfig, timeoutMs: 45000, cacheSize: 0,
        fetch: async (input, init) => {
          assert.equal(String(input), "https://api.openai.com/v1/responses/input_tokens");
          transportSignal = init.signal;
          const response = await fetch(base + "/responses/input_tokens", init);
          transport.push({ requestedUrl: String(input), actualUrl: base + "/responses/input_tokens",
            status: response.status, responseText: await response.clone().text() });
          enter();
          await new Promise((resolve, reject) => {
            const abort = () => reject(new DOMException("Controlled count delivery aborted", "AbortError"));
            init.signal.addEventListener("abort", abort, { once: true });
            if (init.signal.aborted) abort();
            gate.then(resolve).finally(() => init.signal.removeEventListener("abort", abort));
          });
          return response;
        } });
      let evaluate = (input, options) => accounting.evaluateRequestBudget(input, options);
      let budgetPort;
      if (mode !== "direct-consumer") {
        dispatcher = createSidecarDefaultModuleDispatcher({
          config: { provider: "audit", model: "Qwen3.5-27B", cwd: root, permissionMode: "default",
            permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
          input: { turn: { sessionId: "c-budget-cancel", turnId: mode, messages: [] },
            execution: { abortSignal: owner.signal } },
          steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
          capabilityResultObserver: { onCapabilityResults: async () => {} }, planTodoHandler: async () => ({}),
          modules: createSidecarModuleComposition({
            model: { prepare() { throw Error("generation prohibited"); }, stream() { throw Error("generation prohibited"); } },
            budget: accounting, toolExecution: { list: () => [], executeAll: async () => [] },
          }),
        });
        const port = createHostModelBudgetPort(async call => {
          calls.push({ operation: call.payload.operation, hasAbortSignal: Boolean(call.abortSignal),
            optionsHasSignal: Object.hasOwn(call.payload.options, "signal") });
          const payload = await dispatcher.handlers.budget({ ...call, kind: "request", method: "module_call", messageId: mode });
          return { kind: "response", messageId: mode + "-response", inReplyTo: mode, ok: true, payload };
        }, { runId: mode, operationId: mode }, ["evaluate_request_budget"]);
        budgetPort = port;
        evaluate = (input, options) => port.evaluateRequestBudget(input, options);
      }
      let loopObservation;
      if (budgetLoopControl) {
        const { AgentLoop } = await import("../../../../src/agent/loop/AgentLoop.ts");
        const { createSidecarAgentTurnCapabilities } = await import("../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts");
        const { DefaultContextRuntime } = await import("../../../../src/context/DefaultContextRuntime.ts");
        const { TokenBudgetManager } = await import("../../../../src/context/budget/TokenBudgetManager.ts");
        const { AutoCompactionPolicy } = await import("../../../../src/context/compaction/AutoCompactionPolicy.ts");
        const tokenBudget = new TokenBudgetManager();
        const context = new DefaultContextRuntime({ tokenBudget,
          autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }), maxContextTokens: 32000 });
        const loopConfig = { agentLoop: { preset: "legacy" }, provider: "audit", model: "Qwen3.5-27B",
          cwd: root, permissionMode: "default", maxContextTokens: 32000, maxOutputTokens: 32,
          permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) };
        const counts = { prepare: 0, stream: 0, compaction: 0 };
        const snapshots = [], events = [];
        const loop = new AgentLoop(loopConfig, createSidecarAgentTurnCapabilities(loopConfig, {
          context: {
            prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
              systemPromptParts: [], diagnostics: [], boundaries: [] }),
            tryAutoCompact: async input => {
              counts.compaction++;
              const compact = await context.tryAutoCompact(input);
              snapshots.push({ type: compact.type, snapshot: compact.snapshot, ownerAborted: owner.signal.aborted });
              return compact;
            },
          },
          ports: { model: {
            prepare() { counts.prepare++; throw Error("generation prepare prohibited"); },
            async *stream() { counts.stream++; throw Error("generation stream prohibited"); },
          }, budget: budgetPort, toolExecution: { list: () => [], executeAll: async () => [] } },
        }));
        loopObservation = { counts, snapshots, events };
        evaluate = async () => {
          try {
            const iterator = loop.run({ turn: { sessionId: "c-budget-cancel", turnId: mode, messages: request.messages },
              execution: { abortSignal: owner.signal } });
            while (true) {
              const next = await iterator.next();
              if (next.done) {
                loopObservation.result = next.value.result;
                break;
              }
              events.push({ type: next.value.type, snapshot: next.value.snapshot });
            }
            assert.equal(loopObservation.result.type, "aborted");
            assert.equal(counts.prepare, 0); assert.equal(counts.stream, 0); assert.equal(counts.compaction, 1);
            assert.equal(snapshots.length, 1); assert.equal(snapshots[0].type, "skipped");
            return snapshots[0].snapshot;
          } finally { context.dispose(); }
        };
      }
      let settled = false;
      const pending = evaluate(request, { maxContextTokens: 32000, reservedOutputTokens: 32, signal: consumer.signal })
        .finally(() => { settled = true; });
      try {
        await Promise.race([entered, pending.then(() => { throw Error("count did not enter gate"); })]);
        if (mode === "bridge-owner" || mode === "loop-owner") owner.abort(); else consumer.abort();
        await new Promise(resolve => setTimeout(resolve, 30));
        const beforeRelease = { consumerAborted: consumer.signal.aborted, ownerAborted: owner.signal.aborted,
          transportAborted: transportSignal.aborted, settled };
        assert.equal(transportSignal.aborted, mode !== "bridge-consumer");
        assert.equal(settled, mode !== "bridge-consumer");
        release();
        const snapshot = await pending;
        assert.equal(snapshot.source, "local"); assert.equal(snapshot.exact, false);
        assert.equal(transport.length, 1); assert.equal(transport[0].status, 405);
        assert.equal(snapshot.estimatorError, mode === "bridge-consumer"
          ? "Provider token count failed with HTTP 405." : "Controlled count delivery aborted");
        observations.push({ mode, calls, transport, beforeRelease, returnedSnapshot: snapshot, loopObservation });
      } finally { release(); await Promise.allSettled([pending]); await dispatcher?.dispose(); }
    }
    console.log(JSON.stringify({ responsesBudgetCancelControl: { observations, modelGenerationRequests: 0,
      scope: "source host port/production dispatcher; real count response held by controlled wrapper after completion, no stdio or remote cancellation proof" } }, null, 2));
  } else if (responsesCountControl) {
    let compatibleFetches = 0;
    const compatible = new TokenAccountingRuntime({ modelConfig: config, fetch: async () => {
      compatibleFetches++;
      throw Error("compatible address should not enable provider count");
    } });
    const options = { maxContextTokens: 32000, reservedOutputTokens: 32 };
    const compatibleBudget = await compatible.evaluateRequestBudget(request, options);
    assert.equal(compatibleFetches, 0);
    assert.equal(compatibleBudget.source, "local");
    assert.equal(compatibleBudget.exact, false);
    const controlConfig = parseModelConfig({ providers: { audit: {
      ...config.providers.audit, url: "https://api.openai.com/v1", apiKey: "not-used",
    } } });
    const countRequests = [];
    const controlled = new TokenAccountingRuntime({ modelConfig: controlConfig, timeoutMs: 45000, cacheSize: 0,
      fetch: async (input, init) => {
        assert.equal(String(input), "https://api.openai.com/v1/responses/input_tokens");
        assert.equal(init.method, "POST");
        const actualUrl = base + "/responses/input_tokens";
        const body = JSON.parse(init.body);
        assert.equal(body.model, "Qwen3.5-27B");
        assert.equal(body.stream, undefined);
        assert.equal(body.max_output_tokens, undefined);
        const response = await fetch(actualUrl, init);
        const responseText = await response.clone().text();
        countRequests.push({ requestedUrl: String(input), actualUrl, method: init.method, body,
          status: response.status, responseText });
        return response;
      } });
    const controlledBudget = await controlled.evaluateRequestBudget(request, options);
    assert.equal(countRequests.length, 1);
    const response = countRequests[0];
    console.log(JSON.stringify({ responsesCountRouteControl: {
      scope: "official-origin selection exercised with explicit redirect to real Qwen compatible count endpoint; no official network request or generation",
      compatible: { budget: compatibleBudget, countFetches: compatibleFetches },
      controlled: { countRequests, budget: controlledBudget },
      modelGenerationRequests: 0,
    } }, null, 2));
    if (response.status !== 200) {
      assert.equal(controlledBudget.source, "local");
      assert.equal(controlledBudget.exact, false);
      assert.equal(controlledBudget.estimatorError, `Provider token count failed with HTTP ${response.status}.`);
      assert.equal(controlledBudget.tokens, compatibleBudget.tokens);
    } else {
      assert.equal(controlledBudget.source, "provider");
      assert.equal(controlledBudget.exact, true);
    }
  } else {
  const runtime = createModelRuntime(config);
  const result = await runtime.complete(request);
  const actualInputTokens = actualInputTokensFromUsage(result.usage);
  assert.equal(typeof actualInputTokens, "number");
  assert.equal(actualInputTokens > 0, true);

  const tokenCountRequests = [];
  const accounting = new TokenAccountingRuntime({
    modelConfig: config,
    fetch: async (input, init) => {
      tokenCountRequests.push({ url: String(input), method: init?.method ?? "GET" });
      return fetch(input, init);
    },
  });
  const localSnapshot = await accounting.evaluateRequestBudget(request, {
    maxContextTokens: 32_000,
    reservedOutputTokens: 32,
  });
  const calibratedSnapshot = await accounting.evaluateRequestBudget(request, {
    maxContextTokens: 32_000,
    reservedOutputTokens: 32,
    calibration: {
      provider: request.provider,
      model: request.model,
      actualInputTokens,
      estimatedInputTokens: localSnapshot.localEstimateTokens,
    },
  });

  const summary = {
    provider: "audit/Qwen3.5-27B",
    providerProtocol: config.providers.audit.protocol,
    resultUsage: result.usage ?? null,
    actualInputTokens,
    local: {
      source: localSnapshot.source,
      exact: localSnapshot.exact,
      tokens: localSnapshot.tokens,
      localEstimateTokens: localSnapshot.localEstimateTokens,
      usageTokens: localSnapshot.usageTokens ?? null,
    },
    calibrated: {
      source: calibratedSnapshot.source,
      exact: calibratedSnapshot.exact,
      tokens: calibratedSnapshot.tokens,
      localEstimateTokens: calibratedSnapshot.localEstimateTokens,
      calibrationActualInputTokens: calibratedSnapshot.calibrationActualInputTokens ?? null,
      calibrationEstimatedInputTokens: calibratedSnapshot.calibrationEstimatedInputTokens ?? null,
      usageTokens: calibratedSnapshot.usageTokens ?? null,
    },
    tokenCountRequests,
  };
  console.log(JSON.stringify(summary, null, 2));

  assert.equal(summary.providerProtocol, "openai");
  assert.equal(localSnapshot.source, "local");
  assert.equal(localSnapshot.exact, false);
  assert.equal(calibratedSnapshot.source, "calibrated");
  assert.equal(calibratedSnapshot.exact, false);
  assert.equal(calibratedSnapshot.calibrationActualInputTokens, actualInputTokens);
  assert.deepEqual(tokenCountRequests, []);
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
