import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

const flush = () => new Promise<void>(resolve => setImmediate(resolve));
function response() { return { statusCode: 0, writeHead(code: number) { this.statusCode = code; }, end() {} }; }
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }

for (const restart of [false, true]) test(`Feishu retired attachment preparation cannot admit a turn or remove replacement batch, restart=${restart}`, async t => {
  const timers = new Set<any>(); const gate = deferred<any>(); const entered = deferred<void>(); const messages: string[] = []; let preparations = 0;
  t.mock.method(globalThis, "setTimeout", (callback: any) => { const timer = { callback, unref() {} }; timers.add(timer); return timer as any; });
  t.mock.method(globalThis, "clearTimeout", (timer: any) => { timers.delete(timer); });
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } });
  t.mock.method(channel as any, "extractIncomingAttachments", async () => {
    if (++preparations === 1) { entered.resolve(); return gate.promise; }
    return { attachments: [], diagnostics: [] };
  });
  const deps = { gateway: { async *submitTurn(input: any) { messages.push(input.message); } } as any, logger: {} };
  const old = await channel.start(deps);
  await channel.handleWebhook({} as any, response() as any, JSON.stringify({ chatId: "chat", text: "old", eventId: "old-preparing" }));
  const timer = [...timers][0]; timers.delete(timer); timer.callback(); await entered.promise; const stopping = old.stop();
  gate.resolve({ attachments: [], diagnostics: [] }); await stopping;
  let next;
  try {
    if (restart) {
      next = await channel.start(deps);
      await channel.handleWebhook({} as any, response() as any, JSON.stringify({ chatId: "chat", text: "new", eventId: "new-preparing" }));
    }
    gate.resolve({ attachments: [], diagnostics: [] }); await flush(); await flush();
    assert.deepEqual(messages, [], "retired preparation must not admit Gateway work");
    if (restart) { const current = [...timers][0]; timers.delete(current); current.callback(); await flush(); await flush(); assert.deepEqual(messages, ["new"]); }
  } finally { gate.resolve({ attachments: [], diagnostics: [] }); await next?.stop(); await old.stop(); }
});

for (const restart of [false, true]) test(`Feishu stop retires pending batch timer without late dispatch, restart=${restart}`, async t => {
  const timers = new Set<any>(); let turns = 0;
  t.mock.method(globalThis, "setTimeout", (callback: any) => { const timer = { callback, unref() {} }; timers.add(timer); return timer as any; });
  t.mock.method(globalThis, "clearTimeout", (timer: any) => { timers.delete(timer); });
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } });
  const deps = { gateway: { async *submitTurn() { turns++; } } as any, logger: {} };
  const old = await channel.start(deps); const first = response();
  await channel.handleWebhook({} as any, first as any, JSON.stringify({ chatId: "chat", text: "original", eventId: "old" }));
  const retired = [...timers][0]; assert.ok(retired); await old.stop();
  let next;
  try {
    assert.equal(timers.size, 0, "stop must clear the owned batch timer");
    if (restart) {
      next = await channel.start(deps);
      await channel.handleWebhook({} as any, response() as any, JSON.stringify({ chatId: "chat", text: "new", eventId: "new" }));
    }
    retired.callback(); await flush(); await flush(); assert.equal(turns, 0, "retired callback must not drain replacement batch");
    if (restart) { const current = [...timers][0]; timers.delete(current); current.callback(); await flush(); await flush(); assert.equal(turns, 1); }
  } finally { await next?.stop(); await old.stop(); }
});

test("Feishu stopped webhook refuses message admission before parsing or scheduling", async () => {
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  const handle = await channel.start({ gateway: {} as any }); await handle.stop();
  const res = response(); await channel.handleWebhook({} as any, res as any, JSON.stringify({ chatId: "chat", text: "new", eventId: "after-stop" }));
  assert.equal(res.statusCode, 503);
});

test("Feishu retired stop handle cannot release replacement socket and repeated stop shares failure", async () => {
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  const old = await channel.start({ gateway: {} as any }); await old.stop();
  const next = await channel.start({ gateway: {} as any }); let releases = 0; const original = new Error("original socket release failure");
  (channel as any).wsClient = { async stop() { releases++; throw original; } };
  await old.stop(); assert.equal(releases, 0);
  const first = next.stop(); const second = next.stop();
  await assert.rejects(first, error => error === original); await assert.rejects(second, error => error === original);
  assert.equal(first, second); assert.equal(releases, 1);
});
