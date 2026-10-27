import assert from "node:assert/strict";
import test from "node:test";
import type { AgentHandle, AgentFollowupOptions } from "../../../src/agent/scope/AgentHandle.js";
import type { AgentTranscriptEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import { SubagentContinuationManager, type StartContinuableSubagentRequest } from "../../../src/agent/sub/SubagentContinuationManager.js";
import { SubagentProviderRegistry } from "../../../src/agent/sub/SubagentProviderRegistry.js";
import { createOneShotSubagentPort } from "../../../src/agent/sub/OneShotSubagentPort.js";
import { earliestSubagentDeadline } from "../../../src/agent/sub/SubagentDeadline.js";
import { subagentDeadlineAbort } from "../../../src/agent/sub/SubagentDeadline.js";
import { ToolContextBuilder } from "../../../src/agent/tools/ToolContextBuilder.js";
import { withOperationDeadlineBudget } from "../../../src/agent/modules/capability/executionDeadline.js";
import { SUBAGENT_DEFINITIONS } from "../../../src/agent/sub/builtinSubagentTypes.js";
import { ToolRegistry } from "../../../src/tool/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

const future = (ms: number) => new Date(Date.now() + ms).toISOString();

test("continuation rejects expired or malformed deadlines before provider or host work", async () => {
  const f = fixture();
  try {
    for (const operationDeadline of [future(-1), "invalid", "2026-10-21T00:00:00"]) {
      await assert.rejects(f.manager.start({ ...f.request(), operationDeadline }), /deadline|absolute date/);
    }
    assert.equal(f.prepares, 0);
    assert.equal(f.creates, 0);
    const admitted = await f.manager.start(f.request());
    assert.equal(f.options[0]!.execution, undefined);
    assert.equal(Object.hasOwn(f.descriptor!, "operationDeadline"), false);
    await f.manager.followup({ childSessionId: admitted.childSessionId, parent: f.parent,
      input: { type: "text", text: "legacy" } });
    assert.equal(f.options[1]!.execution, undefined);
  } finally { await f.close(); }
});

test("continuation preserves earliest absolute deadline across warm calls and keyed retry", async () => {
  const f = fixture();
  try {
    const deadline = future(20_000);
    const request = { ...f.request(), operationDeadline: deadline, timeoutMs: 30_000,
      requestId: "key", requestScope: { turnId: "parent-turn" } };
    const first = await f.manager.start(request);
    assert.deepEqual(await f.manager.start(request), first);
    assert.equal(f.prepares, 1);
    assert.equal(f.descriptor!.operationDeadline, deadline);
    assert.equal(f.options[0]!.execution!.operationDeadline, deadline);
    const tighter = future(10_000);
    await f.manager.followup({ childSessionId: first.childSessionId, parent: f.parent,
      input: { type: "text", text: "narrow" }, operationDeadline: tighter });
    await f.manager.followup({ childSessionId: first.childSessionId, parent: f.parent,
      input: { type: "text", text: "cannot widen" }, operationDeadline: future(40_000) });
    assert.deepEqual(f.options.map(option => option.execution!.operationDeadline), [deadline, tighter, tighter]);
  } finally { await f.close(); }
});

test("deadline expiring during prepare aborts and creates no child", async () => {
  const f = fixture();
  try {
    f.prepareGate = deferred();
    const pending = f.manager.start({ ...f.request(), operationDeadline: future(40) });
    const rejected = assert.rejects(pending, /aborted|deadline/);
    await f.preparing.promise;
    await until(() => f.prepareSignal?.aborted === true);
    f.prepareGate.resolve();
    await rejected;
    assert.equal(f.creates, 0);
    assert.equal(f.options.length, 0);
  } finally { await f.close(); }
});

test("cold inspection receives deadline cancellation before any resume", async () => {
  const f = fixture();
  try {
    f.inspectGate = deferred();
    const pending = f.manager.followup({ childSessionId: "cold", parent: f.parent,
      input: { type: "text", text: "inspect" }, operationDeadline: future(40) });
    const rejected = assert.rejects(pending, /aborted|deadline/);
    await until(() => f.inspectSignal?.aborted === true);
    f.inspectGate.resolve();
    await rejected;
    assert.equal(f.resumes, 0);
  } finally { f.inspectGate?.resolve(); await f.close(); }
});

test("active deadline drains child before release and explicit timeout wins", async () => {
  const f = fixture();
  try {
    f.disposeGate = deferred();
    const before = Date.now();
    await f.manager.start({ ...f.request(), operationDeadline: future(20_000), timeoutMs: 40 });
    const deadline = f.options[0]!.execution!.operationDeadline!;
    assert.ok(Date.parse(deadline) >= before + 40 && Date.parse(deadline) <= Date.now() + 40);
    await until(() => f.disposals === 1);
    assert.equal(f.manager.size, 1);
    assert.equal(f.notices, 0);
    f.disposeGate.resolve();
    await until(() => f.manager.size === 0);
    assert.equal(f.disposals, 1);
    assert.equal(f.notices, 1);
  } finally { f.disposeGate?.resolve(); await f.close(); }
});

test("cold continuation restores stricter durable admission deadline and refuses expired history", async () => {
  const f = fixture();
  try {
    const original = future(30_000);
    const tighter = future(10_000);
    f.entries = coldEntries(original, tighter);
    await f.manager.followup({ childSessionId: "cold", parent: f.parent, input: { type: "text", text: "cold" },
      operationDeadline: future(50_000) });
    assert.equal(f.options[0]!.execution!.operationDeadline, tighter);
    await f.manager.disposeChild("cold");
    f.entries = coldEntries(original, future(-1));
    await assert.rejects(f.manager.followup({ childSessionId: "cold", parent: f.parent,
      input: { type: "text", text: "expired" } }), /deadline exceeded/);
    assert.equal(f.resumes, 1);
  } finally { await f.close(); }
});

test("warm narrowing is recovered from original admissions without widening or reading another child", async () => {
  const f = fixture();
  try {
    const original = future(40_000);
    const tighter = future(20_000);
    const child = await f.manager.start({ ...f.request(), childSessionId: "cold", operationDeadline: original });
    await f.manager.followup({ childSessionId: child.childSessionId, parent: f.parent,
      input: { type: "text", text: "narrow" }, operationDeadline: tighter });
    f.entries.push({ type: "agent_turn_enqueued", sessionId: "other-child", turnId: "other", itemId: "other",
      input: { type: "text", text: "unrelated" }, submitOptions: { execution: { runId: "other", operationDeadline: future(-1) } },
      entryId: "other", sequence: 90, createdAt: "now" });
    await f.manager.disposeChild(child.childSessionId);
    await f.manager.followup({ childSessionId: child.childSessionId, parent: f.parent,
      input: { type: "text", text: "resume" }, operationDeadline: future(50_000) });
    assert.equal(f.options[2]!.execution!.operationDeadline, tighter);
    assert.equal(f.resumes, 1);
  } finally { await f.close(); }
});

test("queued admission rechecks deadline and releases only after child drain", async () => {
  const f = fixture();
  try {
    f.admitGate = deferred();
    f.disposeGate = deferred();
    const pending = f.manager.start({ ...f.request(), operationDeadline: future(40) });
    const rejected = assert.rejects(pending, /deadline|aborted/);
    await until(() => f.disposals === 1);
    assert.equal(f.options.length, 0);
    assert.equal(f.manager.size, 1);
    f.admitGate.resolve();
    f.disposeGate.resolve();
    await rejected;
    assert.equal(f.options.length, 0);
    assert.equal(f.disposals, 1);
    assert.equal(f.manager.size, 0);
  } finally { f.admitGate?.resolve(); await f.close(); }
});

test("absolute scheduler context and fork binding survive shorter timeouts", () => {
  const deadline = future(20_000);
  const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default", subagentTimeoutMs: 10,
    permissionContext: { cwd: "/tmp", mode: "default", additionalWorkingDirectories: [], bypassAvailable: false,
      canPrompt: false, rules: { allow: [], deny: [], ask: [] } } };
  let bound: string | undefined;
  const builder = new ToolContextBuilder(config, { subagent: { oneShot: { async consumeA2AObservation() { assert.fail("unused A2A path"); }, createForkApi: input => {
    bound = input.operationDeadline; return {} as never;
  } } } }, () => new Date());
  const context = builder.build({ turn: { sessionId: "parent", turnId: "turn", messages: [] },
    execution: { identity: { runId: "run", operationDeadline: deadline } } });
  assert.equal(bound, deadline);
  assert.equal(context.operationDeadline, deadline);
  const projected = withOperationDeadlineBudget(context, { sessionId: "parent", turnId: "turn", runId: "run", operationDeadline: future(30_000) });
  assert.equal(projected.operationDeadline, deadline);
  assert.equal(projected.subagentTimeoutMs, 10);
  assert.throws(() => withOperationDeadlineBudget(context, { sessionId: "parent", turnId: "turn", runId: "run", operationDeadline: "invalid" }), /absolute date/);
});

