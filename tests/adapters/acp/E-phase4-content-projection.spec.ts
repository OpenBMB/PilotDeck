import assert from "node:assert/strict";
import test from "node:test";
import { projectAcpPrompt, projectGatewayContent } from "../../../src/adapters/acp/GatewayAcpContentProjector.js";
import type { GatewayEvent } from "../../../src/gateway/protocol/types.js";

test("prompt keeps text/reference order, copies input, and never opens reference URIs", () => {
  const prompt = Object.freeze([
    Object.freeze({ type: "text", text: "first" }),
    Object.freeze({ type: "resource_link", name: "opaque", uri: "editor-private://not-a-host-path", description: "reference only" }),
    Object.freeze({ type: "text", text: "last" }),
  ]);
  const before = structuredClone(prompt);
  const result = projectAcpPrompt(prompt);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.message, "first\n\n[User resource reference]\nName: opaque\nURI: editor-private://not-a-host-path\nDescription: reference only\n\nlast");
  assert.deepEqual(result.canonical.content.map(block => block.type), ["text", "text", "text"]);
  result.canonical.content.length = 0;
  assert.deepEqual(prompt, before);
});

test("unsupported or malformed prompt rejects the whole input without partial output", () => {
  for (const block of [
    { type: "image", data: "opaque", mimeType: "image/png" },
    { type: "audio", data: "opaque", mimeType: "audio/wav" },
    { type: "resource", resource: { uri: "file:///private", text: "embedded" } },
    { type: "resource_link", uri: "https://example.invalid" },
    { type: "text", text: 123 },
  ]) {
    const result = projectAcpPrompt([{ type: "text", text: "valid first" }, block]);
    assert.equal(result.ok, false);
    assert.equal("canonical" in result, false);
    assert.equal("message" in result, false);
    if (!result.ok) assert.equal(result.issue.index, 1);
  }
  assert.equal(projectAcpPrompt(null).ok, false);
});

test("distinct equal blocks survive while an identified delta snapshot is not emitted twice", () => {
  const events: GatewayEvent[] = [
    { type: "assistant_text_delta", runId: "r", blockId: "b1", text: "same" },
    { type: "assistant_block", runId: "r", blockId: "b1", kind: "text", text: "same" },
    { type: "assistant_block", runId: "r", blockId: "b2", kind: "text", text: "same" },
    { type: "assistant_thinking_delta", runId: "r", blockId: "t", text: "public thought" },
  ];
  const before = structuredClone(events);
  const result = projectGatewayContent(events);
  assert.deepEqual(result.unmappable, []);
  assert.deepEqual(result.updates.map(update => "content" in update ? update.content : undefined), [
    { type: "text", text: "same" }, { type: "text", text: "same" }, { type: "text", text: "public thought" },
  ]);
  assert.deepEqual(result.updates.map(update => update.sessionUpdate), ["agent_message_chunk", "agent_message_chunk", "agent_thought_chunk"]);
  assert.deepEqual(events, before);
});

test("timeline replay uses source identity, preserves equal deltas, and reports gaps or conflicting replay", () => {
  const timeline = { version: 1 as const, turnId: "r", id: "visible", order: 1, revision: 1, offset: 0 };
  const first: GatewayEvent = { type: "assistant_text_delta", runId: "r", blockId: "b", text: "x", timeline };
  const result = projectGatewayContent([
    first, structuredClone(first),
    { ...first, text: "wrong" },
    { ...first, timeline: { ...timeline, revision: 2, offset: 1 } },
    { ...first, timeline: { ...timeline, revision: 3, offset: 4 } },
  ]);
  assert.equal(result.updates.length, 2);
  assert.equal(result.unmappable.length, 2);
  assert.match(result.unmappable[0].reason, /Conflicting replay/);
  assert.match(result.unmappable[1].reason, /gap or overlap/);
  const anonymous = projectGatewayContent([
    { type: "assistant_text_delta", runId: "r", text: "x", timeline },
    { type: "assistant_text_delta", runId: "r", text: "x", timeline: { ...timeline, revision: 2, offset: 4 } },
  ]);
  assert.equal(anonymous.updates.length, 1);
  assert.match(anonymous.unmappable[0].reason, /gap or overlap/);
});

test("legacy anonymous deltas remain ordered and snapshot identity ambiguity is explicit", () => {
  const result = projectGatewayContent([
    { type: "assistant_text_delta", runId: "r", text: "x" },
    { type: "assistant_text_delta", runId: "r", text: "x" },
    { type: "assistant_block", runId: "r", blockId: "b", kind: "text", text: "xx" },
    { type: "assistant_text_delta", text: "missing run" },
  ]);
  assert.equal(result.updates.length, 2);
  assert.equal(result.unmappable.length, 2);
  assert.match(result.unmappable[0].reason, /without block identity/);
  assert.match(result.unmappable[1].reason, /runId/);
});

