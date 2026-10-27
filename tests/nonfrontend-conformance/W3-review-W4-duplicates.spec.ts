import assert from "node:assert/strict";
import test from "node:test";
import { InProcessModuleAdapter } from "../../src/agent/modules/transport/moduleRuntime.js";
import type { ModuleExecuteRequest, ModuleMessage } from "../../src/agent/modules/protocol.js";

const request: ModuleExecuteRequest = { kind: "request", method: "execute", messageId: "first", runId: "run", operationId: "operation", requestId: "request", payload: {} };
async function collect(iterable: AsyncIterable<ModuleMessage>): Promise<ModuleMessage[]> {
  const messages: ModuleMessage[] = [];
  for await (const message of iterable) messages.push(message);
  return messages;
}

for (const profile of ["unary", "streaming"] as const) {
  test(`W3 independent W4 F05 ${profile} rejects duplicate after handler dispatch and preserves original settlement`, async () => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    let effects = 0;
    const adapter = new InProcessModuleAdapter({
      capabilities: { capabilitiesVersion: "2.0", methods: [{ name: "execute", enabled: true, profiles: [profile] }] },
      async *execute() { effects++; entered(); await gate; yield { eventType: "done", payload: { original: true }, final: true, outcome: "completed" }; },
    }, { moduleId: "review-W4" });
    adapter.hello({ kind: "request", method: "hello", messageId: "hello", payload: {} });
    adapter.capabilities({ kind: "request", method: "capabilities", messageId: "caps", payload: {} });
    const original = collect(adapter.execute(request));
    try {
      await started;
      const before = adapter.status({ kind: "request", method: "status", messageId: "status", requestId: request.requestId }).payload;
      const duplicate = await collect(adapter.execute({ ...request, messageId: "second", requestId: "retry" }));
      assert.equal(duplicate.length, 1);
      assert.equal(duplicate[0].kind, "response");
      if (duplicate[0].kind === "response") assert.equal(duplicate[0].code, "OPERATION_ALREADY_EXISTS");
      assert.equal(effects, 1);
      assert.deepEqual(adapter.status({ kind: "request", method: "status", messageId: "status2", requestId: request.requestId }).payload, before);
    } finally { release(); }
    const completed = await original;
    assert.equal(effects, 1);
    assert.equal(completed.at(-1)?.kind === "event" || completed.at(-1)?.kind === "response", true);
    assert.equal((completed.at(-1) as { outcome: string }).outcome, "completed");
    const repeat = await collect(adapter.execute({ ...request, requestId: "retry-after" }));
    assert.equal(repeat[0].kind, "response");
    if (repeat[0].kind === "response") assert.equal(repeat[0].code, "OPERATION_ALREADY_EXISTS");
    assert.equal(effects, 1);
  });
}
