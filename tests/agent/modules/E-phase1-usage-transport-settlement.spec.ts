import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createHostModelInvokerPort } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createHostModelBudgetPort } from "../../../src/agent/modules/budget/hostModelBudgetPort.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import type { ModelInvokerPort, ModuleCallRequest, ModuleResponse } from "../../../src/agent/modules/protocol.js";
import type { HostModelModuleClient } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import type { ModelInvocationAccounting, ModelInvocationIdentity, ModelInvocationSettlementPort } from "../../../src/model/protocol/accounting.js";
import {
  AgentLoopSidecarServer,
  AgentLoopSidecarTcpServer,
  createAgentLoopSidecarRuntimeFactory,
  createTcpAgentLoopSidecarConnectionFactory,
} from "../../../src/agent/modules/transport/index.js";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";

const identity: ModelInvocationIdentity = { sessionId: "s", turnId: "t", runId: "r", operationId: "op", invocationId: "inv" };
const request = { provider: "fixture", model: "local", messages: [] };

function dispatcherFixture(mode: "snapshot" | undefined, cancelled = false, query?: ModelInvokerPort["queryInvocationAccounting"]) {
  const sends = { prepare: 0, stream: 0, settle: 0 };
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const model: ModelInvokerPort = {
    ...(mode ? { usageMode: mode } : {}),
    ...(query ? { queryInvocationAccounting: query } : {}),
    async prepare({ request: prepared }) { sends.prepare++; return { request: prepared, provider: "fixture", model: "local" }; },
    async *stream({ context }) {
      sends.stream++;
      yield { type: "request_started", attemptId: "attempt-a", provider: "fixture", model: "local" } as const;
      yield { type: "usage", ...(mode ? { usageMode: mode, attemptId: "attempt-a" } : {}), usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12 } } as const;
      yield { type: "usage", ...(mode ? { usageMode: mode, attemptId: "attempt-a" } : {}), usage: { outputTokens: 3 } } as const;
      yield { type: "request_started", ...(mode ? { attemptId: "attempt-b" } : {}), provider: "fixture", model: "local" } as const;
      yield { type: "usage", ...(mode ? { usageMode: mode, attemptId: "attempt-b" } : {}), usage: { inputTokens: 4, outputTokens: 1, totalTokens: 5 } } as const;
      if (cancelled) { await gate; context.abortSignal?.throwIfAborted(); }
      yield { type: "message_end", finishReason: "stop" } as const;
    },
    async settleInvocation({ context }) { sends.settle++; return accounting(context.invocationId!, cancelled ? "cancelled" : "completed"); },
  };
  const dispatcher = createSidecarDefaultModuleDispatcher({
    config: { provider: "fixture", model: "local", cwd: process.cwd(), permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) },
    input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
    steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
    capabilityResultObserver: { onCapabilityResults: async () => undefined }, planTodoHandler: async () => ({}),
    modules: createSidecarModuleComposition({ model, toolExecution: { list: () => [], executeAll: async () => [] } }),
  });
  return { dispatcher, sends, release };
}

function accounting(invocationId: string, status: "completed" | "cancelled"): ModelInvocationAccounting {
  const attempts = [
    { attemptId: "attempt-a", provider: "fixture", model: "local", status, usage: { inputTokens: 10, outputTokens: 3, totalTokens: 12 }, usageSource: "provider" as const, costSource: "unknown" },
    { attemptId: "attempt-b", provider: "fixture", model: "local", status, usage: { inputTokens: 4, outputTokens: 1, totalTokens: 5 }, usageSource: "provider" as const, costSource: "unknown" },
  ];
  return { invocationId, coverage: "attempts", attempts, knownCostUsd: 0, completeness: { unknownUsageCount: 0, unknownCostCount: 2, legacyUnknownCount: 0 } };
}

const accountingFor = accounting;

async function drain<T extends { [Symbol.asyncIterator](): AsyncIterator<unknown> }>(source: T): Promise<void> {
  for await (const _event of source) { /* local transport */ }
}