test("snapshot mismatches and later deltas are incomplete rather than silently duplicated", () => {
  const result = projectGatewayContent([
    { type: "assistant_text_delta", runId: "r", blockId: "b", text: "partial" },
    { type: "assistant_block", runId: "r", blockId: "b", kind: "text", text: "different" },
    { type: "assistant_text_delta", runId: "r", blockId: "b", text: "late" },
  ]);
  assert.equal(result.updates.length, 1);
  assert.equal(result.unmappable.length, 2);
});

test("tool progress and previews stay truthful and IDs remain distinct across runs", () => {
  const result = projectGatewayContent([
    { type: "tool_call_started", runId: "r1", toolCallId: "t", name: "shell", argsPreview: "truncated" },
    { type: "tool_progress", runId: "r1", toolCallId: "t", toolName: "shell", message: "working", createdAt: "now" },
    { type: "tool_call_finished", runId: "r1", toolCallId: "t", ok: false, resultPreview: "denied", errorCode: "permission_denied" },
    { type: "tool_call_started", runId: "r2", toolCallId: "t", name: "shell" },
    { type: "tool_result_detail_available", runId: "r1", toolCallId: "t", fullText: "full text", resultPath: "/never-open" },
  ]);
  assert.deepEqual(result.unmappable, []);
  const [start, progress, finish, second, detail] = result.updates;
  assert.ok("toolCallId" in start && "toolCallId" in second);
  assert.notEqual(start.toolCallId, second.toolCallId);
  assert.ok("status" in progress && "status" in finish);
  assert.equal(progress.status, "in_progress");
  assert.equal(finish.status, "failed");
  assert.match(JSON.stringify(start), /Arguments preview/);
  assert.match(JSON.stringify(finish), /Result preview/);
  assert.equal("rawInput" in start, false);
  assert.equal("rawOutput" in finish, false);
  assert.equal("status" in detail, false);
});

test("tool timeline replay deduplicates exact facts and reports same-identity conflicts", () => {
  const event: GatewayEvent = { type: "tool_call_started", runId: "r", toolCallId: "t", name: "shell",
    timeline: { version: 1, turnId: "r", id: "call", order: 1, revision: 1 } };
  const result = projectGatewayContent([event, structuredClone(event), { ...event, name: "different" }]);
  assert.equal(result.updates.length, 1);
  assert.equal(result.unmappable.length, 1);
  assert.match(result.unmappable[0].reason, /Conflicting replay/);
});

test("child, permission, media, missing tool identity and path-only results are explicit unsupported facts", () => {
  const events: GatewayEvent[] = [
    { type: "subagent_text_delta", runId: "r", subagentId: "child", subagentType: "task", text: "child only" },
    { type: "permission_request", runId: "r", requestId: "p", toolName: "shell", payload: {} },
    { type: "permission_denied", runId: "r", toolName: "shell", reason: "denied" },
    { type: "tool_call_finished", runId: "r", toolCallId: "t", ok: true, images: [{ mimeType: "image/png", data: "opaque" }] },
    { type: "tool_call_started", toolCallId: "t", name: "shell" },
    { type: "tool_result_detail_available", runId: "r", toolCallId: "t", resultPath: "/never-read" },
  ];
  const result = projectGatewayContent(events);
  assert.deepEqual(result.updates, []);
  assert.equal(result.unmappable.length, events.length);
});

test("usage, content, errors, and unknown terminal facts never create a prompt response", () => {
  for (const finishReason of ["end_turn", "max_tokens", "refusal", "result_unknown", ""]) {
    const result = projectGatewayContent([
      { type: "assistant_text_delta", runId: "r", text: "I refuse" },
      { type: "turn_completed", runId: "r", usage: { inputTokens: 1, outputTokens: 999 }, finishReason },
      { type: "error", runId: "r", code: "result_unknown", message: "unknown", recoverable: false },
    ]);
    assert.equal(result.updates.length, 1);
    assert.equal(result.unmappable.length, 2);
    assert.equal(JSON.stringify(result.updates).includes("stopReason"), false);
    assert.equal(JSON.stringify(result.updates).includes("usage"), false);
  }
  assert.deepEqual(projectGatewayContent([]), { updates: [], unmappable: [] });
});
