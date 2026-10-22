import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { commitTranscript } from "../../src/agent/runtime/context/CommitReceipt.js";
import { commitLoopPluginStateHistory, readLoopPluginStateHistory } from "../../src/session/plugins/LoopPluginStateHistory.js";
import { TurnRunner, type AgentLoopRunner } from "../../src/agent/turn/TurnRunner.js";
import type { AgentTurnResult } from "../../src/agent/protocol/result.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";
import type { LoopPluginState } from "../../src/agent/loop/plugins/protocol.js";
import { createAgentSessionWithStorage } from "../../src/agent/session/createAgentSession.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { SessionMetadataStore } from "../../src/session/metadata/SessionMetadataStore.js";

const createdAt = "2026-10-20T13:00:00.000Z";
function result(turnId: string): AgentTurnResult {
  return { type: "success", sessionId: "session", turnId, stopReason: "completed", usage: {},
    permissionDenials: [], turns: 1, startedAt: createdAt, completedAt: createdAt };
}

test("native snapshots require both confirmed anchor and append at cut, and survive cold restore as independent copies", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-plugin-history-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, sessionId: "session" };
  const source = createAgentProjectSessionStorage(options);
  try {
    await source.restore();
    const saveTurn = async (turnId: string) => {
      const value = result(turnId);
      await source.transcript.recordSessionEvent("session", turnId, { type: "turn_started" });
      const receipt = await commitTranscript(source.transcript, `${turnId}:result`, value,
        () => source.transcript.recordTurnResult("session", turnId, value), {
          sessionId: "session", turnId, expectedEntries: [{ type: "turn_result", result: value }],
        });
      return { entryId: receipt.entries[0].entryId, sequence: receipt.entries[0].sequence };
    };
    const firstAnchor = await saveTurn("first");
    const firstState: LoopPluginState = { plugin: { version: 1, value: { count: 1 } } };
    const saving = () => commitLoopPluginStateHistory({ writer: source.transcript, readHistory: () => source.events.read(),
      sessionId: "session", turnId: "first", anchor: firstAnchor, state: firstState, operationId: "first:state" });
    const receipt = await saving();
    assert.deepEqual(await saving(), receipt);
    const firstCut = { entryId: receipt.entries[0].entryId, sequence: receipt.entries[0].sequence };
    const secondAnchor = await saveTurn("second");
    const later = await commitLoopPluginStateHistory({ writer: source.transcript, readHistory: () => source.events.read(),
      sessionId: "session", turnId: "second", anchor: secondAnchor,
      state: { plugin: { version: 1, value: { count: 2 } } }, operationId: "second:state" });
    const history = (await source.events.read()).entries;
    assert.equal(history.filter(entry => entry.type === "session_metadata").length, 2);
    assert.equal(readLoopPluginStateHistory(history, "session", firstAnchor).status, "unavailable");
    const selected = readLoopPluginStateHistory(history, "session", firstCut);
    assert.equal(selected.status, "restored");
    if (selected.status !== "restored") throw new Error("Expected first state");
    assert.deepEqual(selected.snapshot.state, firstState);
    selected.snapshot.state.plugin.value = "caller mutation";
    assert.deepEqual((readLoopPluginStateHistory(history, "session", firstCut) as typeof selected).snapshot.state, firstState);
    const lateCut = { entryId: later.entries[0].entryId, sequence: later.entries[0].sequence };
    await source.dispose();
    const cold = createAgentProjectSessionStorage(options);
    try {
      await cold.restore();
      const restored = readLoopPluginStateHistory((await cold.events.read()).entries, "session", lateCut);
      assert.equal(restored.status, "restored");
      if (restored.status === "restored") assert.deepEqual(restored.snapshot.state.plugin.value, { count: 2 });
      let restoredFactoryState: LoopPluginState | undefined;
      const session = createAgentSessionWithStorage({ sessionId: "session", storage: cold, transcript: cold.transcript,
        restoredEntries: (await cold.events.read()).entries,
        config: { provider: "test", model: "test", cwd: root, permissionMode: "default",
          permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
        dependencies: { router: { async decide() { throw new Error("No routing during recovery"); },
          async *execute() { throw new Error("No model call during recovery"); },
          async *stream() { throw new Error("No model call during recovery"); } },
          tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) } },
        agentLoopFactory: input => {
          restoredFactoryState = input.pluginState;
          return { snapshotFileState: () => ({}), async *run() { throw new Error("No model call during recovery"); } };
        },
      });
      assert.deepEqual(restoredFactoryState, { plugin: { version: 1, value: { count: 2 } } });
      await session.handle.dispose();
      assert.equal(readLoopPluginStateHistory(history, "foreign", firstCut).status, "unavailable");
      await assert.rejects(commitLoopPluginStateHistory({ writer: cold.transcript, readHistory: () => cold.events.read(),
        sessionId: "session", turnId: "first", anchor: { ...firstAnchor, entryId: "not-original" }, state: {}, operationId: "bad" }), /confirmed/);
    } finally { await cold.dispose(); }
  } finally { await source.dispose(); }
});

