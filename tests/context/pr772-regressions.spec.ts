import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CompactionEngine } from "../../src/context/compaction/CompactionEngine.js";
import { TokenBudgetManager } from "../../src/context/budget/TokenBudgetManager.js";
import { MessageProjector } from "../../src/context/projection/MessageProjector.js";
import { findTaskAnchorSources } from "../../src/context/compaction/taskAnchors.js";
import { writeRecoveryTranscript } from "../../src/session/transcript/RecoveryTranscript.js";
import { ToolResultBudget } from "../../src/context/budget/ToolResultBudget.js";
import { NullExtensionResolver } from "../../src/context/extension/ExtensionResolver.js";
import { PromptAssembler } from "../../src/context/prompt/PromptAssembler.js";
import { createGrepTool } from "../../src/tool/builtin/grep.js";
import type { CanonicalMessage } from "../../src/model/index.js";

test("4096-token summaries partition ordinary text without dropping source text", async () => {
  const budget = new TokenBudgetManager();
  const messages: CanonicalMessage[] = Array.from({ length: 10 }, (_, index) => ({
    role: index % 2 ? "assistant" : "user",
    content: [{ type: "text", text: `segment-${index} ${"ordinary dialogue ".repeat(400)}` }],
  }));
  let calls = 0;
  let source = "";
  const original = structuredClone(messages);
  const result = await new CompactionEngine({
    provider: "test", model_: "test", tokenBudget: budget,
    model: { async *stream(request) {
      calls++;
      const tokens = budget.estimateMessagesTokens(request.messages)
        + budget.estimateTextTokens(request.systemPrompt ?? "");
      assert.ok(tokens + request.maxOutputTokens! <= 4096, `${tokens} input tokens`);
      assert.deepEqual(request.tools, []);
      assert.equal(request.toolChoice, "none");
      source += request.messages.at(-2)!.content
        .filter(block => block.type === "text").map(block => block.text).join("");
      yield { type: "text_delta", text: "## Objective\nContinue.\n## Remaining\nFinish." };
      yield { type: "message_end", finishReason: "stop" };
    } },
  }).run({ trigger: "reactive", messages, effectiveContextTokens: 4096 });
  assert.equal(result.error, undefined);
  assert.ok(calls > 1);
  for (const message of messages) {
    const block = message.content[0]!;
    assert.ok(block.type === "text" && source.includes(block.text));
  }
  assert.deepEqual(messages, original);
});

