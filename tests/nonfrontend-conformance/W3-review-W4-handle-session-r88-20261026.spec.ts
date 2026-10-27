import assert from "node:assert/strict";
import test from "node:test";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import { AgentSession } from "../../src/agent/session/AgentSession.js";
import { TurnRunner, type AgentLoopRunner } from "../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import type { SessionModuleAssemblySnapshot } from "../../src/session/storage/SessionModuleAssembly.js";

function session() {
  const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run() { assert.fail("No model execution"); } };
  return new AgentSession({ sessionId: "r88-review", turnRunner: new TurnRunner(loop, new InMemoryTranscriptWriter()) });
}

for (const target of ["session", "handle"] as const) {
  test(`R88 original ${target} producer record must retain historical metadata against caller mutation`, async () => {
    const selected = session(), handle = new AgentHandle(selected);
    const producer = target === "session" ? selected : handle;
    const snapshot = producer.getModuleAssemblySnapshot();
    const record = snapshot.bindings.find(binding => binding.value === producer)!.record;
    const originalOwner = record.owner;
    const originalHistory = JSON.stringify(snapshot.records);
    try {
      const changed = Reflect.set(record, "owner", "foreign cleanup owner introduced by snapshot consumer");
      assert.equal(JSON.stringify(producer.getModuleAssemblySnapshot().records), originalHistory,
        "Reading the original producer snapshot must not expose rewritten historical ownership");
      assert.equal(changed, false, "Retained producer record must preserve its original ownership metadata");
    } finally {
      Reflect.set(record, "owner", originalOwner);
      await handle.dispose();
    }
  });
}

test("R88 advertised Session reader preserves original receiver and refuses malformed selection before created/cleanup effects", async () => {
  const selected = session();
  const snapshot = selected.getModuleAssemblySnapshot();
  const record = snapshot.records[0]!;
  const originalReader = selected.getModuleAssemblySnapshot;
  let reads = 0, cleanup = 0;
  selected.getModuleAssemblySnapshot = function () {
    assert.equal(this, selected);
    reads++;
    return Reflect.apply(originalReader, this, []);
  };
  const handle = new AgentHandle(selected, { onDispose: () => { cleanup++; } });
  assert.equal(reads, 1);
  assert.equal(handle.getModuleAssemblySnapshot().bindings.find(binding => binding.value === selected)!.record, record);
  assert.equal(reads, 1);
  const base = { sessionId: "r88-malformed" };
  const missing = { ...base, getModuleAssemblySnapshot: () => ({ records: [record], bindings: [] }) };
  assert.throws(() => new AgentHandle(missing as unknown as AgentSession, { onDispose: () => { cleanup++; } }), /Exact selected/);
  const readerError = new Error("original selected Session metadata refusal");
  const throws = { ...base, getModuleAssemblySnapshot() { throw readerError; } };
  assert.throws(() => new AgentHandle(throws as unknown as AgentSession, { onDispose: () => { cleanup++; } }), error => error === readerError);
  const clonedRecord = { ...record };
  const foreign = { ...base, getModuleAssemblySnapshot: (): SessionModuleAssemblySnapshot => ({ records: [record],
    bindings: [{ value: selected, record: clonedRecord }] }) };
  assert.throws(() => new AgentHandle(foreign as unknown as AgentSession, { onDispose: () => { cleanup++; } }), /original record/);
  assert.equal(cleanup, 0);
  await handle.dispose();
  assert.equal(cleanup, 1);
});