function transport(dispatcher: ReturnType<typeof dispatcherFixture>["dispatcher"]): HostModelModuleClient {
  return async input => {
    const handler = dispatcher.handlers.model;
    if (!handler) throw new Error("fixture model handler unavailable");
    const payload = await handler({
      ...input,
      kind: "request",
      messageId: input.requestId,
      method: "module_call",
    } as ModuleCallRequest);
    return { kind: "response", messageId: "fixture-response", inReplyTo: input.requestId, ok: true, payload } as ModuleResponse;
  };
}

test("explicit snapshot transport settles two attempts once into JSONL and cold query does not resend", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-usage-transport-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "session.jsonl");
  const writer = new JsonlTranscriptWriter({ path });
  const recorder = new AgentSessionEventRecorder(writer);
  const settlementPort: ModelInvocationSettlementPort = {
    record: (nextIdentity, nextAccounting) => recorder.recordModelInvocationSettlement(nextIdentity, nextAccounting),
    query: nextIdentity => recorder.queryModelInvocationSettlement(nextIdentity),
  };
  const first = dispatcherFixture("snapshot");
  const call = transport(first.dispatcher);
  const methods = (first.dispatcher.manifest.hostModules.model as { methods: string[] }).methods;
  const host = createHostModelInvokerPort(call, { methods: methods as never, usageMode: "snapshot", settlementPort });
  const context = { ...identity };
  try {
    const prepared = await host.prepare({ request, context });
    await drain(host.stream({ prepared, context }));
    const settled = await host.settleInvocation!({ prepared, context });
    assert.ok(settled);
    assert.equal(settled.attempts.length, 2);
    assert.deepEqual(settled.attempts.map(attempt => attempt.usage), [
      { inputTokens: 10, outputTokens: 3, totalTokens: 12 },
      { inputTokens: 4, outputTokens: 1, totalTokens: 5 },
    ]);
    assert.equal(settled.knownCostUsd, 0);
    assert.equal((await recorder.queryModelInvocationSettlement(identity)).state, "settled");
    await host.settleInvocation!({ prepared, context });
    const entries = (await readFile(path, "utf8")).trim().split("\n").map(line => JSON.parse(line) as Record<string, unknown>);
    assert.equal(entries.filter(entry => (entry as { type?: string }).type === "model_invocation_settled").length, 1);
    assert.equal(first.sends.prepare, 1);
    assert.equal(first.sends.stream, 1);
    assert.equal(first.sends.settle, 1);
    await writer.close();
    await first.dispatcher.dispose();
    const coldWriter = new JsonlTranscriptWriter({ path });
    const coldRecorder = new AgentSessionEventRecorder(coldWriter);
    const coldDispatcher = dispatcherFixture(undefined);
    const coldHost = createHostModelInvokerPort(async () => { throw new Error("cold query must not send"); }, {
      settlementPort: {
        record: async () => { throw new Error("cold record must not send"); },
        query: identityValue => coldRecorder.queryModelInvocationSettlement(identityValue),
      },
    });
    try {
      assert.deepEqual(await coldHost.queryInvocationAccounting!(identity), await coldRecorder.queryModelInvocationSettlement(identity));
      assert.deepEqual(await coldHost.queryInvocationAccounting!({ ...identity, operationId: "missing" }), { state: "unknown" });
      assert.deepEqual(coldDispatcher.sends, { prepare: 0, stream: 0, settle: 0 });
    } finally { await coldDispatcher.dispatcher.dispose(); await coldWriter.close(); }
  } finally {
    await first.dispatcher.dispose().catch(() => undefined);
    await writer.close().catch(() => undefined);
  }
});

