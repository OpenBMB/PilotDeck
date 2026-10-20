import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { planColdSteerSeed } from "../../../src/agent/session/ColdSteerRecovery.js";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { TurnRunner, type AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import { TurnTimeline } from "../../../src/agent/stream/TurnTimeline.js";
import { commitTranscript } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { createAgentTranscriptProjectionRegistry, AGENT_TRANSCRIPT_PROJECTION_NAMES,
  type AgentConversationProjectionResult } from "../../../src/session/projection/AgentTranscriptProjections.js";
import { classifyDurableMessageEntry, type AgentTranscriptEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { resolveAgentLoopDeploymentProfile } from "../../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { ModuleExecuteRequest } from "../../../src/agent/modules/protocol.js";

const user = (text: string): CanonicalMessage => ({ role: "user", content: [{ type: "text", text }] });
const conversation = (entries: readonly AgentTranscriptEntry[]) => createAgentTranscriptProjectionRegistry()
  .project<AgentConversationProjectionResult>(AGENT_TRANSCRIPT_PROJECTION_NAMES.conversation, entries);

async function nativeFixture(point: "cancelled" | "discarded" | "claimed" | "saved" | "completed") {
  const root = await mkdtemp(join(tmpdir(), "a-cold-seed-"));
  const config = { projectRoot: root, pilotHome: root, sessionId: "session" };
  const storage = createAgentProjectSessionStorage(config);
  await storage.restore();
  const recorder = new AgentSessionEventRecorder(storage.transcript);
  await recorder.startTurn("session", "old");
  await storage.transcript.recordAcceptedInput("session", "old", [user("old request")]);
  const message = { ...user("guidance"), metadata: { purpose: "mid_turn_steer", queueItemId: "item" } };
  await recorder.recordInboxMutation("session", "old", { mutation: "insert", itemId: "item", message });
  let receipt;
  if (point === "cancelled" || point === "discarded") {
    await recorder.recordInboxMutation("session", "old", { mutation: point === "cancelled" ? "cancel" : "discard", itemId: "item" });
  } else {
    await recorder.recordInboxMutation("session", "old", { mutation: "claim", itemId: "item" });
    if (point !== "claimed") {
      const canonical = structuredClone(message);
      new TurnTimeline("old").message(canonical);
      receipt = await commitTranscript(storage.transcript, "old:steer:item", canonical,
        () => storage.transcript.recordDurableMessage("session", "old", canonical), {
          sessionId: "session", turnId: "old", expectedEntries: [{ type: classifyDurableMessageEntry(canonical), message: canonical }],
        });
      // An unrelated unfinished response must retain the original exclusion rule.
      await storage.transcript.recordDurableMessage("session", "old", { role: "assistant", content: [{ type: "text", text: "unfinished response" }] });
      if (point === "completed") await recorder.completeTurn({ type: "success", sessionId: "session", turnId: "old", stopReason: "completed",
        turns: 1, permissionDenials: [], usage: {}, startedAt: "now", completedAt: "now" });
    }
  }
  await storage.dispose();
  const cold = createAgentProjectSessionStorage(config);
  await cold.restore();
  const entries = (await cold.events.read()).entries;
  return { root, cold, entries, receipt, cleanup: async () => { await cold.dispose(); await rm(root, { recursive: true, force: true }); } };
}

for (const point of ["cancelled", "discarded", "claimed", "saved", "completed"] as const) {
  test(`native ${point} classifies original facts and seeds only a confirmed user Steer`, async () => {
    const fixture = await nativeFixture(point);
    try {
      const before = await readFile(fixture.cold.transcriptPath, "utf8");
      const seed = planColdSteerSeed({ sessionId: "session", entries: fixture.entries, conversation: conversation(fixture.entries) });
      assert.equal(seed.facts[0].state, point === "claimed" ? "claim_unknown" : point === "completed" ? "saved" : point);
      assert.equal(seed.savedSteer.length, point === "saved" || point === "completed" ? 1 : 0);
      if (fixture.receipt) {
        assert.deepEqual(seed.savedSteer[0].receipt, fixture.receipt);
        assert.equal(seed.facts[0].projection, point === "completed" ? "present" : "seeded");
        assert.equal(seed.messages.filter(message => message.metadata?.queueItemId === "item").length, 1);
        assert.equal(seed.messages.some(message => message.role === "assistant"), point === "completed");
        assert.equal(seed.messageEntries[1]?.entryId, fixture.receipt.entries[0].entryId);
      }
      assert.equal(await readFile(fixture.cold.transcriptPath, "utf8"), before);
    } finally { await fixture.cleanup(); }
  });
}

test("cold saved descriptors reject scope, payload, receipt and entry conflicts without writes", async () => {
  const fixture = await nativeFixture("saved");
  try {
    const before = await readFile(fixture.cold.transcriptPath, "utf8");
    for (const mutate of [
      (entry: AgentTranscriptEntry) => { entry.runtimeCommit!.input = user("changed"); },
      (entry: AgentTranscriptEntry) => { Object.assign(entry.runtimeCommit!, { owner: "foreign" }); },
      (entry: AgentTranscriptEntry) => { entry.runtimeCommit!.receiptId = ""; },
      (entry: AgentTranscriptEntry) => { entry.turnId = "foreign"; },
      (entry: AgentTranscriptEntry) => { entry.sessionId = "foreign"; },
      (entry: AgentTranscriptEntry) => { entry.entryId = undefined; },
    ]) {
      const entries = structuredClone(fixture.entries);
      mutate(entries.find(entry => entry.runtimeCommit?.operationId === "old:steer:item")!);
      assert.throws(() => planColdSteerSeed({ sessionId: "session", entries, conversation: conversation(entries) }));
    }
    const mapped = conversation(fixture.entries);
    mapped.messageEntries[0] = null;
    assert.throws(() => planColdSteerSeed({ sessionId: "session", entries: fixture.entries, conversation: mapped }), /mapping/);
    const duplicate = structuredClone(fixture.entries);
    const saved = structuredClone(duplicate.find(entry => entry.runtimeCommit?.operationId === "old:steer:item")!);
    saved.entryId = "duplicate"; saved.sequence = duplicate.at(-1)!.sequence + 1;
    duplicate.push(saved);
    assert.throws(() => planColdSteerSeed({ sessionId: "session", entries: duplicate, conversation: conversation(duplicate) }));
    const aborted = new AbortController();
    const reason = new Error("cancel recovery"); aborted.abort(reason);
    assert.throws(() => planColdSteerSeed({ sessionId: "session", entries: fixture.entries,
      conversation: conversation(fixture.entries), abortSignal: aborted.signal }), error => error === reason);
    assert.equal(await readFile(fixture.cold.transcriptPath, "utf8"), before);
  } finally { await fixture.cleanup(); }
});

test("an effective compact replacement supersedes old saved guidance", async () => {
  const fixture = await nativeFixture("saved");
  try {
    const recorder = new AgentSessionEventRecorder(fixture.cold.transcript, { restoredEntries: fixture.entries });
    await recorder.startTurn("session", "compact");
    await fixture.cold.transcript.recordControlBoundary!("session", "compact", { kind: "compact", subtype: "compact_boundary",
      compactMetadata: { trigger: "manual", preTokens: 100 }, snapshot: { version: 1, messages: [user("summary")] } });
    const entries = (await fixture.cold.events.read()).entries;
    const seed = planColdSteerSeed({ sessionId: "session", entries, conversation: conversation(entries) });
    assert.deepEqual(seed.messages, [user("summary")]);
    assert.deepEqual(seed.savedSteer, []);
    assert.equal(seed.facts[0].projection, "superseded");
    await recorder.startTurn("session", "after");
    await fixture.cold.transcript.recordAcceptedInput("session", "after", [user("after request")]);
    const message = { ...user("after guidance"), metadata: { queueItemId: "after-item" } };
    await recorder.recordInboxMutation("session", "after", { mutation: "insert", itemId: "after-item", message });
    await recorder.recordInboxMutation("session", "after", { mutation: "claim", itemId: "after-item" });
    await commitTranscript(fixture.cold.transcript, "after:steer:after-item", message,
      () => fixture.cold.transcript.recordDurableMessage("session", "after", message), {
        sessionId: "session", turnId: "after", expectedEntries: [{ type: classifyDurableMessageEntry(message), message }],
      });
    const latest = (await fixture.cold.events.read()).entries;
    const after = planColdSteerSeed({ sessionId: "session", entries: latest, conversation: conversation(latest) });
    assert.deepEqual(after.messages, [user("summary"), user("after request"), message]);
    assert.deepEqual(after.savedSteer.map(item => item.itemId), ["after-item"]);
  } finally { await fixture.cleanup(); }
});

test("host mapping conflict rejects before TurnRunner or model work", async () => {
  const fixture = await nativeFixture("saved");
  try {
    let runs = 0;
    const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run() { runs++; throw new Error("must not run"); } };
    const runner = new TurnRunner(loop, fixture.cold.transcript);
    const session = new AgentSession({ sessionId: "session", turnRunner: runner, restoredEntries: fixture.entries,
      readRecoveryEntries: () => fixture.cold.events.read(), projections: { snapshot(names) {
        const snapshot = fixture.cold.projections.snapshot(names);
        const value = snapshot.values[AGENT_TRANSCRIPT_PROJECTION_NAMES.conversation] as AgentConversationProjectionResult;
        value.messageEntries[0] = null;
        return snapshot;
      } } });
    const before = await readFile(fixture.cold.transcriptPath, "utf8");
    await assert.rejects(async () => {
      for await (const _event of session.submit({ type: "text", text: "new request" }, { turnId: "new" })) { /* consume */ }
    }, /mapping conflicts/);
    assert.equal(runs, 0);
    assert.equal(await readFile(fixture.cold.transcriptPath, "utf8"), before);
  } finally { await fixture.cleanup(); }
});

test("AgentSession to TurnRunner forwards original saved seed before the new accepted input", async () => {
  const fixture = await nativeFixture("saved");
  try {
    let received: AgentLoopInput | undefined;
    const loop: AgentLoopRunner = {
      snapshotFileState: () => ({}),
      async *run(input) {
        received = input;
        return { messages: input.turn.messages, result: { type: "success", sessionId: "session", turnId: "new", stopReason: "completed",
          turns: 1, permissionDenials: [], usage: {}, startedAt: "now", completedAt: "now" } };
      },
    };
    const recorder = new AgentSessionEventRecorder(fixture.cold.transcript, { restoredEntries: fixture.entries });
    const runner = new TurnRunner(loop, fixture.cold.transcript, undefined, undefined, undefined,
      { cwd: fixture.root, transcriptPath: fixture.cold.transcriptPath, collectFileArtifacts: false }, { eventRecorder: recorder });
    const session = new AgentSession({ sessionId: "session", turnRunner: runner, restoredEntries: fixture.entries,
      readRecoveryEntries: () => fixture.cold.events.read(), projections: fixture.cold.projections });
    for await (const _event of session.submit({ type: "text", text: "new request" }, { turnId: "new" })) { /* consume */ }
    assert.ok(received);
    assert.deepEqual(received.turn.savedSteer?.[0].receipt, fixture.receipt);
    assert.equal(received.turn.savedSteer?.[0].sourceTurnId, "old");
    assert.deepEqual(received.turn.messages.map(message => message.content[0].type === "text" ? message.content[0].text : ""),
      ["old request", "guidance", "new request"]);
    assert.equal(received.turn.messageEntries?.[1]?.entryId, fixture.receipt!.entries[0].entryId);
    const entries = (await fixture.cold.events.read()).entries;
    assert.equal(entries.filter(entry => entry.runtimeCommit?.operationId === "old:steer:item").length, 1);
    assert.equal(entries.filter(entry => entry.type === "inbox_mutation").length, 2);
  } finally { await fixture.cleanup(); }
});

for (const conflict of [false, true]) {
  test(`native cold restore reaches the default stdio final Context (override conflict: ${conflict})`, { timeout: 20_000 }, async () => {
    const fixture = await nativeFixture("saved");
    let runner: TurnRunner | undefined;
    try {
      const childEnv = { ...process.env };
      delete childEnv.PILOTDECK_AGENT_LOOP_FACTORY;
      delete childEnv.PILOTDECK_AGENT_LOOP_SIDECAR_PATH;
      delete childEnv.PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND;
      delete childEnv.PILOTDECK_AGENT_LOOP_TRANSPORT;
      const profile = resolveAgentLoopDeploymentProfile({ env: childEnv });
      assert.equal(profile.transport, "stdio");
      if (profile.transport !== "stdio") throw new Error("expected stdio");
      const connect = createStdioAgentLoopSidecarConnectionFactory(profile);
      const wire: ModuleExecuteRequest[] = [];
      let prepares = 0, sends = 0;
      const factory = createAgentLoopSidecarRuntimeFactory({ connect: async context => {
        const connection = await connect(context);
        return { async send(value) {
          if (value.kind === "request" && value.method === "execute") {
            if (conflict) value.payload.contextOverride = { messages: [{ role: "user", content: "override" }] };
            wire.push(structuredClone(value));
          }
          await connection.send(value);
        }, receive: () => connection.receive(), close: reason => connection.close?.(reason) };
      } });
      const loop = factory({ config: { provider: "p", model: "m", cwd: fixture.root, permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: fixture.root, canPrompt: false }) },
        sidecarModules: createSidecarModuleComposition({
          model: { async prepare({ request }) {
            prepares++;
            assert.deepEqual(request.messages.map(message => message.content[0].type === "text" ? message.content[0].text : ""),
              ["old request", "guidance", "new request"]);
            return { request, provider: "p", model: "m" };
          }, async *stream() { sends++; yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; } },
          toolExecution: { list: () => [], executeAll: async () => [] },
        }) });
      const recorder = new AgentSessionEventRecorder(fixture.cold.transcript, { restoredEntries: fixture.entries });
      runner = new TurnRunner(loop, fixture.cold.transcript, undefined, undefined, undefined,
        { cwd: fixture.root, transcriptPath: fixture.cold.transcriptPath, collectFileArtifacts: false }, { eventRecorder: recorder });
      const session = new AgentSession({ sessionId: "session", turnRunner: runner, restoredEntries: fixture.entries,
        readRecoveryEntries: () => fixture.cold.events.read(), projections: fixture.cold.projections });
      const events = [];
      let failure: unknown;
      try {
        for await (const event of session.submit({ type: "text", text: "new request" },
          { turnId: "new", execution: { runId: "native-cold-run", operationId: "new-operation" } })) events.push(event);
      } catch (error) { failure = error; }
      assert.equal(wire.length, 1);
      const savedSteer = wire[0].payload.savedSteer as NonNullable<AgentLoopInput["turn"]["savedSteer"]>;
      assert.deepEqual(savedSteer[0].receipt, fixture.receipt);
      assert.equal(savedSteer[0].sourceTurnId, "old");
      assert.equal(prepares, conflict ? 0 : 1);
      assert.equal(sends, conflict ? 0 : 1);
      if (conflict) {
        assert.equal((failure as { code?: string })?.code, "AGENT_LOOP_RESULT_UNKNOWN");
        assert.match(String(failure), /Saved Steer recovery requires the original entry mapping/);
      }
      else { assert.equal(failure, undefined); assert.ok(events.some(event => event.type === "turn_completed" && event.result.type === "success")); }
      const entries = (await fixture.cold.events.read()).entries;
      assert.equal(entries.filter(entry => entry.runtimeCommit?.operationId === "old:steer:item").length, 1);
      assert.equal(entries.filter(entry => entry.type === "inbox_mutation").length, 2);
      assert.equal(events.filter(event => event.type === "steer_applied").length, 0);
      assert.equal(entries.filter(entry => (entry.type === "assistant_message") && entry.turnId === "new").length, conflict ? 0 : 1);
    } finally { await runner?.dispose(); await fixture.cleanup(); }
  });
}
