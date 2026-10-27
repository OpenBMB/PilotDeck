import assert from "node:assert/strict";
import test from "node:test";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createHostModelInvokerPort } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { snapshotCanonicalModelRequest } from "../../../src/model/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { ModelInvokerPort, HostModelModuleMethod } from "../../../src/agent/modules/protocol.js";

for (const implementation of ["local-accounting", "host-module"] as const) {
  for (const mode of ["complete", "close"] as const) {
    test(`B: unchanged model consumer contract (${implementation}, ${mode})`, async () => {
      let executions = 0;
      let cleanups = 0;
      const delegate: ModelInvokerPort = {
        prepare: async ({ request }) => ({ request: snapshotCanonicalModelRequest(request), provider: request.provider, model: request.model }),
        async *stream() {
          executions++;
          try {
            yield { type: "usage", usage: { nativeCost: 0.25 } };
            yield { type: "text_delta", text: "answer" };
            yield { type: "message_end", finishReason: "stop" };
          } finally {
            yield { type: "text_delta", text: "cleanup" };
            cleanups++;
          }
        },
      };
      const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
        permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }) };
      const dispatcher = implementation === "host-module" ? createSidecarDefaultModuleDispatcher({
        config, input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
        steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
        capabilityResultObserver: { onCapabilityResults: async () => {} }, planTodoHandler: async () => ({}),
        modules: createSidecarModuleComposition({ model: delegate, toolExecution: { list: () => [], executeAll: async () => [] } }),
      }) : undefined;
      const port = dispatcher ? createHostModelInvokerPort(async request => ({
        kind: "response", messageId: "response", inReplyTo: request.requestId, ok: true,
        payload: await dispatcher.handlers.model!({ ...request, kind: "request", messageId: "call", method: "module_call" }),
      }), { methods: (dispatcher.manifest.hostModules as { model: { methods: HostModelModuleMethod[] } }).model.methods })
        : withInvocationAccounting(delegate);
      try {
        await consumeModel(port, mode);
        assert.equal(executions, 1);
        assert.equal(cleanups, 1);
      } finally { await dispatcher?.dispose(); }
    });
  }
}

async function consumeModel(port: ModelInvokerPort, mode: "complete" | "close"): Promise<void> {
  const request = { provider: "p", model: "m", messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "hello" }] }] };
  const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "i" };
  const prepared = await port.prepare({ request, context });
  request.messages[0].content[0].text = "caller mutation";
  assert.equal(prepared.request.messages[0].content[0].type, "text");
  assert.equal(prepared.request.messages[0].content[0].text, "hello");
  const events = [];
  for await (const event of port.stream({ prepared, context })) {
    events.push(event);
    if (mode === "close") break;
  }
  assert.equal(events[0].type, "usage");
  if (mode === "complete") assert.ok(events.some(event => event.type === "message_end"));
  const bill = await port.settleInvocation!({ prepared, context });
  assert.equal(bill?.knownCostUsd, 0.25);
  assert.deepEqual(await port.settleInvocation!({ prepared, context }), bill);
  bill!.attempts.length = 0;
  assert.equal((await port.settleInvocation!({ prepared, context }))?.attempts.length, 1);
}

for (const primary of [false, true]) {
  test(`B: accounting drains cleanup and preserves failure priority (primary=${primary})`, async () => {
    let settlements = 0;
    const main = new Error("primary stream failure");
    const cleanup = new Error("cleanup failure");
    const settlement = new Error("settlement failure");
    const port = withInvocationAccounting({
      prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      stream: () => ({ [Symbol.asyncIterator]: () => ({
        next: async () => { if (primary) throw main; return { done: false, value: { type: "text_delta" as const, text: "partial" } }; },
        return: async () => { throw cleanup; },
      }) }),
      settleInvocation: async () => { settlements++; throw settlement; },
    });
    const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "i" };
    const prepared = await port.prepare({ request: { provider: "p", model: "m", messages: [] }, context });
    await assert.rejects(async () => {
      for await (const _event of port.stream({ prepared, context })) break;
    }, error => {
      assert.ok(error instanceof AggregateError);
      const expected = primary ? [main, cleanup, settlement] : [cleanup, settlement];
      assert.equal(error.cause, expected[0]);
      assert.equal(error.errors.length, expected.length);
      for (const [index, failure] of expected.entries()) assert.equal(error.errors[index], failure);
      return true;
    });
    assert.equal(settlements, 1);
  });
}

test("B: synchronous delegate stream failure still settles once", async () => {
  let settlements = 0;
  const failure = new Error("synchronous stream failure");
  const port = withInvocationAccounting({
    prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
    stream: () => { throw failure; },
    settleInvocation: async () => { settlements++; return undefined; },
  });
  const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "sync" };
  const prepared = await port.prepare({ request: { provider: "p", model: "m", messages: [] }, context });
  await assert.rejects(async () => { for await (const _event of port.stream({ prepared, context })) { /* drain */ } }, error => error === failure);
  assert.equal(settlements, 1);
  assert.equal((await port.settleInvocation!({ prepared, context }))?.attempts[0].status, "failed");
});