test("long deadline timers stay bounded and disposal removes parent cancellation listener", () => {
  const parent = new AbortController();
  const operation = subagentDeadlineAbort(parent.signal, future(2_147_483_647 + 60_000));
  assert.equal(operation.signal.aborted, false);
  operation.dispose();
  parent.abort("after disposal");
  assert.equal(operation.signal.aborted, false);
});

test("one-shot binding prevents delayed or wider launches and forwards original absolute deadline", async () => {
  const registry = new ToolRegistry();
  let starts = 0;
  let received: string | undefined;
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default",
    permissionContext: { cwd: "/tmp", mode: "default", canPrompt: false, additionalWorkingDirectories: [],
      bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } } satisfies AgentRuntimeConfig;
  const dependencies = { router: {}, tools: { registry, scheduler: {} }, subagentProvider: {
    name: "fixture", capabilities: { continuation: false, depthLimit: true, toolFilter: true },
    start: async (request: { operationDeadline?: string }) => {
      starts++; received = request.operationDeadline;
      return { result: Promise.resolve({ subagentId: "child", definitionId: "explore", markdown: "done",
        usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 }, turns: 1, durationMs: 1 }), dispose: async () => {} };
    },
  } } as unknown as AgentRuntimeDependencies;
  const port = createOneShotSubagentPort({ config, dependencies });
  try {
    const deadline = future(20_000);
    await port.createForkApi({ sessionId: "parent", turnId: "turn", operationDeadline: deadline }).fork({
      definitionId: "explore", directive: "run", subagentId: "child", timeoutMs: 30_000, operationDeadline: future(40_000),
    });
    assert.equal(received, deadline);
    const delayed = port.createForkApi({ sessionId: "parent", turnId: "turn", operationDeadline: future(20) });
    await new Promise(resolve => setTimeout(resolve, 30));
    await assert.rejects(delayed.fork({ definitionId: "explore", directive: "late", subagentId: "late" }), /deadline/);
    assert.equal(starts, 1);
    assert.throws(() => earliestSubagentDeadline("invalid"), /absolute date/);
  } finally { registry.dispose(); }
});

