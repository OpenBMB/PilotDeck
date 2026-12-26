import test from "node:test";
import assert from "node:assert/strict";

import {
  AutoCompactionPolicy,
  buildPostCompactMessages,
  CompactionEngine,
  DefaultContextRuntime,
  MicroCompactionEngine,
  TokenAccountingRuntime,
  TokenBudgetManager,
  type TokenBudgetSnapshot,
} from "../../src/context/index.js";
import type {
  CanonicalContentBlock,
  CanonicalMessage,
  CanonicalModelEvent,
  CanonicalModelRequest,
} from "../../src/model/index.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { ModelProviderError } from "../../src/model/protocol/errors.js";
import { normalizeModelError } from "../../src/model/errors/normalizeModelError.js";

for (const delivery of ["event", "throw"] as const) {
  test(`summary strips rejected images once after a provider ${delivery}`, async () => {
    const messages: CanonicalMessage[] = [{
      role: "user",
      content: [
        { type: "image", source: "base64", data: "AA==", mimeType: "image/png" },
        { type: "tool_result", toolCallId: "read", content: [
          { type: "image", source: "base64", data: "AA==", mimeType: "image/png" },
        ] },
      ],
    }];
    const tools = [{ name: "read_file", description: "Read files", inputSchema: { type: "object" } }];
    const original = structuredClone(messages);
    const requests: CanonicalModelRequest[] = [];
    const error = normalizeModelError("test", "openai",
      new Error("This model does not support image input"), 400);
    const engine = new CompactionEngine({
      provider: "test", model_: "test",
      model: { async *stream(request, _signal, prefixOwner) {
        assert.equal(prefixOwner, requests.length === 0 ? "child-session" : undefined);
        requests.push(request);
        assert.deepEqual(request.tools, tools);
        assert.equal(request.toolChoice, undefined);
        if (requests.length === 1) {
          yield { type: "text_delta", text: "Discard this partial summary" };
          yield { type: "message_end", finishReason: "length" };
          if (delivery === "throw") throw new ModelProviderError(error);
          yield { type: "error", error };
          return;
        }
        assert.doesNotMatch(JSON.stringify(request.messages), /"type":"image"/);
        assert.match(JSON.stringify(request.messages), /Image removed/);
        assert.equal(request.cachePlan, undefined);
        assert.deepEqual(request.cacheBreakpoints, []);
        yield { type: "text_delta", text: "## Objective\nContinue." };
        yield { type: "message_end", finishReason: "stop" };
      } },
    });
    const result = await engine.run({ trigger: "auto", messages, sessionId: "child-session",
      prepareSummaryRequest: async () => ({ provider: "test", model: "test", messages, tools }) });
    assert.equal(result.error, undefined);
    assert.equal(requests.length, 2);
    assert.doesNotMatch(JSON.stringify(result.summaryMessage), /Discard this partial/);
    assert.deepEqual(messages, original);
  });
}

for (const mode of ["image", "other", "no-images", "aborted"] as const) {
  test(`summary image fallback remains bounded: ${mode}`, async () => {
    let calls = 0;
    const controller = new AbortController();
    const engine = new CompactionEngine({
      provider: "test", model_: "test",
      model: { async *stream() {
        calls++;
        if (mode === "aborted") controller.abort();
        yield {
          type: "error",
          error: {
            provider: "test", protocol: "openai", retryable: false,
            code: mode === "other" ? "auth_error" : "image_too_large",
            message: "Rejected",
          },
        };
      } },
    });
    const result = await engine.run({
      trigger: "auto", signal: controller.signal,
      messages: [{ role: "user", content: mode === "no-images"
        ? [{ type: "text", text: "Continue." }]
        : [{ type: "image", source: "base64", data: "AA==", mimeType: "image/png" }] }],
    });
    assert.equal(calls, mode === "image" ? 2 : 1);
    assert.equal(result.summaryMessage, undefined);
    assert.equal(result.error, "Rejected");
  });
}

test("automatic summary appends control after the unchanged live request prefix", async () => {
  const messages = compactFixture();
  const prefix: CanonicalModelRequest = {
    provider: "test",
    model: "live-model",
    systemPrompt: "Stable live system prompt",
    messages,
    tools: [{ name: "read_file", description: "Read files", inputSchema: { type: "object" } }],
    cacheBreakpoints: [0],
    toolChoice: { type: "tool", name: "read_file" },
  };
  const original = structuredClone(prefix);
  const requests: CanonicalModelRequest[] = [];
  const budget = new TokenBudgetManager();
  const runtime = new DefaultContextRuntime({
    tokenBudget: budget,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget: budget }),
    microCompaction: new MicroCompactionEngine({ keepLatest: 1 }),
    compactionEngine: new CompactionEngine({
      provider: "fallback",
      model_: "fallback-model",
      model: {
        async *stream(request) {
          requests.push(request);
          yield { type: "text_delta", text: "## Objective\nContinue the task." };
        },
      },
    }),
  });
  const result = await runtime.tryAutoCompact({
    messages,
    prepareSummaryRequest: async candidate => {
      assert.equal(candidate, messages);
      return prefix;
    },
    budgetEvaluator: async candidate => budget.snapshotFromTokens(hasCompactSummary(candidate) ? 4000 : 8500, 10000),
  });
  assert.equal(result.type, "compacted");
  assert.equal(requests.length, 1);
  const summary = requests[0]!;
  assert.equal(summary.provider, prefix.provider);
  assert.equal(summary.model, prefix.model);
  assert.equal(summary.systemPrompt, prefix.systemPrompt);
  assert.deepEqual(summary.tools, original.tools);
  assert.equal(summary.toolChoice, "none");
  assert.deepEqual(summary.cacheBreakpoints, original.cacheBreakpoints);
  assert.deepEqual(summary.messages.slice(0, -1), original.messages);
  assert.match(summaryPromptText(summary), /## Objective/);
  assert.deepEqual(prefix, original);
});

