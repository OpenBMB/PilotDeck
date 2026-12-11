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
import { isSessionTranscriptFile, listSessionFiles } from "../../src/session/storage/SessionCatalog.js";
import { mkdir } from "node:fs/promises";
import { readFileInRange } from "../../src/tool/builtin/filesystem/readFileInRange.js";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { prepareModelRequest } from "../../src/agent/loop/prepareModelRequest.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { buildPostCompactMessages } from "../../src/context/compaction/CompactionEngine.js";

for (const withTools of [false, true]) {
  test(`4096-token summaries partition ordinary text without dropping source text (tools=${withTools})`, async () => {
    const budget = new TokenBudgetManager();
    const messages: CanonicalMessage[] = Array.from({ length: 10 }, (_, index) => ({
      role: index % 2 ? "assistant" : "user",
      content: [{ type: "text", text: `segment-${index} ${"ordinary dialogue ".repeat(400)}` }],
    }));
    let calls = 0;
    const tools = withTools
      ? [{ name: "read_file", description: "Read files", inputSchema: { type: "object" } }]
      : [];
    let source = "";
    const original = structuredClone(messages);
    const result = await new CompactionEngine({
      provider: "test", model_: "test", tokenBudget: budget,
      model: { async *stream(request) {
        calls++;
        const tokens = budget.estimateMessagesTokens(request.messages)
          + budget.estimateTextTokens(request.systemPrompt ?? "");
        assert.ok(tokens + request.maxOutputTokens! <= 4096, `${tokens} input tokens`);
        assert.deepEqual(request.tools, tools);
        assert.equal(request.toolChoice, "none");
        source += request.messages.at(-2)!.content
          .filter(block => block.type === "text").map(block => block.text).join("");
        yield { type: "text_delta", text: "## Objective\nContinue.\n## Remaining\nFinish." };
        yield { type: "message_end", finishReason: "stop" };
      } },
    }).run({ trigger: "reactive", messages, effectiveContextTokens: 4096,
      prepareSummaryRequest: withTools
        ? async () => ({ provider: "test", model: "test", messages, tools }) : undefined });
    assert.equal(result.error, undefined);
    assert.ok(calls > 1);
    for (const message of messages) {
      const block = message.content[0]!;
      assert.ok(block.type === "text" && source.includes(block.text));
    }
    assert.deepEqual(messages, original);
  });
}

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
    a, b,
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

