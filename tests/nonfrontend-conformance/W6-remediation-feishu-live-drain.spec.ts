import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const options = { isFinal: true };

for (const kind of ["post", "edit-post", "edit-text"]) for (const phase of ["token", "request", "body"]) test(`Feishu stop drains original live ${kind} ${phase} and seals late admission`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); const requests: any[] = []; let releases = 0;
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook" });
  t.mock.method(channel as any, "getTenantAccessToken", async () => { if (phase === "token") { entered.resolve(); await gate.promise; } return "controlled-token"; });
  t.mock.method(globalThis, "fetch", async (url: any, init: any) => {
    requests.push({ url, init }); if (phase === "request") { entered.resolve(); await gate.promise; }
    return { ok: true, async json() { if (phase === "body") { entered.resolve(); await gate.promise; } return { code: 0, data: { message_id: "original-message" } }; } } as any;
  });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).wsClient = { async stop() { releases++; } };
  const invoke = () => kind === "post" ? (channel as any).sendPostMessage("chat", "original", options)
    : kind === "edit-post" ? (channel as any).editPostMessage("original-message", "original", options)
    : (channel as any).editTextMessage("original-message", "original");
  const pending = invoke(); await entered.promise; const closing = handle.stop();
  try {
    await flush(); assert.equal(releases, 0, "socket must wait original request settlement");
    assert.equal(await invoke(), false); assert.equal(requests.length, phase === "token" ? 0 : 1);
    gate.resolve(); assert.equal(await pending, phase === "token" ? false : kind === "post" ? "original-message" : true); await closing; assert.equal(releases, 1);
    assert.equal(requests.length, phase === "token" ? 0 : 1);
  } finally { gate.resolve(); await pending; await closing; }
});

for (const kind of ["post", "edit-post", "edit-text"]) test(`Feishu stop waits rejected live ${kind} without retry`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let requests = 0; let releases = 0;
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook" });
  t.mock.method(channel as any, "getTenantAccessToken", async () => "controlled-token");
  t.mock.method(globalThis, "fetch", async () => { requests++; entered.resolve(); await gate.promise; throw new Error("original live request failure"); });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).wsClient = { async stop() { releases++; } };
  const pending = kind === "post" ? (channel as any).sendPostMessage("chat", "original", options)
    : kind === "edit-post" ? (channel as any).editPostMessage("original-message", "original", options)
    : (channel as any).editTextMessage("original-message", "original");
  await entered.promise; const closing = handle.stop();
  try { await flush(); assert.equal(releases, 0); gate.resolve(); assert.equal(await pending, false); await closing; assert.equal(releases, 1); assert.equal(requests, 1); }
  finally { gate.resolve(); await pending; await closing; }
});

for (const edit of [false, true]) test(`Feishu retired live failure cannot fallback through replacement, edit=${edit}`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let fallbacks = 0; const liveHandle = { messageId: "original-message", livePost: true };
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook", send: async () => { fallbacks++; } });
  t.mock.method(channel as any, edit ? "editPostMessage" : "sendPostMessage", async () => { entered.resolve(); await gate.promise; return false; });
  t.mock.method(channel as any, "editTextMessage", async () => { fallbacks++; return true; });
  const old = await channel.start({ gateway: {} as any });
  const pending = edit ? (channel as any).editLiveMessage(liveHandle, "original", options) : (channel as any).sendLiveMessage({ chatId: "chat", text: "original" }, options);
  await entered.promise; const middle = channel.start({ gateway: {} as any }); const latest = channel.start({ gateway: {} as any }); let starts = 0; let handles: any[] = [];
  void middle.then(() => { starts++; }); void latest.then(() => { starts++; });
  try {
    await flush(); assert.equal(starts, 0, "replacement must await admitted live orchestration"); gate.resolve(); assert.equal(await pending, false);
    handles = await Promise.all([middle, latest]); assert.equal(fallbacks, 0); assert.equal(liveHandle.livePost, true); await old.stop(); assert.equal((channel as any).running, true);
  } finally { gate.resolve(); await pending; if (!handles.length) handles = await Promise.all([middle, latest]); for (const handle of handles) await handle.stop(); }
});