test("explicit snapshot cancellation settles both attempts after transport drain and preserves unknown cost", async () => {
  const fixture = dispatcherFixture("snapshot", true);
  const call = transport(fixture.dispatcher);
  const host = createHostModelInvokerPort(call, { methods: (fixture.dispatcher.manifest.hostModules.model as { methods: string[] }).methods as never, usageMode: "snapshot" });
  const controller = new AbortController();
  const context = { ...identity, abortSignal: controller.signal };
  try {
    const prepared = await host.prepare({ request, context });
    const running = drain(host.stream({ prepared, context }));
    controller.abort(new Error("fixture cancellation"));
    fixture.release();
    await assert.rejects(running, /fixture cancellation/);
    const settled = await host.settleInvocation!({ prepared, context });
    assert.ok(settled);
    assert.deepEqual(settled.attempts.map(attempt => attempt.status), ["cancelled", "cancelled"]);
    assert.equal(settled.completeness?.unknownCostCount, 2);
    assert.deepEqual(fixture.sends, { prepare: 1, stream: 1, settle: 1 });
  } finally { await fixture.dispatcher.dispose(); }
});

test("legacy transport without mode keeps events readable and does not advertise or aggregate negotiated snapshots", async () => {
  const fixture = dispatcherFixture(undefined);
  const call = transport(fixture.dispatcher);
  const host = createHostModelInvokerPort(call, { methods: (fixture.dispatcher.manifest.hostModules.model as { methods: string[] }).methods as never });
  const context = { ...identity };
  try {
    const advertised = fixture.dispatcher.manifest.hostModules.model as Record<string, unknown>;
    assert.equal("usageMode" in advertised, false);
    const prepared = await host.prepare({ request, context });
    const events: unknown[] = [];
    for await (const event of host.stream({ prepared, context })) events.push(event);
    assert.equal(events.filter(event => (event as { type?: string }).type === "usage").length, 3);
    const settled = await host.settleInvocation!({ prepared, context });
    assert.ok(settled);
    assert.equal(settled.coverage, "attempts");
  } finally { await fixture.dispatcher.dispose(); }
});

