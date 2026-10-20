import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AgentLoopSidecarServer } from "../../../../src/agent/modules/transport/agentLoopSidecarServer.ts";
import { AgentLoopSidecarTcpServer } from "../../../../src/agent/modules/transport/tcpAgentLoopSidecarServer.ts";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.ts";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts";
import { createAgentLoopSidecarRuntimeFactory } from "../../../../src/agent/modules/transport/agentLoopSidecarClient.ts";
import { createSidecarModuleComposition } from "../../../../src/agent/modules/transport/sidecarHostModulePorts.ts";
import { createDefaultPermissionContext } from "../../../../src/permission/index.ts";
import { createHostModelInvokerPort } from "../../../../src/agent/modules/llm/hostModelInvokerPort.ts";
import { createHostModelBudgetPort } from "../../../../src/agent/modules/budget/hostModelBudgetPort.ts";

const realProvider = process.argv.includes("--real-provider");
const cleanupError = process.argv.includes("--cleanup-error");
const stdioMode = process.argv.includes("--stdio");
const settlementIdentity = process.argv.includes("--settlement-identity");
const expiredExecuteDeadline = process.argv.includes("--expired-execute-deadline");
const runningDeadline = process.argv.includes("--running-deadline");
const hostDeadlineSignal = process.argv.includes("--host-deadline-signal");
const pendingRestartReader = process.argv.includes("--pending-restart-reader");
const budgetOwnerCancel = process.argv.includes("--budget-owner-cancel");
assert.ok(!budgetOwnerCancel || (realProvider && stdioMode && !cleanupError && !settlementIdentity && !expiredExecuteDeadline && !runningDeadline), "Budget owner cancel requires independent real-provider stdio mode");
assert.ok(!pendingRestartReader || hostDeadlineSignal, "Pending restart reader requires --host-deadline-signal");
assert.ok(!hostDeadlineSignal || runningDeadline, "Host deadline signal requires --running-deadline");
assert.ok(!runningDeadline || (realProvider && !cleanupError && !settlementIdentity && !expiredExecuteDeadline), "Running deadline requires only real provider");
assert.ok(!expiredExecuteDeadline || (realProvider && !cleanupError && !settlementIdentity), "Expired execute mode requires only real provider");
assert.ok(!settlementIdentity || (realProvider && !cleanupError), "--settlement-identity requires real provider without cleanup error");
assert.equal(cleanupError && !realProvider, false, "--cleanup-error requires --real-provider");
assert.equal(stdioMode && !realProvider, false, "--stdio requires --real-provider");
const transportName = stdioMode ? "stdio" : "TCP";
const report = event => stdioMode
  ? process.stderr.write(`C_CLOSE_AUDIT ${JSON.stringify(event)}\n`)
  : process.send(event);

const capabilities = { capabilitiesVersion: "2.0", agentLoopPlugins: 2,
  methods: [{ name: "execute", enabled: true, profiles: ["streaming"], ...(budgetOwnerCancel ? { cancel: true } : {}) },
    ...(budgetOwnerCancel ? [{ name: "cancel", enabled: true }] : [])] };

