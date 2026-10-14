import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoopExtensionRegistry, defineAgentLoopExtension, type AgentLoopExtension, type AgentLoopExtensionContext } from "../../../src/agent/modules/transport/agentLoopExtensions.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import type { AgentLoopRuntimeFactoryInput } from "../../../src/agent/runtime/AgentLoopRuntimeFactory.js";
import { TurnRunner } from "../../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";

function context(): AgentLoopExtensionContext {
  return {
    turn: { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation" },
    modules: createSidecarModuleComposition({
      model: {
        async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
        async *stream() { },
      },
      toolExecution: { list: () => [], executeAll: async () => [] },
    }),
  };
}

const turn = { sessionId: "session", turnId: "turn", messages: [] };

test("TurnRunner forwards explicit extension inputs to its loop", async () => {
  const extensions = { "example.retrieval": { topK: 3 } };
  let observed: unknown;
  const runner = new TurnRunner({
    snapshotFileState: () => ({}),
    async *run(input) {
      observed = input.extensions;
      return {
        result: {
          type: "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
          usage: {}, permissionDenials: [], turns: 1, stopReason: "completed",
          startedAt: "2026-10-10T00:00:00.000Z", completedAt: "2026-10-10T00:00:00.001Z",
        },
        messages: input.turn.messages,
      };
    },
  }, new InMemoryTranscriptWriter());
  for await (const _event of runner.run({ ...turn, input: { type: "text", text: "hello" }, extensions })) {}
  assert.equal(observed, extensions);
  await runner.dispose();
});

test("registry rejects duplicate, unknown and invalid inputs before binding", async () => {
  let binds = 0;
  const extension = defineAgentLoopExtension({
    key: "example.first",
    parseInput(raw) {
      if (typeof raw !== "string") throw new Error("value must be a string");
      return raw;
    },
    bindTurn(_value, ctx) { binds++; return { modules: ctx.modules }; },
  });
  assert.throws(() => new AgentLoopExtensionRegistry([extension, extension]), /Duplicate.*example.first/);
  assert.throws(() => new AgentLoopExtensionRegistry([{ ...extension, key: " " }]), /must not be empty/);
  const registry = new AgentLoopExtensionRegistry([extension, {
    key: "example.second",
    parseInput() { throw new Error("count must be positive"); },
    bindTurn(_value, ctx) { binds++; return { modules: ctx.modules }; },
  }]);
  await assert.rejects(registry.bindTurn({ turn, extensions: { missing: 1 } }, context()), /Unknown.*missing/);
  await assert.rejects(registry.bindTurn({ turn, extensions: { "example.first": 4 } }, context()), /example.first.*value must be a string/);
  await assert.rejects(registry.bindTurn({ turn, extensions: { "example.first": "ok", "example.second": 0 } }, context()), /example.second.*count must be positive/);
  assert.equal(binds, 0);
  const inactive = await registry.bindTurn({ turn }, context());
  await inactive.dispose?.();
  assert.equal(binds, 0);
});

test("bindings follow registration order, wrap the previous view, and clean up in reverse", async () => {
  const seen: string[] = [];
  const ctx = context();
  const registry = new AgentLoopExtensionRegistry([
    {
      key: "example.first", parseInput: value => value,
      bindTurn(_value, context) {
        seen.push("first");
        assert.equal(Object.isFrozen(context.modules), true);
        return { modules: { ...context.modules, interaction: { elicitationAvailable: true } }, dispose: () => { seen.push("dispose-first"); } };
      },
    },
    {
      key: "example.second", parseInput: value => value,
      bindTurn(_value, context) {
        seen.push("second");
        assert.equal(context.modules.interaction?.elicitationAvailable, true);
        return { modules: context.modules, dispose: () => { seen.push("dispose-second"); } };
      },
    },
  ]);
  const bound = await registry.bindTurn({ turn, extensions: { "example.second": {}, "example.first": {} } }, ctx);
  assert.equal(ctx.modules.interaction?.elicitationAvailable, undefined);
  await bound.dispose?.();
  await bound.dispose?.();
  assert.deepEqual(seen, ["first", "second", "dispose-second", "dispose-first"]);
});

test("partial binding failure still runs every registered cleanup", async () => {
  const cleaned: string[] = [];
  const registry = new AgentLoopExtensionRegistry([
    {
      key: "first", parseInput: raw => raw, bindTurn(_value, ctx) {
        return { modules: ctx.modules, dispose() { cleaned.push("first"); } };
      }
    },
    {
      key: "second", parseInput: raw => raw, bindTurn(_value, ctx) {
        return { modules: ctx.modules, dispose() { cleaned.push("second"); throw new Error("cleanup failed"); } };
      }
    },
    { key: "third", parseInput: raw => raw, bindTurn() { throw new Error("binding failed"); } },
  ]);
  await assert.rejects(registry.bindTurn({ turn, extensions: { first: {}, second: {}, third: {} } }, context()), /binding and cleanup failed/);
  assert.deepEqual(cleaned, ["second", "first"]);
});

test("turn bindings have independent mutable state and cancellation stops later bindings", async () => {
  const values: number[][] = [];
  const controller = new AbortController();
  const extension: AgentLoopExtension = {
    key: "state", parseInput: raw => raw,
    bindTurn(_value, ctx) {
      const state: number[] = [];
      values.push(state);
      return { modules: ctx.modules, dispose: () => { state.push(1); } };
    },
  };
  const registry = new AgentLoopExtensionRegistry([extension]);
  const first = await registry.bindTurn({ turn, extensions: { state: {} } }, context());
  const second = await registry.bindTurn({ turn: { ...turn, turnId: "next" }, extensions: { state: {} } }, context());
  assert.notEqual(values[0], values[1]);
  await first.dispose?.();
  assert.deepEqual(values, [[1], []]);
  await second.dispose?.();
  controller.abort();
  const aborted = await registry.bindTurn({ turn, extensions: { state: {} } }, { ...context(), abortSignal: controller.signal });
  await aborted.dispose?.();
  assert.equal(values.length, 2);
});

test("cancellation during binding stops later extensions and preserves cleanup", async () => {
  const controller = new AbortController();
  const seen: string[] = [];
  const registry = new AgentLoopExtensionRegistry([
    {
      key: "first", parseInput: raw => raw,
      async bindTurn(_value, ctx) {
        controller.abort();
        return { modules: ctx.modules, dispose() { seen.push("cleanup"); } };
      },
    },
    {
      key: "second", parseInput: raw => raw,
      bindTurn(_value, ctx) { seen.push("second"); return { modules: ctx.modules }; },
    },
  ]);
  const binding = await registry.bindTurn(
    { turn, extensions: { first: true, second: true } },
    { ...context(), abortSignal: controller.signal },
  );
  await binding.dispose?.();
  assert.deepEqual(seen, ["cleanup"]);
});

// Compiled with the normal project check, never executed as a runtime test.
function inputTypeChecks() {
  type Extensions = { "example.retrieval": { topK: number } };
  const valid: AgentLoopInput<Extensions> = { turn, extensions: { "example.retrieval": { topK: 3 } } };
  const minimal: AgentLoopInput = { turn };
  // @ts-expect-error Unknown extension key.
  const unknown: AgentLoopInput<Extensions> = { turn, extensions: { typo: {} } };
  // @ts-expect-error Wrong plugin field type.
  const invalid: AgentLoopInput<Extensions> = { turn, extensions: { "example.retrieval": { topK: "3" } } };
  // @ts-expect-error The old flat input is no longer accepted.
  const flat: AgentLoopInput = { sessionId: "session", turnId: "turn", messages: [] };
  return [valid, minimal, unknown, invalid, flat];
}

function inferredFactoryTypeChecks(runtime: AgentLoopRuntimeFactoryInput) {
  const definition = defineAgentLoopExtension({
    key: "example.count",
    parseInput(raw) {
      if (typeof raw !== "number") throw new Error("expected number");
      return raw;
    },
    bindTurn(_value, ctx) { return { modules: ctx.modules }; },
  });
  const runner = createAgentLoopSidecarRuntimeFactory({
    connect() { throw new Error("type check only"); },
    extensions: [definition],
  })(runtime);
  runner.run({ turn, extensions: { "example.count": 3 } });
  // @ts-expect-error Factory infers the registered key.
  runner.run({ turn, extensions: { missing: 3 } });
  // @ts-expect-error Factory infers the parser output type.
  runner.run({ turn, extensions: { "example.count": "3" } });
}