test("chunked summaries replace durable huge requests even after request projection clones them", async () => {
  const root = await mkdtemp(join(tmpdir(), "pr772-chunk-anchor-"));
  try {
    const path = join(root, "chat.jsonl");
    const message: CanonicalMessage = {
      role: "user", content: [{ type: "text", text: "Preserve this requirement. ".repeat(1400) }],
    };
    await writeFile(path, JSON.stringify({ type: "accepted_input", messages: [message] }));
    let calls = 0;
    let fragments = "";
    const result = await new CompactionEngine({
      provider: "test", model_: "test",
      model: { async *stream(request) {
        calls++;
        fragments += JSON.stringify(request.messages.at(-2));
        yield { type: "text_delta", text: "## Objective\nContinue.\n## Remaining\nVerify." };
        yield { type: "message_end", finishReason: "stop" };
      } },
    }).run({
      trigger: "reactive", messages: [message,
        { role: "assistant", content: [{ type: "tool_call", id: "write-42", name: "write_file",
          input: { file_path: "deliverable-42.ts", content: "done" } }] },
        { role: "user", content: [{ type: "tool_result", toolCallId: "write-42",
          content: [{ type: "text", text: "Success." }] }] },
      ], transcriptPath: path, effectiveContextTokens: 4096, targetPostTokens: 1800,
      prepareSummaryRequest: async messages => ({
        provider: "test", model: "test", messages: structuredClone(messages),
      }),
    });
    assert.equal(result.error, undefined);
    assert.ok(calls > 1);
    assert.ok(result.messagesToKeep.some(item => item.metadata?.taskAnchorSource));
    assert.ok(result.postTokens! < 1800, `postTokens=${result.postTokens}`);
    assert.match(fragments, /write_file/);
    assert.match(fragments, /deliverable-42\.ts/);
    const request = await prepareModelRequest({
      provider: "test", model: "test", cwd: root, permissionMode: "default", transcriptPath: path,
      permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }),
    }, { toolRegistry: { list: () => [] } }, {
      sessionId: "s", turnId: "continued", messages: buildPostCompactMessages(result),
    });
    const budget = new TokenBudgetManager();
    assert.ok(budget.estimateMessagesTokens(request.messages) < 4096);
    assert.ok(request.messages.some(item => item.metadata?.taskAnchorSource));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("an old anchor remains before newer user corrections on the next compaction", async () => {
  const engine = new CompactionEngine({
    provider: "test", model_: "test",
    model: { async *stream() {
      yield { type: "text_delta", text: "## Objective\nContinue." };
      yield { type: "message_end", finishReason: "stop" };
    } },
  });
  const old: CanonicalMessage = {
    role: "user", content: [{ type: "text", text: "Use original label" }],
    metadata: { synthetic: true, taskAnchorSource: { path: "/chat.jsonl", line: 1 } },
  };
  const first = await engine.run({ trigger: "auto", messages: [old] });
  const correction: CanonicalMessage = { role: "user", content: [{ type: "text", text: "Keep new label" }] };
  const second = await engine.run({
    trigger: "auto", targetPostTokens: 100,
    messages: [...first.messagesToKeep,
      { role: "assistant", content: [{ type: "text", text: "progress ".repeat(5000) }] }, correction],
  });
  assert.ok(second.messagesToKeep.indexOf(old) < second.messagesToKeep.indexOf(correction));
  assert.equal(second.messagesToKeep.at(-1), correction);
});

test("recovery files are outside catalogs without hiding legitimate active session names", async () => {
  const root = await mkdtemp(join(tmpdir(), "pr772-catalog-"));
  try {
    const chats = join(root, "projects", "project", "chats");
    await mkdir(chats, { recursive: true });
    const path = join(chats, "research.active.jsonl");
    await writeFile(path, "{}\n");
    await writeFile(`${path}.active.jsonl`, "{}\n");
    const recovery = await writeRecoveryTranscript(path);
    assert.equal(recovery, join(chats, ".recovery", "research.active.jsonl"));
    assert.deepEqual((await listSessionFiles(root, chats)).map(file => file.sessionId), ["research.active"]);
    assert.equal(isSessionTranscriptFile("research.active.jsonl"), true);
    assert.equal(isSessionTranscriptFile("research.jsonl.active.jsonl"), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("range indexes handle CRLF across stream chunks and alternating large files", async () => {
  const root = await mkdtemp(join(tmpdir(), "pr772-ranges-"));
  try {
    const a = join(root, "a.log");
    const b = join(root, "b.log");
    await writeFile(a, `${"x".repeat(65535)}\r\nsecond\rthird\n`);
    await writeFile(b, `${"y".repeat(20 * 1024 * 1024)}\nlast\n`);
    for (let index = 0; index < 3; index++) {
      const first = await readFileInRange(a, 2, 2);
      assert.equal(first.content, "second\nthird");
      assert.equal(first.totalLines, 3);
      assert.equal((await readFileInRange(b, 2, 1)).content, "last");
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("anchor lookup reuses branch visibility and stops scanning after its first-line candidate", async t => {
  const root = await mkdtemp(join(tmpdir(), "pr772-anchor-io-"));
  try {
    const path = join(root, "chat.jsonl");
    const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "target request" }] };
    await writeFile(path, JSON.stringify({ sequence: 1, type: "accepted_input", messages: [message] })
      + "\n" + `${JSON.stringify({ type: "padding", text: "x".repeat(4096) })}\n`.repeat(1024));
    const original = fs.createReadStream;
    const streams: ReturnType<typeof original>[] = [];
    const spy = t.mock.method(fs, "createReadStream", (...args: Parameters<typeof original>) => {
      const stream = original(...args);
      if (args[0] === path) streams.push(stream);
      return stream;
    });
    syncBuiltinESMExports();
    t.after(() => { spy.mock.restore(); syncBuiltinESMExports(); });
    assert.equal((await findTaskAnchorSources([message], path, 1, () => 10)).length, 1);
    assert.equal(streams.length, 2);
    assert.ok(streams[1]!.bytesRead < 256 * 1024);
    assert.equal((await findTaskAnchorSources([message], path, 1, () => 10)).length, 1);
    assert.equal(streams.length, 3);
    assert.ok(streams[2]!.bytesRead < 256 * 1024);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
