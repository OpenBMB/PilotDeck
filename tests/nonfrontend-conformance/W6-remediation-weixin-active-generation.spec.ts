import assert from "node:assert/strict";
import test from "node:test";
import { WeixinChannel } from "../../src/adapters/channel/weixin/WeixinChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
function fixture(t: test.TestContext, options: any = { turnTimeoutMs: 0 }) {
  const sent: string[] = []; const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json", liveReplyOptions: options });
  t.mock.method(channel as any, "loadCredentials", () => null); t.mock.method(channel as any, "startQrLoginInBackground", () => {});
  t.mock.method(channel as any, "sendReply", async (_chat: string, text: string) => { sent.push(text); return true; });
  return { channel, sent };
}
const turn = (message: string) => ({ sessionKey: "session", message, attachments: [] });

for (const restart of [false, true]) test(`Weixin retired active stream cannot send late text or failure, restart=${restart}`, async t => {
  const f = fixture(t); const gate = deferred<void>(); const entered = deferred<void>();
  const old = await f.channel.start({ gateway: { async *submitTurn() { entered.resolve(); await gate.promise; yield { type: "assistant_text_delta", text: "retired" }; throw new Error("retired failure"); } } as any });
  const running = (f.channel as any).runQueuedTurns("chat", turn("old")); await entered.promise; await old.stop();
  const next = restart ? await f.channel.start({ gateway: {} as any }) : undefined;
  try { gate.resolve(); await running; assert.deepEqual(f.sent, []); }
  finally { gate.resolve(); await running; await next?.stop(); }
});

test("Weixin stop retires active live/watchdog timers before business stream settlement", async t => {
  const timers = new Set<any>(); const callbacks: Array<() => void> = []; const gate = deferred<void>(); const entered = deferred<void>(); let aborts = 0;
  t.mock.method(globalThis, "setTimeout", ((callback: () => void) => { const timer = { callback, unref() {} }; timers.add(timer); callbacks.push(callback); return timer; }) as any);
  t.mock.method(globalThis, "clearTimeout", ((timer: any) => { timers.delete(timer); }) as any);
  const f = fixture(t, { turnTimeoutMs: 10000 });
  const old = await f.channel.start({ gateway: { async *submitTurn() {
    yield { type: "turn_started", runId: "old-run" }; yield { type: "assistant_text_delta", text: "buffered" }; entered.resolve(); await gate.promise;
  }, async abortTurn() { aborts++; } } as any });
  const running = (f.channel as any).runQueuedTurns("chat", turn("old")); await entered.promise;
  try {
    assert.ok(timers.size > 0); await old.stop(); assert.equal(timers.size, 0);
    for (const callback of callbacks) callback(); await flush(); assert.equal(aborts, 0); assert.deepEqual(f.sent, []);
  } finally { gate.resolve(); await running; await old.stop(); }
});

test("Weixin retired queue cannot consume replacement work or clear its active live state", async t => {
  const f = fixture(t); const oldGate = deferred<void>(); const nextGate = deferred<void>(); const oldEntered = deferred<void>(); const nextEntered = deferred<void>(); const messages: string[] = [];
  t.mock.method(f.channel as any, "extractIncomingMessage", async (msg: any) => ({ text: msg.text, attachments: [] }));
  const old = await f.channel.start({ gateway: { async *submitTurn(value: any) { messages.push(value.message); oldEntered.resolve(); await oldGate.promise; } } as any });
  const running = (f.channel as any).dispatchMessage({ from_user_id: "chat", text: "old" }); await oldEntered.promise; await old.stop();
  const next = await f.channel.start({ gateway: { async *submitTurn(value: any) {
    messages.push(value.message); if (value.message === "new") { nextEntered.resolve(); await nextGate.promise; }
  } } as any });
  const newRun = (f.channel as any).dispatchMessage({ from_user_id: "chat", text: "new" });
  try {
    await flush(); assert.deepEqual(messages, ["old", "new"]); await nextEntered.promise;
    const reply = (f.channel as any).activeLiveReplies.get("chat");
    await (f.channel as any).dispatchMessage({ from_user_id: "chat", text: "queued" }); oldGate.resolve(); await running;
    assert.equal((f.channel as any).activeLiveReplies.get("chat"), reply);
    await (f.channel as any).dispatchMessage({ from_user_id: "chat", text: "later" }); assert.deepEqual(messages, ["old", "new"]);
    nextGate.resolve(); await newRun; assert.deepEqual(messages, ["old", "new", "queued", "later"]);
  } finally { oldGate.resolve(); nextGate.resolve(); await running; await newRun; await next.stop(); }
});

test("Weixin stop waits an admitted live send before completing local cleanup", async t => {
  const f = fixture(t, { turnTimeoutMs: 0, initialBufferThreshold: 1 }); const sending = deferred<void>(); const sendGate = deferred<void>(); const turnGate = deferred<void>();
  t.mock.method(f.channel as any, "sendReply", async () => { sending.resolve(); await sendGate.promise; return true; });
  const handle = await f.channel.start({ gateway: { async *submitTurn() { yield { type: "assistant_text_delta", text: "original" }; } } as any });
  const running = (f.channel as any).runQueuedTurns("chat", turn("old")); await sending.promise;
  const stopping = handle.stop(); let settled = false; void stopping.then(() => { settled = true; });
  try { await flush(); assert.equal(settled, false); sendGate.resolve(); await stopping; }
  finally { sendGate.resolve(); turnGate.resolve(); await running; await stopping; }
});

test("Weixin current stream retains final text, permission prompt and original run identity", async t => {
  const f = fixture(t); const entered = deferred<void>(); const gate = deferred<void>(); const submissions: any[] = [];
  const handle = await f.channel.start({ gateway: { async *submitTurn(value: any) {
    submissions.push(value); yield { type: "turn_started", runId: "original-run" };
    yield { type: "permission_request", requestId: "original-request", toolName: "read_file", payload: {} };
    entered.resolve(); await gate.promise; yield { type: "assistant_text_delta", text: "original final text" };
  } } as any });
  const running = (f.channel as any).runQueuedTurns("chat", turn("original input")); await entered.promise;
  try {
    assert.equal((f.channel as any).chatState.activeRun("chat").runId, "original-run");
    assert.equal((f.channel as any).permissions.hasPending("chat"), true); assert.equal(f.sent.length, 1); assert.match(f.sent[0], /read_file/);
    gate.resolve(); await running; assert.equal(f.sent.at(-1), "original final text"); assert.equal(submissions.length, 1);
    assert.equal(submissions[0].message, "original input"); assert.equal(submissions[0].sessionKey, "session");
    assert.equal((f.channel as any).activeChats.size, 0); assert.equal((f.channel as any).activeLiveReplies.size, 0);
    assert.equal((f.channel as any).chatState.activeRun("chat"), undefined); assert.equal((f.channel as any).turnCleanups.size, 0);
  } finally { gate.resolve(); await running; await handle.stop(); }
});
