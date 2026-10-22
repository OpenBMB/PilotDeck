import assert from "node:assert/strict";
import test from "node:test";
import { createAgentSessionWithStorage } from "../../src/agent/session/createAgentSession.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { SessionMetadataStore } from "../../src/session/metadata/SessionMetadataStore.js";
import { TurnRunner } from "../../src/agent/turn/TurnRunner.js";
import { AgentSession } from "../../src/agent/session/AgentSession.js";
import { AgentFactoryProvider } from "../../src/agent/scope/AgentFactoryProvider.js";
import { AgentSessionRuntimeBundle } from "../../src/agent/session/AgentSessionRuntimeBundle.js";
import { AgentRuntimeScope } from "../../src/agent/scope/AgentRuntimeScope.js";
import { createNativeInteractionReconnectPort } from "../../src/interaction/index.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { createDurableContextRuntime } from "../../src/agent/modules/context/durableContextRuntime.js";
import { createDurablePermissionAuditRecorder } from "../../src/agent/modules/permission/durablePermissionAudit.js";

const bundleConfig = { provider: "test", model: "test", cwd: process.cwd(), permissionMode: "default" as const,
  permissionContext: { mode: "default" as const, cwd: process.cwd(), additionalWorkingDirectories: [],
    canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } };

test("A-R2-29 actual Session Handle maintenance preserves FIFO admission, discard and idle and aborts its original task", async () => {
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let releaseTurn!: () => void;
  const turnGate = new Promise<void>(resolve => { releaseTurn = resolve; });
  const transcript = new InMemoryTranscriptWriter();
  const created = createAgentSessionWithStorage({ sessionId: "queue", transcript, config: bundleConfig,
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() } },
    __agentLoopFactory: () => ({ snapshotFileState: () => ({}), async *run(input: import("../../src/agent/loop/AgentLoopInput.js").AgentLoopInput) {
      calls.push(input.turn.turnId);
      await turnGate;
      const result = { type: "success" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId,
        stopReason: "completed" as const, usage: {}, permissionDenials: [], turns: 1,
        startedAt: "2026-10-22T00:00:00Z", completedAt: "2026-10-22T00:00:00Z" };
      yield { type: "turn_completed" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
      return { result, messages: input.turn.messages };
    } }) });
  const handle = created.handle;
  try {
    const maintenance = handle.runMaintenance(async () => { calls.push("maintenance"); await gate; return "done"; });
    await new Promise<void>(resolve => setImmediate(resolve));
    await assert.rejects(handle.submit({ type: "text", text: "blocked" }).next(), /active turn/);
    const first = handle.followup({ type: "text", text: "first" }, { itemId: "first-item", turnId: "first" });
    const second = handle.followup({ type: "text", text: "second" }, { itemId: "second-item", turnId: "second" });
    const discard = handle.discardQueuedTurn("second-item");
    let idle = false;
    const waiting = handle.whenIdle().then(() => { idle = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(idle, false); assert.deepEqual(calls, ["maintenance"]);
    release();
    assert.equal(await maintenance, "done");
    assert.deepEqual(await first, { itemId: "first-item", turnId: "first" });
    assert.deepEqual(await second, { itemId: "second-item", turnId: "second" });
    assert.equal(await discard, true);
    await waiting;
    let turnIdle = false;
    const turnWaiting = handle.whenIdle().then(() => { turnIdle = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(turnIdle, false, "an admitted running followup prevents idle completion");
    releaseTurn(); await turnWaiting;
    assert.deepEqual(calls, ["maintenance", "first"]);
    assert.deepEqual(handle.pendingTurns(), []);
    assert.equal(handle.snapshot().currentTurnId, undefined);
    assert.deepEqual(transcript.entries.filter(entry => entry.type === "agent_turn_enqueued").map(entry => entry.itemId), ["first-item", "second-item"]);
    assert.equal(transcript.entries.filter(entry => entry.type === "agent_turn_discarded").length, 1);
    assert.equal(transcript.entries.filter(entry => entry.type === "turn_started").length, 1);
    let entered!: () => void;
    const entering = new Promise<void>(resolve => { entered = resolve; });
    const cancelled = handle.runMaintenance(async signal => {
      entered(); await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
      assert.equal(signal.reason, "original-maintenance-abort"); throw new Error("original task cancelled");
    });
    const rejection = assert.rejects(cancelled, /original task cancelled/);
    await entering; handle.abort("original-maintenance-abort"); await rejection;
    await handle.whenIdle();
    await handle.dispose();
    assert.equal(await handle.discardQueuedTurn("late"), false);
    await assert.rejects(handle.followup({ type: "text", text: "late" }), /disposed|not active/);
  } finally { release(); releaseTurn(); await handle.dispose(); }
});

test("A-R2-27 actual bundle releases owned Context and subagent once while borrowed scope and reconnect remain original", async () => {
  let contexts = 0, providers = 0;
  const registry = new ToolRegistry();
  const owned = new AgentSessionRuntimeBundle({ sessionId: "owned", config: bundleConfig,
    dependencies: { router: {} as never, tools: { registry },
      context: { async prepareForModel(input) { return { messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }; },
        dispose() { contexts++; } }, ownedContext: true,
      subagentProvider: { name: "original-provider", capabilities: { continuation: false, depthLimit: true, toolFilter: true },
        dispose() { providers++; } }, ownedSubagentProvider: true } }).compose();
  const reconnect = createNativeInteractionReconnectPort();
  reconnect.register({ ownerId: "borrowed", requestId: "question", kind: "question" });
  const scope = AgentRuntimeScope.createRoot({ router: {} as never, permission: {} as never,
    toolRegistry: registry, toolScheduler: {} as never });
  const borrowed = new AgentSessionRuntimeBundle({ sessionId: "borrowed", config: bundleConfig,
    dependencies: { router: {} as never, tools: { registry }, scope, interactionReconnect: reconnect } }).compose();
  try {
    assert.equal(borrowed.scope, scope);
    assert.equal(borrowed.dependencies.interactionReconnect, reconnect);
    await owned.dispose(); await owned.dispose();
    assert.equal(contexts, 1); assert.equal(providers, 1);
    assert.equal(owned.scope.state, "disposed");
    assert.throws(() => owned.projections?.snapshot(), /disposed/);
    await borrowed.dispose();
    assert.equal(scope.state, "active");
    assert.equal(reconnect.snapshot("borrowed").length, 1);
  } finally { await owned.dispose(); await borrowed.dispose(); await scope.dispose(); reconnect.dispose(); }
});

test("A-R2-28 actual child bundle rebinds inherited durable Context and audit to the original child recorder", async () => {
  const parentTranscript = new InMemoryTranscriptWriter();
  const parentRecorder = new AgentSessionEventRecorder(parentTranscript);
  await parentRecorder.startTurn("parent", "parent-turn");
  const inheritedContext = createDurableContextRuntime({ async prepareForModel(input) {
    return { messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [], materialization: { runtimeContexts: [] } };
  } }, parentRecorder);
  const inheritedAudit = createDurablePermissionAuditRecorder({ async recordPermission() {}, async recordTool() {} }, parentRecorder, { sessionId: "parent" });
  const transcript = new InMemoryTranscriptWriter();
  const resources = new AgentSessionRuntimeBundle({ sessionId: "child", config: bundleConfig, transcript,
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() }, context: inheritedContext, auditRecorder: inheritedAudit,
      ports: { model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
        async *stream() { yield { type: "message_end", finishReason: "stop" }; } } } } }).compose();
  try {
    await resources.eventRecorder.startTurn("child", "child-turn");
    await resources.context!.prepareForModel({ sessionId: "child", turnId: "child-turn", cwd: bundleConfig.cwd,
      provider: "test", model: "test", permissionMode: "default", additionalWorkingDirectories: [], messages: [], tools: [] });
    const model = resources.dependencies.ports!.model!;
    const context = { sessionId: "child", turnId: "child-turn", runId: "child-run" };
    const prepared = await model.prepare({ request: { provider: "test", model: "test", messages: [], tools: [] }, context });
    for await (const _event of model.stream({ prepared, context })) { /* Drain original model admission before permission. */ }
    await resources.dependencies.auditRecorder!.recordPermissionStarted!({ type: "permission_started", operationId: "call",
      sessionId: "child", turnId: "child-turn", toolCallId: "call", toolName: "read_file", mode: "default", createdAt: "2026-10-22T00:00:00Z" });
    await resources.dependencies.auditRecorder!.recordPermission({ type: "permission", operationId: "call", sessionId: "child", turnId: "child-turn",
      toolCallId: "call", toolName: "read_file", mode: "default", decision: "allow", reason: { type: "runtime", message: "fixture" }, createdAt: "2026-10-22T00:00:00Z" });
    assert.deepEqual(parentTranscript.entries.map(entry => entry.type), ["turn_started"]);
    assert.deepEqual(transcript.entries.map(entry => entry.type), ["turn_started", "step_started", "context_snapshot", "model_request", "model_stream_event", "permission_started", "permission_completed"]);
    assert.ok(transcript.entries.every(entry => entry.sessionId === "child" && entry.turnId === "child-turn"));
  } finally { await resources.dispose(); }
});

