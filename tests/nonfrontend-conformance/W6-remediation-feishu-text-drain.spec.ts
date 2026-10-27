import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

for (const kind of ["text", "cron"]) for (const fail of [false, true]) test(`Feishu stop drains admitted ${kind} and seals late send, fail=${fail}`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); let sends = 0; let releases = 0;
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => { sends++; entered.resolve(); await gate.promise; if (fail) throw new Error("original text failure"); } });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).wsClient = { async stop() { releases++; } };
  const invoke = () => kind === "text" ? (channel as any).send({ chatId: "chat", text: "original" })
    : channel.deliverCronResult({ sessionKey: "feishu:chat=chat:general", text: "original" } as any);
  const sending = invoke(); await entered.promise; const closing = handle.stop(); let closed = false; void closing.then(() => { closed = true; });
  try {
    await flush(); assert.equal(closed, false); assert.equal(releases, 0); assert.equal(handle.stop(), closing);
    assert.equal(await invoke(), false); assert.equal(sends, 1); gate.resolve(); assert.equal(await sending, !fail); await closing; assert.equal(releases, 1);
  } finally { gate.resolve(); await sending; await closing; }
});

for (const phase of ["token", "body"]) test(`Feishu native text ${phase} settlement remains lifecycle-owned`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let requests = 0; let releases = 0;
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook" });
  t.mock.method(channel as any, "getTenantAccessToken", async () => { if (phase === "token") { entered.resolve(); await gate.promise; } return "controlled-token"; });
  t.mock.method(globalThis, "fetch", async () => { requests++; return { ok: true, async json() { entered.resolve(); await gate.promise; return { code: 0, data: { message_id: "original-message" } }; } } as any; });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).wsClient = { async stop() { releases++; } };
  const sending = (channel as any).sendTextMessage({ chatId: "chat", text: "original" }); await entered.promise; const closing = handle.stop();
  try { await flush(); assert.equal(releases, 0); gate.resolve(); assert.equal(await sending, phase === "token" ? false : "original-message"); await closing; assert.equal(requests, phase === "token" ? 0 : 1); assert.equal(releases, 1); }
  finally { gate.resolve(); await sending; await closing; }
});

test("Three overlapping Feishu starts retain original text send and never replay its rejection", async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); let sends = 0;
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => { sends++; entered.resolve(); await gate.promise; throw new Error("original unknown delivery"); } });
  const old = await channel.start({ gateway: {} as any }); const sending = (channel as any).send({ chatId: "chat", text: "original" }); await entered.promise;
  const middle = channel.start({ gateway: {} as any }); const latest = channel.start({ gateway: {} as any }); let starts = 0; let handles: any[] = [];
  void middle.then(() => { starts++; }); void latest.then(() => { starts++; });
  try { await flush(); assert.equal(starts, 0); gate.resolve(); assert.equal(await sending, false); handles = await Promise.all([middle, latest]); assert.equal(sends, 1);
    assert.equal(handles[0].readiness.state, "failed"); assert.equal(handles[1].readiness.state, "ready"); await old.stop(); assert.equal((channel as any).running, true);
  } finally { gate.resolve(); await sending; if (!handles.length) handles = await Promise.all([middle, latest]); for (const handle of handles) await handle.stop(); }
});

test("Feishu current text success and failure retain original payload and do not retry", async () => {
  const sent: any[] = []; const channel = new FeishuChannel({ connectionMode: "webhook", send: async message => { sent.push(message); if (message.text === "fail") throw new Error("current original failure"); } });
  const handle = await channel.start({ gateway: {} as any });
  try {
    assert.equal(await (channel as any).send({ chatId: "chat", text: "success" }), true);
    assert.equal(await (channel as any).send({ chatId: "chat", text: "fail" }), false);
    assert.deepEqual(sent, [{ chatId: "chat", text: "success" }, { chatId: "chat", text: "fail" }]); assert.equal((channel as any).preparationCalls.size, 0);
  } finally { await handle.stop(); }
});