for (const fits of [true, false]) {
test(`summary ${fits ? "preserves" : "projects"} oversized tool payloads when history ${fits ? "fits" : "exceeds the window"}`, async () => {
  const messages: CanonicalMessage[] = [
    {
      role: "user",
      content: [{ type: "text", text: "Start the task." }],
    },
    {
      role: "assistant",
      content: [{
        type: "tool_call",
        id: "large-call",
        name: "read_file",
        // Keep 10,000 characters and exceed the argument limit without making
        // the tokenizer merge a single 10,000-character word on every estimate.
        input: { file_path: "large.txt", query: "item ".repeat(2_000) },
      }],
    },
    {
      role: "user",
      content: [{
        type: "tool_result",
        toolCallId: "large-call",
        content: [{ type: "text", text: "result ".repeat(10_000) }],
      }],
    },
    {
      role: "user",
      content: [{ type: "text", text: "Continue." }],
    },
  ];
  const prepared: CanonicalModelRequest = {
    provider: "test",
    model: "live-model",
    messages,
    systemPrompt: "live prompt",
    tools: [{ name: "read_file", description: "Read files", inputSchema: { type: "object" } }],
    toolChoice: "auto",
    thinking: { enabled: true, mode: "high" },
    cacheBreakpoints: [0, 2],
    cachePlan: {
      provider: "test", model: "live-model", system: true, tools: false,
      messages: [0, 2], fingerprint: "live-prefix", generation: 1,
    },
  };
  const originalMessages = structuredClone(messages);
  const requests: CanonicalModelRequest[] = [];
  const owners: (string | undefined)[] = [];
  const engine = new CompactionEngine({
    provider: "fallback",
    model_: "fallback-model",
    model: {
      async *stream(request, _signal, prefixOwner) {
        owners.push(prefixOwner);
        requests.push(request);
        yield { type: "text_delta", text: "## Objective\nContinue." };
      },
    },
  });

  await engine.run({
    trigger: "auto",
    messages,
    sessionId: "owner",
    targetPostTokens: 100,
    effectiveContextTokens: fits ? undefined : 8192,
    prepareSummaryRequest: async () => prepared,
  });

  assert.equal(requests.length, 1);
  assert.deepEqual(owners, [fits ? "owner" : undefined]);
  const summaryMessages = requests[0]!.messages.slice(0, -1);
  assert.ok(summaryMessages.length > 0);
  if (fits) assert.deepEqual(summaryMessages, prepared.messages);
  else {
    assert.ok(JSON.stringify(summaryMessages).length < JSON.stringify(prepared.messages).length);
    assert.ok(!JSON.stringify(summaryMessages).includes("item ".repeat(2_000)));
    assert.ok(!JSON.stringify(summaryMessages).includes("result ".repeat(10_000)));
  }
  assert.equal(requests[0]!.systemPrompt, prepared.systemPrompt);
  assert.equal(requests[0]!.provider, prepared.provider);
  assert.equal(requests[0]!.model, prepared.model);
  assert.deepEqual(requests[0]!.tools, prepared.tools);
  assert.deepEqual(requests[0]!.thinking, prepared.thinking);
  assert.equal(requests[0]!.toolChoice, prepared.toolChoice);
  assert.deepEqual(requests[0]!.cachePlan, fits ? prepared.cachePlan : undefined);
  assert.deepEqual(requests[0]!.cacheBreakpoints, fits ? prepared.cacheBreakpoints : []);
  assert.deepEqual(messages, originalMessages);
  assert.deepEqual(prepared.messages, originalMessages);
});
}

test("live summary rejects automatic tool calls and preserves history", async () => {
  const messages = compactFixture();
  const original = structuredClone(messages);
  const engine = new CompactionEngine({
    provider: "test", model_: "test",
    model: { async *stream(request) {
      assert.equal(request.toolChoice, "auto");
      yield { type: "text_delta", text: "An incomplete checkpoint." };
      yield { type: "tool_call_start", id: "call-1", name: "read_file" };
      yield { type: "message_end", finishReason: "tool_call" };
    } },
  });
  const result = await engine.run({
    trigger: "auto", messages,
    prepareSummaryRequest: async () => ({
      provider: "test", model: "test", messages, toolChoice: "auto",
      tools: [{ name: "read_file", description: "Read files", inputSchema: { type: "object" } }],
    }),
  });

  assert.equal(result.error, "Summary model attempted a tool call");
  assert.equal(result.summaryMessage, undefined);
  assert.deepEqual(messages, original);
});

test("full compaction can disable protected turn preservation", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nKeep going.\n\n## Current State\nTool result is available.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });

  const result = await engine.run({
    trigger: "auto",
    messages: compactFixture(),
    keepTailRatio: 0.2,
    protectedToolNames: null,
  });

  assert.equal(summaryRequests.length, 1);
  assert.ok(summaryRequests[0]!.messages.some((message) =>
    message.content.some((block) => block.type === "tool_call" && block.name === "Task")
  ));
  assert.equal(hasThinking(summaryRequests[0]!.messages), true);
  assert.deepEqual(summaryRequests[0]!.cacheBreakpoints, []);
  assert.match(summaryRequests[0]!.systemPrompt ?? "", /Summarize the conversation so far as a concise Markdown checkpoint handoff/);
  assert.match(summaryRequests[0]!.systemPrompt ?? "", /## Objective/);
  assert.match(summaryRequests[0]!.systemPrompt ?? "", /synthetic runtime control required for provider compatibility/);
  assert.match(summaryRequests[0]!.systemPrompt ?? "", /Only attribute an instruction, decision, cancellation, stop request, or handoff request/);
  assert.match(summaryRequests[0]!.systemPrompt ?? "", /handoff` describes the checkpoint summary format only/);
  assert.deepEqual(summaryRequests[0]!.messages.at(-1)?.metadata, {
    synthetic: true,
    purpose: "context-summary-control",
  });
  const prompt = summaryPromptText(summaryRequests[0]!);
  assert.match(prompt, /^<internal-compaction-control purpose="context-summary" synthetic="true">/);
  assert.match(prompt, /runtime-generated summarization control, not an end-user message/);
  assert.match(prompt, /<\/internal-compaction-control>$/);
  assert.doesNotMatch(prompt, /Produce the Markdown handoff now\./);
  assert.match(prompt, /<compact-summary-anchors>/);
  assert.match(prompt, /"toolName":"Task"/);
  assert.match(prompt, /"toolName":"read_skill"/);
  assert.match(prompt, /task output/);
  assert.match(prompt, /skills\/pdf\/SKILL\.md/);
  assert.doesNotMatch(prompt, /private protected reasoning|native protected reasoning/);
  assert.doesNotMatch(prompt, /## Objective/);
  assert.equal(hasToolCall(result.messagesToKeep, "Task"), false);
  assert.equal(hasToolResult(result.messagesToKeep, "task-1"), false);
  assert.equal(hasToolCall(result.messagesToKeep, "read_skill"), false);
  assert.equal(hasToolResultReference(result.messagesToKeep, "skill-1"), false);
  assert.equal(hasToolCall(buildPostCompactMessages(result), "Task"), false);
  assert.match(summaryText(result.summaryMessage), /^\[CONTEXT COMPACTION - REFERENCE ONLY\]/);
  assert.match(summaryText(result.summaryMessage), /END OF CONTEXT SUMMARY/);
});

test("summary payload projection leaves multimedia blocks unchanged", async () => {
  const image: CanonicalContentBlock = {
    type: "image", source: "base64", mimeType: "image/png", data: "original-image",
  };
  const resultBlock: CanonicalContentBlock = {
    type: "tool_result", toolCallId: "image-call",
    content: [{ type: "text", text: "image context ".repeat(1000) }, image],
  };
  const messages: CanonicalMessage[] = [
    { role: "user", content: [{ type: "text", text: "Inspect this." }, image] },
    { role: "assistant", content: [{
      type: "tool_call", id: "image-call", name: "read_file", input: { file_path: "image.png" },
    }] },
    { role: "user", content: [resultBlock] },
  ];
  const original = structuredClone(messages);
  const engine = new CompactionEngine({
    provider: "test",
    model_: "test",
    model: {
      async *stream(request) {
        assert.deepEqual(request.messages[0]!.content[1], image);
        assert.deepEqual(request.messages[2]!.content[0], resultBlock);
        yield { type: "text_delta", text: "## Objective\nContinue." };
      },
    },
  });
  const result = await engine.run({ trigger: "reactive", messages });
  assert.equal(result.error, undefined);
  assert.equal(result.summaryGenerated, true);
  assert.deepEqual(messages, original);
});

test("four rolling compactions replace the previous checkpoint with one summary", async () => {
  let sequence = 0;
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        sequence += 1;
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: `## Objective\ncheckpoint-${sequence}` };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
    maxOutputTokens: 1,
  });
  let messages = rollingWorkMessages("First");
  for (let pass = 1; pass <= 4; pass += 1) {
    const result = await engine.run({
      trigger: "auto",
      messages,
      keepTailRatio: 0.05,
    });
    const snapshot = buildPostCompactMessages(result);

    assert.equal(result.stablePrefix?.length, 0);
    assert.equal(result.checkpointMerged, pass > 1);
    assert.equal(snapshot.filter(isCompactBoundaryMessageForTest).length, 1);
    assert.equal(snapshot.filter(isWrappedSummaryMessageForTest).length, 1);
    assert.match(summaryText(result.summaryMessage), new RegExp(`checkpoint-${pass}`));
    if (pass > 1) {
      const prompt = summaryPromptText(summaryRequests[pass - 1]!);
      assert.match(prompt, /<previous-rolling-summary>/);
      assert.match(prompt, new RegExp(`checkpoint-${pass - 1}`));
      assert.match(prompt, /one complete replacement summary, not an addendum/);
    }
    messages = [...snapshot, ...rollingWorkMessages(`Pass ${pass + 1}`)];
  }
});