if (process.argv.includes("--pending-reader")) {
  const storageRoot = process.argv.find(arg => arg.startsWith("--storage-root=")).slice("--storage-root=".length);
  const receiptPath = process.argv.find(arg => arg.startsWith("--receipt-path=")).slice("--receipt-path=".length);
  const pendingDir = join(dirname(receiptPath), ".pending");
  const snapshot = async () => {
    const names = (await readdir(pendingDir)).sort();
    const pending = await Promise.all(names.map(name => readFile(join(pendingDir, name), "utf8")));
    const receipt = await readFile(receiptPath, "utf8").catch(error => {
      if (error.code === "ENOENT") return "";
      throw error;
    });
    return { names, pending, receipt };
  };
  const before = await snapshot();
  const { JsonlInvocationLogSink } = await import("../../../../src/storage/invocationStorage.ts");
  new JsonlInvocationLogSink({ root: storageRoot });
  const after = await snapshot();
  assert.deepEqual(after, before);
  assert.equal(after.names.length, 1);
  const record = JSON.parse(after.pending[0]);
  const responseKeys = Object.keys(record).filter(key => /^(responseBody|responseBytes|httpStatus)$/.test(key));
  const accountingKeys = Object.keys(record).filter(key => /usage|cost|settle/i.test(key));
  assert.deepEqual(responseKeys, []);
  assert.deepEqual(accountingKeys, []);
  assert.equal(record.responseComplete, false);
  assert.equal(record.startedAt, record.completedAt);
  assert.equal(after.receipt.trim(), "");
  console.log(JSON.stringify({ independentProcess: true, sinkConstructed: true, unchangedAfterConstruction: true,
    receiptCount: 0, pendingCount: after.names.length, requestLogId: record.requestLogId,
    logicalCallId: record.logicalCallId, requestBodyPresent: typeof record.requestBody === "string",
    outcome: record.outcome, responseComplete: record.responseComplete,
    startedAtEqualsCompletedAt: record.startedAt === record.completedAt, responseKeys, accountingKeys }));
} else if (process.argv.includes("--child")) {
  const server = new AgentLoopSidecarServer(({ request, callModule, abortSignal }) => ({
    input: {},
    loop: { async *run() {
      if (expiredExecuteDeadline) report({ type: "expired-execution-entered" });
      if (budgetOwnerCancel) {
        abortSignal.addEventListener("abort", () => report({ type: "budget-child-aborted", reason: abortSignal.reason }), { once: true });
        const budget = createHostModelBudgetPort(callModule, { runId: request.runId, operationId: request.operationId }, ["evaluate_request_budget"]);
        try {
          const snapshot = await budget.evaluateRequestBudget({ provider: "audit", model: "Qwen3.5-27B", maxOutputTokens: 32,
            messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_QWEN_BUDGET_ACCOUNTING_OK." }] }],
          }, { maxContextTokens: 32000, reservedOutputTokens: 32, signal: abortSignal });
          report({ type: "budget-child-snapshot", snapshot, aborted: abortSignal.aborted });
        } catch (error) {
          report({ type: "budget-child-error", code: error.code, message: error.message, aborted: abortSignal.aborted });
          throw error;
        }
      } else if (realProvider) {
        let observedCloseResponse;
        const model = createHostModelInvokerPort(async call => {
          const response = await callModule(call);
          if (call.payload.operation === "close_stream") {
            observedCloseResponse = response;
            report({ type: "close-response", response });
          }
          return response;
        }, {
          methods: ["prepare", "stream_next", "close_stream", "settle_invocation"],
        });
        const context = { runId: request.runId, operationId: request.operationId,
          sessionId: request.sessionId, turnId: request.turnId, invocationId: "tcp-real-model-call" };
        const canonical = { provider: "audit", model: "Qwen3.5-27B", stream: true, maxOutputTokens: 32,
          messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_TCP_CLOSE_OK." }] }] };
        const prepared = await model.prepare({ request: canonical, context });
        if (runningDeadline) {
          abortSignal.addEventListener("abort", () => report({ type: "running-deadline-aborted", reason: abortSignal.reason }), { once: true });
          try {
            for await (const event of model.stream({ prepared, context })) {}
          } catch (error) {
            report({ type: "running-deadline-stream-error", message: error.message });
            throw error;
          }
        } else if (settlementIdentity) {
          const modelEvents = [];
          for await (const event of model.stream({ prepared, context })) modelEvents.push(event);
          assert.ok(modelEvents.some(event => event.type === "text_delta"));
          const first = await model.settleInvocation({ prepared, context });
          const repeated = await model.settleInvocation({ prepared, context });
          const otherContext = { ...context, invocationId: `${context.invocationId}:different-call` };
          const other = await model.settleInvocation({ prepared, context: otherContext });
          assert.deepEqual(repeated, first);
          assert.deepEqual(other, first);
          assert.equal(first.invocationId, context.invocationId);
          assert.notEqual(other.invocationId, otherContext.invocationId);
          report({ type: "identity-settled", requestedInvocationIds: [context.invocationId, otherContext.invocationId],
            returnedInvocationIds: [first.invocationId, other.invocationId], sameInvocationRepeatedEqual: true,
            foreignSettlementAccepted: true, bill: other });
        } else {
        const iterator = model.stream({ prepared, context })[Symbol.asyncIterator]();
        let sawText = false;
        for (let pull = 0; pull < 100; pull += 1) {
          const next = await iterator.next();
          assert.equal(next.done, false);
          if (next.value.type === "text_delta") { sawText = true; break; }
        }
        assert.equal(sawText, true);
        report({ type: "close-requested" });
        await iterator.return();
        assert.equal(observedCloseResponse.ok, !cleanupError);
        if (cleanupError) assert.equal(observedCloseResponse.code, "C_AUDIT_CLEANUP_FAILURE");
        report({ type: "close-resolved" });
        const bill = await model.settleInvocation({ prepared, context });
        assert.equal(bill.attempts.length, 1);
        assert.equal(bill.attempts[0].status, "cancelled");
        report({ type: "model-settled", bill });
        }
      } else {
      const call = index => callModule({ module: "model", runId: request.runId,
        operationId: request.operationId, requestId: `close-${index}`,
        payload: { operation: "close_stream", preparationId: "same-preparation" } });
      const first = call(1);
      const second = call(2);
      await Promise.all([...server.streamDeliveryChains.values()]);
      report({ type: "both-issued", pendingCalls: server.pendingCalls.size, writesFlushed: true });
      const responses = await Promise.all([first, second]);
      assert.ok(responses.every(response => response.ok && response.payload.closed));
      report({ type: "both-resolved" });
      }
      return { messages: [], result: { type: "success", sessionId: request.sessionId,
        turnId: request.turnId, stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
        startedAt: "2026-10-18T00:00:00.000Z", completedAt: "2026-10-18T00:00:00.001Z" } };
    } },
  }), { capabilities });
  if (stdioMode) {
    await server.serve();
  } else {
  const tcp = new AgentLoopSidecarTcpServer(server);
  const address = await tcp.listen({ port: 0 });
  process.send({ type: "ready", address });
  process.on("message", async message => {
    if (message.type !== "stop") return;
    await tcp.close();
    process.disconnect();
  });
  }
} else {
  const childArgs = ["--import", "tsx", fileURLToPath(import.meta.url), "--child",
    ...(realProvider ? ["--real-provider"] : []), ...(cleanupError ? ["--cleanup-error"] : []),
    ...(stdioMode ? ["--stdio"] : [])];
  if (settlementIdentity) childArgs.push("--settlement-identity");
  if (expiredExecuteDeadline) childArgs.push("--expired-execute-deadline");
  if (runningDeadline) childArgs.push("--running-deadline");
  if (budgetOwnerCancel) childArgs.push("--budget-owner-cancel");
  let child;
  let exited;
  let stderr = "";
  const events = [];
  function observeChild(processHandle) {
    child = processHandle;
    let stderrTail = "";
    child.stderr.on("data", data => {
      stderr += String(data);
      if (!stdioMode) return;
      stderrTail += String(data);
      const lines = stderrTail.split("\n");
      stderrTail = lines.pop();
      for (const line of lines) {
        if (line.startsWith("C_CLOSE_AUDIT ")) events.push(JSON.parse(line.slice("C_CLOSE_AUDIT ".length)));
      }
    });
    child.on("message", message => { events.push(message); });
    exited = new Promise(resolve => {
      child.once("error", error => resolve({ error: error.message }));
      child.once("close", (code, signal) => resolve({ code, signal }));
    });
  }
  if (!stdioMode) {
    observeChild(spawn(process.execPath, childArgs, { stdio: ["ignore", "pipe", "pipe", "ipc"], env: process.env }));
    child.stdout.resume();
  }
  async function waitFor(predicate, label) {
    const deadline = Date.now() + (realProvider ? 60_000 : 15_000);
    while (Date.now() < deadline) {
      const result = predicate();
      if (result) return result;
      if (child) assert.equal(child.exitCode, null, `child exited before ${label}: ${stderr}`);
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error(`timeout: ${label}; ${stderr}`);
  }
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let running;
  let runFailure;
  let connection;
  let ssh;
  let sshExit;
  let storageRoot;
  let router;
  let hostDeadlineTimer;
  const hostDeadlineController = new AbortController();
  try {
    const ready = stdioMode ? undefined : await waitFor(() => events.find(event => event.type === "ready"), "TCP ready");
    const transportConnect = stdioMode
      ? createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath, args: childArgs,
        cwd: process.cwd(), env: process.env, killTimeoutMs: 1500 })
      : createTcpAgentLoopSidecarConnectionFactory(ready.address);
    const receivedCalls = [];
    const handlerCalls = [];
    let firstCleaned = false;
    let cleanupEntered = false;
    let providerFetchCalls = 0;
    let nativeSettlementQueries = 0;
    let heldText = false;
    let hostSignalAtText;
    let hostContext;
    let providerSignal;
    const bodyCounts = { readerCancel: 0, responseBytesRead: 0 };
    const wireFinals = [];
    const sinkCounts = { stage: 0, append: 0 };
    let model;
    let invocationLogSink;
    let receiptPath;
    let budget;
    let countSignal;
    let countEntered = false;
    let countSettled = false;
    const countTransport = [];
    const budgetSnapshots = [];
    const sentMessages = [];
    const budgetOwner = new AbortController();
    if (realProvider) {
      const reservation = createServer();
      await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
      const port = reservation.address().port;
      await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));
      let sshStderr = "";
      ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N",
        "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
      ssh.stderr.on("data", data => { sshStderr += String(data); });
      sshExit = new Promise(resolve => {
        ssh.once("error", error => resolve({ error: error.message }));
        ssh.once("close", resolve);
      });
      const base = `http://127.0.0.1:${port}/v1`;
      let reachable = false;
      for (let attempt = 0; attempt < 60; attempt += 1) {
        try {
          const response = await fetch(`${base}/models`, { signal: AbortSignal.timeout(2_000) });
          if (response.ok) { reachable = true; break; }
        } catch {}
        if (ssh.exitCode !== null) throw new Error(`ssh exited: ${sshStderr}`);
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.equal(reachable, true, sshStderr);
      const { parseModelConfig } = await import("../../../../src/model/config/parseModelConfig.ts");
      const { createModelRuntime } = await import("../../../../src/model/ModelRuntime.ts");
      const { createRouterRuntime } = await import("../../../../src/router/index.ts");
      const { createRouterModelInvokerPort } = await import("../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts");
      const { JsonlInvocationLogSink, invocationLogPath } = await import("../../../../src/storage/invocationStorage.ts");
      const config = parseModelConfig({ providers: { audit: {
        protocol: "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
        retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
        extraBody: { chat_template_kwargs: { enable_thinking: false } },
        models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
      } } });
      const runtime = createModelRuntime(config, { fetch: async (...args) => {
        providerFetchCalls += 1;
        providerSignal = args[1]?.signal;
        const response = await fetch(...args);
        if (runningDeadline && response.body) {
          const getReader = response.body.getReader.bind(response.body);
          response.body.getReader = (...readerArgs) => {
            const reader = getReader(...readerArgs);
            return {
              async read() {
                const result = await reader.read();
                bodyCounts.responseBytesRead += result.value?.byteLength ?? 0;
                return result;
              },
              cancel(reason) { bodyCounts.readerCancel += 1; return reader.cancel(reason); },
            };
          };
        }
        return response;
      } });
      router = createRouterRuntime({ enabled: true,
        scenarios: { default: { id: "audit/Qwen3.5-27B", provider: "audit", model: "Qwen3.5-27B" } },
        fallback: { default: [], maxFallbacks: 0 },
        transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
        zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: false },
      }, { modelRuntime: runtime });
      const adapter = createRouterModelInvokerPort(router);
      model = runningDeadline ? { ...adapter, async *stream(input) {
        hostContext = input.context;
        try {
          for await (const event of adapter.stream(input)) {
            if (!heldText && event.type === "text_delta") {
              heldText = true;
              hostSignalAtText = input.context.abortSignal?.aborted ?? null;
              await gate;
            }
            yield event;
          }
        } finally { firstCleaned = true; }
      } } : settlementIdentity || expiredExecuteDeadline ? { ...adapter, async settleInvocation(input) {
        nativeSettlementQueries += 1;
        return adapter.settleInvocation(input);
      } } : { ...adapter, async *stream(input) {
        const iterator = adapter.stream(input)[Symbol.asyncIterator]();
        try {
          while (true) {
            const next = await iterator.next();
            if (next.done) return;
            yield next.value;
          }
        } finally {
          cleanupEntered = true;
          await gate;
          if (iterator.return) {
            let next = await iterator.return();
            while (!next.done) next = await iterator.next();
          }
          firstCleaned = true;
          if (cleanupError) throw Object.assign(new Error("controlled post-drain cleanup failure"), { code: "C_AUDIT_CLEANUP_FAILURE" });
        }
      } };
      storageRoot = await mkdtemp(join(tmpdir(), "c-tcp-real-close-"));
      const sink = new JsonlInvocationLogSink({ root: storageRoot });
      invocationLogSink = { stage(record) { sinkCounts.stage += 1; sink.stage(record); },
        append(record) { sinkCounts.append += 1; return sink.append(record); } };
      receiptPath = invocationLogPath({ root: storageRoot }, "c-tcp-real-close", "c-close-serial");
      if (budgetOwnerCancel) {
        const { TokenAccountingRuntime } = await import("../../../../src/context/budget/TokenAccountingRuntime.ts");
        const countConfig = parseModelConfig({ providers: { audit: { ...config.providers.audit,
          protocol: "openai-responses", url: "https://api.openai.com/v1", apiKey: "not-used" } } });
        const accounting = new TokenAccountingRuntime({ modelConfig: countConfig, timeoutMs: 45000, cacheSize: 0,
          fetch: async (input, init) => {
            assert.equal(String(input), "https://api.openai.com/v1/responses/input_tokens");
            countSignal = init.signal;
            const response = await fetch(`${base}/responses/input_tokens`, init);
            countTransport.push({ requestedUrl: String(input), actualUrl: `${base}/responses/input_tokens`,
              status: response.status, responseText: await response.clone().text() });
            countEntered = true;
            await new Promise((resolve, reject) => {
              const abort = () => reject(new DOMException("Controlled count delivery aborted", "AbortError"));
              init.signal.addEventListener("abort", abort, { once: true });
              if (init.signal.aborted) abort();
              gate.then(resolve).finally(() => init.signal.removeEventListener("abort", abort));
            });
            return response;
          } });
        budget = { async evaluateRequestBudget(request, options) {
          try {
            const snapshot = await accounting.evaluateRequestBudget(request, options);
            budgetSnapshots.push({ snapshot, ownerAborted: options.signal?.aborted ?? null });
            return snapshot;
          } finally { countSettled = true; }
        } };
      }
    }
    const runner = createAgentLoopSidecarRuntimeFactory({
      connect: async input => {
        connection = await transportConnect(input);
        if (stdioMode) observeChild(connection.child);
        return { send: message => {
          if (budgetOwnerCancel && (message.method === "cancel" || message.kind === "response")) sentMessages.push(structuredClone(message));
          return connection.send(message);
        }, close: reason => connection.close(reason),
          async *receive() {
            for await (const message of connection.receive()) {
              if ((runningDeadline || budgetOwnerCancel) && (message.final || message.kind === "response")) wireFinals.push(structuredClone(message));
              if (message.method === "module_call") receivedCalls.push(settlementIdentity
                ? { operation: message.payload.operation, invocationId: message.payload.context?.invocationId,
                  messageId: message.messageId, requestId: message.requestId } : realProvider ? message.payload.operation : message.requestId);
              yield message;
            }
          } };
      },
      ...(realProvider ? {} : { moduleHandlers: { model: () => async call => {
        handlerCalls.push({ requestId: call.requestId, firstCleanedAtEntry: firstCleaned });
        if (call.requestId === "close-1") { await gate; firstCleaned = true; }
        return { closed: true };
      } } }),
    })({ config: { provider: "audit", model: "unused", cwd: process.cwd(), permissionMode: "default",
      agentLoop: { preset: "legacy" },
      permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) },
      sidecarModules: createSidecarModuleComposition({
        ...(budget ? { budget } : {}),
        model: model ?? { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
          async *stream() { throw new Error("fixture must not send a provider request"); } },
        toolExecution: { list: () => [], executeAll: async () => [] },
      }),
    });
    running = (async () => {
      const operationDeadline = runningDeadline ? new Date(Date.now() + 8_000).toISOString() : undefined;
      if (hostDeadlineSignal) hostDeadlineTimer = setTimeout(() => hostDeadlineController.abort({ code: "DEADLINE_EXCEEDED", message: "audit host deadline" }), Date.parse(operationDeadline) - Date.now());
      const iterator = runner.run({ turn: { sessionId: "c-close-serial", turnId: "turn", messages: [] },
        host: { invocationLogSink },
        execution: { workspaceId: "c-tcp-real-close", ...(budgetOwnerCancel ? { abortSignal: budgetOwner.signal } : {}), ...(hostDeadlineSignal ? { abortSignal: hostDeadlineController.signal } : {}), identity: { runId: "run", operationId: "operation",
          ...(expiredExecuteDeadline ? { operationDeadline: "2000-01-01T00:00:00.000Z" } : {}),
          ...(runningDeadline ? { operationDeadline } : {}) } } });
      while (true) {
        const next = await iterator.next();
        if (next.done) return next.value;
      }
    })();
    running.catch(error => { runFailure = error; });
    if (budgetOwnerCancel) {
      await waitFor(() => { if (runFailure) throw runFailure; return countEntered; }, "count response delivery gate");
      budgetOwner.abort("c-budget-owner-cancel");
      await waitFor(() => countSettled && events.some(event => event.type === "budget-child-aborted"), "host count settlement and child abort");
      let result;
      let failure;
      try { result = await running; } catch (error) { failure = { code: error.code, message: error.message }; }
      const beforeRelease = { ownerAborted: budgetOwner.signal.aborted, transportAborted: countSignal.aborted,
        countSettled, childEvents: structuredClone(events), result: result?.result, failure };
      assert.equal(countSignal.aborted, true);
      assert.equal(countTransport.length, 1);
      assert.equal(countTransport[0].status, 405);
      assert.equal(budgetSnapshots.length, 1);
      assert.equal(budgetSnapshots[0].snapshot.source, "local");
      assert.equal(budgetSnapshots[0].snapshot.exact, false);
      assert.equal(budgetSnapshots[0].snapshot.estimatorError, "Controlled count delivery aborted");
      assert.equal(result?.result.type, "aborted");
      assert.equal(failure, undefined);
      assert.equal(providerFetchCalls, 0);
      assert.deepEqual(sinkCounts, { stage: 0, append: 0 });
      assert.deepEqual(receivedCalls, ["evaluate_request_budget"]);
      assert.ok(sentMessages.some(message => message.method === "cancel"));
      assert.ok(wireFinals.some(message => message.kind === "response" && message.payload?.cancelled === true && message.ok));
      assert.ok(wireFinals.some(message => message.final && message.outcome === "cancelled"));
      assert.ok(events.some(event => event.type === "budget-child-error" && event.aborted));
      assert.equal(events.some(event => event.type === "budget-child-snapshot"), false);
      release();
      console.log(JSON.stringify({ mode: "budget-owner-cancel", transport: "real stdio child; production host budget port/dispatcher/accounting; fixture loop",
        countTransport, budgetSnapshots, beforeRelease, sentMessages, wireFinals,
        providerFetchCalls, sinkCounts, receivedCalls,
        scope: "Real count response completed before controlled delivery gate; no remote cancellation, AgentLoop compaction, Gateway or durable accounting acceptance" }, null, 2));
    } else if (runningDeadline) {
      await waitFor(() => heldText, "real provider text gate");
      const aborted = await waitFor(() => events.find(event => event.type === "running-deadline-aborted"), "active deadline abort");
      if (hostDeadlineSignal) await waitFor(() => hostDeadlineController.signal.aborted && bodyCounts.readerCancel > 0, "host deadline reader cancel");
      const beforeRelease = { heldText, firstCleaned, hostSignalAtText,
        hostSignalAfterDeadline: hostContext.abortSignal?.aborted ?? null,
        providerSignalAfterDeadline: providerSignal?.aborted ?? null,
        bodyCounts: { ...bodyCounts },
        operationDeadline: hostContext.operationDeadline,
        providerFetchCalls, sinkCounts: { ...sinkCounts }, childAbort: aborted };
      assert.equal(firstCleaned, false);
      assert.equal(beforeRelease.hostSignalAfterDeadline, hostDeadlineSignal ? true : null);
      assert.equal(beforeRelease.providerSignalAfterDeadline, false);
      assert.ok(bodyCounts.responseBytesRead > 0);
      assert.equal(bodyCounts.readerCancel > 0, hostDeadlineSignal);
      release();
      let result;
      let failure;
      try { result = await running; } catch (error) { failure = { code: error.code, message: error.message }; }
      assert.equal(firstCleaned, true);
      assert.equal(failure?.code, "AGENT_LOOP_RESULT_UNKNOWN");
      assert.equal(providerFetchCalls, 1);
      assert.deepEqual(sinkCounts, { stage: 1, append: 0 });
      if (hostDeadlineSignal) assert.ok(bodyCounts.readerCancel >= 2);
      const receipts = await readFile(receiptPath, "utf8").then(body => body.trim().split("\n").filter(Boolean).map(JSON.parse), error => {
        if (error.code === "ENOENT") return [];
        throw error;
      });
      const pendingDir = join(dirname(receiptPath), ".pending");
      const pendingNames = await readdir(pendingDir);
      assert.equal(receipts.length, 0);
      assert.equal(pendingNames.length, 1);
      const pending = pendingNames.length ? JSON.parse(await readFile(join(pendingDir, pendingNames[0]), "utf8")) : undefined;
      if (pending) {
        assert.equal(pending.logicalCallId, hostContext.invocationId);
        assert.equal(pending.responseComplete, false);
      }
      let restartedReader;
      if (pendingRestartReader) {
        const reader = spawn(process.execPath, ["--import", "tsx", fileURLToPath(import.meta.url),
          "--pending-reader", `--storage-root=${storageRoot}`, `--receipt-path=${receiptPath}`],
        { stdio: ["ignore", "pipe", "pipe"], env: process.env });
        let stdout = "";
        let readerStderr = "";
        const readerExit = new Promise(resolve => {
          reader.once("error", error => resolve({ error: error.message }));
          reader.once("close", (code, signal) => resolve({ code, signal }));
        });
        reader.stdout.on("data", data => { stdout += String(data); });
        reader.stderr.on("data", data => { readerStderr += String(data); });
        const timer = setTimeout(() => reader.kill("SIGKILL"), 15_000);
        let status;
        try { status = await readerExit; } finally { clearTimeout(timer); }
        assert.deepEqual(status, { code: 0, signal: null }, readerStderr);
        restartedReader = { ...JSON.parse(stdout.trim()), exit: status };
        assert.equal(restartedReader.requestLogId, pending.requestLogId);
        assert.ok(bodyCounts.responseBytesRead > 0);
      }
      console.log(JSON.stringify({ mode: "running-deadline", hostDeadlineSignal, transport: transportName, beforeRelease,
        restartedReader,
        afterRelease: { firstCleaned, providerFetchCalls, sinkCounts, bodyCounts, result, failure, wireFinals, receivedCalls,
          receiptCount: receipts.length, receipts: receipts.map(record => ({ requestLogId: record.requestLogId,
            logicalCallId: record.logicalCallId, outcome: record.outcome, responseComplete: record.responseComplete })),
          pendingCount: pendingNames.length, pending: pending ? { requestLogId: pending.requestLogId,
            logicalCallId: pending.logicalCallId, responseComplete: pending.responseComplete } : undefined } }, null, 2));
      assert.ok(wireFinals.some(message => message.outcome === "result_unknown" && message.code === "DEADLINE_EXCEEDED"));
    } else if (expiredExecuteDeadline) {
      const result = await running;
      assert.equal(result.result.type, "error");
      assert.equal(result.result.stopReason, "aborted_streaming");
      assert.equal(result.result.errors[0].details.sidecarCode, "DEADLINE_EXCEEDED");
      assert.equal(providerFetchCalls, 0);
      assert.equal(nativeSettlementQueries, 0);
      assert.deepEqual(sinkCounts, { stage: 0, append: 0 });
      assert.deepEqual(receivedCalls, []);
      assert.ok(!events.some(event => event.type === "expired-execution-entered"));
      console.log(JSON.stringify({ mode: "expired-execute-deadline", providerReady: true,
        transport: `real ${transportName} child; production execute deadline admission`,
        operationDeadline: "2000-01-01T00:00:00.000Z", providerFetchCalls, nativeSettlementQueries,
        sinkCounts, receivedCalls, fixtureExecutionEntered: false, result: result.result }, null, 2));
    } else if (settlementIdentity) {
      const result = await running;
      const settled = await waitFor(() => events.find(event => event.type === "identity-settled"), "identity settlement");
      assert.equal(result.result.type, "success");
      assert.equal(providerFetchCalls, 1);
      assert.equal(nativeSettlementQueries, 1);
      assert.deepEqual(sinkCounts, { stage: 1, append: 1 });
      const queries = receivedCalls.filter(call => call.operation === "settle_invocation");
      assert.equal(queries.length, 3);
      assert.equal(new Set(queries.map(call => call.messageId)).size, 3);
      assert.deepEqual(queries.map(call => call.invocationId), ["tcp-real-model-call", "tcp-real-model-call", "tcp-real-model-call:different-call"]);
      console.log(JSON.stringify({ mode: "settlement-identity", provider: "audit/Qwen3.5-27B",
        transport: `real ${transportName} child; production protocol/model port/dispatcher/router; fixture execution`,
        providerFetchCalls, sinkCounts, nativeSettlementQueries, queries, childObservation: settled,
        fixtureResult: result.result.type }, null, 2));
    } else if (realProvider) {
      await waitFor(() => {
        if (runFailure) throw runFailure;
        return cleanupEntered && events.some(event => event.type === "close-requested");
      }, "model cleanup gate");
      assert.equal(events.some(event => event.type === "close-resolved"), false);
      assert.equal(firstCleaned, false);
      const beforeRelease = { cleanupEntered, firstCleaned, childCloseResolved: false,
        receivedCalls: [...receivedCalls], providerFetchCalls, sinkCounts: { ...sinkCounts } };
      release();
      const result = await running;
      const settled = await waitFor(() => events.find(event => event.type === "model-settled"), "wire settlement");
      const closeResponse = await waitFor(() => events.find(event => event.type === "close-response"), "close response");
      assert.equal(closeResponse.response.ok, !cleanupError);
      if (cleanupError) assert.equal(closeResponse.response.code, "C_AUDIT_CLEANUP_FAILURE");
      assert.equal(result.result.type, "success");
      assert.equal(firstCleaned, true);
      assert.equal(providerFetchCalls, 1);
      assert.deepEqual(sinkCounts, { stage: 1, append: 0 });
      const receipts = await readFile(receiptPath, "utf8").then(body => body.trim().split("\n").filter(Boolean).map(JSON.parse), error => {
        if (error.code === "ENOENT") return [];
        throw error;
      });
      const pendingDir = join(dirname(receiptPath), ".pending");
      const pending = await readdir(pendingDir);
      assert.equal(receipts.length, 0);
      assert.equal(pending.length, 1);
      const pendingRecord = JSON.parse(await readFile(join(pendingDir, pending[0]), "utf8"));
      assert.equal(pendingRecord.responseComplete, false);
      assert.equal(pendingRecord.logicalCallId, settled.bill.invocationId);
      console.log(JSON.stringify({ mode: cleanupError ? "real-provider-cleanup-error" : "real-provider", provider: "audit/Qwen3.5-27B",
        transport: `real ${transportName} child; production model port/dispatcher/router/sink; fixture execution and controlled cleanup gate`,
        beforeRelease, afterRelease: { firstCleaned,
          closeResponse: closeResponse.response,
          childCloseResolved: events.some(event => event.type === "close-resolved"),
          settlement: settled.bill, receiptCount: receipts.length, pendingCount: pending.length,
          pendingRequestLogId: pendingRecord.requestLogId, pendingResponseComplete: pendingRecord.responseComplete,
          pendingLogicalCallId: pendingRecord.logicalCallId,
          providerFetchCalls, sinkCounts, receivedCalls, fixtureResult: result.result.type },
      }, null, 2));
    } else {
    const issued = await waitFor(() => {
      if (runFailure) throw runFailure;
      return events.find(event => event.type === "both-issued") && handlerCalls.length === 1;
    }, "first handler with two pending sidecar calls");
    assert.ok(issued);
    const pendingCalls = events.find(event => event.type === "both-issued").pendingCalls;
    assert.equal(pendingCalls, 2);
    assert.equal(events.find(event => event.type === "both-issued").writesFlushed, true);
    assert.deepEqual(receivedCalls, ["close-1"]);
    assert.equal(firstCleaned, false);
    const beforeRelease = { sidecarPendingCalls: pendingCalls, sidecarWritesFlushed: true, receivedCalls: [...receivedCalls],
      handlerCalls: structuredClone(handlerCalls), firstCleaned };
    release();
    const result = await running;
    await waitFor(() => events.find(event => event.type === "both-resolved"), "both responses");
    assert.equal(result.result.type, "success");
    assert.deepEqual(receivedCalls, ["close-1", "close-2"]);
    assert.deepEqual(handlerCalls.map(call => call.firstCleanedAtEntry), [false, true]);
    console.log(JSON.stringify({ transport: "real TCP child; production server/client; fixture execution/close handler",
      beforeRelease, afterRelease: { receivedCalls, handlerCalls, firstCleaned, result: result.result.type },
      providerRequests: 0, concurrentDispatcherCloseReproduced: false }, null, 2));
    }
    if (!stdioMode) child.send({ type: "stop" });
    assert.deepEqual(await exited, { code: 0, signal: null }, stderr);
  } finally {
    clearTimeout(hostDeadlineTimer);
    release();
    await connection?.close();
    if (child && child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await exited;
    await running?.catch(() => undefined);
    await router?.shutdown();
    if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
      ssh.kill("SIGTERM");
      const timer = setTimeout(() => ssh.kill("SIGKILL"), 2_000);
      try { await sshExit; } finally { clearTimeout(timer); }
    }
    if (storageRoot) await rm(storageRoot, { recursive: true, force: true });
  }
}
