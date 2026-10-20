import assert from "node:assert/strict";
import test from "node:test";
import { TurnSteerDelivery } from "../../../src/agent/turn/TurnSteerDelivery.js";
import { SteerMailbox } from "../../../src/agent/session/SteerMailbox.js";
import { commitTranscript, CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { classifyDurableMessageEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";

const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "steer" }] };

test("saved Steer projects before ack and retries failed projection without saving again", async () => {
  const f = fixture();
  await f.enqueue();
  const committed = await f.delivery.host.commitSteerMessage!("item", message);
  f.failProjection = true;
  assert.throws(() => f.delivery.host.onSteerApplied!("item", committed.message), /project failed/);
  assert.deepEqual(f.order, ["save", "project"]);
  assert.equal(f.writer.entries.length, 1);
  f.failProjection = false;
  assert.equal(await f.delivery.host.commitSteerMessage!("item", structuredClone(message)), committed);
  f.delivery.host.onSteerApplied!("item", committed.message);
  f.delivery.host.onSteerApplied!("item", committed.message);
  assert.deepEqual(f.order, ["save", "project", "project", "ack"]);
  assert.equal(f.writer.entries.length, 1);
  assert.deepEqual(await f.delivery.close(), []);
});

test("close drains a pending save and preserves an unapplied receipt as unknown", async () => {
  const f = fixture();
  await f.enqueue();
  const gate = deferred();
  f.waitSave = gate.promise;
  const saving = f.delivery.host.commitSteerMessage!("item", message);
  await new Promise(resolve => setImmediate(resolve));
  let closed = false;
  const closing = assert.rejects(f.delivery.close(), error => {
    assert.ok(error instanceof CommitResultUnknownError);
    assert.equal(error.receipt.receiptId, f.writer.entries[0].runtimeCommit?.receiptId);
    return true;
  }).then(() => { closed = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(closed, false);
  gate.resolve();
  await saving;
  await closing;
  assert.deepEqual(f.order, ["save"]);
  assert.equal(f.discards, 0);
});

test("ack failure can be retried without projecting or saving twice", async () => {
  const f = fixture();
  await f.enqueue();
  const committed = await f.delivery.host.commitSteerMessage!("item", message);
  f.failAck = true;
  assert.throws(() => f.delivery.host.onSteerApplied!("item", committed.message), CommitResultUnknownError);
  f.failAck = false;
  f.delivery.host.onSteerApplied!("item", committed.message);
  assert.deepEqual(f.order, ["save", "project", "ack", "ack"]);
  assert.equal(f.writer.entries.length, 1);
  assert.deepEqual(await f.delivery.close(), []);
});

test("unknown transcript acknowledgement never projects or discards the claimed item", async () => {
  const f = fixture();
  await f.enqueue();
  f.loseAck = true;
  await assert.rejects(f.delivery.host.commitSteerMessage!("item", message), CommitResultUnknownError);
  await assert.rejects(f.delivery.close(), CommitResultUnknownError);
  assert.equal(f.writer.entries.length, 1);
  assert.equal(f.discards, 0);
  assert.deepEqual(f.order, ["save"]);
  const recovered = await f.delivery.host.commitSteerMessage!("item", structuredClone(message));
  assert.equal(recovered.receipt.receiptId, f.writer.entries[0].runtimeCommit?.receiptId);
  f.delivery.host.onSteerApplied!("item", recovered.message);
  assert.deepEqual(await f.delivery.close(), []);
  assert.deepEqual(f.order, ["save", "project", "ack"]);
  assert.equal(f.writer.entries.length, 1);
});

test("close also drains a same-item reconciliation started while close is waiting", async () => {
  const f = fixture();
  await f.enqueue();
  f.loseAck = true;
  await assert.rejects(f.delivery.host.commitSteerMessage!("item", message), CommitResultUnknownError);
  const closing = assert.rejects(f.delivery.close(), CommitResultUnknownError);
  const recovered = await f.delivery.host.commitSteerMessage!("item", message);
  await closing;
  assert.equal(f.discards, 0);
  f.delivery.host.onSteerApplied!("item", recovered.message);
  assert.deepEqual(await f.delivery.close(), []);
});

test("a mismatched applied candidate cannot acknowledge the saved item", async () => {
  const f = fixture();
  await f.enqueue();
  await f.delivery.host.commitSteerMessage!("item", message);
  assert.throws(() => f.delivery.host.onSteerApplied!("item", { ...message, content: [] }), /matching saved/);
  await assert.rejects(f.delivery.close(), CommitResultUnknownError);
});

test("sidecar Steer bridge reconciles unknown persistence using the original item receipt", async () => {
  const f = fixture();
  await f.enqueue();
  const bridge = new HostSteerCommit(f.delivery.host, value => value);
  f.loseAck = true;
  await assert.rejects(bridge.persist("item", message), CommitResultUnknownError);
  const recovered = await bridge.persist("item", structuredClone(message));
  assert.equal(bridge.receipt("item")?.receiptId, f.writer.entries[0].runtimeCommit?.receiptId);
  assert.deepEqual(bridge.confirm("item", () => {}), recovered);
  assert.deepEqual(await f.delivery.close(), []);
  assert.deepEqual(f.order, ["save", "project", "ack"]);
  assert.equal(f.writer.entries.length, 1);
});

test("sidecar Steer confirmation retry does not repeat successful authorization", async () => {
  const f = fixture();
  await f.enqueue();
  const bridge = new HostSteerCommit(f.delivery.host, value => value);
  await bridge.persist("item", message);
  let authorizations = 0;
  const authorize = () => { authorizations++; };
  f.failAck = true;
  assert.throws(() => bridge.confirm("item", authorize), CommitResultUnknownError);
  f.failAck = false;
  bridge.confirm("item", authorize);
  assert.equal(bridge.confirm("item", authorize), undefined);
  assert.equal(authorizations, 1);
  assert.deepEqual(f.order, ["save", "project", "ack", "ack"]);
  assert.deepEqual(await f.delivery.close(), []);
});

test("direct Loop cancellation during Steer save drains, applies and acknowledges the original item", async () => {
  const f = fixture();
  await f.enqueue(false);
  const controller = new AbortController();
  const started = deferred();
  const gate = deferred();
  f.onSave = started.resolve;
  f.waitSave = gate.promise;
  let streams = 0;
  const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: {
      model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }), async *stream() { streams++; } },
      toolExecution: { list: () => [], executeAll: async () => [] },
    },
  }));
  const events: string[] = [];
  let settled = false;
  const running = (async () => {
    const iterator = loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] },
      execution: { abortSignal: controller.signal }, host: { steer: f.delivery.host } });
    while (true) {
      const next = await iterator.next();
      if (next.done) return next.value;
      events.push(next.value.type);
    }
  })().finally(() => { settled = true; });
  await started.promise;
  controller.abort(new Error("cancel during save"));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  gate.resolve();
  const output = await running;
  assert.equal(output.result.type, "aborted");
  assert.equal(streams, 0);
  assert.deepEqual(output.messages, [message]);
  assert.equal(events.filter(type => type === "steer_applied").length, 1);
  assert.deepEqual(f.order, ["save", "project", "ack"]);
  assert.equal(f.writer.entries.length, 1);
  assert.deepEqual(await f.delivery.close(), []);
});