test("one-shot active deadline waits for provider and sidechain drain before rejecting", async () => {
  const registry = new ToolRegistry();
  const drain = deferred();
  let signal: AbortSignal | undefined;
  let disposing = false;
  let sidechainDisposals = 0;
  let settled = false;
  const dependencies = { router: {}, tools: { registry, scheduler: {} },
    subagentTranscript: { subagentTranscriptResolver: () => ({ dispose: async () => { sidechainDisposals++; } }) },
    subagentProvider: { name: "fixture", capabilities: { continuation: false, depthLimit: true, toolFilter: true },
      start: async (request: { abortSignal: AbortSignal }) => {
        signal = request.abortSignal;
        return { result: new Promise<never>((_resolve, reject) => {
          request.abortSignal.addEventListener("abort", () => reject(new Error("provider aborted")), { once: true });
        }), dispose: async () => { disposing = true; await drain.promise; } };
      },
    },
  } as unknown as AgentRuntimeDependencies;
  const config = { provider: "p", model: "m", cwd: "/tmp" } as AgentRuntimeConfig;
  const fork = createOneShotSubagentPort({ config, dependencies }).createForkApi({ sessionId: "parent", turnId: "turn" });
  const pending = fork.fork({ definitionId: "explore", directive: "run", subagentId: "child", timeoutMs: 40 });
  const rejected = assert.rejects(pending, /timed out/).then(() => { settled = true; });
  try {
    await until(() => disposing);
    assert.equal(signal!.aborted, true);
    assert.equal(settled, false);
    assert.equal(sidechainDisposals, 0);
    drain.resolve();
    await rejected;
    assert.equal(sidechainDisposals, 1);
  } finally { drain.resolve(); await rejected; registry.dispose(); }
});

test("background launch freezes the original timeout before its queued run starts", async () => {
  const registry = new ToolRegistry();
  let queued: ((signal: AbortSignal) => Promise<void>) | undefined;
  let starts = 0;
  const definitions = { background: { ...SUBAGENT_DEFINITIONS.explore, id: "background", background: true } };
  const dependencies = { router: {}, tools: { registry, scheduler: {} },
    backgroundSubagents: { launch: async (request: { run: (signal: AbortSignal) => Promise<void> }) => {
      queued = request.run; return { subagentId: "queued" };
    } },
    subagentProvider: { name: "fixture", capabilities: { continuation: false, depthLimit: true, toolFilter: true },
      start: async () => { starts++; throw new Error("must not start"); } },
  } as unknown as AgentRuntimeDependencies;
  const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", subagentDefinitions: definitions,
    permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }) };
  try {
    const api = createOneShotSubagentPort({ config, dependencies }).createForkApi({ sessionId: "parent", turnId: "turn" });
    await api.launchBackground!({ definitionId: "background", directive: "queued", subagentId: "queued", timeoutMs: 20 });
    await new Promise(resolve => setTimeout(resolve, 30));
    await assert.rejects(queued!(new AbortController().signal), /deadline/);
    assert.equal(starts, 0);
  } finally { registry.dispose(); }
});

