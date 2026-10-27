import assert from "node:assert/strict";
import test from "node:test";
import { PassThrough } from "node:stream";
import { AgentLoopSidecarServer } from "../../../src/agent/modules/transport/agentLoopSidecarServer.js";
import type { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";

test("observation negotiation is optional and sustained records stream before business completion", async () => {
  for (const negotiated of [false, true]) {
    const input = new PassThrough();
    const output = new PassThrough();
    const messages: Array<Record<string, any>> = [];
    let pending = "";
    output.on("data", chunk => {
      pending += chunk.toString();
      const lines = pending.split("\n"); pending = lines.pop()!;
      for (const line of lines) messages.push(JSON.parse(line));
    });
    let observed = 0;
    const server = new AgentLoopSidecarServer(() => ({ input: {} as never,
      loop: { async *run(input: import("../../../src/agent/loop/AgentLoopInput.js").AgentLoopInput) {
        const observation = input.host?.observation;
        for (let i = 0; i < 700; i++) {
          observation?.record("diagnostic", "progress", { i });
          if (i % 20 === 0) await new Promise(resolve => setImmediate(resolve));
        }
        observed = messages.filter(message => message.kind === "observation").length;
        return { result: { type: "success", sessionId: "s", turnId: "t", stopReason: "completed", usage: {}, permissionDenials: [],
          turns: 1, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() }, messages: [] };
      } } as unknown as AgentLoop }));
    const serving = server.serve(input, output);
    input.write(`${JSON.stringify({ kind: "request", messageId: "hello", method: "hello", payload: negotiated ? { runtimeObservation: 1 } : {} })}\n`);
    input.write(`${JSON.stringify({ kind: "request", messageId: "capabilities", method: "capabilities", payload: {} })}\n`);
    input.write(`${JSON.stringify({ kind: "request", messageId: "execute", method: "execute", runId: "r", operationId: "o", requestId: "q", payload: {} })}\n`);
    for (let i = 0; !messages.some(message => message.final) && i < 1000; i++) await new Promise(resolve => setImmediate(resolve));
    input.end();
    await serving;
    assert.equal(messages.filter(message => message.final).length, 1);
    assert.equal(observed > 0, negotiated);
    const records = messages.filter(message => message.kind === "observation").flatMap(message => message.records);
    if (negotiated) {
      assert.equal(new Set(records.filter(record => record.name === "progress").map(record => record.eventId)).size, 700);
      assert.ok(records.some(record => record.name === "producer.ended"));
    } else assert.equal(records.length, 0);
  }
});

test("a pending observational flush does not hold Loop completion", async () => {
  const { createTestAgentLoop } = await import("../../helpers/agentLoopFixture.js");
  const { createDefaultPermissionContext } = await import("../../../src/permission/index.js");
  const observation = new RuntimeObservation({}, { emit() {}, flush: () => new Promise(() => {}) });
  const loop = createTestAgentLoop({ provider: "test", model: "test", cwd: "/workspace", permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "default", canPrompt: false }) }, {
    router: {} as never, ports: { model: { prepare: async ({ request }) => ({ request, provider: request.provider, model: request.model }),
      stream: async function* () { yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; } } },
    tools: { registry: { list: () => [] } as never, scheduler: { executeAll: async () => [] } as never } });
  const completion = (async () => {
    for await (const _event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, host: { observation } })) { /* Drain. */ }
  })();
  await Promise.race([completion, new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error("Observation flush blocked business completion")), 1000); timer.unref();
  })]);
});
