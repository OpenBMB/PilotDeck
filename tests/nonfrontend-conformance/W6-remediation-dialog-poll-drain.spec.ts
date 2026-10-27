import assert from "node:assert/strict";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";

for (const terminal of ["abort", "answer", "unload"] as const)
for (const stage of ["renew", "take"] as const) for (const fails of [false, true]) {
  test(`Dialog ${terminal} drains admitted ${stage} ${fails ? "failure" : "success"} before owner release`, async () => {
    const bus = new GatewayUserDialogBus();
    const controller = new AbortController();
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    const calls: string[] = [];
    let completed = false, owner = false, pending = false, requestId = "";
    const block = async () => {
      enter(); await held;
      calls.push(`${stage}-done`);
      if (fails) throw new Error("original poll unavailable");
    };
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
      store: { put() { pending = true; }, list: () => [], remove() { calls.push("remove"); pending = false; } },
      claimStoredOwner: () => { owner = true; return true; },
      renewStoredOwner: async () => { calls.push("renew"); if (stage === "renew") { await block(); owner = true; } return true; },
      releaseStoredOwner: () => { calls.push("release"); owner = false; return true; },
      takeStoredAnswer: async () => { calls.push("take"); if (stage === "take") await block(); return undefined; },
      emit(event) { if (event.type === "user_dialog_request") requestId = event.requestId; },
    });
    const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?", signal: controller.signal })
      .then(value => { completed = true; return { value }; }, error => { completed = true; return { error }; });
    try {
      await entered;
      if (terminal === "abort") controller.abort();
      else if (terminal === "unload") bus.rejectSession("session", "original unload");
      else assert.equal(bus.respond({ sessionKey: "session", requestId,
        result: { behavior: "answered", value: "accepted" } })?.delivered, true);
      await new Promise<void>(resolve => setImmediate(resolve));
      const early = completed, before = [...calls];
      release(); const observed = await result;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(early, false);
      assert.deepEqual(before, stage === "renew" ? ["renew"] : ["renew", "take"]);
      if (terminal === "unload") { assert.ok("error" in observed); assert.equal(observed.error.message, "original unload"); }
      else assert.deepEqual(observed, { value: terminal === "abort"
        ? { type: "cancelled", reason: "aborted" } : { type: "answered", value: "accepted" } });
      assert.deepEqual(calls, stage === "renew" ? ["renew", "renew-done", "release", "remove"]
        : ["renew", "take", "take-done", "release", "remove"]);
      assert.equal(owner, false); assert.equal(pending, false); assert.equal(bus.pendingCount("session"), 0);
    } finally { release(); await result; bus.dispose("closed"); }
  });
}

test("Dialog stored answer releases its own poll I/O before awaiting cleanup", async () => {
  const bus = new GatewayUserDialogBus();
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  let completed = false, polls = 0;
  const calls: string[] = [];
  const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
    storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
    store: { put() {}, list: () => [], async remove() { calls.push("remove"); enter(); await held; } },
    claimStoredOwner: () => true, renewStoredOwner: () => { calls.push("renew"); return true; },
    releaseStoredOwner: () => { calls.push("release"); return true; },
    takeStoredAnswer: async requestId => { polls++; calls.push("take"); return { requestId,
      result: { behavior: "answered", value: "stored answer" } }; }, emit() {},
  });
  const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?" })
    .then(value => { completed = true; return value; });
  try {
    await entered; assert.equal(completed, false); release();
    assert.deepEqual(await result, { type: "answered", value: "stored answer" });
    assert.deepEqual(calls, ["renew", "take", "release", "remove"]);
    assert.equal(polls, 1); assert.equal(bus.pendingCount("session"), 0);
  } finally { release(); await result; bus.dispose("closed"); }
});
