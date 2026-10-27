import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

for (const image of [false, true]) test(`Feishu retired incoming token cannot admit attachment storage, image=${image}`, async t => {
  const gate = deferred<string>(); const entered = deferred<void>(); let saves = 0; let turns = 0; let releases = 0;
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "getTenantAccessToken", async () => { entered.resolve(); return gate.promise; });
  t.mock.method((channel as any).attachmentStore, "saveFromUrl", async () => { saves++; return { type: "file" }; });
  t.mock.method(channel as any, "processTurn", async () => { turns++; });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).wsClient = { async stop() { releases++; } };
  const pending = (channel as any).processInboundMessages([{ chatId: "chat", text: "original", messageId: "original-message", messageType: image ? "image" : "file", content: JSON.stringify({ image_key: "original-key", file_key: "original-key" }) }]);
  await entered.promise; const closing = handle.stop();
  try { await flush(); assert.equal(releases, 0); gate.resolve("controlled-token"); await pending; await closing; assert.equal(saves, 0); assert.equal(turns, 0); assert.equal(releases, 1); }
  finally { gate.resolve("controlled-token"); await pending; await closing; }
});

for (const fail of [false, true]) test(`Feishu admitted incoming storage still drains actual settlement, fail=${fail}`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let saves = 0; let releases = 0;
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "getTenantAccessToken", async () => "controlled-token");
  t.mock.method((channel as any).attachmentStore, "saveFromUrl", async () => { saves++; entered.resolve(); await gate.promise; if (fail) throw new Error("original save failure"); return { type: "file" }; });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).wsClient = { async stop() { releases++; } };
  const pending = (channel as any).processInboundMessages([{ chatId: "chat", text: "original", messageId: "original-message", messageType: "file", content: JSON.stringify({ file_key: "original-key" }) }]);
  await entered.promise; const closing = handle.stop();
  try { await flush(); assert.equal(releases, 0); gate.resolve(); await pending; await closing; assert.equal(saves, 1); assert.equal(releases, 1); }
  finally { gate.resolve(); await pending; await closing; }
});
