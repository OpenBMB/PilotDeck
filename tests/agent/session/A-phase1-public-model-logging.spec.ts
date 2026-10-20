import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPublicModelOperation } from "../../../src/agent/session/PublicModelOperation.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { logCaughtError } from "../../../src/session/diagnostics/catchLog.js";
import { modelInvocationIdentityFromContext } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";

test("public logging keeps cancellation debug and independent cleanup warn with original five fields", async () => {
  const root = await mkdtemp(join(tmpdir(), "public-model-log-"));
  const controller = new AbortController();
  const reason = new Error("private cancellation"), cleanup = new Error("private cleanup");
  const rows: Array<Record<string, unknown>> = [];
  const stderr = process.stderr.write;
  process.stderr.write = ((chunk: unknown) => { rows.push(JSON.parse(String(chunk))); return true; }) as typeof stderr;
  let expectedIdentity: Record<string, string> | undefined;
  try {
    const operation = createPublicModelOperation({ projectRoot: root, projectKey: "project",
      createStorage: context => createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: context.execution.sessionId }),
      createObservationSink: () => ({ emit() {}, deliver() {}, async flush() {} }),
      createModelPort(context) {
        return {
          async prepare(input) { return { request: input.request, provider: "p", model: "m" }; },
          async *stream() { try { yield { type: "text_delta", text: "first" }; } finally { throw cleanup; } },
          async settleInvocation(input) {
            const accounting = { invocationId: input.context.invocationId!, attempts: [], coverage: "attempts" as const, knownCostUsd: 0 };
            await context.settlementPort.record(modelInvocationIdentityFromContext(input.context), accounting);
            return accounting;
          },
          queryInvocationAccounting: context.settlementPort.query,
        };
      },
    });
    await assert.rejects(operation({ projectRoot: root, profileId: "profile", requestId: "request", operation: "model_stream",
      principal: { pilotDeckUserId: "user", tenantId: "tenant", actorUserId: "actor" }, signal: controller.signal }, async scope => {
      expectedIdentity = modelInvocationIdentityFromContext(scope.execution);
      const prepared = await scope.modelPort.prepare({ request: { provider: "p", model: "m", messages: [] }, context: scope.execution });
      const iterator = scope.modelPort.stream({ prepared, context: scope.execution })[Symbol.asyncIterator]();
      await iterator.next();
      controller.abort(reason);
      await iterator.next();
    }), error => {
      assert.ok(error instanceof AggregateError);
      assert.deepEqual(error.errors, [reason, cleanup]);
      assert.equal(error.cause, reason);
      return true;
    });
    const own = rows.filter(row => String(row.operation).startsWith("PublicModelOperation."));
    assert.deepEqual(own.map(row => [row.operation, row.level]), [
      ["PublicModelOperation.stream", "debug"], ["PublicModelOperation.streamDrain", "warn"],
      ["PublicModelOperation.run", "warn"], ["PublicModelOperation.cancel", "debug"],
    ]);
    for (const row of own) for (const [key, value] of Object.entries(expectedIdentity!)) assert.equal(row[key], value);
    assert.equal(JSON.stringify(own).includes("private"), false);
  } finally { process.stderr.write = stderr; await rm(root, { recursive: true, force: true }); }
});

test("public logging does not inspect hostile cancellation reason or replace it when stderr fails", async () => {
  const root = await mkdtemp(join(tmpdir(), "public-model-hostile-log-"));
  const controller = new AbortController();
  let getters = 0;
  const original = Object.create(null) as object;
  Object.defineProperties(original, {
    name: { get() { getters++; throw new Error("hostile name"); } },
    code: { get() { getters++; throw new Error("hostile code"); } },
  });
  const stderr = process.stderr.write;
  try {
    const operation = createPublicModelOperation({ projectRoot: root, projectKey: "project",
      createStorage: context => createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: context.execution.sessionId }),
      createObservationSink: () => ({ emit() {}, deliver() {}, async flush() {} }),
      createModelPort: () => ({ async prepare(input) { return { request: input.request, provider: "p", model: "m" }; },
        async *stream() {}, async settleInvocation() { return undefined; }, async queryInvocationAccounting() { return { state: "unknown" }; } }),
    });
    await assert.rejects(operation({ projectRoot: root, profileId: "profile", requestId: "request", operation: "model_prepare",
      principal: { pilotDeckUserId: "user", tenantId: "tenant", actorUserId: "actor" }, signal: controller.signal }, async () => {
      process.stderr.write = (() => { throw new Error("failed stderr"); }) as typeof stderr;
      controller.abort(original);
      throw original;
    }), error => error === original);
    assert.ok(getters > 0, "Only the protected logger may inspect hostile fields");
  } finally { process.stderr.write = stderr; await rm(root, { recursive: true, force: true }); }
});

test("catch logger emits scalar invocation identity and protects original errors from hostile logger getters", () => {
  const original = new Error("private input");
  const identity = { sessionId: "s", turnId: "t", runId: "r", operationId: "o", invocationId: "i" };
  const rows: Array<Record<string, unknown>> = [];
  const logger = { debug(_message: string, data?: Record<string, unknown>) { rows.push(data!); } };
  logCaughtError("expected cancellation", original, { ...identity, request: "private" }, { expected: true, logger });
  assert.deepEqual(rows, [{ operation: "expected cancellation", level: "debug",
    error: { name: "Error", code: undefined, thrownType: "object" }, ...identity }]);
  for (const failedLogger of [{ warn() { throw new Error("failed logger"); } },
    { get debug(): () => void { throw new Error("hostile logger getter"); } }]) {
    assert.throws(() => {
      try { throw original; }
      catch (error) { logCaughtError("failed output", error, identity, { expected: "debug" in failedLogger, logger: failedLogger }); throw error; }
    }, error => error === original);
  }
});