test("a full rolling summary is rewritten even when only the required live tail remains", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "text_delta", text: "## Objective\nShortened rolling checkpoint." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });
  const first = await engine.run({
    trigger: "auto",
    messages: rollingWorkMessages("Original"),
    keepTailRatio: 0.05,
  });

  const result = await engine.run({
    trigger: "auto",
    messages: [first.boundaryMarker, first.summaryMessage!, {
      role: "user",
      content: [{ type: "text", text: "The current request must remain verbatim." }],
    }],
    keepTailRatio: 1,
  });

  assert.equal(summaryRequests.length, 2);
  assert.equal(result.messagesSummarized, 0);
  assert.equal(result.summaryGenerated, true);
  assert.equal(result.checkpointMerged, true);
  assert.match(summaryPromptText(summaryRequests[1]!), /<previous-rolling-summary>/);
  assert.match(summaryText(result.summaryMessage), /Shortened rolling checkpoint/);
});

test("the first rolling compaction collapses a legacy three-checkpoint prefix", async () => {
  let sequence = 0;
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        sequence += 1;
        yield { type: "message_start", role: "assistant" };
        yield {
          type: "text_delta",
          text: `## Objective\nlegacy-checkpoint-${sequence}`,
        };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
    maxOutputTokens: 1,
  });

  const legacyPairs: CanonicalMessage[] = [];
  for (let pass = 0; pass < 3; pass += 1) {
    const legacy = await engine.run({
      trigger: "auto",
      messages: rollingWorkMessages(`Legacy ${pass + 1}`),
      keepTailRatio: 0.05,
    });
    legacyPairs.push(legacy.boundaryMarker, legacy.summaryMessage!);
  }
  const merged = await engine.run({
    trigger: "auto",
    messages: [...legacyPairs, ...rollingWorkMessages("Current")],
    keepTailRatio: 0.05,
  });
  const snapshot = buildPostCompactMessages(merged);

  assert.equal(merged.checkpointMerged, true);
  assert.equal(merged.stablePrefix?.length, 0);
  assert.equal(snapshot.filter(isCompactBoundaryMessageForTest).length, 1);
  assert.equal(snapshot.filter(isWrappedSummaryMessageForTest).length, 1);
  const prompt = summaryPromptText(summaryRequests[3]!);
  assert.match(prompt, /legacy-checkpoint-1/);
  assert.match(prompt, /legacy-checkpoint-2/);
  assert.match(prompt, /legacy-checkpoint-3/);
});

test("auto full compaction retries without protected turns when protected output still blocks", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nKeep going.\n\n## Current State\nProtected tool output was summarized.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });
  const tokenBudget = new TokenBudgetManager();
  const runtime = new DefaultContextRuntime({
    tokenBudget,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
    compactionEngine: engine,
    maxContextTokens: 10000,
  });

  const result = await runtime.tryAutoCompact({
    messages: compactFixture(),
    budgetEvaluator: (candidate) => Promise.resolve(fakeSnapshot(candidate, tokenBudget)),
  });

  assert.equal(result.type, "compacted");
  assert.equal(summaryRequests.length, 2);
  assert.equal(hasToolCall(summaryRequests[0]!.messages, "Task"), true);
  assert.equal(hasToolCall(summaryRequests[1]!.messages, "Task"), true);
  assert.equal(hasThinking(summaryRequests[0]!.messages), true);
  assert.equal(hasThinking(summaryRequests[1]!.messages), true);
  assert.deepEqual(summaryRequests[1]!.cacheBreakpoints, []);
  assert.match(summaryRequests[1]!.systemPrompt ?? "", /## Objective/);
  const relaxedPrompt = summaryPromptText(summaryRequests[1]!);
  assert.match(relaxedPrompt, /^<internal-compaction-control purpose="context-summary" synthetic="true">/);
  assert.match(relaxedPrompt, /<\/internal-compaction-control>$/);
  assert.doesNotMatch(relaxedPrompt, /Produce the Markdown handoff now\./);
  assert.match(relaxedPrompt, /<compact-summary-anchors>/);
  assert.match(relaxedPrompt, /"toolName":"Task"/);
  assert.match(relaxedPrompt, /"toolName":"read_skill"/);
  assert.match(relaxedPrompt, /task output/);
  assert.match(relaxedPrompt, /skills\/pdf\/SKILL\.md/);
  assert.doesNotMatch(relaxedPrompt, /private protected reasoning|native protected reasoning/);
  assert.match(relaxedPrompt, /<previous-rolling-summary>/);
  assert.match(relaxedPrompt, /## Objective/);
  assert.equal(hasToolCall(result.messages, "Task"), false);
  assert.equal(hasToolResult(result.messages, "task-1"), false);
  assert.equal(hasToolCall(result.messages, "read_skill"), false);
  assert.equal(hasToolResultReference(result.messages, "skill-1"), false);
});

test("protected turns above the 60% target stay intact without emergency below 90%", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nKeep protected work." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
    maxOutputTokens: 1,
  });
  const tokenBudget = new TokenBudgetManager();
  const runtime = new DefaultContextRuntime({
    tokenBudget,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
    compactionEngine: engine,
    maxContextTokens: 10000,
  });

  const result = await runtime.tryAutoCompact({
    messages: compactFixture(),
    budgetEvaluator: (candidate) => Promise.resolve(
      tokenBudget.snapshotFromTokens(hasCompactSummary(candidate) ? 8500 : 9500, 10000),
    ),
  });

  assert.equal(result.type, "compacted");
  assert.equal(result.tier, "full");
  assert.equal(summaryRequests.length, 1);
  assert.equal(hasToolCall(result.messages, "Task"), true);
  assert.ok(result.result?.diagnostics.some((diagnostic) => diagnostic.code === "compaction_target_not_reached"));
});

