import assert from "node:assert/strict";
import test from "node:test";
import type { AgentLoopHost } from "../../../src/agent/loop/AgentLoopInput.js";
import { TurnTimeline } from "../../../src/agent/stream/TurnTimeline.js";
import { withTurnTimeline } from "../../../src/agent/stream/withTurnTimeline.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

type Persistence = NonNullable<AgentLoopHost["persistence"]>;
type Compact = Parameters<NonNullable<Persistence["onCompactPersisted"]>>[0];
const message = (): CanonicalMessage => ({ role: "assistant", content: [{ type: "text", text: "hello", blockId: "block" }] });
function compact(id = "c"): Compact {
  return { boundary: { kind: "compact", subtype: "compact_boundary", compactMetadata: {
    compactionId: id, trigger: "auto", preTokens: 100, postTokens: 20, messagesSummarized: 1,
  } }, messages: [] };
}

test("absent persistence still annotates messages and compact boundaries using the shared timeline", async () => {
  const timeline = new TurnTimeline("t");
  const wrapped = withTurnTimeline(undefined, timeline).persistence;
  const m = message();
  timeline.event({ type: "assistant_message", sessionId: "s", turnId: "t", message: m });
  const originalPosition = m.content[0].timeline;
  await wrapped.onDurableMessage!(m);
  assert.equal(m.content[0].timeline, originalPosition);
  const c = compact();
  await wrapped.onCompactPersisted!(c);
  assert.ok("compactMetadata" in c.boundary);
  assert.equal(c.boundary.compactMetadata.timeline, timeline.position("compact:c"));
});

test("wrapping preserves source, extra members, argument identity and callback receiver", async () => {
  const m = message(); const c = compact(); const marker = {};
  const source = {
    marker,
    onDurableMessage(this: unknown, received: CanonicalMessage) {
      assert.equal(this, source); assert.equal(received, m); assert.ok(received.content[0].timeline);
    },
    onCompactPersisted(this: unknown, received: Compact) {
      assert.equal(this, source); assert.equal(received, c);
      assert.ok("compactMetadata" in received.boundary && received.boundary.compactMetadata.timeline);
    },
  };
  const before = { ...source };
  const wrapped = withTurnTimeline({ persistence: source }, new TurnTimeline("t")).persistence;
  assert.notEqual(wrapped, source);
  assert.equal((wrapped as typeof source).marker, marker);
  await wrapped.onDurableMessage!(m); await wrapped.onCompactPersisted!(c);
  assert.deepEqual(source, before);
});

for (const asyncFailure of [false, true]) test(`callback failures propagate after annotation (async=${asyncFailure})`, async () => {
  const failure = new Error("save failed");
  const fail = () => { if (asyncFailure) return Promise.reject(failure); throw failure; };
  const wrapped = withTurnTimeline({ persistence: { onDurableMessage: fail, onCompactPersisted: fail } }, new TurnTimeline("t")).persistence;
  const m = message(); const c = compact();
  await assert.rejects(wrapped.onDurableMessage!(m) as Promise<void>, e => e === failure);
  await assert.rejects(wrapped.onCompactPersisted!(c) as Promise<void>, e => e === failure);
  assert.ok(m.content[0].timeline);
  assert.ok("compactMetadata" in c.boundary && c.boundary.compactMetadata.timeline);
});

test("compact annotation only applies to compact metadata with a nonempty id", async () => {
  let received = 0;
  const wrapped = withTurnTimeline({ persistence: { onCompactPersisted: () => { received++; } } }, new TurnTimeline("t")).persistence;
  // Include legacy runtime shapes to preserve the original defensive guards.
  for (const boundary of [{ kind: "other" }, { kind: "compact" }, compact("").boundary]) {
    const before = structuredClone(boundary);
    await wrapped.onCompactPersisted!({ boundary, messages: [] } as Compact);
    assert.deepEqual(boundary, before);
  }
  assert.equal(received, 3);
});

test("wrapper waits for the original asynchronous persistence callback", async () => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const m = message();
  const wrapped = withTurnTimeline({ persistence: { onDurableMessage: () => pending } }, new TurnTimeline("t")).persistence;
  let settled = false;
  const saving = Promise.resolve(wrapped.onDurableMessage!(m)).then(() => { settled = true; });
  await Promise.resolve();
  assert.ok(m.content[0].timeline); assert.equal(settled, false);
  release(); await saving; assert.equal(settled, true);
});


test("steer persistence waits for saving and shares coordinates with its applied event", async () => {
  const timeline = new TurnTimeline("t");
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const m: CanonicalMessage = {
    role: "user", content: [{ type: "text", text: "steer" }], metadata: { queueItemId: "item" },
  };
  const source = {
    async persistSteerMessage(this: unknown, itemId: string, received: CanonicalMessage) {
      assert.equal(this, source);
      assert.equal(itemId, "item");
      assert.equal(received, m);
      assert.ok(received.content[0].timeline);
      await pending;
    },
  };
  const wrapped = withTurnTimeline({ steer: source }, timeline).steer!;
  let settled = false;
  const saving = Promise.resolve(wrapped.persistSteerMessage!("item", m)).then(() => { settled = true; });
  await Promise.resolve();
  assert.equal(settled, false);
  const persistedPosition = m.content[0].timeline;
  release();
  await saving;
  timeline.event({ type: "steer_applied", sessionId: "s", turnId: "t", itemId: "item", message: m });
  assert.equal(m.content[0].timeline, persistedPosition);
  assert.equal(persistedPosition?.id, "steer:item");
});

for (const asyncFailure of [false, true]) {
  test(`steer persistence failures propagate after timeline annotation (async=${asyncFailure})`, async () => {
    const failure = new Error("steer save failed");
    const wrapped = withTurnTimeline({ steer: { persistSteerMessage: () => {
      if (asyncFailure) return Promise.reject(failure);
      throw failure;
    } } }, new TurnTimeline("t")).steer!;
    const m = message();
    await assert.rejects(async () => wrapped.persistSteerMessage!("item", m), (error) => error === failure);
    assert.ok(m.content[0].timeline);
  });
}
