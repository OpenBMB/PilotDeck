import assert from "node:assert/strict";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { createAgentSessionWithStorage } from "../../../src/agent/session/createAgentSession.js";
import { TurnTimeline } from "../../../src/agent/stream/TurnTimeline.js";
import { commitTranscript } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { classifyDurableMessageEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import type { AgentLoopInput, AgentLoopSavedSteer } from "../../../src/agent/loop/AgentLoopInput.js";

const user = (text: string): CanonicalMessage => ({ role: "user", content: [{ type: "text", text }] });

test("native cold saved Steer reaches the default stdio Context before new accepted input without saving or acknowledging it again", { timeout: 20_000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "E-native-steer-stdio-"));
  const options = { projectRoot: root, pilotHome: root, sessionId: "session" };
  const original = createAgentProjectSessionStorage(options);
  let cold: ReturnType<typeof createAgentProjectSessionStorage> | undefined;
  let session: AgentSession | undefined;
  let disposeSession: (() => Promise<void>) | undefined;
  try {
    await original.restore();
    const recorder = new AgentSessionEventRecorder(original.transcript);
    await recorder.startTurn("session", "old");
    await original.transcript.recordAcceptedInput("session", "old", [user("old request")]);
    const candidate = { ...user("native guidance"), metadata: { purpose: "mid_turn_steer", queueItemId: "item" } };
    await recorder.recordInboxMutation("session", "old", { mutation: "insert", itemId: "item", message: candidate });
    await recorder.recordInboxMutation("session", "old", { mutation: "claim", itemId: "item" });
    const canonical = structuredClone(candidate);
    new TurnTimeline("old").message(canonical);
    const receipt = await commitTranscript(original.transcript, "old:steer:item", canonical,
      () => original.transcript.recordDurableMessage("session", "old", canonical), {
        sessionId: "session", turnId: "old", expectedEntries: [{ type: classifyDurableMessageEntry(canonical), message: canonical }],
      });
    await original.transcript.recordDurableMessage("session", "old", { role: "assistant", content: [{ type: "text", text: "unfinished old response" }] });
    await original.dispose();
    cold = createAgentProjectSessionStorage(options);
    await cold.restore();
    const restored = (await cold.events.read()).entries;
    const before = await cold.transcript.queryCommitEntries!("old:steer:item");
    const childEnv = { ...process.env };
    for (const key of ["PILOTDECK_AGENT_LOOP_FACTORY", "PILOTDECK_AGENT_LOOP_SIDECAR_PATH", "PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND", "PILOTDECK_AGENT_LOOP_TRANSPORT"]) delete childEnv[key];
    const profile = resolveAgentLoopDeploymentProfile({ env: childEnv });
    assert.equal(profile.transport, "stdio");
    let prepares = 0, sends = 0;
    let hostSeed: readonly AgentLoopSavedSteer[] | undefined;
    const deployment = createAgentLoopDeploymentFactory(profile);
    const config = { provider: "fixture", model: "m", cwd: root, permissionMode: "default" as const,
      permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) };
    const created = createAgentSessionWithStorage({ sessionId: "session", config, storage: cold, restoredEntries: restored,
      collectFileArtifacts: false, agentLoopFactory: input => {
        const runner = deployment(input);
        const run = runner.run.bind(runner);
        t.mock.method(runner, "run", (turn: AgentLoopInput) => {
          hostSeed = structuredClone(turn.turn.savedSteer);
          return run(turn);
        });
        return runner;
      },
      dependencies: { router: {} as never, ports: { model: {
        async prepare({ request }) {
          prepares++;
          assert.deepEqual(request.messages.map(message => message.content[0].type === "text" ? message.content[0].text : ""),
            ["old request", "native guidance", "new accepted input"]);
          assert.equal(request.messages.filter(message => message.metadata?.queueItemId === "item").length, 1);
          return { request, provider: "fixture", model: "m" };
        },
        async *stream() { sends++; yield { type: "text_delta", text: "new result" }; yield { type: "message_end", finishReason: "stop" }; },
      }, tools: { list: () => [], executeAll: async () => [] } },
        tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } as never } } });
    session = created.session;
    disposeSession = () => created.handle.dispose();
    const events: AgentEvent[] = [];
    for await (const event of session.submit({ type: "text", text: "new accepted input" },
      { turnId: "new", execution: { runId: "new-run", operationId: "new-operation" } })) events.push(event);
    assert.equal(events.find(event => event.type === "turn_completed")?.result.type, "success", JSON.stringify(events));
    assert.equal(prepares, 1); assert.equal(sends, 1);
    const after = (await cold.events.read()).entries;
    assert.deepEqual(await cold.transcript.queryCommitEntries!("old:steer:item"), before);
    assert.equal(after.filter(entry => entry.runtimeCommit?.operationId === "old:steer:item").length, 1);
    assert.equal(after.filter(entry => entry.type === "inbox_mutation").length, 2, "no old ack or new mailbox effect");
    assert.equal(after.filter(entry => entry.turnId === "new" && entry.type === "assistant_message").length, 1);
    assert.deepEqual(hostSeed, [{ sessionId: "session", sourceTurnId: "old", itemId: "item", message: canonical, receipt }]);
  } finally {
    await disposeSession?.();
    await cold?.dispose();
    await original.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