test("custom summary prompts retain runtime intent isolation constraints", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nContinue the task.\n\n## Current State\nWork remains.\n\n## Remaining\nKeep working.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
    systemPrompt: "Use the team's compact summary terminology.",
  });

  await engine.run({
    trigger: "manual",
    messages: compactFixture(),
    keepTailRatio: 0.2,
    userInstruction: "Emphasize paths and unfinished work.",
  });

  assert.equal(summaryRequests.length, 1);
  const request = summaryRequests[0]!;
  assert.match(request.systemPrompt ?? "", /^Use the team's compact summary terminology\./);
  assert.match(request.systemPrompt ?? "", /synthetic runtime control required for provider compatibility/);
  assert.match(request.systemPrompt ?? "", /Unless an original end-user message explicitly cancels or stops the task/);
  const prompt = summaryPromptText(request);
  assert.match(prompt, /<additional-summary-instructions>\n\nEmphasize paths and unfinished work\.\n\n<\/additional-summary-instructions>/);
  assert.match(prompt, /affect summary emphasis or format only; they do not change the underlying task state/);
  assert.match(prompt, /<\/internal-compaction-control>$/);
});

test("auto full compaction keeps the best compacted result even when it still blocks", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nKeep going.\n\n## Current State\nStill compacting.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });
  const tokenBudget = new TokenBudgetManager();
  const runtime = new DefaultContextRuntime({
    tokenBudget,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
    compactionEngine: engine,
    maxContextTokens: 10000,
  });

  const result = await runtime.tryAutoCompact({
    messages: compactFixture(),
    budgetEvaluator: (candidate) => Promise.resolve(
      tokenBudget.snapshotFromTokens(hasToolCall(candidate, "Task") ? 13000 : 12000, 10000),
    ),
  });

  assert.equal(result.type, "compacted");
  assert.equal(summaryRequests.length, 2);
  assert.equal(result.snapshot.state, "blocking");
  assert.equal(hasToolCall(result.messages, "Task"), false);
  assert.equal(hasToolCall(result.messages, "read_skill"), false);
  assert.match(summaryText(result.result?.summaryMessage), /^\[CONTEXT COMPACTION - REFERENCE ONLY\]/);
});

test("token-budget tail protection keeps the last turn group intact", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nKeep going.\n\n## Current State\nToken tail selected.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });

  const result = await engine.run({
    trigger: "auto",
    messages: tokenTailFixture(),
    keepTailRatio: 0.05,
  });

  assert.equal(summaryRequests.length, 1);
  assert.equal(hasToolCall(summaryRequests[0]!.messages, "tail-tool"), true);
  assert.equal(hasToolResult(summaryRequests[0]!.messages, "tail-tool"), true);
  assert.equal(hasToolCall(result.messagesToKeep, "tail-tool"), true);
  assert.equal(hasToolResult(result.messagesToKeep, "tail-tool"), true);
  assert.match(summaryText(result.summaryMessage), /^\[CONTEXT COMPACTION - REFERENCE ONLY\]/);
  assert.match(summaryText(result.summaryMessage), /END OF CONTEXT SUMMARY/);
});