test("Feishu current live post failure retains text fallback and handle mode", async t => {
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook" }); let sends = 0; let edits = 0;
  t.mock.method(channel as any, "sendPostMessage", async () => false); t.mock.method(channel as any, "editPostMessage", async () => false);
  t.mock.method(channel as any, "sendTextMessage", async () => { sends++; return "fallback-message"; }); t.mock.method(channel as any, "editTextMessage", async () => { edits++; return true; });
  const handle = await channel.start({ gateway: {} as any }); const liveHandle = { messageId: "original-message", livePost: true };
  try {
    assert.deepEqual(await (channel as any).sendLiveMessage({ chatId: "chat", text: "original" }, options), { messageId: "fallback-message", livePost: false });
    assert.equal(await (channel as any).editLiveMessage(liveHandle, "original", options), true); assert.equal(liveHandle.livePost, false); assert.equal(sends, 1); assert.equal(edits, 1);
  } finally { await handle.stop(); }
});

for (const edit of [false, true]) test(`Feishu live transport retains original chat guard across token wait, edit=${edit}`, async t => {
  const gate = deferred<string>(); const entered = deferred<void>(); let requests = 0; let current = true;
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook" });
  t.mock.method(channel as any, "getTenantAccessToken", async () => { entered.resolve(); return gate.promise; });
  t.mock.method(globalThis, "fetch", async () => { requests++; return new Response(JSON.stringify({ code: 0, data: { message_id: "original" } })); });
  const handle = await channel.start({ gateway: {} as any }); const transport = (channel as any).createLiveReplyTransport("chat", () => current);
  const pending = edit ? transport.edit({ messageId: "original-message", livePost: true }, "original") : transport.send("original"); await entered.promise;
  try { current = false; gate.resolve("controlled-token"); assert.equal(await pending, false); assert.equal(requests, 0, "retired chat must not POST or PUT after token wait"); }
  finally { gate.resolve("controlled-token"); await pending; await handle.stop(); }
});

for (const edit of [false, true]) test(`Feishu live transport retains original chat guard before fallback, edit=${edit}`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let current = true; let fallbacks = 0;
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook", send: async () => { fallbacks++; } });
  t.mock.method(channel as any, edit ? "editPostMessage" : "sendPostMessage", async () => { entered.resolve(); await gate.promise; return false; });
  t.mock.method(channel as any, "editTextMessage", async () => { fallbacks++; return true; });
  const handle = await channel.start({ gateway: {} as any }); const transport = (channel as any).createLiveReplyTransport("chat", () => current);
  const pending = edit ? transport.edit({ messageId: "original-message", livePost: true }, "original") : transport.send("original"); await entered.promise;
  try { current = false; gate.resolve(); assert.equal(await pending, false); assert.equal(fallbacks, 0); }
  finally { gate.resolve(); await pending; await handle.stop(); }
});

test("Feishu live text fallback retains chat guard through its own token wait", async t => {
  const gate = deferred<string>(); const entered = deferred<void>(); let current = true; let requests = 0;
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook" });
  t.mock.method(channel as any, "sendPostMessage", async () => false);
  t.mock.method(channel as any, "getTenantAccessToken", async () => { entered.resolve(); return gate.promise; });
  t.mock.method(globalThis, "fetch", async () => { requests++; return new Response(JSON.stringify({ code: 0 })); });
  const handle = await channel.start({ gateway: {} as any }); const transport = (channel as any).createLiveReplyTransport("chat", () => current);
  const pending = transport.send("original"); await entered.promise;
  try { current = false; gate.resolve("controlled-token"); assert.equal(await pending, false); assert.equal(requests, 0); }
  finally { gate.resolve("controlled-token"); await pending; await handle.stop(); }
});
