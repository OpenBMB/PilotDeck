import assert from "node:assert/strict";
import test from "node:test";
import { GatewayAgentEventProjector } from "../../src/gateway/client/GatewayAgentEventProjector.js";
import { applyGatewayEventToTuiState, type TuiEventReducerResult } from "../../src/adapters/channel/tui/app/types.js";

const initial = (): TuiEventReducerResult => ({ messages: [], activity: [], mode: "default", isRunning: false, pendingPermissions: [] });
const projector = new GatewayAgentEventProjector({ toolResultArtifacts: { persist: () => undefined } });
const block = (blockId: string, text: string, kind: "text" | "thinking" = "text", runId = "run") => projector.project({ runId, event: {
  type: "assistant_message", sessionId: "session", turnId: runId,
  message: { role: "assistant", content: [{ type: kind, text, blockId,
    timeline: { version: 1, turnId: runId, id: blockId, order: 1, revision: 1 } }] },
} });

test("TUI consumes original final-only canonical text and thinking blocks in their original order", () => {
  let state = initial();
  for (const event of [...block("thought", "reason", "thinking"), ...block("answer", "answer"), ...block("second", "tail")]) {
    assert.equal(event.type, "assistant_block"); state = applyGatewayEventToTuiState(state, event);
  }
  assert.deepEqual(state.messages.map(message => message.role === "assistant" ? message.text || message.thinking : "other"), ["reason", "answer", "tail"]);
});

test("TUI canonical final replaces partial text for the same original run and block without replay duplication", () => {
  let state = initial();
  state = applyGatewayEventToTuiState(state, { type: "assistant_text_delta", runId: "run", blockId: "answer", text: "par" });
  for (const event of [...block("answer", "complete"), ...block("answer", "complete")]) state = applyGatewayEventToTuiState(state, event);
  assert.equal(state.messages.length, 1); assert.equal((state.messages[0] as any).text, "complete");
  for (const event of block("answer", "next turn", "text", "next")) state = applyGatewayEventToTuiState(state, event);
  assert.equal(state.messages.length, 2); assert.equal((state.messages[0] as any).text, "complete");
  assert.equal((state.messages[1] as any).text, "next turn");
});

test("TUI legacy unkeyed deltas retain original text and thinking accumulation", () => {
  let state = initial();
  for (const event of [{ type: "assistant_thinking_delta", text: "think" }, { type: "assistant_text_delta", text: "one" },
    { type: "assistant_text_delta", text: "two" }]) state = applyGatewayEventToTuiState(state, event as any);
  assert.deepEqual(state.messages, [{ role: "assistant", text: "onetwo", thinking: "think" }]);
});

test("TUI original result_unknown Gateway error clears running controls and preserves uncertainty text", () => {
  const state = { ...initial(), isRunning: true, activity: [{ id: "tool", text: "tool", status: "running" as const }],
    pendingPermissions: [{ requestId: "request", toolName: "tool", payload: {} }] };
  const projected = applyGatewayEventToTuiState(state, { type: "error", code: "result_unknown", message: "Original outcome unknown", recoverable: false });
  assert.equal(projected.isRunning, false); assert.deepEqual(projected.activity, []);
  assert.deepEqual(projected.pendingPermissions, []); assert.deepEqual(projected.messages, [{ role: "error", text: "Original outcome unknown" }]);
});

test("TUI canonical thinking final replaces partial thinking without erasing text blocks", () => {
  let state = initial();
  state = applyGatewayEventToTuiState(state, { type: "assistant_thinking_delta", runId: "run", blockId: "thought", text: "part" });
  for (const event of [...block("thought", "final thought", "thinking"), ...block("answer", "answer")]) state = applyGatewayEventToTuiState(state, event);
  assert.equal(state.messages.length, 2); assert.equal((state.messages[0] as any).thinking, "final thought");
  assert.equal((state.messages[1] as any).text, "answer");
});

test("TUI legacy text after a keyed block cannot erase its replay identity", () => {
  let state = initial();
  for (const event of block("answer", "canonical")) state = applyGatewayEventToTuiState(state, event);
  state = applyGatewayEventToTuiState(state, { type: "assistant_text_delta", text: "legacy" });
  for (const event of block("answer", "canonical")) state = applyGatewayEventToTuiState(state, event);
  assert.deepEqual(state.messages.map(message => message.role === "assistant" ? message.text : "other"), ["canonical", "legacy"]);
});