test("recovery follows persisted tool-result paths to evidence absent from JSONL previews", async () => {
  const root = await mkdtemp(join(tmpdir(), "pr772-tool-recovery-"));
  try {
    const marker = "UNIQUE_MIDDLE_BUILD_FAILURE";
    const budget = new ToolResultBudget({
      toolResultsDir: join(root, ".pilotdeck", "tool-results", "turn"),
      maxResultSizeChars: 120, maxResultSizeTokens: 20, previewBytes: 80,
    });
    const result = await budget.applyToMessage({
      role: "user", content: [{
        type: "tool_result", toolCallId: "build-call",
        content: [{ type: "text", text: `${"build log\n".repeat(200)}${marker}\n${"build log\n".repeat(200)}` }],
      }],
    }, { turnId: "build-turn" });
    const reference = result.content.find(block => block.type === "tool_result_reference");
    assert.ok(reference?.readFilePath);
    const transcriptPath = join(root, "chat.jsonl");
    await writeFile(transcriptPath, JSON.stringify({ type: "tool_result", messages: [result] }));
    const context = {
      sessionId: "recovery", turnId: "search", cwd: root,
      permissionMode: "bypassPermissions" as const,
      permissionContext: {
        mode: "bypassPermissions" as const, cwd: root, additionalWorkingDirectories: [],
        canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
      },
      now: () => new Date(),
    };
    const grep = createGrepTool();
    const search = { pattern: marker, output_mode: "content" as const };
    const jsonlMatches = await grep.execute({ ...search, path: transcriptPath }, context);
    assert.doesNotMatch(JSON.stringify(jsonlMatches.content), new RegExp(marker));
    const bodyMatches = await grep.execute({ ...search, path: reference.readFilePath }, context);
    assert.match(JSON.stringify(bodyMatches.content), new RegExp(marker));
    const prompt = new PromptAssembler(new NullExtensionResolver()).assemble({
      cwd: root, provider: "test", model: "test", permissionMode: "default",
      additionalWorkingDirectories: [], tools: [], transcriptPath, hasCompactedHistory: true,
    }).joined;
    assert.match(prompt, /toolCallId.*tool_result_reference.*readFilePath/s);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a tool-call transition is never committed as a summary", async () => {
  const result = await new CompactionEngine({
    provider: "test", model_: "test",
    model: { async *stream(request) {
      assert.equal(request.toolChoice, "none");
      yield { type: "text_delta", text: "I will read the file." };
      yield { type: "message_end", finishReason: "tool_call" };
    } },
  }).run({ trigger: "auto", messages: [{ role: "user", content: [{ type: "text", text: "Continue." }] }] });
  assert.equal(result.summaryMessage, undefined);
  assert.match(result.error!, /tool call/);
});

test("three-message limit preserves the newest complete tool group", () => {
  const messages: CanonicalMessage[] = [
    { role: "user", content: [{ type: "text", text: "<compact-boundary />" }] },
    { role: "assistant", content: [{ type: "text", text: "[CONTEXT COMPACTION - REFERENCE ONLY] summary" }] },
    { role: "assistant", content: [{ type: "tool_call", id: "latest", name: "read_file", input: {} }] },
    { role: "user", content: [{ type: "tool_result", toolCallId: "latest", content: [{ type: "text", text: "fresh result" }] }] },
  ];
  assert.deepEqual(new MessageProjector().project({ messages, maxMessages: 3 }).messages, messages);
});

test("repeated compaction keeps cloned anchors unique and in source order", async () => {
  const anchor = (line: number): CanonicalMessage => ({
    role: "user", content: [{ type: "text", text: `anchor-${line}` }],
    metadata: { synthetic: true, taskAnchorSource: { path: "/chat.jsonl", line } },
  });
  const a = anchor(1);
  const b = anchor(2);
  const result = await new CompactionEngine({
    provider: "test", model_: "test", maxOutputTokens: 50,
    model: { async *stream() {
      yield { type: "text_delta", text: "## Objective\nContinue." };
      yield { type: "message_end", finishReason: "stop" };
    } },
  }).run({ trigger: "auto", targetPostTokens: 100, messages: [
    b, a,
    { role: "assistant", content: [{ type: "tool_call", id: "c", name: "read_file", input: {} }] },
    { role: "user", content: [{ type: "tool_result", toolCallId: "c", content: [{ type: "text", text: "output ".repeat(10000) }] }] },
    structuredClone(b),
  ] });
  assert.deepEqual(result.messagesToKeep.filter(message => message.metadata?.taskAnchorSource)
    .map(message => message.metadata!.taskAnchorSource!.line), [1, 2]);
});

test("recovery hides revoked records and snapshot fields do not break source matching", async () => {
  const root = await mkdtemp(join(tmpdir(), "pr772-recovery-"));
  try {
    const path = join(root, "chat.jsonl");
    const original: CanonicalMessage = { role: "user", content: [{ type: "text", text: "keep requirement" }] };
    const common = { sessionId: "s", turnId: "t", createdAt: "2026-12-09" };
    await writeFile(path, [
      { ...common, sequence: 1, type: "accepted_input", messages: [original] },
      { ...common, sequence: 2, type: "accepted_input", messages: [{ ...original, content: [{ type: "text", text: "REVOKED" }] }] },
      { ...common, sequence: 3, type: "control_boundary", boundary: {
        kind: "restore", visibleSequences: [1], snapshot: { version: 1, messages: [original] },
      } },
    ].map(entry => JSON.stringify(entry)).join("\n"));
    const recovery = await writeRecoveryTranscript(path);
    assert.doesNotMatch(await readFile(recovery, "utf8"), /REVOKED/);
    const sources = await findTaskAnchorSources([{
      ...original, metadata: { compactReplacement: true, compactSnapshotId: "saved" },
    }], path, 1, () => 10);
    assert.equal(sources.length, 1);
    assert.equal(sources[0]!.line, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
