import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { readHostModelModuleMethods, type ModelInvokerPort, type ModuleCallRequest } from "../../../src/agent/modules/protocol.js";
import { invocationAccounting, type ModelInvocationIdentity } from "../../../src/model/protocol/accounting.js";

const identity: ModelInvocationIdentity = {
  sessionId: "original-session", turnId: "closed-turn", runId: "original-run",
  operationId: "original-operation", invocationId: "original-invocation",
};

function fixture(query?: ModelInvokerPort["queryInvocationAccounting"], legacy = false) {
  const sends = { prepare: 0, stream: 0, settle: 0 };
  const model: ModelInvokerPort = {
    ...(query ? { queryInvocationAccounting: query } : {}),
    async prepare({ request }) { sends.prepare++; assert.ok(legacy); return { request, provider: "p", model: "m" }; },
    async *stream() { sends.stream++; assert.ok(legacy); yield { type: "message_end", finishReason: "stop" }; },
    async settleInvocation({ context }) { sends.settle++; assert.ok(legacy); return invocationAccounting(context.invocationId!, []); },
  };
  const dispatcher = createSidecarDefaultModuleDispatcher({
    config: { provider: "p", model: "m", cwd: process.cwd(), permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) },
    input: { turn: { sessionId: "different-session", turnId: "different-turn", messages: [] } },
    steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
    capabilityResultObserver: { onCapabilityResults: async () => undefined }, planTodoHandler: async () => ({}),
    modules: createSidecarModuleComposition({ model, toolExecution: { list: () => [], executeAll: async () => [] } }),
  });
  return { ...dispatcher, sends, model };
}

function call(payload: Record<string, unknown>): ModuleCallRequest {
  return { kind: "request", messageId: "query", method: "module_call", module: "model",
    runId: "transport-run", operationId: "transport-operation", requestId: "query", payload };
}

test("cold accounting query uses only original identity without preparing or replaying", async () => {
  const accounting = invocationAccounting(identity.invocationId, [{ attemptId: "a", provider: "p", model: "m",
    status: "cancelled", usageSource: "unknown", costSource: "unknown" }]);
  let queries = 0;
  const dispatcher = fixture(async function (this: ModelInvokerPort, actual) {
    assert.equal(this, dispatcher.model);
    assert.deepEqual(actual, identity);
    queries++;
    return { state: "settled", accounting };
  });
  try {
    assert.ok(readHostModelModuleMethods((dispatcher.manifest.hostModules.model as { methods: unknown }).methods).includes("query_invocation_accounting"));
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(await dispatcher.handlers.model!(call({ operation: "query_invocation_accounting",
        identity: { ...identity, abortSignal: {}, preparationId: "never-used" } })), { state: "settled", accounting });
    }
    assert.equal(queries, 2);
    assert.deepEqual(dispatcher.sends, { prepare: 0, stream: 0, settle: 0 });
  } finally { await dispatcher.dispose(); }
});

test("missing cold capability is unadvertised and unknown with zero sends", async () => {
  const dispatcher = fixture();
  try {
    assert.equal(readHostModelModuleMethods((dispatcher.manifest.hostModules.model as { methods: unknown }).methods).includes("query_invocation_accounting"), false);
    assert.deepEqual(await dispatcher.handlers.model!(call({ operation: "query_invocation_accounting", identity })), { state: "unknown" });
    assert.deepEqual(dispatcher.sends, { prepare: 0, stream: 0, settle: 0 });
  } finally { await dispatcher.dispose(); }
});

test("cold query rejects incomplete original identity and preserves owner errors", async () => {
  const failure = new Error("original transcript read failed");
  let queries = 0;
  const dispatcher = fixture(async () => { queries++; throw failure; });
  try {
    for (const field of Object.keys(identity)) {
      const missing = { ...identity } as Record<string, unknown>;
      delete missing[field];
      await assert.rejects(dispatcher.handlers.model!(call({ operation: "query_invocation_accounting", identity: missing })), /non-empty string/);
      await assert.rejects(dispatcher.handlers.model!(call({ operation: "query_invocation_accounting", identity: { ...identity, [field]: " " } })), /five-field identity/);
    }
    assert.equal(queries, 0);
    await assert.rejects(dispatcher.handlers.model!(call({ operation: "query_invocation_accounting", identity })), error => error === failure);
    assert.equal(queries, 1);
    assert.deepEqual(dispatcher.sends, { prepare: 0, stream: 0, settle: 0 });
  } finally { await dispatcher.dispose(); }
});

test("cold query absence leaves prepared invocation settlement unchanged", async () => {
  const dispatcher = fixture(undefined, true);
  const payload = { preparationId: "prepared", context: { ...identity }, request: { provider: "p", model: "m", messages: [] } };
  try {
    await dispatcher.handlers.model!(call({ ...payload, operation: "prepare" }));
    await dispatcher.handlers.model!(call({ ...payload, operation: "stream" }));
    const result = await dispatcher.handlers.model!(call({ ...payload, operation: "settle_invocation" }));
    assert.equal((result.accounting as { invocationId: string }).invocationId, identity.invocationId);
    assert.deepEqual(await dispatcher.handlers.model!(call({ ...payload, operation: "settle_invocation" })), result);
    assert.deepEqual(dispatcher.sends, { prepare: 1, stream: 1, settle: 1 });
  } finally { await dispatcher.dispose(); }
});
