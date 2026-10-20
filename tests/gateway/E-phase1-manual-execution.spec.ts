import assert from "node:assert/strict";
import test from "node:test";
import { GatewayManualCompactionCoordinator, type GatewayManualCompactionRouterPort } from "../../src/gateway/client/GatewayManualCompactionCoordinator.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import type { AgentSession } from "../../src/agent/session/AgentSession.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionContextRuntimeBundle } from "../../src/cli/SessionContextRuntimeBundle.js";
import { createSessionCompactionModelBinding } from "../../src/agent/session/SessionCompactionModelBinding.js";
import { createAgentSessionWithStorage } from "../../src/agent/session/createAgentSession.js";
import { createInitialAgentSessionState } from "../../src/agent/session/AgentSessionState.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { JsonlRuntimeTraceSink } from "../../src/agent/runtime/observation/TraceStore.js";
import { createNodeInstructionStoragePort, TokenAccountingRuntime } from "../../src/context/index.js";
import { NullLifecycleRuntime } from "../../src/lifecycle/index.js";
import type { AgentRouterRuntime } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import type { ModelExecutionContext } from "../../src/agent/modules/protocol.js";

async function collect(source: AsyncIterable<unknown>) { for await (const _event of source) {} }

test("manual command admits its original identity and computes one deadline before Router wait", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-10-20T00:00:00Z") });
  const acceptedAt = Date.now();
  let options!: Parameters<GatewayManualCompactionRouterPort["compact"]>[1];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const coordinator = new GatewayManualCompactionCoordinator({ router: {
    async compact(_key, input) {
      options = input;
      await gate;
      return { type: "skipped", turnId: input.turnId!, reason: "no_compactable_history", usage: {} };
    },
  } });
  const running = collect(coordinator.execute({ sessionKey: "session", runId: "original-run", timeoutMs: 100,
    execution: { runId: "stale-run", idempotencyKey: "original-key" } }));
  try {
    assert.deepEqual(options.execution, { runId: "original-run", idempotencyKey: "original-key",
      operationDeadline: new Date(acceptedAt + 100).toISOString() });
    assert.equal(options.turnId, "original-run");
    t.mock.timers.tick(60);
    assert.equal(options.abortSignal!.aborted, false);
    assert.equal(options.execution!.operationDeadline, new Date(acceptedAt + 100).toISOString());
    t.mock.timers.tick(40);
    assert.equal(options.abortSignal!.aborted, true);
    assert.equal("operationId" in options.execution!, false);
    assert.equal("sessionId" in options.execution!, false);
  } finally { release(); await running; }
});

test("manual command preserves an existing absolute deadline and does not invent an idempotency key", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-10-20T00:00:00Z") });
  const deadline = new Date(Date.now() - 1).toISOString();
  const coordinator = new GatewayManualCompactionCoordinator({ router: {
    async compact(_key, input) {
      assert.deepEqual(input.execution, { runId: "original-run", operationDeadline: deadline });
      assert.equal(input.abortSignal!.aborted, true);
      return { type: "aborted", turnId: input.turnId!, error: "expired", usage: {} };
    },
  } });
  await collect(coordinator.execute({ sessionKey: "session", runId: "original-run", timeoutMs: 100_000,
    execution: { runId: "original-run", operationDeadline: deadline } }));
});

test("SessionRouter forwards the exact local manual execution through its existing maintenance slot", async () => {
  const execution = { runId: "run", idempotencyKey: "original-key", operationDeadline: "2026-10-20T00:00:01.000Z" };
  const controller = new AbortController();
  const signal = controller.signal;
  const options = { turnId: "turn", abortSignal: signal, execution };
  const handle = new AgentHandle({
    sessionId: "session",
    snapshot: () => ({ sessionId: "session", state: "idle", messages: [], queuedTurnCount: 0 }),
    async compact(actual: typeof options) {
      assert.equal(actual.execution, execution);
      assert.equal(actual.turnId, "turn");
      assert.equal(RuntimeObservation.current()!.correlation.runId, "run");
      assert.equal(RuntimeObservation.current()!.correlation.sessionId, "session");
      controller.abort("original cancellation");
      assert.equal(actual.abortSignal.aborted, true);
      assert.equal(actual.abortSignal.reason, "original cancellation");
      return { type: "skipped", turnId: "turn", reason: "no_compactable_history", usage: {} };
    },
    abort() {}, async dispose() {},
  } as unknown as AgentSession);
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => handle });
  try {
    await router.getOrCreate({ sessionKey: "session", channelKey: "test" });
    assert.equal((await router.compact("session", options)).type, "skipped");
    assert.equal(router.hasActiveTurn("session"), false);
  } finally { await router.shutdown(); }
});

