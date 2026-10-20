import assert from "node:assert/strict";
import test from "node:test";
import { applyModelEventToAssembler, assembleAssistantMessage, createModelMessageAssemblerState } from "../../../src/model/streaming/assembleModelMessage.js";
import { applyCanonicalUsage } from "../../../src/model/streaming/usageMode.js";
import { createZeroUsageState, observeEventForZeroUsage, shouldRetryZeroUsage } from "../../../src/router/retry/zeroUsageRetry.js";
import { normalizeAnthropicStreamEvent } from "../../../src/model/providers/anthropic/stream.js";
import { normalizeOpenAIResponsesStreamEvent } from "../../../src/model/providers/openai-responses/stream.js";
import { normalizeGoogleStreamEvent, createGoogleStreamState } from "../../../src/model/providers/google/stream.js";
import { normalizeOpenAIUsage } from "../../../src/model/response/normalizeUsage.js";

test("snapshot replaces repeated fields, inherits omitted fields, and keeps attempts separate", () => {
  const state = createModelMessageAssemblerState();
  applyModelEventToAssembler(state, { type: "usage", usageMode: "snapshot", attemptId: "a", usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12 } });
  applyModelEventToAssembler(state, { type: "usage", usageMode: "snapshot", attemptId: "a", usage: { outputTokens: 3 } });
  applyModelEventToAssembler(state, { type: "usage", usageMode: "snapshot", attemptId: "b", usage: { inputTokens: 4, outputTokens: 1, totalTokens: 5 } });
  assert.deepEqual(present(assembleAssistantMessage(state).usage), { inputTokens: 14, outputTokens: 4, totalTokens: 17 });
});

test("delta mode accumulates per attempt and legacy events retain additive behavior", () => {
  assert.deepEqual(present(applyCanonicalUsage({ inputTokens: 4, totalTokens: 4 }, { outputTokens: 2 }, "delta")), { inputTokens: 4, outputTokens: 2, totalTokens: 4 });
  const state = createModelMessageAssemblerState();
  applyModelEventToAssembler(state, { type: "usage", usage: { inputTokens: 1, outputTokens: 2 } });
  applyModelEventToAssembler(state, { type: "usage", usage: { inputTokens: 3, outputTokens: 4 } });
  assert.deepEqual(present(assembleAssistantMessage(state).usage), { inputTokens: 4, outputTokens: 6 });
});

test("zero usage retry uses negotiated snapshot/delta accounting without treating unknown as zero", () => {
  const state = createZeroUsageState();
  for (const event of [
    { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "a", usage: { inputTokens: 5, outputTokens: 0, totalTokens: 5 } },
    { type: "message_end" as const, finishReason: "stop" as const },
  ]) observeEventForZeroUsage(state, event);
  assert.equal(shouldRetryZeroUsage(state), false);
  const unknown = createZeroUsageState();
  observeEventForZeroUsage(unknown, { type: "message_end", finishReason: "stop" });
  assert.equal(shouldRetryZeroUsage(unknown), true);
});

test("Anthropic message_start usage is retained when later delta omits fields", () => {
  const events = normalizeAnthropicStreamEvent({ type: "message_start", message: { usage: { input_tokens: 7, cache_read_input_tokens: 2 } } });
  assert.equal(events[1]?.type, "usage");
  assert.deepEqual(present(events[1]?.type === "usage" ? events[1].usage : undefined), { inputTokens: 7, cacheReadTokens: 2, totalTokens: 9 });
});

test("Responses incomplete preserves provider usage and Google finalizer emits usage", () => {
  const responseEvents = normalizeOpenAIResponsesStreamEvent({ type: "response.incomplete", response: { id: "r", usage: { input_tokens: 3, output_tokens: 1, total_tokens: 4 } } });
  assert.equal(responseEvents.some(event => event.type === "usage"), true);
  const googleEvents = normalizeGoogleStreamEvent({ usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 1, totalTokenCount: 4 }, candidates: [{ finishReason: "STOP" }] }, createGoogleStreamState());
  assert.equal(googleEvents.some(event => event.type === "usage"), true);
});

test("official usage normalizer leaves omitted values unknown instead of filling zero", () => {
  assert.deepEqual(present(normalizeOpenAIUsage({ prompt_tokens: 5 })), { inputTokens: 5, totalTokens: 5 });
});

function present(value: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  return value && Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));
}
