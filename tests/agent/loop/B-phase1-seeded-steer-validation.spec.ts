import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import type { AgentLoopInput, AgentLoopSavedSteer } from "../../../src/agent/loop/AgentLoopInput.js";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { bindLoopContext, verifySeededSteerProjections } from "../../../src/agent/runtime/context/loopContext.js";
import { CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

function seed(): AgentLoopInput {
  const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "old guidance",
    timeline: { version: 1, turnId: "old", id: "steer:item", order: 3, revision: 1 } }], metadata: { queueItemId: "item" } };
  const saved: AgentLoopSavedSteer = { sessionId: "s", sourceTurnId: "old", itemId: "item", message,
    receipt: { receiptId: "original-receipt", operationId: "old:steer:item", owner: "transcript", confirmation: "entries",
      entries: [{ entryId: "saved-entry", sequence: 3, recordKind: "durable_message" }] } };
  return { turn: { sessionId: "s", turnId: "new", messages: [structuredClone(message),
    { role: "user", content: [{ type: "text", text: "new input" }] }],
    messageEntries: [{ entryId: "saved-entry", position: 0 }, { entryId: "new-input", position: 0 }], savedSteer: [saved] },
    execution: { identity: { runId: "new-run", operationId: "new-operation" } } };
}

function setup() {
  let prepares = 0, sends = 0, tools = 0, acks = 0;
  const persisted: CanonicalMessage[] = [];
  const requests: CanonicalMessage[][] = [];
  const records: RuntimeRecord[] = [];
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }) };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
    model: { prepare: async ({ request }) => { prepares++; requests.push(structuredClone(request.messages));
      return { request, provider: "p", model: "m" }; },
    async *stream() { sends++; yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; } },
    toolExecution: { list: () => [], executeAll: async () => { tools++; return []; } },
  } }));
  const input = seed();
  input.host = { observation: new RuntimeObservation({}, { emit(record) { records.push(record); } }),
    persistence: { onDurableMessage(message) { persisted.push(structuredClone(message)); } },
    steer: { onSteerApplied() { acks++; }, commitSteerMessage: async () => assert.fail("cold recovery must not persist") } };
  const run = async () => { const events = []; for await (const event of loop.run(input)) events.push(event); return events; };
  return { input, run, records, requests, persisted, counts: () => ({ prepares, sends, tools, acks }) };
}

test("final seed exact entry and timeline candidate link the original receipt before the first request", async () => {
  const f = setup();
  const original = structuredClone(f.input.turn.savedSteer![0]);
  const events = await f.run();
  assert.deepEqual(f.counts(), { prepares: 1, sends: 1, tools: 0, acks: 0 });
  assert.equal(f.requests[0].filter(message => message.metadata?.queueItemId === "item").length, 1);
  assert.deepEqual(f.requests[0][0], original.message);
  assert.ok(!events.some(event => event.type === "steer_applied"));
  assert.ok(f.persisted.every(message => message.metadata?.queueItemId !== "item"));
  const linked = f.records.filter(record => record.name === "context.saved-steer-linked");
  assert.equal(linked.length, 1);
  assert.deepEqual(linked[0].data.receipt, original.receipt);
  assert.equal(linked[0].data.sourceTurnId, "old");
  assert.equal(linked[0].data.revision, 0);
  assert.equal(linked[0].correlation.turnId, "new");
  assert.ok(f.records.indexOf(linked[0]) < f.records.findIndex(record => record.kind === "request"));
});

test("present verification changes no Context state and observations cannot authorize projection", () => {
  const input = seed();
  const store = new ContextStore(input.turn.messages, undefined, { entries: input.turn.messageEntries });
  bindLoopContext(input, store);
  const before = store.snapshot();
  verifySeededSteerProjections(input);
  verifySeededSteerProjections(input);
  assert.equal(store.snapshot(), before);
  assert.deepEqual(store.receipts(), []);
});

test("final seed missing mapping, duplicate, candidate or source receipt conflicts reject before prepare/send", async () => {
  const cases: Array<(input: AgentLoopInput) => void> = [
    input => { input.turn.messageEntries = undefined; },
    input => { input.turn.messageEntries = [null, input.turn.messageEntries![1]]; },
    input => { input.turn.messages[0].content[0].timeline = undefined; },
    input => { input.turn.messages[0].content = [{ type: "text", text: "changed" }]; },
    input => { input.turn.savedSteer = [input.turn.savedSteer![0], input.turn.savedSteer![0]]; },
    input => { input.turn.savedSteer = [{ ...input.turn.savedSteer![0], sourceTurnId: "new" }]; },
    input => { input.turn.savedSteer = [{ ...input.turn.savedSteer![0], sessionId: "foreign" }]; },
    input => { const saved = input.turn.savedSteer![0]; input.turn.savedSteer = [{ ...saved,
      receipt: { ...saved.receipt, confirmation: "confirmation-only" } }]; },
    input => { const saved = input.turn.savedSteer![0]; input.turn.savedSteer = [{ ...saved,
      receipt: { ...saved.receipt, entries: [{ ...saved.receipt.entries[0], recordKind: "assistant_message" }] } }]; },
  ];
  for (const mutate of cases) {
    const f = setup();
    mutate(f.input);
    await assert.rejects(f.run(), { code: "INVALID_SAVED_STEER_INPUT" });
    assert.deepEqual(f.counts(), { prepares: 0, sends: 0, tools: 0, acks: 0 });
    assert.deepEqual(f.persisted, []);
    assert.equal(f.records.filter(record => record.name === "context.saved-steer-linked").length, 0);
  }
});

test("unknown receipt and invalid recovery keep their classification during cancellation", async () => {
  for (const unknown of [true, false]) {
    const f = setup();
    const controller = new AbortController();
    controller.abort(new Error("cancel races recovery"));
    f.input.execution!.abortSignal = controller.signal;
    const saved = f.input.turn.savedSteer![0];
    if (unknown) f.input.turn.savedSteer = [{ ...saved, receipt: { ...saved.receipt, confirmation: "unknown" } }];
    else f.input.turn.messageEntries = undefined;
    await assert.rejects(f.run(), error => unknown
      ? error instanceof CommitResultUnknownError && error.receipt === f.input.turn.savedSteer![0].receipt
      : (error as { code?: string }).code === "INVALID_SAVED_STEER_INPUT");
    assert.deepEqual(f.counts(), { prepares: 0, sends: 0, tools: 0, acks: 0 });
    assert.deepEqual(f.persisted, []);
  }
});

test("absent and empty recovery collections retain normal unmapped input compatibility", async () => {
  for (const savedSteer of [undefined, []]) {
    const f = setup();
    f.input.turn.savedSteer = savedSteer;
    f.input.turn.messageEntries = undefined;
    await f.run();
    assert.equal(f.counts().sends, 1);
    assert.equal(f.records.filter(record => record.name === "context.saved-steer-linked").length, 0);
  }
});
