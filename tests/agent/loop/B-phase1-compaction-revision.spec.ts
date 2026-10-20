import assert from "node:assert/strict";
import test from "node:test";
import { LoopPluginRuntime } from "../../../src/agent/loop/plugins/LoopPluginRuntime.js";
import { policyHook } from "../../../src/agent/loop/plugins/builtin/policyPlugin.js";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { bindLoopContext } from "../../../src/agent/runtime/context/loopContext.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { LoopPlugin } from "../../../src/agent/loop/plugins/protocol.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

for (const kind of ["policy", "external"] as const) {
  for (const changed of [false, true]) {
    test(`${kind} compaction rechecks the candidate revision (changed=${changed})`, async () => {
      let begin!: () => void, release!: () => void;
      const started = new Promise<void>(resolve => { begin = resolve; });
      const gate = new Promise<void>(resolve => { release = resolve; });
      const original: CanonicalMessage = { role: "user", content: [{ type: "text", text: "original" }] };
      const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "summary" }] };
      const later: CanonicalMessage = { role: "user", content: [{ type: "text", text: "new input" }] };
      let saves = 0;
      const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [original] },
        host: { persistence: { onCompactPersisted: () => { saves++; } } } };
      const store = new ContextStore([original]);
      bindLoopContext(input, store);
      const plugin: LoopPlugin = { id: "compaction", apiVersion: 2, create: () => ({ hooks: {
        beforeRequest: kind === "policy" ? policyHook("beforeRequest", async function* (frame) {
          begin(); await gate;
          yield { type: "turn_continued", sessionId: "s", turnId: "t", reason: "auto_compact" };
          const compact = { type: "compacted" as const, tier: "full" as const, messages: [summary],
            snapshot: new TokenBudgetManager().snapshotFromTokens(10, 2000),
            result: { compactionId: "compact", trigger: "auto" as const, preTokens: 100, messagesSummarized: 1,
              summaryMessage: summary, boundaryMarker: summary, messagesToKeep: [], attachments: [], hookResults: [], diagnostics: [] } };
          yield { type: "loop_compact", compact };
          return { type: "proceed", messages: compact.messages, finalMessage: frame.finalMessage };
        }) : async () => {
          begin(); await gate;
          return { effects: [{ type: "compact", messages: [summary], boundary: { kind: "compact", subtype: "compact_boundary",
            compactMetadata: { compactionId: "compact", trigger: "manual", preTokens: 100, messagesSummarized: 1 } } }] };
        },
      } }) };
      const runtime = new LoopPluginRuntime({ now: () => new Date(), services: {} as never, options: [],
        emitStatus: async () => ({ type: "turn_continued", sessionId: "s", turnId: "t", reason: "model_error" }),
      }, [plugin]);
      await runtime.initialize(input);
      const frame = { input, messages: [original] };
      const pending = (async () => {
        const iterator = runtime.dispatch("beforeRequest", frame);
        while (true) { const next = await iterator.next(); if (next.done) return next.value; }
      })();
      await started;
      if (changed) store.apply({ type: "append", messages: [later] }, { operationId: "new-input", actor: "host", reason: "input" }, 0);
      release();
      const outcome = await pending;
      assert.equal(outcome.type, changed ? "stop" : "proceed");
      assert.equal(saves, changed ? 0 : 1);
      assert.deepEqual(store.messages().map(message => message.content), (changed ? [original, later] : [summary]).map(message => message.content));
      assert.equal(store.snapshot().revision, 1);
      if (changed) assert.equal(store.receipts().filter(receipt => receipt.commitReceiptId).length, 0);
      await runtime.dispose();
    });
  }
}
