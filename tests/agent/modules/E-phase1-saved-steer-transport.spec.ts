import assert from "node:assert/strict";
import test from "node:test";
import type { AgentLoopSavedSteer } from "../../../src/agent/loop/AgentLoopInput.js";
import { createSidecarExecution, readSavedSteer } from "../../../src/cli/pilotdeck-agent-loop-default-factory.js";
import { resolveAgentLoopDeploymentProfile } from "../../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { ModuleExecuteRequest } from "../../../src/agent/modules/protocol.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

const message = { role: "user" as const, content: [{ type: "text" as const, text: "original saved steer" }], metadata: { queueItemId: "item" } };
const saved: AgentLoopSavedSteer = { sessionId: "session", sourceTurnId: "old-turn", itemId: "item", message,
  receipt: { receiptId: "original-receipt", operationId: "old-turn:steer:item", owner: "transcript", confirmation: "entries",
    entries: [{ entryId: "saved-entry", sequence: 3, recordKind: "durable_message" }] } };
const messages = [message, { role: "user" as const, content: [{ type: "text" as const, text: "new accepted input" }] }];
const entries = [{ entryId: "saved-entry", position: 0 }, { entryId: "accepted-entry", position: 0 }];
const config = { provider: "p", model: "m", cwd: process.cwd(), permissionMode: "default" as const,
  permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) };

function request(payload: Record<string, unknown>): ModuleExecuteRequest {
  return { kind: "request", method: "execute", messageId: "execute", runId: "run", operationId: "new-turn",
    requestId: "request", sessionId: "session", turnId: "new-turn", payload };
}

test("default factory retains original saved receipt and rejects malformed recovery envelopes", async () => {
  const execution = await createSidecarExecution({ request: request({ messages, messageEntries: entries, savedSteer: [saved] }),
    abortSignal: new AbortController().signal, callModule: async () => assert.fail("unadvertised module") });
  assert.deepEqual(execution.input.turn.savedSteer, [saved]);
  assert.deepEqual(execution.input.turn.messageEntries, entries);
  assert.deepEqual(execution.input.turn.messages, messages);
  const invalid = [null, {}, [{ ...saved, sessionId: "foreign" }], [{ ...saved, receipt: { ...saved.receipt, confirmation: "unknown" } }],
    [{ ...saved, receipt: { ...saved.receipt, entries: [] } }]];
  for (const value of invalid) assert.throws(() => readSavedSteer(value, "session"), { code: "INVALID_SAVED_STEER_INPUT" });
});

for (const scenario of ["saved", "legacy", "legacy-override", "empty-override", "saved-override", "lost-mapping", "changed-message"] as const) {
  test(`default stdio sidecar carries saved Steer recovery: ${scenario}`, { timeout: 20_000 }, async () => {
    const childEnv = { ...process.env };
    delete childEnv.PILOTDECK_AGENT_LOOP_FACTORY;
    delete childEnv.PILOTDECK_AGENT_LOOP_SIDECAR_PATH;
    delete childEnv.PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND;
    delete childEnv.PILOTDECK_AGENT_LOOP_TRANSPORT;
    const profile = resolveAgentLoopDeploymentProfile({ env: childEnv });
    assert.equal(profile.transport, "stdio");
    if (profile.transport !== "stdio") throw new Error("expected default stdio");
    const connect = createStdioAgentLoopSidecarConnectionFactory(profile);
    const wire: ModuleExecuteRequest[] = [];
    let prepares = 0, sends = 0, persists = 0;
    const factory = createAgentLoopSidecarRuntimeFactory({ connect: async context => {
      const connection = await connect(context);
      return { async send(value) {
        if (value.kind === "request" && value.method === "execute") {
          if (scenario.endsWith("override")) value.payload.contextOverride = { messages: [{ role: "user", content: "override" }] };
          if (scenario === "lost-mapping") delete value.payload.messageEntries;
          if (scenario === "changed-message") value.payload.messages = [{ ...message, content: [{ type: "text", text: "changed candidate" }] }, messages[1]];
          wire.push(structuredClone(value));
        }
        await connection.send(value);
      }, receive: () => connection.receive(), close: reason => connection.close?.(reason) };
    } });
    const runner = factory({ config, sidecarModules: createSidecarModuleComposition({
      model: { async prepare({ request }) {
        prepares++;
        assert.deepEqual(request.messages, scenario === "empty-override" || scenario === "legacy-override"
          ? [{ role: "user", content: [{ type: "text", text: "override" }] }] : messages);
        return { request, provider: "p", model: "m" };
      }, async *stream() { sends++; yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; } },
      toolExecution: { list: () => [], executeAll: async () => [] },
    }) });
    const input = { turn: { sessionId: "session", turnId: "new-turn", messages, messageEntries: entries,
      ...(scenario === "legacy" || scenario === "legacy-override" ? {} : { savedSteer: scenario === "empty-override" ? [] : [saved] }) },
      execution: { identity: { runId: "run", operationId: "new-turn" } },
      host: { persistence: { commitMessage: async (value: CanonicalMessage, operationId: string) => {
        assert.notEqual(value.metadata?.queueItemId, "item", "saved item must never be persisted again");
        persists++;
        return { receiptId: "new-result-receipt", operationId, owner: "fixture", confirmation: "confirmation-only" as const, entries: [] };
      } } } };
    let failure: unknown;
    let result;
    try {
      const iterator = runner.run(input);
      while (true) { const next = await iterator.next(); if (next.done) { result = next.value; break; } }
    } catch (error) { failure = error; }
    assert.equal(wire.length, 1);
    assert.deepEqual(wire[0].payload.savedSteer, scenario === "legacy" || scenario === "legacy-override" ? undefined : scenario === "empty-override" ? [] : [saved]);
    if (scenario === "saved-override" || scenario === "lost-mapping" || scenario === "changed-message") {
      assert.equal(persists, 0);
      assert.equal(prepares, 0); assert.equal(sends, 0);
      assert.ok(failure || result?.result.type === "error", "override recovery conflict must reject");
      assert.match(JSON.stringify(result) + String(failure), /INVALID_SAVED_STEER_INPUT|original entry mapping|final Context/);
    } else {
      assert.equal(failure, undefined);
      assert.equal(result?.result.type, "success");
      assert.equal(prepares, 1); assert.equal(sends, 1);
      assert.equal(persists, 1, "only the new assistant result is persisted");
    }
  });
}
