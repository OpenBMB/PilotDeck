import assert from "node:assert/strict";
import test from "node:test";
import { LoopPluginRuntime } from "../../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { PolicyFrame } from "../../../src/agent/loop/plugins/internal.js";
import type { LoopSnapshot } from "../../../src/agent/loop/plugins/protocol.js";
import { policyHook } from "../../../src/agent/loop/plugins/builtin/policyPlugin.js";

test("B: effect feedback contains isolated state without host capabilities", async () => {
  let feedback: unknown;
  const runtime = new LoopPluginRuntime({ now: () => new Date(0), services: {} as never, options: [],
    emitStatus: async () => { throw new Error("unexpected status"); } }, [{
    id: "feedback", apiVersion: 2, create: () => ({ hooks: { beforeRequest: async function* () {
      feedback = yield { type: "appendContext", messages: [{ role: "user", content: [{ type: "text", text: "context" }] }] };
      return {};
    } } }),
  }]);
  const frame: PolicyFrame = { input: { turn: { sessionId: "s", turnId: "t", messages: [] },
    host: { persistence: { onDurableMessage: () => {} } }, execution: { abortSignal: new AbortController().signal } }, messages: [] };
  await runtime.initialize(frame.input);
  for await (const _event of runtime.dispatch("beforeRequest", frame)) { /* drain */ }
  const saved = feedback as LoopSnapshot;
  assert.ok(Object.isFrozen(saved));
  assert.ok(Object.isFrozen(saved.messages[0].content));
  assert.equal("host" in saved.input, false);
  assert.equal("execution" in saved.input, false);
  assert.equal(saved.messages.length, 1);
  assert.notEqual(saved.messages, frame.messages);
  await runtime.dispose();
});

test("B: closing a plugin drains finally yields before returning", async () => {
  let cleaned = false;
  const runtime = new LoopPluginRuntime({ now: () => new Date(0), services: {} as never, options: [],
    emitStatus: async () => { throw new Error("unexpected status"); } }, [{
    id: "cleanup", apiVersion: 2, create: () => ({ hooks: { beforeRequest: async function* () {
      try {
        yield { type: "event", event: { type: "turn_continued", sessionId: "s", turnId: "t", reason: "next_turn" } };
      } finally {
        yield { type: "event", event: { type: "turn_continued", sessionId: "s", turnId: "t", reason: "next_turn" } };
        cleaned = true;
      }
      return {};
    } } }),
  }]);
  const frame: PolicyFrame = { input: { turn: { sessionId: "s", turnId: "t", messages: [] } }, messages: [] };
  await runtime.initialize(frame.input);
  const iterator = runtime.dispatch("beforeRequest", frame);
  assert.equal((await iterator.next()).done, false);
  assert.equal((await iterator.return(undefined as never)).done, true);
  assert.equal(cleaned, true);
  await runtime.dispose();
});

test("B: closing a built-in policy drains its calculation finally yields", async () => {
  let cleaned = false;
  const hook = policyHook("beforeRequest", async function* (frame) {
    try {
      yield { type: "turn_continued", sessionId: "s", turnId: "t", reason: "next_turn" };
    } finally {
      yield { type: "turn_continued", sessionId: "s", turnId: "t", reason: "next_turn" };
      cleaned = true;
    }
    return { type: "proceed", messages: frame.messages };
  });
  const runtime = new LoopPluginRuntime({ now: () => new Date(0), services: {} as never, options: [],
    emitStatus: async () => { throw new Error("unexpected status"); } }, [{
    id: "arbitrary-policy-name", apiVersion: 2, create: () => ({ hooks: { beforeRequest: hook } }),
  }]);
  const frame: PolicyFrame = { input: { turn: { sessionId: "s", turnId: "t", messages: [] } }, messages: [] };
  await runtime.initialize(frame.input);
  const iterator = runtime.dispatch("beforeRequest", frame);
  assert.equal((await iterator.next()).done, false);
  await iterator.return(undefined as never);
  assert.equal(cleaned, true);
  await runtime.dispose();
});