function fixture() {
  let id = 0;
  const f = { prepares: 0, creates: 0, resumes: 0, disposals: 0, notices: 0,
    preparing: deferred(), disposing: deferred(), prepareGate: undefined as ReturnType<typeof deferred> | undefined,
    disposeGate: undefined as ReturnType<typeof deferred> | undefined, prepareSignal: undefined as AbortSignal | undefined,
    admitGate: undefined as ReturnType<typeof deferred> | undefined,
    inspectGate: undefined as ReturnType<typeof deferred> | undefined, inspectSignal: undefined as AbortSignal | undefined,
    options: [] as AgentFollowupOptions[], entries: [] as AgentTranscriptEntry[],
    descriptor: undefined as { operationDeadline?: string } | undefined };
  const parent = { sessionId: "parent", state: "active", followup: async () => {
    f.notices++; return { itemId: "notice", turnId: "notice" };
  } } as unknown as AgentHandle;
  const child = (sessionId: string) => ({ sessionId, state: "active", session: {
    recordSubagentDescriptor: async (turnId: string, descriptor: { operationDeadline?: string }) => {
      f.descriptor = descriptor;
      f.entries.push({ type: "subagent_descriptor", sessionId, turnId, descriptor,
        entryId: "descriptor", sequence: 1, createdAt: "now" } as AgentTranscriptEntry);
    },
  }, followup: async (_input: unknown, options: AgentFollowupOptions) => {
    await f.admitGate?.promise;
    options.authorizeAdmission?.(); f.options.push(options);
    f.entries.push({ type: "agent_turn_enqueued", sessionId, turnId: options.turnId!, itemId: options.itemId!,
      input: { type: "text", text: "accepted" }, submitOptions: options.execution ? { execution: options.execution } : {},
      entryId: `admission-${f.options.length}`, sequence: f.options.length + 1, createdAt: "now" });
    return { itemId: options.itemId!, turnId: options.turnId! };
  }, dispose: async () => { f.disposals++; f.disposing.resolve(); await f.disposeGate?.promise; } } as unknown as AgentHandle);
  const providers = new SubagentProviderRegistry();
  providers.register("local", { name: "local", capabilities: { continuation: true, depthLimit: true, toolFilter: true },
    prepareContinuable: async request => {
      f.prepares++; f.prepareSignal = request.abortSignal; f.preparing.resolve(); await f.prepareGate?.promise; return {};
    } });
  const manager = new SubagentContinuationManager({ providers, uuid: () => `id-${++id}`,
    agents: { get: sessionId => sessionId === "parent" ? parent : undefined },
    host: { create: async request => { f.creates++; return child(request.childSessionId); },
      inspect: async request => { f.inspectSignal = request.abortSignal; await f.inspectGate?.promise; return { entries: f.entries }; },
      resume: async request => { f.resumes++; return child(request.childSessionId); } } });
  return Object.assign(f, { parent, manager, request: (): StartContinuableSubagentRequest => ({ parent, provider: "local",
    label: "deadline", definition: { ...SUBAGENT_DEFINITIONS.explore }, input: { type: "text", text: "run" },
    parentConfig: { provider: "p", model: "m" } as AgentRuntimeConfig, parentDependencies: {} as AgentRuntimeDependencies }),
    close: async () => { f.prepareGate?.resolve(); f.disposeGate?.resolve(); await manager.dispose(); await providers.dispose(); } });
}

function coldEntries(original: string, tighter: string): AgentTranscriptEntry[] {
  return [{ type: "subagent_descriptor", sessionId: "cold", turnId: "initial", entryId: "descriptor", sequence: 1, createdAt: "now",
    descriptor: { version: 2, mode: "continuable", provider: "local", definitionId: "explore", parentSessionId: "parent",
      label: "cold", agentProvider: "p", agentModel: "m", definitionMaxTurns: null, operationDeadline: original } },
  { type: "agent_turn_enqueued", sessionId: "cold", turnId: "followup", itemId: "item", input: { type: "text", text: "earlier" },
    submitOptions: { execution: { runId: "followup:run", operationDeadline: tighter } }, entryId: "admission", sequence: 2, createdAt: "now" }];
}

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
async function until(predicate: () => boolean) {
  const end = Date.now() + 3000;
  while (!predicate()) { if (Date.now() > end) throw new Error("deadline test observation timed out"); await new Promise(resolve => setTimeout(resolve, 5)); }
}