function create(sessionId: string, dispose: () => Promise<void> = async () => {}) {
  return createAgentSessionWithStorage({ sessionId,
    config: { provider: "test", model: "test", cwd: process.cwd(), permissionMode: "default",
      permissionContext: { mode: "default", cwd: process.cwd(), additionalWorkingDirectories: [],
        canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } },
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() } },
    __agentLoopFactory: () => ({ snapshotFileState: () => ({}), dispose,
      async *run() { throw new Error("this composition test must never dispatch a loop"); } }),
  }).handle;
}

test("A-R2-13 actual router close and reopen wait for the original handle drain", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let created = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: context => { created++; return create(context.sessionKey, () => gate); } });
  const context = { sessionKey: "s", channelKey: "test" };
  const original = await router.getOrCreate(context);
  const first = router.close("s");
  let secondDone = false;
  const second = router.close("s").then(() => { secondDone = true; });
  const next = router.getOrCreate(context);
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(original.state, "draining");
    assert.equal(secondDone, false);
    assert.equal(created, 1);
  } finally { release(); }
  await Promise.all([first, second]);
  const replacement = await next;
  assert.notEqual(replacement, original);
  assert.equal(original.state, "disposed");
  assert.equal(created, 2);
  await router.shutdown();
  assert.equal(replacement.state, "disposed");
});

