import assert from "node:assert/strict";
import test from "node:test";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import { AgentSession } from "../../src/agent/session/AgentSession.js";
import { TurnRunner } from "../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";

test("W4 compaction releases its observation when disposal wins queued admission", async () => {
  const records: RuntimeRecord[] = [];
  let compactions = 0;
  const session = new AgentSession({ sessionId: "w4-session", turnRunner: new TurnRunner({
    snapshotFileState: () => ({}), async *run() { throw new Error("No turn expected"); },
  }, new InMemoryTranscriptWriter()) });
  session.compact = async () => { compactions += 1; throw new Error("Compaction must not start"); };
  const handle = new AgentHandle(session);
  const observation = new RuntimeObservation({}, { emit: record => records.push(record) });
  const compact = handle.compact({ observation });
  const disposal = handle.dispose();
  await assert.rejects(compact, /draining/);
  await disposal;
  assert.equal(compactions, 0);
  assert.equal(records.filter(record => record.name === "producer.started").length, 1);
  assert.equal(records.filter(record => record.name === "producer.ended").length, 1,
    "The retained producer must end even when the maintenance callback never runs");
});
