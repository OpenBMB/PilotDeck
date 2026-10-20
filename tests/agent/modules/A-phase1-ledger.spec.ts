import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionAgentLoopOperationLedger } from "../../../src/agent/modules/transport/sessionOperationLedger.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";

const identity = {
  sessionId: "session", turnId: "turn", operationId: "operation", runId: "run", requestId: "request",
  binding: { moduleInstanceId: "module", connectionGeneration: "generation" },
};
const unknown = { ...identity, streamId: "stream", lastAppliedSequence: 2, code: "lost", error: { message: "lost" } };
const known = {
  ...unknown, outcome: "completed" as const, messages: [],
  result: {
    type: "success" as const, sessionId: "session", turnId: "turn", stopReason: "completed" as const,
    usage: {}, permissionDenials: [], turns: 1, startedAt: "2026-10-19T00:00:00Z", completedAt: "2026-10-19T00:00:01Z",
  },
};

test("live and cold ledgers reject conflicting terminals and allow explicit monotonic reconciliation", async () => {
  const transcript = new InMemoryTranscriptWriter();
  const ledger = new SessionAgentLoopOperationLedger({ sessionId: "session", transcript });
  await ledger.start(identity);
  await ledger.accept(unknown);
  await ledger.resultUnknown(unknown);
  await ledger.resultUnknown(structuredClone(unknown));
  assert.equal(transcript.entries.length, 3);
  await assert.rejects(ledger.resultUnknown({ ...unknown, code: "different" }), /conflicting/);
  await assert.rejects(ledger.terminal({ ...known, lastAppliedSequence: 1 }), /conflicting/);
  await ledger.terminal(known);
  await ledger.terminal(structuredClone(known));
  assert.equal(transcript.entries.length, 4);
  await assert.rejects(ledger.resultUnknown(unknown), /conflicting/);
  await assert.rejects(ledger.terminal({ ...known, code: "different" }), /conflicting/);
  const restored = () => new SessionAgentLoopOperationLedger({ sessionId: "session", transcript, restoredEntries: transcript.entries });
  assert.equal(restored().recover(identity)?.state, "terminal");
  const terminal = transcript.entries.at(-1)!;
  const unresolved = transcript.entries[2]!;
  for (const extra of [unresolved, { ...terminal, code: "different" }, { ...terminal, lastAppliedSequence: -2 }]) {
    assert.throws(() => new SessionAgentLoopOperationLedger({ sessionId: "session", transcript, restoredEntries: [...transcript.entries, extra] }), /conflicting|sequence/);
  }
  const conflictingUnknown = { ...unresolved, code: "different" };
  assert.throws(() => new SessionAgentLoopOperationLedger({ sessionId: "session", transcript, restoredEntries: [...transcript.entries.slice(0, 3), conflictingUnknown] }), /conflicting/);
});

test("ledger snapshots queued caller input and validates cold result scope", async () => {
  const transcript = new InMemoryTranscriptWriter();
  const ledger = new SessionAgentLoopOperationLedger({ sessionId: "session", transcript });
  const candidate = structuredClone(identity);
  const pending = ledger.start(candidate);
  candidate.binding.moduleInstanceId = "mutated";
  await pending;
  await ledger.accept(unknown);
  await ledger.terminal(known);
  const entries = structuredClone(transcript.entries);
  const last = entries.at(-1)!;
  assert.equal(last.type, "agent_loop_operation_terminal");
  if (last.type === "agent_loop_operation_terminal" && last.result) last.result.sessionId = "foreign";
  assert.throws(() => new SessionAgentLoopOperationLedger({ sessionId: "session", transcript, restoredEntries: entries }), /session or turn/);
});

test("native cold restore rejects conflicting operation terminals before publishing runtime or checkpoint", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-ledger-cold-conflict-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const transcript = new InMemoryTranscriptWriter();
  const ledger = new SessionAgentLoopOperationLedger({ sessionId: "session", transcript });
  await ledger.start(identity);
  await ledger.accept(unknown);
  await ledger.terminal(known);
  const terminal = transcript.entries.at(-1)!;
  assert.equal(terminal.type, "agent_loop_operation_terminal");
  if (terminal.type !== "agent_loop_operation_terminal") assert.fail("missing terminal");
  for (const [index, conflict] of [
    { ...terminal, outcome: "result_unknown" as const, result: undefined },
    { ...terminal, code: "conflicting-code" },
    { ...terminal, lastAppliedSequence: 1 },
  ].entries()) {
    const options = { projectRoot: join(root, String(index)), pilotHome: root, sessionId: "session" };
    const writer = createAgentProjectSessionStorage(options);
    try {
      for (const entry of [...transcript.entries, {
        ...conflict, entryId: `conflict-${index}`, parentEntryId: terminal.entryId,
        sequence: terminal.sequence + 1,
      }]) await writer.persistence.append(entry);
    } finally {
      await writer.dispose();
    }
    const original = await readFile(writer.transcriptPath, "utf8");
    const checkpoint = await readFile(writer.projectionCheckpointPath);
    const cold = createAgentProjectSessionStorage(options);
    try {
      await assert.rejects(cold.restore(), /conflicting|sequence/);
      assert.equal(cold.events.snapshotState().sequence, 0);
      assert.equal(await readFile(cold.transcriptPath, "utf8"), original);
      assert.deepEqual(await readFile(cold.projectionCheckpointPath), checkpoint);
    } finally {
      await cold.dispose();
    }
    await assert.rejects(readFile(`${cold.transcriptPath}.writer.lock`), { code: "ENOENT" });
    assert.equal(await readFile(cold.transcriptPath, "utf8"), original);
    assert.deepEqual(await readFile(cold.projectionCheckpointPath), checkpoint);
  }
});
