import assert from "node:assert/strict";
import test from "node:test";
import { AcpGatewayAdapter } from "../../../src/adapters/acp/AcpGatewayAdapter.js";

test("ACP load delivers saved conversation before binding and never resubmits old effects", async () => {
  const updates: unknown[] = []; const submitted: string[] = []; const closed: string[] = [];
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", prepareSession: async () => ({ sessionKey: "new" }),
    loadSession: async input => { assert.equal(input.sessionKey, "saved"); return { sessionKey: "saved", messages: [
      { role: "user", content: [{ type: "text", text: "old input" }] },
      { role: "assistant", content: [{ type: "text", text: "old output" }, { type: "tool_call", id: "old", name: "write_file", input: {} }] },
    ] }; },
    sendUpdate: async value => { updates.push(value); },
    gateway: { newSession: async () => ({ sessionKey: "new" }), closeSession: async input => { closed.push(input.sessionKey); },
      submitTurn: async function* (input) { submitted.push(input.message); yield { type: "turn_completed", runId: input.runId!, resultType: "success", finishReason: "completed" }; } },
  });
  assert.equal(adapter.initialize({ protocolVersion: 1 }).agentCapabilities.loadSession, true);
  assert.deepEqual(await adapter.loadSession({ sessionId: "saved", cwd: "/project", mcpServers: [] }), {});
  assert.equal(updates.length, 2); assert.deepEqual(submitted, []);
  assert.equal((await adapter.prompt({ sessionId: "saved", prompt: [{ type: "text", text: "new input" }] })).stopReason, "end_turn");
  assert.deepEqual(submitted, ["new input"]);
  await adapter.dispose(); assert.deepEqual(closed, ["saved"]);
});

test("ACP load delivery failure closes the prepared original session and refuses prompt", async () => {
  let closes = 0;
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", prepareSession: async () => ({ sessionKey: "new" }),
    loadSession: async () => ({ sessionKey: "saved", messages: [{ role: "user", content: [{ type: "text", text: "history" }] }] }),
    sendUpdate: async () => { throw new Error("delivery failed"); },
    gateway: { newSession: async () => ({ sessionKey: "new" }), closeSession: async () => { closes++; }, submitTurn: async function* () {} },
  });
  adapter.initialize({ protocolVersion: 1 });
  await assert.rejects(adapter.loadSession({ sessionId: "saved", cwd: "/project", mcpServers: [] }), /delivery failed/);
  assert.equal(closes, 1);
  await assert.rejects(adapter.prompt({ sessionId: "saved", prompt: [{ type: "text", text: "do not send" }] }), /not bound/);
  await adapter.dispose();
});