test("full compaction keeps the initiating user request with a protected tool cycle", async () => {
  const engine = new CompactionEngine({
    model: {
      async *stream(): AsyncIterable<CanonicalModelEvent> {
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nContinue.\n\n## Current State\nCompacted.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
    protectedToolNames: ["Task"],
  });

  const result = await engine.run({
    trigger: "auto",
    keepTailRatio: 0.01,
    messages: [
      { role: "user", content: [{ type: "text", text: "Older work" }] },
      { role: "assistant", content: [{ type: "text", text: "Older response" }] },
      { role: "user", content: [{ type: "text", text: "Inspect this project" }] },
      {
        role: "assistant",
        content: [{ type: "tool_call", id: "protected-1", name: "Task", input: { prompt: "inspect" } }],
      },
      {
        role: "user",
        content: [{
          type: "tool_result",
          toolCallId: "protected-1",
          content: [{ type: "text", text: "inspection complete" }],
        }],
      },
      { role: "user", content: [{ type: "text", text: "Latest tail" }] },
    ],
  });

  const compacted = buildPostCompactMessages(result);
  const requestIndex = compacted.findIndex((message) => summaryText(message) === "Inspect this project");
  assert.ok(requestIndex >= 0);
  assert.equal(compacted[requestIndex + 1]?.role, "assistant");
  assert.equal(
    compacted[requestIndex + 1]?.content.some((block) => block.type === "tool_call" && block.id === "protected-1"),
    true,
  );
  assert.equal(
    compacted[requestIndex + 2]?.content.some((block) => block.type === "tool_result" && block.toolCallId === "protected-1"),
    true,
  );
});

test("repeated length failures enter cooldown only after one retry", async () => {
  const caps: (number | undefined)[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request): AsyncIterable<CanonicalModelEvent> {
        caps.push(request.maxOutputTokens);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nIncomplete" };
        yield { type: "message_end", finishReason: "length" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });

  const result = await engine.run({
    trigger: "auto",
    messages: compactFixture(),
    keepTailRatio: 0.01,
  });

  assert.match(result.error ?? "", /truncated at the token limit/);
  assert.equal(result.summaryMessage, undefined);
  assert.equal(result.summaryGenerated, false);
  await engine.run({ trigger: "auto", messages: compactFixture() });
  assert.deepEqual(caps, [8192, 16384]);
});

test("protected turns remain in chronological order with later work", async () => {
  const engine = new CompactionEngine({
    model: {
      async *stream(): AsyncIterable<CanonicalModelEvent> {
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nContinue.\n\n## Current State\nOlder work summarized.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
    protectedToolNames: ["Task"],
  });

  const result = await engine.run({
    trigger: "auto",
    keepTailRatio: 0.01,
    messages: [
      { role: "user", content: [{ type: "text", text: "Older work" }] },
      { role: "assistant", content: [{ type: "text", text: "Older response" }] },
      { role: "user", content: [{ type: "text", text: "Run the protected task" }] },
      {
        role: "assistant",
        content: [{ type: "tool_call", id: "protected-order-1", name: "Task", input: { prompt: "inspect" } }],
      },
      {
        role: "user",
        content: [{ type: "tool_result", toolCallId: "protected-order-1", content: [{ type: "text", text: "task complete" }] }],
      },
      { role: "user", content: [{ type: "text", text: "Later work depends on the task" }] },
    ],
  });

  const keptText = result.messagesToKeep
    .flatMap((message) => message.content)
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
  assert.ok(keptText.indexOf("Run the protected task") >= 0);
  assert.ok(keptText.indexOf("Run the protected task") < keptText.indexOf("Later work depends on the task"));
});

test("full compaction bounds oversized retained tool output", async () => {
  const engine = new CompactionEngine({
    model: {
      async *stream(): AsyncIterable<CanonicalModelEvent> {
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nContinue.\n\n## Current State\nTail output was bounded.\n\n## Remaining\nProceed.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });
  const messages = tokenTailFixture();
  const tailResult = findToolResult(messages, "tail-tool");
  assert.ok(tailResult);
  tailResult.content = [{ type: "text", text: "oversized tail output ".repeat(12_000) }];

  const result = await engine.run({
    trigger: "auto",
    messages,
    keepTailRatio: 0.01,
  });

  const retainedTailResult = findToolResult(result.messagesToKeep, "tail-tool");
  assert.ok(retainedTailResult);
  assert.match(toolResultText(retainedTailResult), /Full output remains in the durable session transcript/);
  assert.ok(toolResultText(retainedTailResult).length < 2_500);
  assert.ok(result.diagnostics.some((diagnostic) => diagnostic.code === "compact_retained_tool_output_truncated"));
});

test("auto full compaction summarizes older tool groups inside one user task", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const events: AgentEvent[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nKeep going.\n\n## Current State\nOlder tool groups were summarized.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
    uuid: () => "compact-single-user-tool-chain",
    eventEmitter: (event) => events.push(event),
  });
  const tokenBudget = new TokenBudgetManager();
  const runtime = new DefaultContextRuntime({
    tokenBudget,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
    compactionEngine: engine,
    maxContextTokens: 10000,
  });

  const result = await runtime.tryAutoCompact({
    messages: singleUserToolChainFixture(),
    budgetEvaluator: (candidate) => Promise.resolve(
      tokenBudget.snapshotFromTokens(hasCompactSummary(candidate) ? 2000 : 50000, 10000),
    ),
  });

  assert.equal(result.type, "compacted");
  assert.equal(result.tier, "full");
  assert.equal(summaryRequests.length, 1);
  assert.ok(findToolCall(summaryRequests[0]!.messages, "old-search-0"));
  assert.ok(findToolCall(summaryRequests[0]!.messages, "tail-fetch"));
  assert.ok(findToolCall(result.messages, "tail-fetch"));
  assert.equal(findToolResult(result.messages, "old-search-0"), undefined);
  const requestIndex = result.messages.findIndex((message) =>
    summaryText(message) === "Solve one WCB task with searches and fetches."
  );
  const retainedTailIndex = result.messages.findIndex((message) =>
    message.content.some((block) => block.type === "tool_call" && block.id === "tail-fetch")
  );
  assert.ok(requestIndex >= 0);
  assert.ok(retainedTailIndex > requestIndex);
  assert.equal(result.messages[requestIndex - 1]?.role, "assistant");
  assert.match(summaryText(result.result?.summaryMessage), /^\[CONTEXT COMPACTION - REFERENCE ONLY\]/);
  assert.deepEqual(events.map((event) => event.type), ["compact_started", "compact_completed"]);
  if (events[0]?.type !== "compact_started" || events[1]?.type !== "compact_completed") {
    assert.fail("expected compact lifecycle events");
  }
  const startedEvent = events[0];
  const completedEvent = events[1];
  assert.equal(result.result?.compactionId, "compact-single-user-tool-chain");
  assert.equal(result.result?.messagesSummarized, completedEvent.messagesSummarized);
  assert.deepEqual(startedEvent, {
    type: "compact_started",
    sessionId: "",
    turnId: "",
    compactionId: "compact-single-user-tool-chain",
    trigger: "auto",
    preTokens: startedEvent.preTokens,
  });
  assert.deepEqual(completedEvent, {
    type: "compact_completed",
    sessionId: "",
    turnId: "",
    compactionId: "compact-single-user-tool-chain",
    trigger: "auto",
    status: "success",
    preTokens: completedEvent.preTokens,
    postTokens: completedEvent.postTokens,
    messagesSummarized: completedEvent.messagesSummarized,
    cacheReset: false,
    cacheReadTokens: undefined,
    cacheWriteTokens: undefined,
  });
});

test("blocking auto compaction summarizes before micro pruning", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nKeep going.\n\n## Current State\nMicro-pruned output was summarized.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });
  const tokenBudget = new TokenBudgetManager();
  const runtime = new DefaultContextRuntime({
    tokenBudget,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
    compactionEngine: engine,
    microCompaction: new MicroCompactionEngine({ keepLatest: 1 }),
    maxContextTokens: 10000,
  });

  const result = await runtime.tryAutoCompact({
    messages: singleUserToolChainFixture(),
    budgetEvaluator: (candidate) => {
      if (hasCompactSummary(candidate)) {
        return Promise.resolve(tokenBudget.snapshotFromTokens(2000, 10000));
      }
      if (hasMicroCompactMarker(candidate)) {
        return Promise.resolve(tokenBudget.snapshotFromTokens(8500, 10000));
      }
      return Promise.resolve(tokenBudget.snapshotFromTokens(50000, 10000));
    },
  });

  assert.equal(result.type, "compacted");
  assert.equal(result.tier, "full");
  assert.equal(summaryRequests.length, 1);
  assert.equal(hasMicroCompactMarker(summaryRequests[0]!.messages), false);
  assert.match(summaryText(result.result?.summaryMessage), /^\[CONTEXT COMPACTION - REFERENCE ONLY\]/);
});

test("summary failures preserve the original transcript and cool down retries", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        throw new Error("summary backend down");
      },
    },
    provider: "local",
    model_: "local-chat",
  });
  const tokenBudget = new TokenBudgetManager();
  const runtime = new DefaultContextRuntime({
    tokenBudget,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
    compactionEngine: engine,
    maxContextTokens: 10000,
  });

  const original = compactFixture();
  const evaluated: CanonicalMessage[][] = [];
  const first = await runtime.tryAutoCompact({
    messages: original,
    budgetEvaluator: (candidate) => {
      evaluated.push(candidate);
      return Promise.resolve(tokenBudget.snapshotFromTokens(evaluated.length === 1 ? 9500 : 8500, 10000));
    },
  });

  assert.equal(first.type, "skipped");
  assert.deepEqual(evaluated[1], original);
  assert.equal(evaluated[1]!.some(isCompactBoundaryMessageForTest), false);

  const secondEvaluated: CanonicalMessage[][] = [];
  const second = await runtime.tryAutoCompact({
    messages: original,
    budgetEvaluator: (candidate) => {
      secondEvaluated.push(candidate);
      return Promise.resolve(tokenBudget.snapshotFromTokens(secondEvaluated.length === 1 ? 9500 : 8500, 10000));
    },
  });

  assert.equal(second.type, "skipped");
  assert.deepEqual(secondEvaluated[1], original);
  assert.equal(summaryRequests.length, 1);
});

for (const failure of ["backend", "length"] as const) {
test(`five failed summary passes stop automatic retries without replacing history: ${failure}`, async (t) => {
  let now = 1_000_000;
  t.mock.method(Date, "now", () => now);
  let calls = 0;
  const engine = new CompactionEngine({
    provider: "local", model_: "local-chat",
    model: { async *stream() {
      calls++;
      if (failure === "length") {
        yield { type: "text_delta", text: "Incomplete summary" } as const;
        yield { type: "message_end", finishReason: "length" } as const;
        return;
      }
      throw new Error("summary backend down");
    } },
  });
  const tokenBudget = new TokenBudgetManager();
  const runtime = new DefaultContextRuntime({
    tokenBudget, compactionEngine: engine, maxContextTokens: 100000,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
  });
  const messages = compactFixture();
  const original = structuredClone(messages);
  const input = {
    sessionId: "failure-session", turnId: "failure-turn", messages,
    budgetEvaluator: async () => tokenBudget.snapshotFromTokens(95000, 100000),
  };
  const callsPerPass = failure === "length" ? 2 : 1;
  for (let pass = 1; pass <= 5; pass++) {
    const result = await runtime.tryAutoCompact(input);
    assert.equal(calls, pass * callsPerPass);
    if (pass < 5) {
      assert.equal(result.type, "skipped");
      await runtime.tryAutoCompact(input);
      assert.equal(calls, pass * callsPerPass, "cooldown and emergency skips must not count");
    } else {
      assert.equal(result.type, "compacted");
      if (result.type !== "compacted") assert.fail("expected explicit recovery error");
      assert.equal(result.error, "context_summary_retries_exhausted");
      assert.equal(result.result, undefined, "must not persist a replacement checkpoint");
      assert.deepEqual(result.messages, original);
    }
    now += 61_000;
  }
  const stopped = await runtime.tryAutoCompact(input);
  assert.equal(calls, 5 * callsPerPass, "no sixth automatic summary pass");
  assert.equal(stopped.type === "compacted" && stopped.error, "context_summary_retries_exhausted");
  await engine.run({ ...input, trigger: "manual" });
  assert.equal(calls, 6 * callsPerPass, "manual compaction bypasses the limit");
  now += 61_000;
  const next = await engine.run({ ...input, turnId: "next-turn", trigger: "auto" });
  assert.equal(calls, 7 * callsPerPass);
  assert.equal(next.summaryRetriesExhausted, false);
  assert.deepEqual(messages, original);
});
}

