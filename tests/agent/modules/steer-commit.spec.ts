import assert from "node:assert/strict";
import test from "node:test";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { applySteerMessages } from "../../../src/agent/modules/steer/applySteerMessages.js";
import { createHostTurnCallbacks } from "../../../src/agent/modules/turn/hostTurnCallbacks.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

const message = (): CanonicalMessage => ({ role: "user", content: [{ type: "text", text: "steer" }] });

test("persist response gates context mutation; replay and duplicate applied commit once", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let saves = 0, acks = 0, authorizations = 0;
  const commit = new HostSteerCommit({
    persistSteerMessage: async () => { saves++; await gate; },
    onSteerApplied: () => { acks++; },
  }, value => ({ ...value, metadata: { queueItemId: "host-one" } }));
  const source = message();
  const first = commit.persist("one", source);
  assert.equal(commit.persist("one", source), first);
  await assert.rejects(commit.persist("one", { role: "user", content: [{ type: "text", text: "changed" }] }), /conflict/);
  const messages: CanonicalMessage[] = [];
  const iterator = applySteerMessages({ pending: [{ itemId: "one", message: source }], messages,
    sessionId: "session", turnId: "turn", steer: { persistSteerMessage: (id, value) => commit.persist(id, value) } });
  const next = iterator.next();
  await Promise.resolve();
  assert.equal(messages.length, 0);
  assert.equal(acks, 0);
  assert.throws(() => commit.confirm("one", () => {}), /without persist_steer/);
  release();
  const event = await next;
  assert.equal(event.value?.type, "steer_applied");
  assert.equal(messages[0].metadata?.queueItemId, "host-one");
  assert.equal(acks, 0);
  const authorize = () => { authorizations++; };
  assert.equal(commit.confirm("one", authorize), messages[0]);
  assert.equal(commit.confirm("one", authorize), undefined);
  // A lost persistence response is replayed without saving again, even after ack.
  assert.equal(await commit.persist("one", source), messages[0]);
  assert.deepEqual([saves, acks, authorizations], [1, 1, 1]);
});

test("failed or missing persistence never applies a message", async () => {
  const messages: CanonicalMessage[] = [];
  const commit = new HostSteerCommit({ persistSteerMessage: () => { throw new Error("disk failed"); } }, value => value);
  const input = { pending: [{ itemId: "one", message: message() }], messages, sessionId: "session", turnId: "turn" };
  await assert.rejects(applySteerMessages({ ...input, steer: { persistSteerMessage: (id, value) => commit.persist(id, value) } }).next(), /disk failed/);
  await assert.rejects(applySteerMessages({ ...input, steer: {} }).next(), /persist_steer/);
  assert.equal(messages.length, 0);
  assert.throws(() => commit.confirm("one", () => {}), /without persist_steer/);
});

test("host projection and persistence enrichment cannot alter the Steer replay input", async () => {
  let saves = 0;
  const commit = new HostSteerCommit({
    persistSteerMessage: (_itemId, value) => {
      saves++;
      value.metadata = { ...value.metadata, queueItemId: "saved-one" };
      return value;
    },
  }, value => {
    value.metadata = { queueItemId: "one" };
    return value;
  });
  const source = message();
  const saved = await commit.persist("one", source);
  assert.equal(saved.metadata?.queueItemId, "saved-one");
  assert.equal(await commit.persist("one", structuredClone(source)), saved);
  assert.equal(saves, 1);
  await assert.rejects(commit.persist("one", saved), /conflict/);
});

test("turn proxy returns the host canonical message and rejects malformed receipts", async () => {
  let malformed = false;
  const host = createHostTurnCallbacks(async call => {
    assert.equal(call.payload.operation, "persist_steer");
    assert.equal(call.payload.itemId, "one");
    return { kind: "response", messageId: "response", inReplyTo: call.requestId, ok: true,
      payload: malformed ? {} : { message: { ...message(), metadata: { queueItemId: "host-one" } } } };
  }, { runId: "run", operationId: "operation" }, ["persist_steer"]);
  const result = await host.steer!.persistSteerMessage!("one", message());
  assert.equal(result?.metadata?.queueItemId, "host-one");
  malformed = true;
  await assert.rejects(async () => host.steer!.persistSteerMessage!("one", message()), /must contain message/);
});
