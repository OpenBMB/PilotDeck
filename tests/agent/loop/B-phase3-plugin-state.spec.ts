import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { LoopPluginRuntime } from "../../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { LoopPlugin, LoopPluginState } from "../../../src/agent/loop/plugins/protocol.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { CanonicalModelEvent } from "../../../src/model/index.js";

const input = { turn: { sessionId: "s", turnId: "t", messages: [] } };
const restored: LoopPluginState = { first: { version: 1, value: { count: 7 } }, second: { version: 1, value: { count: 9 } } };

for (const partial of [false, true]) {
  test(`rejected state initialization preserves the entire restored snapshot (partial=${partial})`, async () => {
    let disposes = 0;
    const before = structuredClone(restored);
    const definitions: LoopPlugin[] = [
      ...(partial ? [{ id: "first", apiVersion: 2 as const, create: () => ({
        snapshot: () => ({ version: 2, value: { count: 100 } }), dispose: () => { disposes++; },
      }) }] : []),
      { id: "second", apiVersion: 2, create: ({ state }) => {
        assert.equal(state?.version, 1);
        throw new Error("Unsupported state version: 1");
      } },
    ];
    const runtime = createRuntime(definitions, restored);
    try {
      await assert.rejects(runtime.initialize(input), error => error instanceof Error
        && error.message === "AgentLoop plugin second failed during create"
        && error.cause instanceof Error && error.cause.message === "Unsupported state version: 1");
      await runtime.finish(undefined);
      assert.deepEqual(runtime.snapshot(), before);
      const copy = runtime.snapshot();
      copy.second.value = "caller mutation";
      assert.deepEqual(runtime.snapshot(), before);
      assert.deepEqual(restored, before);
    } finally { await runtime.dispose(); }
    assert.equal(disposes, partial ? 1 : 0);
  });
}

test("successful current-version initialization publishes an isolated updated snapshot", async () => {
  const runtime = createRuntime([{ id: "first", apiVersion: 2, create: ({ state }) => {
    assert.deepEqual(state, restored.first);
    assert.ok(Object.isFrozen(state?.value));
    return { snapshot: () => ({ version: 1, value: { count: 8 } }) };
  } }], { first: restored.first });
  try {
    await runtime.initialize(input);
    assert.deepEqual(runtime.snapshot(), { first: { version: 1, value: { count: 8 } } });
    assert.deepEqual(restored.first, { version: 1, value: { count: 7 } });
  } finally { await runtime.dispose(); }
});

test("AgentLoop finalization after rejected upgrade preserves state and performs no model or tool work", async () => {
  let models = 0, tools = 0;
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp" }), agentLoop: { plugins: [{ id: "second" }] } };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
    model: { async prepare({ request }) { models++; return { request, provider: "p", model: "m" }; }, async *stream() {} },
    toolExecution: { list: () => [], async executeAll() { tools++; return []; } },
  }, context: { async prepareForModel(value) {
    return { messages: value.messages, tools: value.tools, systemPromptParts: [], diagnostics: [], boundaries: [] };
  } } }), [{ id: "second", apiVersion: 2, create: () => { throw new Error("Unsupported state version: 1"); } }], structuredClone(restored));
  const iterator = loop.run(input);
  while (true) {
    const next = await iterator.next();
    if (next.done) { assert.equal(next.value.result.type, "error"); break; }
  }
  assert.deepEqual(loop.snapshotPluginState(), restored);
  assert.deepEqual([models, tools], [0, 0]);
});

function createRuntime(definitions: LoopPlugin[], state: LoopPluginState) {
  return new LoopPluginRuntime({ now: () => new Date(0), services: {} as never, options: [],
    emitStatus: async () => assert.fail("unexpected status"),
  }, definitions, state);
}

test("declared current state and adjacent migration reach create as independent frozen JSON copies", async () => {
  for (const version of [1, 2]) {
    const source: LoopPluginState = { first: { version, value: { count: 7 } }, inactive: restored.second };
    const before = structuredClone(source);
    let migrations = 0, created: unknown;
    const runtime = createRuntime([{ id: "first", apiVersion: 2, state: { version: 2, migrate(state) {
      migrations++;
      assert.ok(Object.isFrozen(state));
      assert.ok(Object.isFrozen(state.value));
      return { version: 2, value: { previous: state.value, migrated: true } };
    } }, create: ({ state }) => {
      created = state;
      assert.ok(Object.isFrozen(state?.value));
      return {};
    } }], source);
    try {
      await runtime.initialize(input);
      const expected = version === 1 ? { version: 2, value: { previous: { count: 7 }, migrated: true } } : source.first;
      assert.deepEqual(created, expected);
      assert.equal(migrations, version === 1 ? 1 : 0);
      assert.deepEqual(runtime.snapshot(), { first: expected, inactive: before.inactive });
      assert.deepEqual(source, before);
    } finally { await runtime.dispose(); }
  }
});

