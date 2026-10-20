import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { createDurableContextRuntime } from "../../../src/agent/modules/context/durableContextRuntime.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";

for (const ignoresSignal of [false, true]) {
  test(`cancelled compaction closes its original durable bracket (ignores signal: ${ignoresSignal})`, async () => {
    const writer = new InMemoryTranscriptWriter();
    const recorder = new AgentSessionEventRecorder(writer);
    await recorder.startTurn("s", "t");
    const controller = new AbortController();
    let begin!: () => void;
    const started = new Promise<void>(resolve => { begin = resolve; });
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const original: CanonicalMessage = { role: "user", content: [{ type: "text", text: "original" }] };
    const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "late summary" }] };
    const context = createDurableContextRuntime({
      prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
      tryAutoCompact: async input => {
        begin();
        await gate;
        if (!ignoresSignal) input.abortSignal!.throwIfAborted();
        return { type: "compacted", tier: "full", messages: [summary],
          snapshot: new TokenBudgetManager().snapshotFromTokens(10, 2000),
          result: { compactionId: "compact", trigger: "auto", preTokens: 100, messagesSummarized: 1,
            summaryMessage: summary, boundaryMarker: summary, messagesToKeep: [], attachments: [], hookResults: [], diagnostics: [] } };
      },
    }, recorder);
    let streams = 0;
    let saves = 0;
    const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", maxContextTokens: 2000,
      agentLoop: { preset: "legacy" }, permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
    const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { context, ports: {
      model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }), async *stream() { streams++; } },
      toolExecution: { list: () => [], executeAll: async () => [] },
    } }));
    let settled = false;
    const running = (async () => {
      const iterator = loop.run({ turn: { sessionId: "s", turnId: "t", messages: [original] },
        execution: { abortSignal: controller.signal }, host: { persistence: { onCompactPersisted: () => { saves++; } } } });
      while (true) {
        const next = await iterator.next();
        if (next.done) return next.value;
      }
    })().finally(() => { settled = true; });
    await started;
    controller.abort(new Error("cancel compaction"));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false);
    release();
    const output = await running;
    assert.equal(output.result.type, "aborted");
    assert.deepEqual(output.messages, [original]);
    assert.equal(streams, 0);
    assert.equal(saves, 0);
    const opened = writer.entries.filter(entry => entry.type === "compaction_started");
    const closed = writer.entries.filter(entry => entry.type === "compaction_failed" || entry.type === "compaction_completed");
    assert.equal(opened.length, 1);
    assert.equal(closed.length, 1, "the discarded candidate must close its original recorder bracket");
    assert.equal(closed[0].operationId, opened[0].operationId);
    assert.equal(closed[0].type, "compaction_failed");
  });
}

test("compaction unknown racing cancellation retains the original receipt without a definite terminal fact", async () => {
  const writer = new InMemoryTranscriptWriter();
  const recorder = new AgentSessionEventRecorder(writer);
  await recorder.startTurn("s", "t");
  const controller = new AbortController();
  const failure = new CommitResultUnknownError({ receiptId: "original-receipt", operationId: "original-operation",
    owner: "transcript", confirmation: "unknown", entries: [] });
  let begin!: () => void;
  const started = new Promise<void>(resolve => { begin = resolve; });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const context = createDurableContextRuntime({
    prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
    tryAutoCompact: async () => { begin(); await gate; throw failure; },
  }, recorder);
  const pending = context.tryAutoCompact!({ sessionId: "s", turnId: "t", messages: [], abortSignal: controller.signal });
  const rejected = assert.rejects(pending, error => error === failure);
  await started;
  controller.abort(new Error("cancel during unknown owner result"));
  release();
  await rejected;
  assert.equal(writer.entries.filter(entry => entry.type === "compaction_started").length, 1);
  assert.deepEqual(writer.entries.filter(entry => entry.type === "compaction_failed" || entry.type === "compaction_completed"), []);
});