test("A-R2-14 actual router project closure drains pending creation and rejects publication until resumed", async () => {
  let release!: (handle: ReturnType<typeof create>) => void;
  const gate = new Promise<ReturnType<typeof create>>(resolve => { release = resolve; });
  let pending = true;
  const router = new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: context => context.projectKey === "/closing" && pending ? gate : create(context.sessionKey) });
  const creation = router.getOrCreate({ sessionKey: "s", projectKey: "/closing", channelKey: "test" });
  const rejected = assert.rejects(creation, /being deleted/);
  let done = false;
  const closing = router.closeProject("/closing").then(() => { done = true; });
  const handle = create("s");
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(done, false);
    await assert.rejects(router.getOrCreate({ sessionKey: "late", projectKey: "/closing", channelKey: "test" }), /being deleted/);
    const other = await router.getOrCreate({ sessionKey: "other", projectKey: "/other", channelKey: "test" });
    assert.equal(other.state, "active");
  } finally { release(handle); }
  await Promise.all([closing, rejected]);
  assert.equal(handle.state, "disposed");
  pending = false;
  router.resumeProject("/closing");
  assert.equal((await router.getOrCreate({ sessionKey: "after", projectKey: "/closing", channelKey: "test" })).state, "active");
  await router.shutdown();
});

test("A-R2-15 project close waits for an already evicting actual handle", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const router = new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: context => create(context.sessionKey, () => gate) });
  const handle = await router.getOrCreate({ sessionKey: "s", projectKey: "/p", channelKey: "test" });
  const sessionClosing = router.close("s");
  let done = false;
  const projectClosing = router.closeProject("/p").then(() => { done = true; });
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(done, false);
  } finally { release(); }
  await Promise.all([sessionClosing, projectClosing]);
  assert.equal(handle.state, "disposed");
  await router.shutdown();
});

test("A-R2-16 supported runner reload preserves complete metadata without dispatch", async () => {
  const now = () => new Date("2026-10-22T00:00:00.000Z");
  const transcript = new InMemoryTranscriptWriter();
  const store = new SessionMetadataStore({ transcript, sessionId: "s", now });
  await store.record("t", { title: "original", tag: "tag", firstPrompt: "first", lastPrompt: "last",
    parentSessionId: "parent", forkedFromTurnId: "parent-turn" });
  const runner = new TurnRunner({ snapshotFileState: () => ({}), async *run() { throw new Error("not dispatched"); } },
    transcript, undefined, undefined, undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false }, { metadataStore: store, autoGenerateSessionTitle: false });
  const session = new AgentSession({ sessionId: "s", turnRunner: runner });
  const snapshot = session.snapshotForRuntimeReload();
  assert.deepEqual(snapshot.metadata, store.getSnapshot());
  const next = new SessionMetadataStore({ transcript: new InMemoryTranscriptWriter(), sessionId: "s", now });
  next.restoreFromReplay(snapshot.metadata!);
  await next.record("next", { lastPrompt: "second" });
  await next.saveAiTitle("generated", "next");
  assert.deepEqual(next.getSnapshot(), { ...store.getSnapshot(), lastPrompt: "second", aiTitle: "generated", updatedAt: now().toISOString() });
  await session.dispose();
});

test("A-R2-18 original factory rollback preserves setup and cleanup failures separately", async () => {
  const primary = new Error("setup failed");
  const cleanup = new Error("release failed");
  const provider = new AgentFactoryProvider();
  const candidate = create("candidate", async () => { throw cleanup; });
  await assert.rejects(provider.create("candidate", () => candidate, { setup() { throw primary; } }), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.errors[0], primary);
    assert.ok(error.errors[1] instanceof AggregateError);
    return true;
  });
  assert.equal(provider.registry.get("candidate"), undefined);
  assert.equal(candidate.state, "dispose_failed");
  await provider.dispose();
});

test("A-R2-19 failed owned handle release never confirms factory disposed and repeated dispose keeps its original failure", async () => {
  const failure = new Error("release failed");
  const provider = new AgentFactoryProvider();
  const handle = create("s", async () => { throw failure; });
  await provider.create("s", () => handle);
  const closing = provider.dispose();
  const rejected = assert.rejects(closing, AggregateError);
  assert.equal(provider.dispose(), closing);
  await rejected;
  assert.equal(handle.state, "dispose_failed");
  assert.equal(provider.state, "dispose_failed");
  assert.equal(provider.ownedCount, 1);
  assert.throws(() => provider.create("late", () => create("late")), /dispose_failed/);
});
