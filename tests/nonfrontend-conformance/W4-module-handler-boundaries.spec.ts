import assert from "node:assert/strict";
import test from "node:test";
import { InProcessModuleAdapter, type InProcessModuleHandler } from "../../src/agent/modules/transport/moduleRuntime.js";
import { validateModuleMessage, type ModuleExecuteRequest } from "../../src/agent/modules/protocol.js";

const request: ModuleExecuteRequest = {
  kind: "request", messageId: "execute", method: "execute", runId: "run", operationId: "operation",
  requestId: "request", payload: {},
};

for (const profile of ["unary", "streaming"] as const) {
  test(`${profile} rejects an unknown handler outcome without publishing or replaying it`, async () => {
    let effects = 0;
    const adapter = new InProcessModuleAdapter({
      capabilities: { capabilitiesVersion: "2.0", methods: [{ name: "execute", profiles: [profile] }] },
      async *execute() {
        effects++;
        yield { eventType: "tool.result", payload: { effect: effects }, final: true, outcome: "future_outcome" as never };
      },
    }, { moduleId: "tool" });
    const messages = [];
    for await (const message of adapter.execute(request)) messages.push(message);
    assert.ok(messages.every(message => validateModuleMessage(message).ok), "every published message satisfies the existing protocol");
    assert.equal(JSON.stringify(messages).includes("future_outcome"), false);
    const status = adapter.status({ kind: "request", messageId: "status", method: "status", requestId: request.requestId });
    assert.equal(status.payload?.outcome, "result_unknown", "a malformed post-effect result is not proof of failure or success");
    assert.equal(status.payload?.state, "resolving");
    const second = [];
    for await (const message of adapter.execute(request)) second.push(message);
    assert.equal(effects, 1);
    assert.equal(second[0]?.kind === "response" ? second[0].code : undefined, "OPERATION_ALREADY_EXISTS");
    const accepted = messages.find(message => message.kind === "response" && message.streamId);
    if (accepted?.kind === "response" && accepted.streamId) {
      const replay = adapter.resume({ kind: "request", messageId: "resume", method: "resume", streamId: accepted.streamId,
        lastAppliedSequence: -1, previousBinding: { moduleInstanceId: adapter.moduleInstanceId, connectionGeneration: adapter.connectionGeneration } });
      assert.ok(Array.isArray(replay));
      assert.ok(replay.every(message => validateModuleMessage(message).ok));
      assert.equal(replay.at(-1)?.outcome, "result_unknown");
    }
  });
}

for (const methods of [[], [{ name: "execute", enabled: false, profiles: ["unary"] }]] as InProcessModuleHandler["capabilities"]["methods"][]) {
  test(`execute capability ${methods.length ? "disabled" : "missing"} refuses dispatch`, async () => {
    let effects = 0;
    const adapter = new InProcessModuleAdapter({
      capabilities: { capabilitiesVersion: "2.0", methods },
      async *execute() { effects++; yield { eventType: "tool.result", payload: {} }; },
    }, { moduleId: "tool" });
    const messages = [];
    for await (const message of adapter.execute(request)) messages.push(message);
    assert.equal(effects, 0);
    assert.equal(messages[0]?.kind === "response" ? messages[0].ok : true, false);
    assert.equal(messages[0]?.kind === "response" ? messages[0].code : undefined, "CAPABILITY_UNAVAILABLE");
  });
}