function fixture() {
  const writer = new InMemoryTranscriptWriter();
  const order: string[] = [];
  const state = { failProjection: false, failAck: false, loseAck: false, waitSave: Promise.resolve(), discards: 0,
    onSave: () => {} };
  const mailbox = new SteerMailbox({ recordMutation: (_turn, mutation) => { if (mutation.mutation === "discard") state.discards++; } });
  const delivery = new TurnSteerDelivery("s", "t", {
    open: () => mailbox.start("t"), drain: () => mailbox.drain("t"), drainOrClose: () => mailbox.drainOrClose("t"),
    claim: id => mailbox.claim("t", id), ack: id => { order.push("ack"); return !state.failAck && mailbox.ack("t", id); }, close: () => mailbox.close("t"),
  }, (candidate, itemId) => commitTranscript(writer, `t:steer:${itemId}`, candidate, async () => {
    state.onSave();
    await state.waitSave;
    order.push("save");
    await writer.recordDurableMessage("s", "t", candidate);
    if (state.loseAck) throw new Error("ack lost");
  }, { sessionId: "s", turnId: "t", expectedEntries: [{ type: classifyDurableMessageEntry(candidate), message: candidate }] }),
  () => { order.push("project"); if (state.failProjection) throw new Error("project failed"); });
  delivery.open();
  return Object.assign(state, { writer, delivery, order, enqueue: async (drain = true) => {
    await mailbox.enqueue("t", { itemId: "item", message });
    if (drain) await delivery.host.drainSteerMessages!();
  } });
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
