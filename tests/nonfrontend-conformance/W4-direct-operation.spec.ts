import assert from "node:assert/strict";
import test from "node:test";
import { InProcessModuleAdapter } from "../../src/agent/modules/transport/moduleRuntime.js";

test("W4 direct adapter does not execute a completed logical operation twice", async () => {
  let effects = 0;
  const adapter = new InProcessModuleAdapter({
    capabilities: { capabilitiesVersion: "2.0", methods: [{ name: "execute", enabled: true, profiles: ["unary"] }] },
    async *execute() { effects += 1; yield { eventType: "done", payload: {}, final: true, outcome: "completed" }; },
  }, { moduleId: "w4-module" });
  const request = { kind: "request" as const, messageId: "first", method: "execute" as const,
    runId: "w4-run", operationId: "w4-operation", requestId: "first-attempt", payload: {} };
  adapter.hello({ kind: "request", messageId: "hello", method: "hello", payload: {} });
  adapter.capabilities({ kind: "request", messageId: "capabilities", method: "capabilities", payload: {} });
  for await (const _ of adapter.execute(request)) {}
  for await (const _ of adapter.execute({ ...request, messageId: "second", requestId: "second-attempt" })) {}
  assert.equal(effects, 1, "Logical operation identity must prevent duplicate side effects");
});
