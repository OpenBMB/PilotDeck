import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPublicModelOperation, type PublicModelOperationContext } from "../../../src/agent/session/PublicModelOperation.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { modelInvocationIdentityFromContext } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { CanonicalModelEvent } from "../../../src/model/protocol/canonical.js";
import type { ModelInvocationAccounting } from "../../../src/model/protocol/accounting.js";

for (const mode of ["error", "provider-throw", "drain-error", "success", "prepare"] as const) {
  test(`public terminal observes ${mode} without changing events or original accounting`, async () => {
    const root = await mkdtemp(join(tmpdir(), "public-model-terminal-"));
    const event: CanonicalModelEvent = { type: "error", error: { provider: "p", model: "m", protocol: "openai",
      code: "timeout", message: "private timeout", retryable: false, raw: { original: "private" } } };
    const done: CanonicalModelEvent = { type: "message_end", finishReason: "stop" };
    const rows: Array<Record<string, unknown>> = [];
    const stderr = process.stderr.write;
    process.stderr.write = ((chunk: unknown) => { rows.push(JSON.parse(String(chunk))); return true; }) as typeof stderr;
    let context!: PublicModelOperationContext;
    let sends = 0, records = 0, consumers = 0;
    let original!: ModelInvocationAccounting;
    const providerError = new Error("original provider 401");
    try {
      const operation = createPublicModelOperation({ projectRoot: root, projectKey: "project",
        createStorage(value) {
          context = value;
          return createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: value.execution.sessionId });
        },
        createObservationSink: () => ({ emit() {}, deliver(record) {
          consumers++;
          assert.deepEqual(record.data.accounting, original);
        }, async flush() {} }),
        createModelPort(value) {
          return {
            async prepare(input) { return { request: input.request, provider: "p", model: "m" }; },
            async *stream() {
              sends++;
              try {
                if (mode === "provider-throw") throw providerError;
                if (mode === "error") yield event;
                else yield done;
              } finally { if (mode === "drain-error") yield event; }
            },
            async settleInvocation(input) {
              records++;
              original = { invocationId: input.context.invocationId!, coverage: "attempts", knownCostUsd: 0,
                attempts: mode === "prepare" ? [] : [{ attemptId: "attempt", provider: "p", model: "m",
                  status: mode === "error" || mode === "drain-error" || mode === "provider-throw" ? "failed" : "completed",
                  usageSource: "unknown", costSource: "unknown" }] };
              await value.settlementPort.record(modelInvocationIdentityFromContext(input.context), original);
              return original;
            },
            queryInvocationAccounting: value.settlementPort.query,
          };
        },
      });
      const running = operation({ projectRoot: root, profileId: "profile", requestId: "request",
        operation: mode === "prepare" ? "model_prepare" : "model_stream",
        principal: { pilotDeckUserId: "user", tenantId: "tenant", actorUserId: "actor" } }, async scope => {
        const prepared = await scope.modelPort.prepare({ request: { provider: "p", model: "m", messages: [] }, context: scope.execution });
        if (mode === "prepare") return "original result";
        const iterator = scope.modelPort.stream({ prepared, context: scope.execution })[Symbol.asyncIterator]();
        const first = await iterator.next();
        assert.equal(first.done, false);
        assert.equal(first.value, mode === "error" ? event : done);
        if (mode === "drain-error") await iterator.return?.();
        else assert.equal((await iterator.next()).done, true, "Canonical error does not invent a rejection");
        return "original result";
      });
      if (mode === "drain-error") await assert.rejects(running, error => error === "public_model_stream_closed");
      else if (mode === "provider-throw") await assert.rejects(running, error => error === providerError);
      else assert.equal(await running, "original result");
      assert.equal(records, 1); assert.equal(consumers, 1);
      assert.equal(sends, mode === "prepare" ? 0 : 1);
      const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: context.execution.sessionId });
      try {
        await cold.restore();
        const entries = (await cold.persistence.load()).entries;
        assert.equal(entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
        const terminal = entries.filter(entry => entry.type === "turn_result");
        assert.equal(terminal.length, 1);
        assert.equal(terminal[0]!.result.type, mode === "error" || mode === "provider-throw" ? "error" : mode === "drain-error" ? "aborted" : "success");
        assert.equal(terminal[0]!.result.stopReason, mode === "error" || mode === "provider-throw" ? "model_error" : mode === "drain-error" ? "aborted_streaming" : "completed");
        assert.deepEqual(await cold.transcript.queryInvocationAccounting!(modelInvocationIdentityFromContext(context.execution)),
          { state: "settled", accounting: original });
      } finally { await cold.dispose(); }
      const observed = rows.filter(row => row.operation === "PublicModelOperation.streamEvent");
      assert.equal(observed.length, mode === "error" || mode === "drain-error" ? 1 : 0);
      if (observed.length) {
        assert.equal(observed[0]!.level, "warn");
        assert.deepEqual(observed[0]!.error, { code: "timeout", thrownType: "object" });
        assert.equal(observed[0]!.invocationId, context.execution.invocationId);
        assert.equal(JSON.stringify(observed).includes("private"), false);
      }
    } finally { process.stderr.write = stderr; await rm(root, { recursive: true, force: true }); }
  });
}
