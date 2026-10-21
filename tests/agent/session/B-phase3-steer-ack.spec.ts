import assert from "node:assert/strict";
import test from "node:test";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { SteerMailbox } from "../../../src/agent/session/SteerMailbox.js";
import { TurnSteerDelivery } from "../../../src/agent/turn/TurnSteerDelivery.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { CommitResultUnknownError, type CommitReceipt } from "../../../src/agent/runtime/context/CommitReceipt.js";

const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "steer" }] };
const receipt: CommitReceipt = {
  receiptId: "t:steer:item",
  operationId: "t:steer:item",
  owner: "host.steer",
  confirmation: "confirmation-only",
  entries: [],
};

test("ack throws before consumption: retry preserves the original item and consumes once", async () => {
  const f = fixture("before");
  await f.enqueue();
  const bridge = new HostSteerCommit(f.delivery.host, value => value);
  const saved = await bridge.persist("item", message);
  const original = new Error("ack failed before remove");
  f.ackError = original;

  assert.throws(() => bridge.confirm("item", () => { f.authorizations++; }), original);
  f.ackError = undefined;
  assert.deepEqual(bridge.confirm("item", () => { f.authorizations++; }), saved);
  assert.equal(bridge.confirm("item", () => { f.authorizations++; }), undefined);

  assert.deepEqual(f.receipt, receipt);
  assert.equal(f.saves, 1);
  assert.equal(f.projects, 1);
  assert.equal(f.authorizations, 1);
  assert.equal(f.ackAttempts, 2);
  assert.equal(f.consumed, 1);
  assert.deepEqual(await f.delivery.close(), []);
});

test("ack throws after consumption: retry reports the original receipt without re-executing", async () => {
  const f = fixture("after");
  await f.enqueue();
  const bridge = new HostSteerCommit(f.delivery.host, value => value);
  await bridge.persist("item", message);
  const original = new Error("ack failed after remove");
  f.ackError = original;

  assert.throws(() => bridge.confirm("item", () => { f.authorizations++; }), original);
  f.ackError = undefined;
  assert.equal(f.consumed, 1);
  assert.throws(() => bridge.confirm("item", () => { f.authorizations++; }), error => {
    assert.ok(error instanceof CommitResultUnknownError);
    assert.deepEqual(error.receipt, f.receipt);
    return true;
  });

  assert.deepEqual(f.receipt, receipt);
  assert.equal(f.saves, 1);
  assert.equal(f.projects, 1);
  assert.equal(f.authorizations, 1);
  assert.equal(f.ackAttempts, 2);
  assert.equal(f.consumed, 1);
  await assert.rejects(f.delivery.close(), error => {
    assert.ok(error instanceof CommitResultUnknownError);
    assert.deepEqual(error.receipt, f.receipt);
    return true;
  });
});

function fixture(mode: "before" | "after") {
  const mailbox = new SteerMailbox();
  let ackError: Error | undefined;
  let saves = 0;
  let projects = 0;
  let authorizations = 0;
  let ackAttempts = 0;
  let consumed = 0;
  let savedReceipt: CommitReceipt | undefined;
  const delivery = new TurnSteerDelivery("s", "t", {
    open: () => mailbox.start("t"),
    drain: () => mailbox.drain("t"),
    drainOrClose: () => mailbox.drainOrClose("t"),
    claim: itemId => mailbox.claim("t", itemId),
    ack: itemId => {
      ackAttempts++;
      if (mode === "before" && ackError) throw ackError;
      const applied = mailbox.ack("t", itemId);
      if (applied) consumed++;
      if (mode === "after" && ackError) throw ackError;
      return applied;
    },
    close: () => mailbox.close("t"),
  }, async () => receipt, (_message: CanonicalMessage) => {
    projects++;
  });
  delivery.open();
  const originalPersist = delivery.host.commitSteerMessage!;
  delivery.host.commitSteerMessage = async (itemId, candidate) => {
    saves++;
    const committed = await originalPersist(itemId, candidate);
    savedReceipt = committed.receipt;
    return committed;
  };
  return {
    delivery,
    enqueue: async () => {
      await mailbox.enqueue("t", { itemId: "item", message });
      await delivery.host.drainSteerMessages!();
    },
    get ackError() { return ackError; },
    set ackError(value: Error | undefined) { ackError = value; },
    get saves() { return saves; },
    get projects() { return projects; },
    get authorizations() { return authorizations; },
    set authorizations(value: number) { authorizations = value; },
    get ackAttempts() { return ackAttempts; },
    get consumed() { return consumed; },
    get receipt() { return savedReceipt; },
  };
}
