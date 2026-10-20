import assert from "node:assert/strict";
import test from "node:test";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { SteerMailbox } from "../../../src/agent/session/SteerMailbox.js";
import { TurnSteerDelivery } from "../../../src/agent/turn/TurnSteerDelivery.js";

function fixture(failItem?: string) {
  const records: string[] = [];
  const projected: CanonicalMessage[] = [];
  const mailbox = new SteerMailbox({
    recordMutation: (_turnId, mutation) => { records.push(`${mutation.mutation}:${mutation.itemId}`); },
  });
  const delivery = new TurnSteerDelivery("session", "turn", {
    open: () => mailbox.start("turn"),
    drain: () => mailbox.drain("turn"),
    drainOrClose: () => mailbox.drainOrClose("turn"),
    claim: (itemId) => mailbox.claim("turn", itemId),
    ack: (itemId) => mailbox.ack("turn", itemId),
    close: () => mailbox.close("turn"),
  }, (message) => {
    const text = message.content[0];
    assert.equal(text.type, "text");
    if (text.type !== "text") return;
    if (text.text === failItem) throw new Error("transcript unavailable");
    records.push(`persist:${text.text}`);
  }, (message) => { projected.push(message); });
  delivery.open();
  const enqueue = async (itemId: string) => {
    // Intentionally omit queueItemId: claiming must use the explicit item ID.
    const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: itemId }] };
    await mailbox.enqueue("turn", { itemId, message });
    return message;
  };
  return { delivery, records, projected, enqueue };
}

test("delivery explicitly claims before saving and projects each acknowledgement once", async () => {
  const { delivery, records, projected, enqueue } = fixture();
  const message = await enqueue("one");
  await delivery.host.drainSteerMessages!();
  await delivery.host.persistSteerMessage!("one", message);
  await delivery.host.persistSteerMessage!("one", structuredClone(message));
  await assert.rejects(async () => delivery.host.persistSteerMessage!("one", { role: "user", content: [{ type: "text", text: "changed" }] }), /conflict/);
  assert.deepEqual(records, ["insert:one", "claim:one", "persist:one"]);
  assert.deepEqual(projected, []);
  delivery.host.onSteerApplied!("one", message);
  delivery.host.onSteerApplied!("one", message);
  assert.deepEqual(projected, [message]);
  assert.deepEqual(await delivery.close(), []);
  assert.deepEqual(await delivery.close(), []);
});

test("delivery returns failed and remaining messages once after a partial batch", async () => {
  const { delivery, records, projected, enqueue } = fixture("two");
  const one = await enqueue("one");
  const two = await enqueue("two");
  await enqueue("three");
  await delivery.host.drainSteerMessages!();
  await delivery.host.persistSteerMessage!("one", one);
  delivery.host.onSteerApplied!("one", one);
  await assert.rejects(async () => delivery.host.persistSteerMessage!("two", two), /transcript unavailable/);
  assert.deepEqual(projected, [one]);
  assert.deepEqual((await delivery.close()).map((event) => event.type === "steer_unapplied" && event.itemId), ["two", "three"]);
  assert.deepEqual(await delivery.close(), []);
  assert.deepEqual(records, ["insert:one", "insert:two", "insert:three", "claim:one", "persist:one", "claim:two", "discard:two", "discard:three"]);
});

test("delivery preserves the original replay input when persistence adds metadata", async () => {
  let saves = 0;
  let claims = 0;
  const delivery = new TurnSteerDelivery("session", "turn", {
    open() {},
    drain: async () => [],
    drainOrClose: async () => ({ messages: [], closed: false }),
    claim: async () => { claims++; },
    ack: () => true,
    close: async () => [],
  }, value => {
    saves++;
    value.metadata = { queueItemId: "saved-one" };
  }, () => {});
  const source: CanonicalMessage = { role: "user", content: [{ type: "text", text: "steer" }] };
  const saved = await delivery.host.commitSteerMessage!("one", source);
  assert.equal(saved.message.metadata?.queueItemId, "saved-one");
  assert.equal(await delivery.host.commitSteerMessage!("one", structuredClone(source)), saved);
  assert.deepEqual([claims, saves], [1, 1]);
  await assert.rejects(delivery.host.commitSteerMessage!("one", saved.message), /conflict/);
});