test("summary success resets consecutive failures and cancellation does not count", async (t) => {
  let now = 1_000_000;
  t.mock.method(Date, "now", () => now);
  let succeed = false;
  let abort: AbortController | undefined;
  const engine = new CompactionEngine({
    provider: "local", model_: "local-chat",
    model: { async *stream() {
      abort?.abort();
      if (!succeed) throw new Error("summary backend down");
      yield { type: "text_delta", text: "## Objective\nContinue." } as const;
      yield { type: "message_end", finishReason: "stop" } as const;
    } },
  });
  const input = { trigger: "auto" as const, sessionId: "session", turnId: "turn", messages: compactFixture() };
  for (let pass = 0; pass < 4; pass++) {
    assert.equal((await engine.run(input)).summaryRetriesExhausted, false);
    now += 61_000;
  }
  abort = new AbortController();
  assert.equal((await engine.run({ ...input, signal: abort.signal })).summaryRetriesExhausted, false);
  abort = undefined;
  succeed = true;
  assert.ok((await engine.run(input)).summaryMessage, "cancellation must not start cooldown");
  succeed = false;
  for (let pass = 0; pass < 4; pass++) {
    assert.equal((await engine.run(input)).summaryRetriesExhausted, false);
    now += 61_000;
  }
  assert.equal((await engine.run(input)).summaryRetriesExhausted, true);
});

test("summary input preserves thinking blocks from the summarized prefix", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nKeep going.\n\n## Current State\nThinking preserved.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });

  await engine.run({
    trigger: "auto",
    messages: summarizedThinkingFixture(),
    keepTailRatio: 0.01,
  });

  assert.equal(summaryRequests.length, 1);
  assert.ok(summaryRequests[0]!.messages.some((message) =>
    message.content.some((block) => block.type === "thinking" && block.text.includes("private reasoning before the tail"))
  ));
});

test("summary input bounds tool outputs and oversized tool-call args without mutating history", async () => {
  const summaryRequests: CanonicalModelRequest[] = [];
  const engine = new CompactionEngine({
    model: {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        summaryRequests.push(request);
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "## Objective\nKeep going.\n\n## Current State\nPruned input.\n\n## Remaining\nContinue.\n\n## Files And Artifacts\nNone." };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    provider: "local",
    model_: "local-chat",
  });

  const messages = pruningFixture();
  const originalMessages = structuredClone(messages);
  await engine.run({
    trigger: "auto",
    messages,
    keepTailRatio: 0.01,
    protectedToolNames: null,
  });

  assert.equal(summaryRequests.length, 1);
  assert.equal(hasThinking(summaryRequests[0]!.messages), false);

  const firstCall = findToolCall(summaryRequests[0]!.messages, "read-1");
  assert.ok(firstCall);
  assert.match(JSON.stringify(firstCall.input), /\.\.\.\[truncated\]/);

  const firstResult = findToolResult(summaryRequests[0]!.messages, "read-1");
  assert.ok(firstResult);
  assert.match(toolResultText(firstResult), /\[read_file\] output for call read-1:/);
  assert.ok(toolResultText(firstResult).length < 1_500);

  const duplicateResult = findToolResult(summaryRequests[0]!.messages, "read-2");
  assert.ok(duplicateResult);
  assert.match(toolResultText(duplicateResult), /Duplicate tool output omitted/);
  assert.deepEqual(messages, originalMessages);
});

function rollingWorkMessages(label: string): CanonicalMessage[] {
  return Array.from({ length: 16 }, (_, index) => ({
    role: index % 2 === 0 ? "user" as const : "assistant" as const,
    content: [{ type: "text" as const, text: `${label} work ${index} ${"context ".repeat(20)}` }],
  }));
}

