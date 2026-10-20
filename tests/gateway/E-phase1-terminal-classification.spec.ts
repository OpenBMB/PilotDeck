import assert from "node:assert/strict";
import test from "node:test";
import type { AgentSession, AgentTurnResult } from "../../src/agent/index.js";
import { GatewayAgentEventProjector } from "../../src/gateway/client/GatewayAgentEventProjector.js";
import { FileRunRegistry } from "../../src/gateway/run/RunRegistry.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { createPilotDeckClient } from "../../packages/sdk/src/client.js";

const result = (type: AgentTurnResult["type"]): AgentTurnResult => ({
  type,
  sessionId: "session",
  turnId: "turn",
  stopReason: type === "max_turns" ? "max_turns" : type === "aborted" ? "aborted_tools" : type === "error" ? "model_error" : "completed",
  usage: {},
  permissionDenials: [],
  turns: 1,
  startedAt: "2026-01-01T00:00:00.000Z",
  completedAt: "2026-01-01T00:00:01.000Z",
  ...(type === "error" || type === "max_turns" ? { errors: [{ code: type === "max_turns" ? "agent_max_turns_reached" : "agent_model_error", message: "original host error", userHint: "preserve this" }] } : {}),
});

test("E12 projector preserves host resultType and errors as optional completion fields", () => {
  const projector = new GatewayAgentEventProjector();
  const projected = projector.project({ runId: "run", event: { type: "turn_completed", sessionId: "session", turnId: "turn", result: result("max_turns") } });
  assert.deepEqual(projected, [{
    type: "turn_completed",
    usage: {},
    finishReason: "max_turns",
    resultType: "max_turns",
    errors: [{ code: "agent_max_turns_reached", message: "original host error", userHint: "preserve this" }],
    runId: "run",
  }]);
});

test("E12 registry maps explicit terminal classes and preserves legacy finishReason fallback", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-e12-terminal-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const registry = new FileRunRegistry(join(root, "registry.json"));
  for (const [resultType, state] of [["success", "completed"], ["error", "failed"], ["aborted", "aborted"], ["max_turns", "failed"]] as const) {
    const input = { sessionKey: "session", runId: resultType, requestMaterial: resultType };
    await registry.accept(input);
    await registry.append({ ...input, event: { type: "turn_completed", usage: {}, finishReason: resultType, resultType } as GatewayEvent });
    assert.equal((await registry.get(input))?.state, state);
  }
  const legacy = { sessionKey: "session", runId: "legacy", requestMaterial: "legacy" };
  await registry.accept(legacy);
  await registry.append({ ...legacy, event: { type: "turn_completed", usage: {}, finishReason: "aborted_streaming" } });
  assert.equal((await registry.get(legacy))?.state, "aborted");
});

test("E12 candidate errors permit host completion but explicit failures seal the registry", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-e12-sealed-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "registry.json");
  const registry = new FileRunRegistry(path);
  for (const resultType of ["error", "max_turns"] as const) {
    const input = { sessionKey: "session", runId: resultType, requestMaterial: resultType };
    await registry.accept(input);
    await registry.append({ ...input, event: { type: "error", code: "agent_model_error", message: "candidate", recoverable: false } });
    await registry.append({ ...input, event: { type: "turn_completed", resultType, finishReason: resultType, usage: {} } });
    await assert.rejects(registry.append({ ...input, event: { type: "assistant_text_delta", text: "late" } }), { code: "terminal" });
    await assert.rejects(registry.append({ ...input, event: { type: "turn_completed", resultType: "success", finishReason: "completed", usage: {} } }), { code: "terminal" });
    const reloaded = await new FileRunRegistry(path).get(input);
    assert.equal(reloaded?.state, "failed");
    assert.equal(reloaded?.result?.type === "turn_completed" ? reloaded.result.resultType : undefined, resultType);
    assert.equal((await registry.events(input)).length, 2);
  }
});