test("invalid local manual deadline uses the existing Gateway error projection before maintenance", async () => {
  let called = false;
  const coordinator = new GatewayManualCompactionCoordinator({ router: {
    async compact() { called = true; assert.fail("invalid deadline must not enter maintenance"); },
  } });
  const events = [];
  for await (const event of coordinator.execute({ sessionKey: "s", runId: "run",
    execution: { runId: "run", operationDeadline: "invalid" } })) events.push(event);
  assert.equal(called, false);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "error");
  assert.equal(events[0].type === "error" && events[0].code, "manual_compaction_failed");
});

function gate() {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}

for (const mode of ["success", "cancel", "missing"] as const) {
  test(`manual native chain ${mode} preserves durable bracket identity and delivery ownership`, async t => {
    const root = await mkdtemp(join(tmpdir(), "E-manual-native-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const binding = createSessionCompactionModelBinding();
    const transcript = new InMemoryTranscriptWriter();
    const initialState = createInitialAgentSessionState("session");
    initialState.messages = Array.from({ length: 9 }, (_, index) => ({
      role: index % 2 ? "assistant" as const : "user" as const,
      content: [{ type: "text" as const, text: index === 0 ? "original history ".repeat(200) : `history ${index}` }],
    }));
    const context = new SessionContextRuntimeBundle({
      sessionKey: "session", projectRoot: root, pilotHome: root, toolResultsDir: root,
      extension: { listCommands: () => [], listSkills: () => [], listMcpInstructions: () => [], listPromptContributions: () => [] },
      instructionStorage: createNodeInstructionStoragePort(),
      toolResultSpill: { async writeTextIfAbsent() { return { created: true }; }, async copyFileIfAbsent() { return { created: true }; } },
      compactionModelBinding: binding,
      tokenAccounting: new TokenAccountingRuntime({ modelConfig: { providers: {} } }),
      lifecycle: new NullLifecycleRuntime(), modelProvider: "p", modelName: "m", maxContextTokens: 8192,
      now: () => new Date(),
    }).compose().context;
    let routes = 0, sends = 0;
    let sent!: ModelExecutionContext;
    const cleaning = gate(), releaseCleanup = gate();
    let handle!: AgentHandle;
    const modelRouter: AgentRouterRuntime = {
      async *stream() { assert.fail("legacy model bypass"); },
      async decide() {
        routes++;
        return { provider: "p", model: "m", scenarioType: "explicit", isSubagent: false,
          orchestrating: false, resolvedFrom: "explicit", mutations: {} };
      },
      async *execute(_decision, _request, execution) {
        sends++;
        try {
          if (mode === "cancel") handle.abort("original cancellation");
          yield { type: "text_delta", text: "local summary" };
          yield { type: "message_end", finishReason: "stop" };
        } finally {
          if (mode === "cancel") { cleaning.open(); await releaseCleanup.promise; }
          execution.onAttemptAccounting?.({ attemptId: `${execution.logicalCallId}:attempt`, provider: "p", model: "m",
            status: mode === "cancel" ? "cancelled" : "completed", usageSource: "unknown", costSource: "unknown" });
          execution.onAccountingCoverage?.("attempts");
        }
      },
    };
    const created = createAgentSessionWithStorage({
      sessionId: "session", transcript, initialState,
      config: { provider: "p", model: "m", cwd: root, permissionMode: "default",
        permissionContext: { mode: "default", cwd: root, additionalWorkingDirectories: [], canPrompt: false,
          bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } },
      dependencies: { router: modelRouter, tools: { registry: { list: () => [] } as never },
        context, ownedContext: true, compactionModelBinding: binding },
      __agentLoopFactory: () => ({ async *run() { assert.fail("manual entered main loop"); }, snapshotFileState: () => ({}) }),
    });
    handle = created.handle;
    const selected = binding.resolveModelPort();
    const prepare = selected.prepare.bind(selected);
    t.mock.method(selected, "prepare", (input: Parameters<typeof prepare>[0]) => {
      sent = input.context;
      const bracket = transcript.entries.find(entry => entry.type === "compaction_started");
      assert.ok(bracket && bracket.type === "compaction_started");
      assert.equal(sent.operationId, bracket.operationId);
      assert.equal(sent.sessionId, "session");
      assert.equal(sent.turnId, "original-run");
      assert.equal(sent.runId, "original-run");
      return prepare(input);
    });
    const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "w", sessionId: "session", turnId: "original-run" });
    const observation = new RuntimeObservation({ sessionId: "session", turnId: "original-run", runId: "original-run" }, sink);
    // The host supplies its real observation; the current Gateway port has no sink field.
    const compact = handle.compact.bind(handle);
    t.mock.method(handle, "compact", (options: Parameters<typeof compact>[0]) => compact({ ...options, observation }));
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => handle });
    const events: unknown[] = [];
    try {
      await router.getOrCreate({ sessionKey: "session", channelKey: "test" });
      if (mode === "missing") {
        const result = await router.compact("session", { turnId: "original-run" });
        assert.equal(routes, 0);
        assert.equal(sends, 0);
        assert.equal(transcript.entries.some(entry => entry.type === "control_boundary"), false);
        assert.equal(result.type, "failed");
      } else {
        const coordinator = new GatewayManualCompactionCoordinator({ router });
        let finished = false;
        const running = (async () => {
          for await (const event of coordinator.execute({ sessionKey: "session", runId: "original-run",
            execution: { runId: "original-run", idempotencyKey: "original-key" } })) events.push(event);
        })().finally(() => { finished = true; });
        try {
          if (mode === "cancel") {
            await Promise.race([cleaning.promise, running.then(() => { assert.fail("manual finished before cleanup"); })]);
            assert.equal(finished, false);
            await assert.rejects(router.compact("session", { turnId: "overlapping-manual" }), /not idle|not available|active/i);
            assert.equal(transcript.entries.some(entry => entry.type === "turn_result"), false);
          }
        } finally { releaseCleanup.open(); await running; }
        assert.equal(routes, 1);
        assert.equal(sends, 1);
        const rows = (await readFile(sink.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
        const completions = rows.filter(row => row.record?.name === "model.auxiliary.completed");
        assert.equal(completions.length, 1);
        const completion = completions[0].record;
        assert.equal(completion.correlation.operationId, sent.operationId);
        assert.equal(completion.data.accounting.invocationId, completion.correlation.modelInvocationId);
        assert.equal(completion.data.accounting.attempts[0].status, mode === "cancel" ? "cancelled" : "completed");
        assert.equal(completion.data.accounting.attempts[0].costUsd, undefined);
        assert.equal(completion.data.delivery, "process_local");
        assert.equal(completion.data.durability, "unconfirmed");
        assert.equal((events[0] as { detail: { outcome: string } }).detail.outcome, mode === "cancel" ? "aborted" : "compacted");
      }
      assert.equal(transcript.entries.filter(entry => entry.type === "compaction_started").length, 1);
      assert.equal(transcript.entries.filter(entry => entry.type === "turn_result").length, 1);
      assert.equal(transcript.entries.some(entry => entry.type === "model_request" || entry.type === "model_stream_event"), false);
      assert.equal(transcript.entries.some(entry => entry.type === "control_boundary"), mode === "success");
      assert.equal(router.hasActiveTurn("session"), false);
    } finally { releaseCleanup.open(); await router.shutdown(); await observation.flush(); }
  });
}
