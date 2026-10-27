import assert from "node:assert/strict";
import test from "node:test";
import { WeixinChannel } from "../../src/adapters/channel/weixin/WeixinChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
function fixture(t: test.TestContext) {
  const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json" });
  t.mock.method(channel as any, "loadCredentials", () => null); t.mock.method(channel as any, "startQrLoginInBackground", () => {});
  return channel;
}
for (const kind of ["reply", "typing", "cron"]) for (const fail of [false, true]) {
  test(`Weixin stop drains admitted ${kind} and seals late calls, fail=${fail}`, async t => {
    const channel = fixture(t); const gate = deferred<void>(); const entered = deferred<void>(); let calls = 0;
    const handle = await channel.start({ gateway: {} as any });
    const send = async () => { calls++; entered.resolve(); await gate.promise; if (fail) throw new Error("controlled send failure"); return 1; };
    (channel as any).client = { sendTextChunked: send, sendTyping: send }; (channel as any).contextTokens.set("chat", "original-token");
    const invoke = () => kind === "reply" ? (channel as any).sendReply("chat", "original", { queueOnFailure: true })
      : kind === "typing" ? (channel as any).sendTypingIfPossible("chat")
      : channel.deliverCronResult({ sessionKey: "weixin:chat=chat:general", text: "original" } as any);
    const sending = invoke(); await entered.promise;
    const first = handle.stop(); const second = handle.stop(); let settled = false; void first.then(() => { settled = true; });
    try {
      await flush(); assert.equal(settled, false, "stop cannot finish before admitted client call"); assert.equal(first, second);
      await invoke(); assert.equal(calls, 1, "stopped channel must refuse another client send");
      gate.resolve(); const result = await sending; await first;
      if (kind !== "typing") assert.equal(result, !fail);
      assert.equal((channel as any).pendingReplies.size, 0, "retired failure cannot queue new delivery");
    } finally { gate.resolve(); await sending; await first; }
  });
}

test("Weixin replacement waits old outbound rejection and does not replay it through next client", async t => {
  const channel = fixture(t); const gate = deferred<void>(); const entered = deferred<void>(); let newCalls = 0;
  const old = await channel.start({ gateway: {} as any });
  (channel as any).client = { async sendTextChunked() { entered.resolve(); await gate.promise; throw new Error("original delivery unknown"); } };
  (channel as any).contextTokens.set("chat", "old-token");
  const sending = (channel as any).sendReply("chat", "must not replay", { queueOnFailure: true }); await entered.promise;
  const replacement = channel.start({ gateway: {} as any }); let started = false; void replacement.then(() => { started = true; }); let next: any;
  try {
    await flush(); assert.equal(started, false); gate.resolve(); assert.equal(await sending, false); next = await replacement;
    (channel as any).client = { async sendTextChunked() { newCalls++; return 1; } };
    await (channel as any).flushPendingReplies(); assert.equal(newCalls, 0); await old.stop();
    assert.equal((channel as any).loopAbort.signal.aborted, false);
  } finally { gate.resolve(); await sending; next ??= await replacement; await next.stop(); }
});

test("Weixin current outbound failure remains queued and retries only on explicit pending flush", async t => {
  const channel = fixture(t); const handle = await channel.start({ gateway: {} as any }); let calls = 0;
  (channel as any).client = { async sendTextChunked() { if (++calls === 1) throw new Error("current failure"); return 1; } };
  (channel as any).contextTokens.set("chat", "current-token");
  try {
    assert.equal(await (channel as any).sendReply("chat", "retained", { queueOnFailure: true }), false);
    assert.deepEqual((channel as any).pendingReplies.get("chat"), ["retained"]); assert.equal(calls, 1);
    await (channel as any).flushPendingReplies(); assert.equal(calls, 2); assert.equal((channel as any).pendingReplies.size, 0);
  } finally { await handle.stop(); }
});

test("Weixin replacement waiting for login cannot send through retired client or reuse its context token", async t => {
  const channel = fixture(t); let oldCalls = 0; let nextCalls = 0;
  const old = await channel.start({ gateway: {} as any });
  (channel as any).client = { async sendTextChunked() { oldCalls++; return 1; } };
  (channel as any).contextTokens.set("chat", "retired-account-token");
  const next = await channel.start({ gateway: {} as any });
  try {
    assert.equal(await channel.deliverCronResult({ sessionKey: "weixin:chat=chat:general", text: "waiting" } as any), false);
    assert.equal(oldCalls, 0); assert.equal((channel as any).contextTokens.size, 0);
    (channel as any).client = { async sendTextChunked() { nextCalls++; return 1; } };
    assert.equal(await (channel as any).sendReply("chat", "still no new token"), false); assert.equal(nextCalls, 0);
    (channel as any).contextTokens.set("chat", "new-account-token");
    assert.equal(await (channel as any).sendReply("chat", "new delivery"), true); assert.equal(nextCalls, 1);
  } finally { await old.stop(); await next.stop(); }
});