const invalidVersions: Array<{ name: string; sourceVersion: number; targetVersion: number; migrate?: NonNullable<LoopPlugin["state"]>["migrate"] }> = [
  { name: "future", sourceVersion: 3, targetVersion: 2 },
  { name: "non-adjacent", sourceVersion: 1, targetVersion: 3, migrate: () => assert.fail("non-adjacent migration ran") },
  { name: "missing migration", sourceVersion: 1, targetVersion: 2 },
  { name: "invalid declaration", sourceVersion: 1, targetVersion: Number.MAX_SAFE_INTEGER + 1 },
  { name: "wrong migration target", sourceVersion: 1, targetVersion: 2, migrate: () => ({ version: 3, value: {} }) },
  { name: "non-JSON migration", sourceVersion: 1, targetVersion: 2, migrate: () => ({ version: 2, value: Number.NaN }) },
];
for (const scenario of invalidVersions) {
  test(`${scenario.name} is rejected before create without replacing original state`, async () => {
    const source: LoopPluginState = { first: { version: scenario.sourceVersion, value: { count: 7 } } };
    let creates = 0;
    const runtime = createRuntime([{ id: "first", apiVersion: 2,
      state: { version: scenario.targetVersion, ...(scenario.migrate ? { migrate: scenario.migrate } : {}) },
      create: () => { creates++; return {}; },
    }], source);
    try {
      await assert.rejects(runtime.initialize(input), /failed during create/);
      assert.equal(creates, 0);
      assert.deepEqual(runtime.snapshot(), source);
    } finally { await runtime.dispose(); }
  });
}

test("migration exception remains the original cause and does not publish partial state", async () => {
  const failure = new Error("original migration failure");
  let creates = 0;
  const runtime = createRuntime([{ id: "first", apiVersion: 2, state: { version: 2, migrate() { throw failure; } },
    create: () => { creates++; return {}; },
  }], restored);
  try {
    await assert.rejects(runtime.initialize(input), error => error instanceof Error && error.cause === failure);
    assert.equal(creates, 0);
    assert.deepEqual(runtime.snapshot(), restored);
  } finally { await runtime.dispose(); }
});

test("invalid successful snapshot is rejected and cancellation preserves the original snapshot", async () => {
  const controller = new AbortController();
  const runtime = createRuntime([{ id: "first", apiVersion: 2, state: { version: 1 },
    create: () => ({ snapshot: () => ({ version: 2, value: { count: 100 } }) }),
  }], restored);
  try {
    await runtime.initialize({ ...input, execution: { abortSignal: controller.signal } });
    assert.throws(() => runtime.snapshot(), /Invalid state version/);
    controller.abort();
    assert.deepEqual(runtime.snapshot(), restored);
  } finally { await runtime.dispose(); }
});

for (const outcome of ["success", "error", "aborted", "snapshot failure"] as const) {
  test(`AgentLoop ${outcome} retains the correct state without changing the business outcome`, async () => {
    const controller = new AbortController();
    const source = structuredClone(restored);
    const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp" }), agentLoop: { plugins: [{ id: "first" }] } };
    let sends = 0, snapshots = 0, disposes = 0;
    const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
      model: { async prepare({ request }) { return { request, provider: "p", model: "m" }; }, async *stream(): AsyncGenerator<CanonicalModelEvent> {
        sends++;
        if (outcome === "aborted") controller.abort();
        if (outcome === "error") yield { type: "error", error: {
          provider: "p", protocol: "openai", code: "original", message: "original model failure", retryable: false,
        } };
        else {
          yield { type: "text_delta", text: "done" };
          yield { type: "message_end", finishReason: "stop" };
        }
      } },
      toolExecution: { list: () => [], async executeAll() { assert.fail("no tool execution expected"); } },
    }, context: { async prepareForModel(value) {
      return { messages: value.messages, tools: value.tools, systemPromptParts: [], diagnostics: [], boundaries: [] };
    } } }), [{ id: "first", apiVersion: 2, state: { version: 1 }, create: () => ({ snapshot() {
      snapshots++;
      if (outcome === "snapshot failure") throw new Error("original snapshot failure");
      return { version: 1, value: { count: 8 } };
    }, dispose() { disposes++; } }) }], source);
    source.first.value = "caller mutation";
    const iterator = loop.run({ ...input, execution: { abortSignal: controller.signal } });
    while (true) {
      const next = await iterator.next();
      if (next.done) {
        assert.equal(next.value.result.type, outcome === "snapshot failure" ? "success" : outcome);
        if (outcome === "success") {
          assert.deepEqual(next.value.pluginStateCandidate, { first: { version: 1, value: { count: 8 } }, second: restored.second });
          next.value.pluginStateCandidate!.first.value.count = 100;
        } else assert.equal(Object.hasOwn(next.value, "pluginStateCandidate"), false);
        break;
      }
    }
    assert.deepEqual(loop.snapshotPluginState(), outcome === "success"
      ? { first: { version: 1, value: { count: 8 } }, second: restored.second } : restored);
    assert.equal(snapshots, outcome === "success" || outcome === "snapshot failure" ? 1 : 0);
    assert.equal(sends, 1);
    assert.equal(disposes, 1);
  });
}