test("listing metadata cannot reappend a snapshot at a later history position", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-plugin-listing-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
  try {
    const metadata = new SessionMetadataStore({ transcript: storage.transcript, sessionId: "session" });
    metadata.restoreFromReplay({ title: "listing", loopPluginStateHistory: { version: 1, sessionId: "session",
      anchor: { entryId: "old", sequence: 1 }, state: {} } });
    await metadata.reappendTail();
    const entries = (await storage.persistence.load()).entries;
    assert.equal(entries.some(entry => entry.type === "session_metadata" && entry.metadata.loopPluginStateHistory), false);
    assert.equal(metadata.getSnapshot().loopPluginStateHistory, undefined);
  } finally { await storage.dispose(); }
});

for (const mode of ["fresh", "missing", "save-failure", "empty"] as const) {
  test(`host result commits before plugin candidate, mode=${mode}`, async t => {
    const root = await mkdtemp(join(tmpdir(), "A-plugin-host-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
    try {
      await storage.restore();
      let sends = 0;
      let stateWrites = 0;
      const value = result("turn");
      const original = storage.transcript.recordSessionEvent.bind(storage.transcript);
      storage.transcript.recordSessionEvent = async (sessionId, turnId, event) => {
        if (event.type === "session_metadata" && event.metadata.loopPluginStateHistory) {
          stateWrites++;
          const history = (await storage.events.read()).entries;
          assert.equal(history.filter(entry => entry.type === "turn_result").length, 1);
          if (mode === "save-failure") throw new Error("injected snapshot persistence failure");
        }
        await original(sessionId, turnId, event);
      };
      const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run(input) {
        sends++;
        const pluginStateCandidate: LoopPluginState = mode === "empty" ? {} : { plugin: { version: 1, value: "fresh" } };
        return { result: value, messages: input.turn.messages, ...(mode === "missing" ? {} : {
          pluginStateCandidate,
        }) };
      } };
      const runner = new TurnRunner(loop, storage.transcript, undefined, undefined, undefined,
        { cwd: root, transcriptPath: storage.transcriptPath, collectFileArtifacts: false }, { autoGenerateSessionTitle: false });
      const iterator = runner.run({ sessionId: "session", turnId: "turn", messages: [], input: { type: "text", text: "task" } });
      const events: AgentEvent[] = [];
      let returned;
      while (true) { const next = await iterator.next(); if (next.done) { returned = next.value; break; } events.push(next.value); }
      assert.equal(returned.result, value);
      assert.equal(sends, 1);
      assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
      const history = (await storage.events.read()).entries;
      assert.equal(history.filter(entry => entry.type === "turn_result").length, 1);
      assert.equal(stateWrites, mode === "missing" ? 0 : 1);
      const snapshots = history.filter(entry => entry.type === "session_metadata" && entry.metadata.loopPluginStateHistory);
      assert.equal(snapshots.length, mode === "missing" || mode === "save-failure" ? 0 : 1);
      if (snapshots.length) {
        const last = snapshots[0];
        const selected = readLoopPluginStateHistory(history, "session", { entryId: last.entryId!, sequence: last.sequence });
        assert.equal(selected.status, "restored");
        if (mode === "empty" && selected.status === "restored") assert.deepEqual(selected.snapshot.state, {});
      }
    } finally { await storage.dispose(); }
  });
}
