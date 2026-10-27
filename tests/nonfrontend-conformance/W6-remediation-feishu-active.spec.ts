import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const input = (text: string) => [{ chatId: "chat", text, eventId: text }];

for (const restart of [false, true]) test(`Feishu retired active turn cannot send late text or failure, restart=${restart}`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const sent: string[] = [];
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async message => { sent.push(message.text); }, liveReplyOptions: { turnTimeoutMs: 0 } });
  const deps = { gateway: { async *submitTurn() { entered.resolve(); await gate.promise; yield { type: "assistant_text_delta", text: "retired text" }; throw new Error("retired failure"); } } as any };
  const old = await channel.start(deps); const running = (channel as any).processInboundMessages(input("old")); await entered.promise;
  await old.stop(); const next = restart ? await channel.start({ gateway: {} as any }) : undefined;
  try { gate.resolve(); await running; assert.deepEqual(sent, []); }
  finally { gate.resolve(); await running; await next?.stop(); }
});

test("Feishu stop clears active live reply and watchdog timers before old stream settles", async t => {
  const timers = new Set<any>(); const callbacks: Array<() => void> = []; const gate = deferred<void>(); const entered = deferred<void>();
  let aborts = 0; const sent: string[] = [];
  t.mock.method(globalThis, "setTimeout", (callback: any, ms: number) => { const timer = { callback, ms, unref() {} }; timers.add(timer); callbacks.push(callback); return timer as any; });
  t.mock.method(globalThis, "clearTimeout", (timer: any) => { timers.delete(timer); });
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async message => { sent.push(message.text); }, liveReplyOptions: { turnTimeoutMs: 10000 } });
  const old = await channel.start({ gateway: { async *submitTurn() {
    yield { type: "turn_started", runId: "retired-run" }; yield { type: "assistant_text_delta", text: "buffered" };
    entered.resolve(); await gate.promise;
  }, async abortTurn() { aborts++; } } as any });
  const running = (channel as any).processInboundMessages(input("old")); await entered.promise;
  try {
    assert.ok(timers.size > 0); await old.stop(); assert.equal(timers.size, 0, "stop must release owned reply/watchdog timers before stream completion");
    for (const callback of callbacks) callback(); await flush(); assert.equal(aborts, 0); assert.deepEqual(sent, []);
  } finally { gate.resolve(); await running; await old.stop(); }
});

test("Feishu retired turn cannot drain replacement queue or clear replacement active marker", async () => {
  const oldGate = deferred<void>(); const newGate = deferred<void>(); const oldEntered = deferred<void>(); const newEntered = deferred<void>(); const messages: string[] = [];
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } });
  const old = await channel.start({ gateway: { async *submitTurn(input: any) { messages.push(input.message); oldEntered.resolve(); await oldGate.promise; } } as any });
  const oldRun = (channel as any).processInboundMessages(input("old")); await oldEntered.promise; await old.stop();
  const next = await channel.start({ gateway: { async *submitTurn(input: any) {
    messages.push(input.message); if (input.message === "new") { newEntered.resolve(); await newGate.promise; }
  } } as any });
  const newRun = (channel as any).processInboundMessages(input("new"));
  try {
    await flush(); assert.deepEqual(messages, ["old", "new"], "replacement must not queue behind retired active marker"); await newEntered.promise;
    await (channel as any).processInboundMessages(input("queued")); oldGate.resolve(); await oldRun;
    await (channel as any).processInboundMessages(input("later")); assert.deepEqual(messages, ["old", "new"]);
    newGate.resolve(); await newRun; assert.deepEqual(messages, ["old", "new", "queued", "later"]);
  } finally { oldGate.resolve(); newGate.resolve(); await oldRun; await newRun; await next.stop(); }
});

test("Feishu stop waits for an admitted live reply send before releasing its socket", async () => {
  const sendGate = deferred<void>(); const sending = deferred<void>(); const turnGate = deferred<void>(); let releases = 0;
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => { sending.resolve(); await sendGate.promise; },
    liveReplyOptions: { turnTimeoutMs: 0, initialBufferThreshold: 1 } });
  const handle = await channel.start({ gateway: { async *submitTurn() {
    yield { type: "assistant_text_delta", text: "original reply" }; await turnGate.promise;
  } } as any });
  (channel as any).wsClient = { async stop() { releases++; } };
  const running = (channel as any).processInboundMessages(input("original")); await sending.promise;
  const stopping = handle.stop(); let settled = false; void stopping.then(() => { settled = true; });
  try {
    await flush(); assert.equal(settled, false); assert.equal(releases, 0);
    sendGate.resolve(); await stopping; assert.equal(releases, 1);
  } finally { sendGate.resolve(); turnGate.resolve(); await running; await stopping; }
});

test("Feishu retired reaction acquisition cannot submit and still removes original reaction", async t => {
  const gate = deferred<string>(); const entered = deferred<void>(); let turns = 0; const removed: any[] = [];
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "addReaction", async () => { entered.resolve(); return gate.promise; });
  t.mock.method(channel as any, "removeReaction", async (...args: any[]) => { removed.push(args); });
  const handle = await channel.start({ gateway: { async *submitTurn() { turns++; } } as any });
  const running = (channel as any).processInboundMessages([{ ...input("old")[0], messageId: "original-message" }]); await entered.promise;
  try { const stopping = handle.stop(); gate.resolve("original-reaction"); await running; await stopping; assert.equal(turns, 0); assert.deepEqual(removed, [["original-message", "original-reaction"]]); }
  finally { gate.resolve("original-reaction"); await running; await handle.stop(); }
});
