import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const input = [{ chatId: "chat", text: "original", eventId: "original", messageId: "original-message" }];

for (const phase of ["POST", "DELETE"]) for (const fail of [false, true]) test(`Feishu stop drains physical reaction ${phase}, fail=${fail}`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); const methods: string[] = []; let releases = 0; let turns = 0;
  t.mock.method(globalThis, "fetch", async (url: any, init: any) => {
    assert.match(String(url), /original-message\/reactions/); methods.push(init.method);
    if (init.method === phase) { entered.resolve(); await gate.promise; if (fail) throw new Error(`original ${phase} failure`); }
    return new Response(JSON.stringify({ code: 0, data: { reaction_id: "original-reaction" } }));
  });
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } });
  t.mock.method(channel as any, "getTenantAccessToken", async () => "controlled-token");
  const handle = await channel.start({ gateway: { async *submitTurn() { turns++; } } as any });
  (channel as any).wsClient = { async stop() { releases++; } };
  const running = (channel as any).processInboundMessages(input); await entered.promise;
  const closing = handle.stop(); let closed = false; void closing.then(() => { closed = true; });
  try {
    await flush(); assert.equal(closed, false, "stop must await original physical reaction request"); assert.equal(releases, 0); assert.equal(handle.stop(), closing);
    gate.resolve(); await running; await closing; assert.equal(releases, 1);
    assert.equal(turns, phase === "POST" ? 0 : 1);
    assert.deepEqual(methods, phase === "POST" && fail ? ["POST"] : ["POST", "DELETE"]);
  } finally { gate.resolve(); await running; await closing; }
});

test("Three overlapping Feishu starts cannot bypass original reaction cleanup", async t => {
  const gate = deferred<string>(); const entered = deferred<void>(); let removed = 0;
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "addReaction", async () => { entered.resolve(); return gate.promise; });
  t.mock.method(channel as any, "removeReaction", async (messageId: string, reactionId: string) => { assert.equal(messageId, "original-message"); assert.equal(reactionId, "original-reaction"); removed++; });
  const old = await channel.start({ gateway: { async *submitTurn() { assert.fail("retired turn must not submit"); } } as any });
  const running = (channel as any).processInboundMessages(input); await entered.promise;
  const middle = channel.start({ gateway: {} as any }); const latest = channel.start({ gateway: {} as any }); let starts = 0; let handles: any[] = [];
  void middle.then(() => { starts++; }); void latest.then(() => { starts++; });
  try {
    await flush(); assert.equal(starts, 0, "every replacement must await original reaction lease");
    gate.resolve("original-reaction"); await running; handles = await Promise.all([middle, latest]); assert.equal(removed, 1);
    assert.equal(handles[0].readiness.state, "failed"); assert.equal(handles[1].readiness.state, "ready"); await old.stop(); assert.equal((channel as any).running, true);
  } finally { gate.resolve("original-reaction"); await running; if (!handles.length) handles = await Promise.all([middle, latest]); for (const handle of handles) await handle.stop(); }
});

test("Feishu stop releases original reaction while Gateway business stream remains held", async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); const removed: string[][] = [];
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } });
  t.mock.method(channel as any, "addReaction", async () => "original-reaction");
  t.mock.method(channel as any, "removeReaction", async (...args: string[]) => { removed.push(args); });
  const handle = await channel.start({ gateway: { async *submitTurn() { entered.resolve(); await gate.promise; } } as any });
  const running = (channel as any).processInboundMessages(input); await entered.promise;
  try { await handle.stop(); assert.deepEqual(removed, [["original-message", "original-reaction"]]); gate.resolve(); await running; assert.equal(removed.length, 1); }
  finally { gate.resolve(); await running; await handle.stop(); }
});

test("Feishu synchronous stop seals deferred reaction acquisition", async t => {
  let reactions = 0;
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "addReaction", async () => { reactions++; });
  const handle = await channel.start({ gateway: {} as any }); const state = (channel as any).chatState;
  const turn = { generation: state.generation("chat"), sessionKey: "feishu:chat", message: "original", attachments: [], messageId: "original-message" };
  const running = (channel as any).processTurn("chat", turn); const closing = handle.stop();
  await running; await closing; assert.equal(reactions, 0, "retired deferred callback must not acquire reaction");
});

test("Feishu retired tenant-token continuation cannot acquire a reaction", async t => {
  const gate = deferred<string>(); const entered = deferred<void>(); let requests = 0;
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "getTenantAccessToken", async () => { entered.resolve(); return gate.promise; });
  t.mock.method(globalThis, "fetch", async () => { requests++; return new Response(JSON.stringify({ code: 0 })); });
  const handle = await channel.start({ gateway: {} as any }); const running = (channel as any).processInboundMessages(input); await entered.promise;
  const closing = handle.stop();
  try { gate.resolve("controlled-token"); await running; await closing; assert.equal(requests, 0, "late token must not admit reaction POST"); }
  finally { gate.resolve("controlled-token"); await running; await closing; }
});