test("real loopback TCP carries negotiated snapshot usage, duplicate settlement, and post-drain cancellation", async (t) => {
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const sidecar = new AgentLoopSidecarServer(async ({ request, abortSignal, callModule }) => ({
    loop: {
      async *run() {
        assert.equal((request.payload.hostModules as { model?: { usageMode?: string } }).model?.usageMode, "snapshot");
        const context = { sessionId: request.sessionId!, turnId: request.turnId!, runId: request.runId, operationId: request.operationId, invocationId: "tcp-e-inv" };
        for (const [requestId, operation] of [["tcp-prepare", "prepare"], ["tcp-stream", "stream"], ["tcp-settle-1", "settle_invocation"], ["tcp-settle-2", "settle_invocation"]] as const) {
          const response = await callModule({ runId: request.runId, operationId: request.operationId, requestId, module: "model", payload: { operation, preparationId: "tcp-prep", request: { provider: "fixture", model: "local", messages: [] }, context } });
          assert.equal(response.ok, true);
          if (operation === "settle_invocation") calls.push(`settled-${requestId}`);
        }
        await gate;
        abortSignal.throwIfAborted();
        return { result: { type: "success", sessionId: request.sessionId!, turnId: request.turnId!, stopReason: "completed", usage: {}, permissionDenials: [], turns: 1, startedAt: "2026-10-20T00:00:00.000Z", completedAt: "2026-10-20T00:00:00.001Z" }, messages: [] };
      },
    } as unknown as AgentLoop,
    input: {} as never,
  }), { capabilities: { capabilitiesVersion: "2.0", preparedUsageModes: ["snapshot"], methods: [{ name: "execute", enabled: true, profiles: ["streaming"], cancel: true }, { name: "status", enabled: true }] } });
  const tcpServer = new AgentLoopSidecarTcpServer(sidecar);
  const address = await tcpServer.listen({ port: 0 });
  t.after(async () => { release(); await tcpServer.close(); });
  const connection = await createTcpAgentLoopSidecarConnectionFactory(address)({} as never);
  const incoming = connection.receive()[Symbol.asyncIterator]();
  const send = (message: Record<string, unknown>) => connection.send(message as never);
  await send({ kind: "request", messageId: "hello", method: "hello", payload: {} });
  assert.equal((await incoming.next()).value?.kind, "response");
  await send({ kind: "request", messageId: "capabilities", method: "capabilities", payload: {} });
  assert.equal((await incoming.next()).value?.kind, "response");
  await send({ kind: "request", messageId: "execute", method: "execute", runId: "tcp-e-run", operationId: "tcp-e-op", requestId: "tcp-e-request", sessionId: "tcp-e", turnId: "tcp-e-turn", payload: { hostModules: { model: { usageMode: "snapshot" } } } });
  let accepted = false;
  let settlementRecords = 0;
  const accounting = accountingFor("tcp-e-inv", "completed");
  while (true) {
    const next = await incoming.next();
    if (next.done) throw new Error("TCP sidecar closed before terminal.");
    const message = next.value as Record<string, any>;
    if (message.inReplyTo === "execute") { accepted = true; continue; }
    if (message.method === "module_call") {
      const operation = message.payload.operation;
      if (operation === "stream") {
        assert.equal(message.payload.context.usageMode, undefined);
        await send({ kind: "response", messageId: `reply-${message.messageId}`, inReplyTo: message.messageId, requestId: message.requestId, ok: true, payload: { events: [{ type: "request_started", attemptId: "attempt-a", provider: "fixture", model: "local" }, { type: "usage", usageMode: "snapshot", attemptId: "attempt-a", usage: { inputTokens: 3, outputTokens: 1, totalTokens: 4 } }, { type: "request_started", attemptId: "attempt-b", provider: "fixture", model: "local" }, { type: "usage", usageMode: "snapshot", attemptId: "attempt-b", usage: { inputTokens: 4, outputTokens: 1, totalTokens: 5 } }], done: true } });
      } else if (operation === "prepare") {
        await send({ kind: "response", messageId: `reply-${message.messageId}`, inReplyTo: message.messageId, requestId: message.requestId, ok: true, payload: { prepared: { request: message.payload.request, provider: "fixture", model: "local" } } });
      } else if (operation === "settle_invocation") {
        settlementRecords++;
        await send({ kind: "response", messageId: `reply-${message.messageId}`, inReplyTo: message.messageId, requestId: message.requestId, ok: true, payload: { accounting } });
        if (settlementRecords === 2) {
          await send({ kind: "request", messageId: "cancel", method: "cancel", runId: "tcp-e-run", operationId: "tcp-e-op", reason: "post_drain_cancel" });
          release();
        }
      }
      continue;
    }
    if (message.final === true) break;
  }
  assert.equal(accepted, true);
  assert.equal(settlementRecords, 2);
  assert.deepEqual(calls, ["settled-tcp-settle-1", "settled-tcp-settle-2"]);
  await connection.close?.("test_complete");
});

test("budget evaluation propagates host-local cancellation into the in-flight module call", async () => {
  const controller = new AbortController();
  let received: { signal?: AbortSignal; payload: Record<string, unknown> } | undefined;
  const budget = createHostModelBudgetPort(async request => {
    received = { signal: request.abortSignal, payload: request.payload };
    return await new Promise<ModuleResponse>((_resolve, reject) => {
      request.abortSignal?.addEventListener("abort", () => reject(new Error("budget cancelled")), { once: true });
    });
  }, { runId: "budget-run", operationId: "budget-op" }, ["evaluate_request_budget"]);
  const running = budget!.evaluateRequestBudget!({ provider: "fixture", model: "local", messages: [] }, {
    maxContextTokens: 100,
    signal: controller.signal,
  });
  await new Promise(resolve => setTimeout(resolve, 0));
  controller.abort(new Error("budget cancellation"));
  await assert.rejects(running, /budget cancelled|budget cancellation/);
  assert.equal(received?.signal, controller.signal);
  assert.equal("abortSignal" in received!.payload, false);
});
