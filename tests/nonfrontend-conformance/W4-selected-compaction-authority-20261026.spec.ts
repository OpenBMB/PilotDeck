import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { TokenBudgetManager } from "../../src/context/budget/TokenBudgetManager.js";
import type { AgentTurnContextPort } from "../../src/agent/loop/AgentTurnCapabilities.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { CanonicalMessage, CanonicalModelRequest } from "../../src/model/index.js";
import { CompactionPersistenceError } from "../../src/agent/loop/compaction/compactionSupport.js";
import { truncateHeadKeepRatio } from "../../src/agent/loop/recovery/modelRecoveryMessages.js";

const history: CanonicalMessage[] = Array.from({ length: 10 }, (_, index) => ({
  role: index % 2 ? "assistant" : "user", content: [{ type: "text", text: `original-${index}` }],
}));
const snapshot = new TokenBudgetManager().snapshotFromTokens(10, 1000);

function fixture(mode: "skip" | "nonfatal" | "fatal" | "compacted" | "absent", fallback: "give_up" | "truncate" | "adjust" | "compact" = "give_up", repeat = false) {
  const probes: boolean[] = [];
  const requests: CanonicalModelRequest[] = [];
  const events: string[] = [];
  let recoveryCompactions = 0;
  let persisted = 0;
  const fatal = new CompactionPersistenceError(new Error("original persistence failure"));
  const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", agentLoop: { preset: "legacy" },
    permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
  const context: AgentTurnContextPort = {
    prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
    recoverFromModelError: async input => {
      probes.push(input.hasAttemptedCompact);
      if (!input.hasAttemptedCompact || fallback === "compact") return { type: "compact_and_retry", reason: "selected owner" };
      if (fallback === "truncate") return { type: "truncate_head_and_retry", keepRatio: 0.8, reason: "selected ratio" };
      if (fallback === "adjust") return { type: "adjust_output_and_retry", maxOutputTokens: 31, reason: "selected cap", scope: "attempt" };
      return { type: "give_up", reason: "selected provider declined recovery" };
    },
    ...(mode === "absent" ? {} : { tryAutoCompact: async input => {
      if (input.budgetStage !== "recovery") return { type: "skipped" as const, snapshot };
      recoveryCompactions++;
      assert.equal(input.allowFallbackOnFailure, true);
      if (mode === "fatal") throw fatal;
      if (mode === "nonfatal") throw new Error("selected estimate failed");
      if (mode === "compacted") {
        const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "selected summary" }] };
        return { type: "compacted" as const, tier: "full" as const, messages: [summary], snapshot,
          result: { compactionId: "selected", trigger: "reactive" as const, preTokens: 100, messagesSummarized: 10,
            summaryMessage: summary, boundaryMarker: summary, messagesToKeep: [], attachments: [], hookResults: [], diagnostics: [] } };
      }
      return { type: "skipped" as const, snapshot };
    } }),
  };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { context, ports: {
    model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }), async *stream({ prepared }) {
      requests.push(structuredClone(prepared.request));
      assert.ok(requests.length <= 4, "recovery must remain bounded");
      if (requests.length === 1 || repeat) yield { type: "error", error: { provider: "p", protocol: "openai", code: "prompt_too_long", message: "too large", retryable: false } };
      else { yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; }
    } }, toolExecution: { list: () => [], executeAll: async () => [] },
  } }));
  return { probes, requests, events, fatal, get compactions() { return recoveryCompactions; }, get persisted() { return persisted; }, async run() {
    const iterator = loop.run({ turn: { sessionId: "s", turnId: "t", messages: structuredClone(history) },
      host: { persistence: { onCompactPersisted: () => { persisted++; } } } });
    while (true) { const next = await iterator.next(); if (next.done) return next.value; events.push(next.value.type); }
  } };
}

for (const mode of ["skip", "nonfatal", "absent"] as const) {
  test(`selected recovery can decline after ${mode} without native truncation or resend`, async () => {
    const f = fixture(mode);
    const result = await f.run();
    assert.deepEqual(f.probes, [false, true]);
    assert.equal(f.requests.length, 1);
    assert.equal(result.result.type, "error");
    assert.deepEqual(result.messages, history);
    assert.equal(f.events.includes("turn_continued"), false);
    assert.equal(f.persisted, 0);
  });
}

for (const mode of ["skip", "nonfatal"] as const) {
  test(`selected recovery ratio supplies retry messages after ${mode}`, async () => {
    const f = fixture(mode, "truncate");
    const result = await f.run();
    assert.deepEqual(f.probes, [false, true]);
    assert.deepEqual(f.requests[1].messages, truncateHeadKeepRatio(history, 0.8));
    assert.notDeepEqual(f.requests[1].messages, truncateHeadKeepRatio(history, 0.5));
    assert.equal(result.result.type, "success");
    assert.equal(f.compactions, 1);
    assert.equal(f.events.filter(type => type === "turn_continued").length, 1);
    assert.equal(f.persisted, 0);
  });
}

test("post-compaction recovery can select output adjustment", async () => {
  const f = fixture("skip", "adjust");
  const result = await f.run();
  assert.deepEqual(f.probes, [false, true]);
  assert.equal(f.requests[1].maxOutputTokens, 31);
  assert.deepEqual(f.requests[1].messages, history);
  assert.equal(result.result.type, "success");
  assert.equal(f.events.filter(type => type === "token_cap_adjusted").length, 1);
});

test("fatal compaction preserves original failure and does not probe fallback", async () => {
  const f = fixture("fatal");
  await assert.rejects(f.run(), error => error === f.fatal);
  assert.deepEqual(f.probes, [false]);
  assert.equal(f.requests.length, 1);
  assert.equal(f.persisted, 0);
  assert.equal(f.events.includes("turn_continued"), false);
});

test("selected successful summary retains original compact event and persistence", async () => {
  const f = fixture("compacted");
  const result = await f.run();
  assert.deepEqual(f.probes, [false]);
  assert.equal(f.requests[1].messages[0].content[0].type, "text");
  assert.equal(f.persisted, 1);
  assert.equal(f.events.filter(type => type === "turn_continued").length, 1);
  assert.equal((f.requests[1].messages[0].content[0] as { text: string }).text, "selected summary");
  assert.equal(result.result.type, "success");
});

test("repeated compact decision cannot create a second compaction attempt", async () => {
  const f = fixture("skip", "compact", true);
  const result = await f.run();
  assert.deepEqual(f.probes, [false, true]);
  assert.equal(f.compactions, 1);
  assert.equal(f.requests.length, 1);
  assert.equal(result.result.type, "error");
});

test("repeated truncation decision cannot create an unbounded retry", async () => {
  const f = fixture("skip", "truncate", true);
  const result = await f.run();
  assert.deepEqual(f.probes, [false, true, true]);
  assert.equal(f.requests.length, 2);
  assert.equal(f.compactions, 1);
  assert.equal(result.result.type, "error");
});
