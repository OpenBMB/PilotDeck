import assert from "node:assert/strict";
import test from "node:test";
import type { AgentHandle, AgentFollowupOptions } from "../../../src/agent/scope/AgentHandle.js";
import type { AgentInput } from "../../../src/agent/protocol/input.js";
import type { AgentTranscriptEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import { bindSubagentContinuationPort } from "../../../src/agent/sub/SubagentContinuationPort.js";
import type {
  FollowupContinuableSubagentRequest,
  StartContinuableSubagentRequest,
} from "../../../src/agent/sub/SubagentContinuationManager.js";
import { SubagentContinuationManager } from "../../../src/agent/sub/SubagentContinuationManager.js";
import { SubagentProviderRegistry } from "../../../src/agent/sub/SubagentProviderRegistry.js";
import { SUBAGENT_DEFINITIONS } from "../../../src/agent/sub/builtinSubagentTypes.js";

test("unkeyed continuation start stays independent, while followup carries child identity", async () => {
  const starts: StartContinuableSubagentRequest[] = [];
  const followups: FollowupContinuableSubagentRequest[] = [];
  const parent = { sessionId: "parent" } as AgentHandle;
  const port = bindSubagentContinuationPort({
    manager: {
      start: async (request) => {
        starts.push(request);
        return {
          childSessionId: `child-${starts.length}`,
          itemId: `item-${starts.length}`,
          turnId: `turn-${starts.length}`,
        };
      },
      followup: async (request) => {
        followups.push(request);
        return { childSessionId: request.childSessionId, itemId: "item-followup", turnId: "turn-followup" };
      },
    },
    parent,
    parentConfig: {} as AgentRuntimeConfig,
    parentDependencies: {} as AgentRuntimeDependencies,
    provider: "local",
  });

  const request = { label: "inspect", definitionId: "explore", prompt: "inspect the child" };
  const [first, replay] = await Promise.all([port.start(request), port.start(structuredClone(request))]);
  assert.notEqual(first.childSessionId, replay.childSessionId);
  assert.equal(starts.length, 2);
  assert.equal("requestId" in starts[0]!, false);
  assert.equal("operationId" in starts[0]!, false);

  const continued = await port.followup({ childSessionId: first.childSessionId, message: "continue" });
  assert.equal(continued.childSessionId, first.childSessionId);
  assert.deepEqual(followups.map((entry) => entry.childSessionId), [first.childSessionId]);
});

test("scoped concurrent start and replay return one original admission with copied inputs", async () => {
  const f = fixture();
  try {
    const gate = deferred();
    f.prepareGate = gate.promise;
    const request = f.request();
    const first = f.manager.start(request);
    const second = f.manager.start(f.request());
    request.input = { type: "text", text: "caller mutated" };
    request.definition.allowedTools = ["caller mutated"];
    request.requestScope!.turnId = "caller mutated";
    await f.preparing.promise;
    assert.equal(f.prepares, 1);
    gate.resolve();
    const accepted = await first;
    assert.deepEqual(await second, accepted);
    accepted.turnId = "consumer mutated";
    const replay = await f.manager.start(f.request());
    assert.notEqual(replay.turnId, accepted.turnId);
    assert.deepEqual(f.inputs, [{ type: "text", text: "initial" }]);
    assert.equal(f.creates, 1);
    assert.equal(f.admissions.length, 1);
    await assert.rejects(f.manager.start({ ...f.request(), input: { type: "text", text: "conflict" } }), /payload conflict/);
    assert.equal(f.creates, 1);
    await f.manager.disposeChild(replay.childSessionId);
    assert.deepEqual(await f.manager.start(f.request()), replay);
    assert.equal(f.creates, 1);
  } finally { await f.close(); }
});

test("scope, parent and key separate delegations; missing scope rejects before provider work", async () => {
  const f = fixture();
  try {
    const base = await f.manager.start(f.request());
    for (const requestScope of [
      { turnId: "another-turn" },
      { turnId: "parent-turn", runId: "another-run" },
      { turnId: "parent-turn", operationId: "another-operation" },
    ]) {
      assert.notEqual((await f.manager.start({ ...f.request(), requestScope })).childSessionId, base.childSessionId);
    }
    assert.notEqual((await f.manager.start({ ...f.request(), requestId: "another-call" })).childSessionId, base.childSessionId);
    assert.notEqual((await f.manager.start({ ...f.request(), parent: f.otherParent })).childSessionId, base.childSessionId);
    await assert.rejects(f.manager.start({ ...f.request(), requestScope: undefined }), /requires a call scope/);
    assert.equal(f.creates, 6);
    const unkeyed = { ...f.request(), requestId: undefined, requestScope: undefined };
    assert.notEqual((await f.manager.start(unkeyed)).childSessionId, (await f.manager.start(unkeyed)).childSessionId);
  } finally { await f.close(); }
});

test("bound Port consumes the real scoped request through Manager without replacing the parent", async () => {
  const f = fixture();
  try {
    const request = f.request();
    const port = bindSubagentContinuationPort({ manager: f.manager, parent: f.parent,
      parentConfig: request.parentConfig, parentDependencies: request.parentDependencies, provider: "local" });
    const input = { requestId: "bound-call", requestScope: { turnId: "bound-turn", runId: "run", operationId: "op" },
      label: "inspect", definitionId: "explore", prompt: "inspect" };
    const [first, replay] = await Promise.all([port.start(input), port.start(structuredClone(input))]);
    assert.deepEqual(first, replay);
    assert.equal(f.creates, 1);
    assert.equal(f.admissions.length, 1);
  } finally { await f.close(); }
});

test("default start submit options do not acquire undefined transient fields", async () => {
  const f = fixture();
  try {
    const request = f.request();
    const port = bindSubagentContinuationPort({ manager: f.manager, parent: f.parent,
      parentConfig: request.parentConfig, parentDependencies: request.parentDependencies, provider: "local" });
    await port.start({ label: "default", prompt: "default" });
    assert.equal(Object.hasOwn(f.followupOptions[0]!, "observation"), false);
    assert.equal(Object.hasOwn(f.followupOptions[0]!, "invocationLogSink"), false);
  } finally { await f.close(); }
});

test("continuation runs retain the admitted definition turn limit and narrower call policy", async () => {
  const f = fixture();
  try {
    const request = f.request();
    request.definition.maxTurns = 4;
    request.submitOptions = { maxTurns: 9 };
    const child = await f.manager.start(request);
    assert.equal(f.descriptors[0]!.definitionMaxTurns, 4);
    assert.equal(f.followupOptions[0]!.maxTurns, 4);
    request.definition.maxTurns = 99;
    for (const maxTurns of [undefined, 9, 2]) {
      await f.manager.followup({ childSessionId: child.childSessionId, parent: f.parent,
        input: { type: "text", text: "continue" },
        ...(maxTurns === undefined ? {} : { submitOptions: { maxTurns } }),
      });
    }
    assert.deepEqual(f.followupOptions.map(options => options.maxTurns), [4, 4, 4, 2]);
    const uncapped = f.request();
    delete uncapped.definition.maxTurns;
    delete uncapped.requestId;
    uncapped.submitOptions = { maxTurns: 3 };
    await f.manager.start(uncapped);
    assert.equal(f.descriptors[1]!.definitionMaxTurns, null);
    assert.equal(f.followupOptions[4]!.maxTurns, 3);
    const narrower = f.request();
    delete narrower.requestId;
    narrower.definition.maxTurns = 4;
    narrower.submitOptions = { maxTurns: 2 };
    await f.manager.start(narrower);
    assert.equal(f.followupOptions[5]!.maxTurns, 2);
  } finally { await f.close(); }
});

test("cold continuation consumes only durable turn limits and rejects unknown legacy grants", async t => {
  for (const limit of [4, null, undefined] as const) {
    await t.test(String(limit), async () => {
      const f = fixture();
      try {
        f.entries = [{ type: "subagent_descriptor", sessionId: "cold", turnId: "initial",
          entryId: "descriptor", sequence: 1, createdAt: "now", descriptor: {
            version: 2, mode: "continuable", provider: "local", definitionId: "explore",
            parentSessionId: f.parent.sessionId, label: "cold", agentProvider: "p", agentModel: "m",
            ...(limit === undefined ? {} : { definitionMaxTurns: limit }),
          } }];
        const request = { childSessionId: "cold", parent: f.parent, input: { type: "text" as const, text: "resume" } };
        if (limit === undefined) {
          await assert.rejects(f.manager.followup(request), /no durable definition turn-limit capability/);
          assert.equal(f.resumes, 0);
          assert.equal(f.followupOptions.length, 0);
        } else {
          await f.manager.followup({ ...request, submitOptions: { maxTurns: 9 } });
          await f.manager.followup({ ...request, submitOptions: { maxTurns: 2 } });
          assert.equal(f.resumes, 1);
          assert.deepEqual(f.followupOptions.map(options => options.maxTurns), [limit ?? 9, 2]);
        }
      } finally { await f.close(); }
    });
  }
});

test("failed or cancelled keyed starts retain the original rejection without a second child", async t => {
  for (const mode of ["prepare", "admission", "cancel"] as const) {
    await t.test(mode, async () => {
      const f = fixture();
      try {
        const original = new Error(`${mode} failure`);
        if (mode === "prepare") f.prepareError = original;
        if (mode === "admission") f.admissionError = original;
        const controller = new AbortController();
        if (mode === "cancel") {
          const gate = deferred();
          f.prepareGate = gate.promise;
          const first = f.manager.start({ ...f.request(), abortSignal: controller.signal });
          const rejected = assert.rejects(first, /aborted/);
          await f.preparing.promise;
          controller.abort("cancelled during prepare");
          gate.resolve();
          await rejected;
          await assert.rejects(f.manager.start(f.request()), /aborted/);
        } else {
          await assert.rejects(f.manager.start(f.request()), error => error === original);
          await assert.rejects(f.manager.start(f.request()), error => error === original);
        }
        assert.equal(f.prepares, 1);
        assert.equal(f.creates, mode === "admission" ? 1 : 0);
        assert.equal(f.manager.size, 0);
      } finally { await f.close(); }
    });
  }
});

test("settlement references only the latest admitted child turn after drain", async t => {
  for (const mode of ["missing", "success", "aborted", "error", "max_turns", "other-turn", "conflict", "identity", "no-id", "bad-sequence", "io"] as const) {
    await t.test(mode, async () => {
      const f = fixture();
      try {
        const started = await f.manager.start(f.request());
        const accepted = await f.manager.followup({ childSessionId: started.childSessionId,
          parent: f.parent, input: { type: "text", text: "later" } });
        const entry = terminal(accepted.childSessionId, accepted.turnId);
        f.entries = [entry];
        if (mode === "missing") f.entries = [];
        if (mode === "other-turn") f.entries = [terminal(started.childSessionId, started.turnId)];
        if (mode === "conflict") f.entries.push(structuredClone(entry));
        if (mode === "identity") entry.result.sessionId = "foreign";
        if (mode === "no-id") delete entry.entryId;
        if (mode === "bad-sequence") entry.sequence = -1;
        if (mode === "io") f.inspectError = new Error("reader unavailable");
        if (mode === "aborted" || mode === "error" || mode === "max_turns") entry.result.type = mode;
        await f.manager.disposeChild(accepted.childSessionId);
        const notice = f.notices.at(-1)!;
        const valid = ["success", "aborted", "error", "max_turns"].includes(mode);
        assert.match(notice.input.type === "text" ? notice.input.text : "", new RegExp(
          `settled: ${valid ? mode === "success" ? "completed" : mode === "aborted" ? "aborted" : "failed" : "unknown"}`));
        assert.deepEqual(notice.options.metadata, valid ? { subagentResultReference: {
          childSessionId: accepted.childSessionId, turnId: accepted.turnId, entryId: "terminal-entry", sequence: 5,
        } } : undefined);
        assert.equal(f.disposals, 1);
        assert.equal(f.inspects, 1);
        assert.equal(await f.manager.disposeChild(accepted.childSessionId), false);
        assert.deepEqual(await f.manager.start(f.request()), started);
        assert.equal(f.creates, 1);
        assert.equal(f.notices.length, 1);
        assert.deepEqual(f.order.slice(-2), ["dispose", "inspect"]);
      } finally { await f.close(); }
    });
  }
});

function fixture() {
  let id = 0;
  const notices: Array<{ input: AgentInput; options: AgentFollowupOptions }> = [];
  const parent = { sessionId: "parent", state: "active", followup: async (input: AgentInput, options: AgentFollowupOptions = {}) => {
    notices.push({ input, options });
    return { itemId: "notice", turnId: "notice-turn" };
  } } as AgentHandle;
  const otherParent = { sessionId: "other-parent", state: "active" } as AgentHandle;
  const state = {
    prepares: 0, creates: 0, resumes: 0, disposals: 0, inspects: 0,
    preparing: deferred(), prepareGate: Promise.resolve(),
    prepareError: undefined as Error | undefined, admissionError: undefined as Error | undefined,
    inspectError: undefined as Error | undefined,
    inputs: [] as AgentInput[], admissions: [] as Array<{ itemId: string; turnId: string }>,
    followupOptions: [] as AgentFollowupOptions[],
    descriptors: [] as Array<{ definitionMaxTurns?: number | null }>,
    entries: [] as AgentTranscriptEntry[], order: [] as string[],
  };
  const providers = new SubagentProviderRegistry();
  providers.register("local", { name: "local", capabilities: { continuation: true, depthLimit: true, toolFilter: true },
    prepareContinuable: async () => {
      state.prepares++;
      state.preparing.resolve();
      await state.prepareGate;
      if (state.prepareError) throw state.prepareError;
      return {};
    } });
  const childHandle = (childSessionId: string) => ({ sessionId: childSessionId, state: "active", session: {
    recordSubagentDescriptor: async (_turnId: string, descriptor: { definitionMaxTurns?: number | null }) => {
      state.descriptors.push(descriptor);
    }, snapshot: () => ({ status: "idle" }),
  }, followup: async (input: AgentInput, options: AgentFollowupOptions) => {
    state.followupOptions.push(options);
    if (state.admissionError) throw state.admissionError;
    const accepted = { itemId: options.itemId!, turnId: options.turnId! };
    state.inputs.push(structuredClone(input));
    state.admissions.push(accepted);
    return accepted;
  }, dispose: async () => { state.disposals++; state.order.push("dispose"); } } as unknown as AgentHandle);
  const manager = new SubagentContinuationManager({
    providers, uuid: () => `id-${++id}`,
    agents: { get: name => name === parent.sessionId ? parent : name === otherParent.sessionId ? otherParent : undefined },
    host: {
      create: async ({ childSessionId }) => {
        state.creates++;
        return childHandle(childSessionId);
      },
      inspect: async () => {
        state.inspects++;
        state.order.push("inspect");
        if (state.inspectError) throw state.inspectError;
        return { entries: state.entries };
      },
      resume: async ({ childSessionId }) => { state.resumes++; return childHandle(childSessionId); },
    },
  });
  return Object.assign(state, { manager, parent, otherParent, notices,
    request: (): StartContinuableSubagentRequest => ({
      requestId: "call", requestScope: { turnId: "parent-turn" }, parent, provider: "local", label: "inspect",
      definition: structuredClone(SUBAGENT_DEFINITIONS.explore),
      parentConfig: { provider: "p", model: "m" } as AgentRuntimeConfig,
      parentDependencies: {} as AgentRuntimeDependencies, input: { type: "text", text: "initial" },
    }), close: async () => { await manager.dispose(); await providers.dispose(); },
  });
}

function terminal(sessionId: string, turnId: string): Extract<AgentTranscriptEntry, { type: "turn_result" }> {
  return { type: "turn_result", sessionId, turnId, entryId: "terminal-entry", sequence: 5, createdAt: "now", result: {
    type: "success", sessionId, turnId, stopReason: "completed", usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
    permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now",
  } };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
