import assert from "node:assert/strict";
import test from "node:test";
import { AcpGatewayAdapter } from "../../src/adapters/acp/AcpGatewayAdapter.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("W6 ACP load captures admitted identity cwd and MCP selection before deferred owner entry", { timeout: 10000 }, async () => {
  const calls: unknown[] = [], updates: unknown[] = [], submitted: unknown[] = [], closed: string[] = [];
  const input = { sessionId: "saved", cwd: "/project", mcpServers: [
    { name: "original", command: "/original", args: ["first"], env: [{ name: "SELECTED", value: "original" }] },
  ] };
  const adapter = new AcpGatewayAdapter({ projectKey: "/project",
    async prepareSession(request) { return request; },
    async loadSession(request) {
      calls.push(structuredClone(request));
      return { sessionKey: "saved", messages: [{ role: "user", content: [{ type: "text", text: "history" }] }] };
    },
    async sendUpdate(update) { updates.push(update); },
    gateway: {
      async newSession() { return { sessionKey: "unused" }; },
      async closeSession(request) { closed.push(request.sessionKey); },
      async *submitTurn(request) {
        submitted.push({ sessionKey: request.sessionKey, workspaceCwd: request.workspaceCwd });
        yield { type: "turn_completed", runId: request.runId, resultType: "success", finishReason: "completed", usage: {} };
      },
    },
  });
  adapter.initialize({ protocolVersion: 1 });
  const loading = adapter.loadSession(input);
  input.sessionId = "redirected"; input.cwd = "/redirected";
  input.mcpServers[0]!.command = "/changed";
  input.mcpServers[0]!.args[0] = "changed";
  input.mcpServers[0]!.env[0]!.value = "changed";
  try {
    await loading;
    assert.deepEqual(calls, [{ sessionKey: "saved", projectKey: "/project", workspaceCwd: "/project", channelKey: "api_server",
      servers: { original: { type: "stdio", command: "/original", args: ["first"], env: { SELECTED: "original" } } } }]);
    assert.deepEqual(updates, [{ sessionId: "saved", update: { sessionUpdate: "user_message_chunk", content: { type: "text", text: "history" } } }]);
    assert.deepEqual(await adapter.prompt({ sessionId: "saved", prompt: [{ type: "text", text: "new explicit prompt" }] }), { stopReason: "end_turn" });
    assert.deepEqual(submitted, [{ sessionKey: "saved", workspaceCwd: "/project" }]);
    await assert.rejects(adapter.prompt({ sessionId: "redirected", prompt: [] }), { code: "INVALID_SESSION" });
  } finally { await adapter.dispose(); }
  assert.deepEqual(closed, ["saved"]);
});

test("W6 ACP load rollback preserves original identity and both causes after held history delivery", { timeout: 10000 }, async () => {
  const entered = gate(), release = gate();
  const delivery = new Error("original history delivery failed"), cleanup = new Error("original close failed");
  const closed: string[] = []; let submissions = 0;
  const input = { sessionId: "saved", cwd: "/project", mcpServers: [] };
  const adapter = new AcpGatewayAdapter({ projectKey: "/project",
    async prepareSession(request) { return request; },
    async loadSession() { return { sessionKey: "saved", messages: [{ role: "assistant", content: [{ type: "text", text: "history" }] }] }; },
    async sendUpdate() { entered.resolve(); await release.promise; throw delivery; },
    gateway: {
      async newSession() { return { sessionKey: "unused" }; },
      async closeSession(request) { closed.push(request.sessionKey); throw cleanup; },
      async *submitTurn() { submissions++; },
    },
  });
  adapter.initialize({ protocolVersion: 1 });
  const outcome = adapter.loadSession(input).catch(error => error);
  await entered.promise; input.sessionId = "unrelated"; input.cwd = "/unrelated"; release.resolve();
  try {
    const error = await outcome;
    assert.equal(error.code, "result_unknown");
    assert.ok(error.cause instanceof AggregateError);
    assert.deepEqual(error.cause.errors, [delivery, cleanup]);
    assert.deepEqual(closed, ["saved"]);
    for (const sessionId of ["saved", "unrelated"]) await assert.rejects(adapter.prompt({ sessionId, prompt: [] }), { code: "INVALID_SESSION" });
    assert.equal(submissions, 0);
  } finally { release.resolve(); await adapter.dispose(); }
  assert.deepEqual(closed, ["saved"]);
});
