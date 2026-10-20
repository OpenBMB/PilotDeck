import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import type { ModelInvokerPort, ModuleCallRequest } from "../../../src/agent/modules/protocol.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";

test("model dispatcher never reopens a completed preparation on repeated pull or close", async () => {
  let starts = 0;
  const dispatcher = fixture(async function* () { starts += 1; yield { type: "message_end", finishReason: "stop" }; });
  try {
    await dispatcher.handlers.model!(call("prepare"));
    await dispatcher.handlers.model!(call("stream_next"));
    assert.equal((await dispatcher.handlers.model!(call("stream_next"))).done, true);
    assert.equal((await dispatcher.handlers.model!(call("stream_next"))).done, true);
    await dispatcher.handlers.model!(call("close_stream"));
    await dispatcher.handlers.model!(call("close_stream"));
    assert.equal(starts, 1);
  } finally { await dispatcher.dispose(); }
});

test("model dispatcher repeated close shares the pending drain and preserves cleanup failure", async () => {
  const release = gate();
  const started = gate();
  const failure = new Error("provider cleanup failed");
  let cleanup = 0;
  const dispatcher = fixture(async function* () {
    try { yield { type: "text_delta", text: "hello" }; }
    finally { cleanup += 1; started.open(); await release.promise; throw failure; }
  });
  await dispatcher.handlers.model!(call("prepare"));
  await dispatcher.handlers.model!(call("stream_next"));
  const first = dispatcher.handlers.model!(call("close_stream")).catch((error: unknown) => error);
  await started.promise;
  let secondSettled = false;
  const second = dispatcher.handlers.model!(call("close_stream")).then(
    (value) => { secondSettled = true; return value; },
    (error: unknown) => { secondSettled = true; return error; },
  );
  await Promise.resolve();
  assert.equal(secondSettled, false);
  release.open();
  assert.equal(await first, failure);
  assert.equal(await second, failure);
  assert.equal(cleanup, 1);
  await assert.rejects(dispatcher.dispose(), (error: unknown) => error instanceof AggregateError && error.errors.includes(failure));
});

test("model dispatcher dispose reports all stream cleanup failures", async () => {
  const failure = new Error("cleanup failure");
  const dispatcher = fixture(async function* () {
    try { yield { type: "text_delta", text: "hello" }; }
    finally { throw failure; }
  });
  await dispatcher.handlers.model!(call("prepare"));
  await dispatcher.handlers.model!(call("stream_next"));
  await assert.rejects(dispatcher.dispose(), (error: unknown) => error instanceof AggregateError && error.errors.includes(failure));
  await assert.rejects(dispatcher.handlers.model!(call("prepare")), /disposed/);
});

test("model dispatcher dispose waits an active pull and cleanup yields before returning", async () => {
  const pulling = gate();
  const releasePull = gate();
  const cleaning = gate();
  const releaseCleanup = gate();
  let cleanup = 0;
  const dispatcher = fixture(async function* () {
    try {
      pulling.open();
      await releasePull.promise;
      yield { type: "text_delta", text: "late" };
    } finally {
      cleanup += 1;
      cleaning.open();
      await releaseCleanup.promise;
      yield { type: "message_end", finishReason: "stop" };
    }
  });
  await dispatcher.handlers.model!(call("prepare"));
  const pull = dispatcher.handlers.model!(call("stream_next"));
  await pulling.promise;
  const disposal = dispatcher.dispose();
  assert.equal(dispatcher.dispose(), disposal);
  let disposed = false;
  void disposal.then(() => { disposed = true; });
  try {
    await Promise.resolve();
    assert.equal(disposed, false);
    releasePull.open();
    await pull;
    await cleaning.promise;
    assert.equal(disposed, false);
  } finally {
    releasePull.open();
    releaseCleanup.open();
    await disposal;
  }
  assert.equal(cleanup, 1);
});

test("model dispatcher keeps a failed stream terminal on repeated pulls", async () => {
  let starts = 0;
  const failure = new Error("provider stream failed");
  const dispatcher = fixture(async function* () { starts += 1; throw failure; });
  try {
    await dispatcher.handlers.model!(call("prepare"));
    await assert.rejects(dispatcher.handlers.model!(call("stream_next")), (error) => error === failure);
    await assert.rejects(dispatcher.handlers.model!(call("stream_next")), (error) => error === failure);
    await dispatcher.handlers.model!(call("close_stream"));
    assert.equal(starts, 1);
  } finally { await dispatcher.dispose(); }
});

test("legacy whole-stream requests share terminal and close ownership with pull requests", async () => {
  let starts = 0;
  const dispatcher = fixture(async function* () { starts += 1; yield { type: "text_delta", text: "once" }; });
  try {
    await dispatcher.handlers.model!(call("prepare"));
    assert.deepEqual((await dispatcher.handlers.model!(call("stream"))).events, [{ type: "text_delta", text: "once" }]);
    assert.deepEqual((await dispatcher.handlers.model!(call("stream"))).events, []);
    assert.equal((await dispatcher.handlers.model!(call("stream_next"))).done, true);
    assert.equal(starts, 1);
  } finally { await dispatcher.dispose(); }
});

test("model dispatcher disposal drains an admitted preparation without publishing it late", async () => {
  const entered = gate();
  const release = gate();
  const dispatcher = fixture(async function* () {}, async ({ request }) => {
    entered.open();
    await release.promise;
    return { request, provider: request.provider, model: request.model };
  });
  const preparing = dispatcher.handlers.model!(call("prepare")).catch((error: unknown) => error);
  await entered.promise;
  const disposal = dispatcher.dispose();
  let disposed = false;
  void disposal.then(() => { disposed = true; });
  try {
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(disposed, false);
  } finally { release.open(); }
  assert.match(String(await preparing), /disposed/);
  await disposal;
});

function fixture(stream: ModelInvokerPort["stream"], prepare?: ModelInvokerPort["prepare"]) {
  const config: AgentRuntimeConfig = {
    provider: "test", model: "test", cwd: process.cwd(), permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }),
  };
  return createSidecarDefaultModuleDispatcher({
    config, input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
    steerCommit: new HostSteerCommit(undefined, (message) => message), checkpoint: new HostToolCheckpoint({}),
    capabilityResultObserver: { onCapabilityResults: async () => undefined }, planTodoHandler: async () => ({}),
    modules: createSidecarModuleComposition({
      model: { prepare: prepare ?? (async ({ request }) => ({ request, provider: request.provider, model: request.model })), stream },
      toolExecution: { list: () => [], executeAll: async () => [] },
    }),
  });
}

function call(operation: string): ModuleCallRequest {
  return {
    kind: "request", messageId: operation, method: "module_call", module: "model",
    runId: "r", operationId: "o", requestId: operation,
    payload: { operation, preparationId: "p", request: { provider: "test", model: "test", messages: [] } },
  };
}

function gate(): { promise: Promise<void>; open(): void } {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => { open = resolve; });
  return { promise, open };
}