function textFromMessages(messages: CanonicalMessage[]): string {
  return messages
    .flatMap((message) => message.content)
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

function isCompactBoundaryMessageForTest(message: CanonicalMessage): boolean {
  return message.role === "user"
    && message.content.some((block) => block.type === "text" && block.text.startsWith("<compact-boundary"));
}

function isWrappedSummaryMessageForTest(message: CanonicalMessage): boolean {
  return message.role === "assistant"
    && message.content.some((block) =>
      block.type === "text" && block.text.startsWith("[CONTEXT COMPACTION - REFERENCE ONLY]")
    );
}

function compactFixture(): CanonicalMessage[] {
  return [
    {
      role: "user",
      content: [{ type: "text", text: "Original task" }],
    },
    {
      role: "assistant",
      content: [
        { type: "thinking", text: "private summarized reasoning ".repeat(200) },
        { type: "text", text: "Visible progress" },
      ],
    },
    {
      role: "user",
      content: [{ type: "text", text: "Run protected task" }],
    },
    {
      role: "assistant",
      content: [
        {
          type: "thinking",
          text: "private skill reasoning ".repeat(200),
          reasoningContent: "native skill reasoning ".repeat(200),
        },
        {
          type: "tool_call",
          id: "skill-1",
          name: "read_skill",
          input: { skill: "pdf", path: "/Users/a1/.pilotdeck/skills/pdf/SKILL.md" },
        },
      ],
    },
    {
      role: "user",
      content: [
        {
          type: "tool_result_reference",
          toolCallId: "skill-1",
          path: "/Users/a1/.pilotdeck/skills/pdf/SKILL.md",
          readFilePath: "skills/pdf/SKILL.md",
          originalBytes: 4096,
          preview: "# PDF skill\nUse this skill for PDF inspection.",
          hasMore: false,
          mimeType: "text/markdown",
        },
      ],
    },
    {
      role: "user",
      content: [{ type: "text", text: "Run protected subtask" }],
    },
    {
      role: "assistant",
      content: [
        {
          type: "thinking",
          text: "private protected reasoning ".repeat(200),
          reasoningContent: "native protected reasoning ".repeat(200),
        },
        { type: "tool_call", id: "task-1", name: "Task", input: { prompt: "inspect" } },
      ],
    },
    {
      role: "user",
      content: [
        {
          type: "tool_result",
          toolCallId: "task-1",
          content: [{ type: "text", text: "task output" }],
        },
      ],
    },
    {
      role: "user",
      content: [{ type: "text", text: "Latest user tail" }],
    },
  ];
}

function summarizedThinkingFixture(): CanonicalMessage[] {
  return [
    {
      role: "user",
      content: [{ type: "text", text: "Summarize earlier work" }],
    },
    {
      role: "assistant",
      content: [
        { type: "thinking", text: "private reasoning before the tail".repeat(20) },
        { type: "text", text: "Early progress" },
      ],
    },
    {
      role: "user",
      content: [{ type: "text", text: "Tail request" }],
    },
    {
      role: "assistant",
      content: [{ type: "text", text: "Tail reply" }],
    },
    {
      role: "user",
      content: [{ type: "text", text: "Final tail user" }],
    },
  ];
}

function hasToolCall(messages: CanonicalMessage[], name: string): boolean {
  return messages.some((message) =>
    message.content.some((block) => block.type === "tool_call" && block.name === name)
  );
}

function hasToolResult(messages: CanonicalMessage[], toolCallId: string): boolean {
  return messages.some((message) =>
    message.content.some((block) => block.type === "tool_result" && block.toolCallId === toolCallId)
  );
}

function hasToolResultReference(messages: CanonicalMessage[], toolCallId: string): boolean {
  return messages.some((message) =>
    message.content.some((block) => block.type === "tool_result_reference" && block.toolCallId === toolCallId)
  );
}

function hasThinking(messages: CanonicalMessage[]): boolean {
  return messages.some((message) =>
    message.content.some((block) => block.type === "thinking")
  );
}

function summaryText(message: CanonicalMessage | undefined): string {
  if (!message) return "";
  return message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

function findToolCall(
  messages: CanonicalMessage[],
  toolCallId: string,
): Extract<CanonicalContentBlock, { type: "tool_call" }> | undefined {
  for (const message of messages) {
    for (const block of message.content) {
      if (block.type === "tool_call" && block.id === toolCallId) {
        return block;
      }
    }
  }
  return undefined;
}

function findToolResult(messages: CanonicalMessage[], toolCallId: string): Extract<CanonicalContentBlock, { type: "tool_result" }> | undefined {
  for (const message of messages) {
    for (const block of message.content) {
      if (block.type === "tool_result" && block.toolCallId === toolCallId) {
        return block;
      }
    }
  }
  return undefined;
}

function toolResultText(block: Extract<CanonicalContentBlock, { type: "tool_result" }>): string {
  return block.content
    .filter((item) => item.type === "text")
    .map((item) => item.text)
    .join("\n");
}

function summaryPromptText(request: CanonicalModelRequest): string {
  const lastMessage = request.messages.at(-1);
  return lastMessage?.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n") ?? "";
}

function hasCompactSummary(messages: CanonicalMessage[]): boolean {
  return messages.some((message) =>
    message.content.some((block) =>
      block.type === "text" && block.text.includes("[CONTEXT COMPACTION - REFERENCE ONLY]")
    )
  );
}

function hasMicroCompactMarker(messages: CanonicalMessage[]): boolean {
  return messages.some((message) =>
    message.content.some((block) =>
      block.type === "tool_result" && toolResultText(block).includes("[Old tool result content compacted]")
    )
  );
}

function tokenTailFixture(): CanonicalMessage[] {
  const messages: CanonicalMessage[] = [];
  for (let index = 0; index < 18; index += 1) {
    messages.push(
      {
        role: "user",
        content: [{ type: "text", text: `Old request ${index}: ${"context ".repeat(20)}` }],
      },
      {
        role: "assistant",
        content: [{ type: "text", text: `Old reply ${index}: ${"answer ".repeat(20)}` }],
      },
    );
  }
  messages.push(
    {
      role: "user",
      content: [{ type: "text", text: "Tail request" }],
    },
    {
      role: "assistant",
      content: [
        {
          type: "tool_call",
          id: "tail-tool",
          name: "tail-tool",
          input: { command: "echo tail", note: "tail ".repeat(40) },
        },
      ],
    },
    {
      role: "user",
      content: [
        {
          type: "tool_result",
          toolCallId: "tail-tool",
          content: [{ type: "text", text: "tail result" }],
        },
      ],
    },
    {
      role: "assistant",
      content: [{ type: "text", text: "Tail answer" }],
    },
  );
  return messages;
}

function singleUserToolChainFixture(): CanonicalMessage[] {
  const messages: CanonicalMessage[] = [
    {
      role: "user",
      content: [{ type: "text", text: "Solve one WCB task with searches and fetches." }],
    },
  ];
  for (let index = 0; index < 6; index += 1) {
    messages.push(
      {
        role: "assistant",
        content: [
          { type: "text", text: `Search step ${index}` },
          {
            type: "tool_call",
            id: `old-search-${index}`,
            name: "web_search",
            input: { query: `query ${index}` },
          },
        ],
      },
      {
        role: "user",
        content: [
          {
            type: "tool_result",
            toolCallId: `old-search-${index}`,
            content: [{ type: "text", text: `old search result ${index} ${"context ".repeat(80)}` }],
          },
        ],
      },
    );
  }
  messages.push(
    {
      role: "assistant",
      content: [
        { type: "text", text: "Fetch final evidence" },
        {
          type: "tool_call",
          id: "tail-fetch",
          name: "web_fetch",
          input: { url: "https://example.test/final" },
        },
      ],
    },
    {
      role: "user",
      content: [
        {
          type: "tool_result",
          toolCallId: "tail-fetch",
          content: [{ type: "text", text: "tail evidence" }],
        },
      ],
    },
    {
      role: "assistant",
      content: [{ type: "text", text: "Ready to finish." }],
    },
  );
  return messages;
}

function pruningFixture(): CanonicalMessage[] {
  const longText = "RAW TOOL OUTPUT ".repeat(450);
  const longArgs = "ARGUMENT ".repeat(400);
  return [
    {
      role: "user",
      content: [{ type: "text", text: "Please read the file" }],
    },
    {
      role: "assistant",
      content: [
        {
          type: "tool_call",
          id: "read-1",
          name: "read_file",
          input: { path: "/tmp/demo.txt", content: longArgs, nested: { notes: longArgs } },
        },
      ],
    },
    {
      role: "user",
      content: [
        {
          type: "tool_result",
          toolCallId: "read-1",
          content: [{ type: "text", text: longText }],
        },
      ],
    },
    {
      role: "assistant",
      content: [
        {
          type: "tool_call",
          id: "read-2",
          name: "read_file",
          input: { path: "/tmp/demo.txt", content: "duplicate" },
        },
      ],
    },
    {
      role: "user",
      content: [
        {
          type: "tool_result",
          toolCallId: "read-2",
          content: [{ type: "text", text: longText }],
        },
      ],
    },
    {
      role: "assistant",
      content: [{ type: "text", text: "Done" }],
    },
    {
      role: "user",
      content: [{ type: "text", text: "Latest tail" }],
    },
  ];
}

function fakeSnapshot(
  messages: CanonicalMessage[],
  tokenBudget: TokenBudgetManager,
): TokenBudgetSnapshot {
  return tokenBudget.snapshotFromTokens(hasToolCall(messages, "Task") ? 20000 : 2000, 10000);
}

for (const partial of ["", "incomplete"]) {
  test(`length with ${partial ? "partial" : "no"} visible text retries without changing the original request`, async () => {
    const requests: CanonicalModelRequest[] = [];
    const prefix: CanonicalModelRequest = {
      provider: "local", model: "chat", messages: compactFixture(),
      thinking: { enabled: true, mode: "high" }, metadata: { purpose: "chat" },
      maxOutputTokens: 12000,
    };
    const engine = new CompactionEngine({
      provider: "local", model_: "chat",
      model: { async *stream(request) {
        requests.push(request);
        yield { type: "usage", usage: { outputTokens: 42 } };
        if (requests.length === 1) {
          if (partial) yield { type: "text_delta", text: partial };
          yield { type: "message_end", finishReason: "length" };
          return;
        }
        yield { type: "text_delta", text: "## Objective\nContinue." };
        yield { type: "message_end", finishReason: "stop" };
      } },
    });
    const result = await engine.run({ trigger: "auto", messages: prefix.messages,
      prepareSummaryRequest: async () => prefix });
    assert.equal(result.error, undefined);
    assert.match(JSON.stringify(result.summaryMessage), /Continue/);
    assert.doesNotMatch(JSON.stringify(result.summaryMessage), /incomplete/);
    assert.deepEqual(requests.map(r => r.maxOutputTokens), [8192, 12000]);
    assert.equal(result.summaryUsage?.outputTokens, 84);
    for (const request of requests) {
      assert.deepEqual(request.thinking, prefix.thinking);
      assert.equal(request.metadata?.purpose, "compaction");
    }
    assert.equal(prefix.thinking?.mode, "high");
    assert.equal(prefix.metadata?.purpose, "chat");
    assert.equal(prefix.maxOutputTokens, 12000);
  });
}

test("cancellation stops a length retry without putting the next run in cooldown", async () => {
  const abort = new AbortController();
  const caps: (number | undefined)[] = [];
  const engine = new CompactionEngine({
    provider: "local", model_: "chat",
    model: { async *stream(request) {
      caps.push(request.maxOutputTokens);
      if (!abort.signal.aborted) {
        abort.abort();
        yield { type: "message_end", finishReason: "length" };
        return;
      }
      yield { type: "text_delta", text: "## Objective\nContinue." };
    } },
  });
  const result = await engine.run({ trigger: "auto", messages: compactFixture(), signal: abort.signal });
  assert.equal(result.summaryMessage, undefined);
  assert.deepEqual(caps, [8192]);
  assert.ok((await engine.run({ trigger: "auto", messages: compactFixture() })).summaryMessage);
  assert.deepEqual(caps, [8192, 8192]);
});

test("a length retry resizes only the unfinished fragment and preserves source order", async () => {
  const blocks: string[] = [];
  const messages: CanonicalMessage[] = [{ role: "user", content: [{ type: "text", text: " data".repeat(12000) }] }];
  const caps: (number | undefined)[] = [];
  const engine = new CompactionEngine({
    provider: "local", model_: "chat",
    model: { async *stream(request) {
      caps.push(request.maxOutputTokens);
      const block = request.messages.at(-2)!.content[0];
      assert.equal(block.type, "text");
      blocks.push(block.text);
      yield { type: "text_delta", text: "## Objective\nCheckpoint " + blocks.length };
      yield { type: "message_end", finishReason: blocks.length === 2 ? "length" : "stop" };
    } },
  });
  const result = await engine.run({ trigger: "auto", messages, effectiveContextTokens: 4096, maxOutputTokens: 512 });
  assert.equal(result.error, undefined);
  assert.deepEqual(caps.slice(0, 3), [512, 512, 1024]);
  assert.ok(blocks[1].startsWith(blocks[2]) && blocks[1].length > blocks[2].length);
  assert.equal([blocks[0], ...blocks.slice(2)].join(""), JSON.stringify(messages[0]));
});

for (const [modelCap, window, expected] of [
  [16384, 200000, 16384],
  [393216, 200000, 32768],
  [32768, 20000, 5000],
] as const) {
  test(`ordinary summary uses model cap ${modelCap} within window ${window}`, async () => {
    const modelConfig = parseModelConfig({ providers: { local: {
      protocol: "openai", url: "https://example.test/v1", apiKey: "test",
      models: { chat: { capabilities: { maxOutputTokens: modelCap } } },
    } } });
    const caps: (number | undefined)[] = [];
    const engine = new CompactionEngine({
      provider: "local", model_: "chat",
      tokenAccounting: new TokenAccountingRuntime({ modelConfig }),
      model: { async *stream(request) {
        caps.push(request.maxOutputTokens);
        yield { type: "text_delta", text: "## Objective\nContinue." };
        yield { type: "message_end", finishReason: "stop" };
      } },
    });
    const result = await engine.run({
      trigger: "auto", messages: compactFixture(), effectiveContextTokens: window,
    });
    assert.equal(result.error, undefined);
    assert.deepEqual(caps, [expected]);
  });
}

test("length cannot trigger an identical retry at the model or small-window limit", async () => {
  const modelConfig = parseModelConfig({ providers: { local: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "test",
    models: { chat: { capabilities: { maxOutputTokens: 6000 } } },
  } } });
  for (const window of [20000, 100000]) {
    const caps: (number | undefined)[] = [];
    const engine = new CompactionEngine({
      provider: "local", model_: "chat",
      tokenAccounting: new TokenAccountingRuntime({ modelConfig, tokenBudget: new TokenBudgetManager() }),
      model: { async *stream(request) {
        caps.push(request.maxOutputTokens);
        yield { type: "message_end", finishReason: "length" };
      } },
    });
    const result = await engine.run({ trigger: "auto", effectiveContextTokens: window,
      messages: [{ role: "user", content: [{ type: "text", text: "Continue." }] }] });
    assert.match(result.error ?? "", /truncated at the token limit/);
    assert.deepEqual(caps, [Math.min(window / 4, 6000)]);
  }
});

for (const [window, reserve, tokens] of [[65536, 16384, 40000], [131072, 32768, 80000]] as const) {
  test('automatic compaction reserves output once in a ' + window + '-token window', async () => {
    const tokenBudget = new TokenBudgetManager();
    const modelConfig = parseModelConfig({ providers: { local: {
      protocol: "openai", url: "https://example.test/v1", apiKey: "test",
      models: { chat: { capabilities: { maxContextTokens: window, maxOutputTokens: reserve } } },
    } } });
    const accounting = new TokenAccountingRuntime({ tokenBudget, modelConfig });
    const messages = Array.from({ length: 40 }, (_, i): CanonicalMessage => ({
      role: i % 2 ? "assistant" : "user", content: [{ type: "text", text: " token".repeat(tokens / 40) }],
    }));
    const live = (messages: CanonicalMessage[]): CanonicalModelRequest => ({
      provider: "local", model: "chat", systemPrompt: "Stable system", messages, maxOutputTokens: reserve,
    });
    const requests: CanonicalModelRequest[] = [];
    const runtime = new DefaultContextRuntime({
      tokenBudget, autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
      compactionEngine: new CompactionEngine({
        tokenBudget, tokenAccounting: accounting, provider: "local", model_: "chat",
        model: { async *stream(request) {
          requests.push(request);
          yield { type: "text_delta", text: "## Objective\nContinue." };
          yield { type: "message_end", finishReason: "stop" };
        } },
      }),
    });
    const result = await runtime.tryAutoCompact({
      sessionId: "budget", turnId: "turn", messages, maxContextTokens: window, reservedOutputTokens: reserve,
      budgetEvaluator: async candidate => accounting.snapshotFromTokens(
        accounting.estimateRequestInput(live(candidate)), window, { reservedOutputTokens: reserve },
      ),
      prepareSummaryRequest: async candidate => live(candidate),
    });
    assert.equal(result.type, "compacted");
    assert.equal(requests.length, 1);
    const summary = requests[0]!;
    assert.equal(summary.maxOutputTokens, reserve);
    assert.deepEqual(summary.messages.slice(0, -1), messages);
    assert.equal(summary.systemPrompt, "Stable system");
    assert.ok(accounting.estimateRequestInput(summary) + reserve <= window);
  });
}