test("E12 invalid classifications and errors stay interrupted and cannot accept later success", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-e12-invalid-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const registry = new FileRunRegistry(join(root, "registry.json"));
  const invalid = [
    { resultType: "future" }, { resultType: undefined },
    { resultType: "success", errors: null },
    { resultType: "success", errors: [{ code: 1, message: "invalid" }] },
    { resultType: "success", errors: [{ code: "invalid", message: "invalid", userHint: 1 }] },
    { resultType: "success", runId: "another-run" },
  ];
  for (const [index, fields] of invalid.entries()) {
    const input = { sessionKey: "session", runId: String(index), requestMaterial: "invalid" };
    await registry.accept(input);
    const event = { type: "turn_completed", usage: {}, finishReason: "completed", ...fields } as unknown as GatewayEvent;
    await registry.append({ ...input, event });
    assert.equal((await registry.get(input))?.state, "interrupted");
    assert.deepEqual((await registry.get(input))?.result, JSON.parse(JSON.stringify(event)));
    await assert.rejects(registry.append({ ...input, event: { type: "turn_completed", resultType: "success", usage: {}, finishReason: "completed" } }), { code: "terminal" });
  }
});

for (const [resultType, expected] of [["success", "completed"], ["error", "failed"], ["aborted", "aborted"], ["max_turns", "failed"]] as const) {
  test(`E12 WebSocket Gateway ${resultType} agrees across live, durable and second registry reader`, async t => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-e12-ws-"));
    const path = join(root, "runs.json");
    const registry = new FileRunRegistry(path);
    const hostResult = result(resultType);
    hostResult.usage = { inputTokens: 3, outputTokens: 2 };
    if (resultType === "error") hostResult.errors!.push({ code: "agent_transcript_error", message: "second error", details: { phase: "SessionEnd" }, userHint: "inspect the original error" });
    let release!: () => void;
    let completed!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const atCompletion = new Promise<void>(resolve => { completed = resolve; });
    let drainFinished = false;
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => ({
      async *submit() {
        yield { type: "turn_started", sessionId: "session", turnId: "turn" };
        if (resultType === "error") yield { type: "turn_failed", sessionId: "session", turnId: "turn", error: hostResult.errors![0]! };
        yield { type: "turn_completed", sessionId: "session", turnId: "turn", result: hostResult };
        completed();
        await gate;
        drainFinished = true;
      },
      abort() {},
      snapshot() { return { sessionId: "session", messages: [], usage: {}, status: "idle", permissionDenials: [] }; },
    } as unknown as AgentSession) });
    const gateway = new InProcessGateway(router, { runRegistry: registry });
    const server = await startGatewayServer({ gateway, port: 0, token: "e12-test" });
    const client = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token });
    t.after(async () => { release(); await client.close(); await server.close(); await gateway.dispose(); await rm(root, { recursive: true, force: true }); });
    const run = client.runs.start({ sessionId: "session", runId: "run", input: { type: "text", text: "classify" } });
    let settled = false;
    const livePromise = run.result().then(value => { settled = true; return value; });
    await atCompletion;
    assert.equal(settled, false);
    const before = await registry.get({ sessionKey: "session", runId: "run" });
    assert.notEqual(before?.result?.type, "turn_completed");
    release();
    const live = await livePromise;
    assert.equal(drainFinished, true);
    assert.equal(live.status, expected);
    assert.equal(live.resultType, resultType);
    assert.deepEqual(live.errors, hostResult.errors);
    assert.deepEqual(live.usage, hostResult.usage);
    const durable = await client.runs.result({ sessionId: "session", runId: "run" });
    assert.deepEqual(durable, live);
    const reloaded = await new FileRunRegistry(path).get({ sessionKey: "session", runId: "run" });
    assert.equal(reloaded?.state, expected);
    assert.equal(reloaded?.result?.type === "turn_completed" ? reloaded.result.resultType : undefined, resultType);
    const events = await client.runs.observe({ sessionId: "session", runId: "run" });
    assert.equal(events.events.at(-1)?.event.type, "turn_completed");
    assert.equal(events.events.filter(item => item.event.type === "error").length, resultType === "error" ? 1 : 0);
  });
}
