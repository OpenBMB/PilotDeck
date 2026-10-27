import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";
import { ImAttachmentDelivery } from "../../src/adapters/channel/protocol/ImAttachmentDelivery.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const attachment = { type: "file", name: "original.txt", content: "b3JpZ2luYWw=" };

for (const phase of ["prepare", "upload"]) for (const fail of [false, true]) test(`Feishu stop drains original outgoing media ${phase}, fail=${fail}`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let prepares = 0; let uploads = 0; let fallbacks = 0; let releases = 0;
  t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => {
    prepares++; if (phase === "prepare") { entered.resolve(); await gate.promise; if (fail) throw new Error("original preparation failure"); }
    return { name: "original.txt", fileType: "file", buffer: Buffer.alloc(0) };
  });
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => { fallbacks++; } });
  t.mock.method(channel as any, "uploadAndSendFeishuAttachment", async () => { uploads++; if (phase === "upload") { entered.resolve(); await gate.promise; if (fail) throw new Error("original upload failure"); } });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).wsClient = { async stop() { releases++; } };
  const pending = (channel as any).sendAttachment("chat", attachment); await entered.promise; const closing = handle.stop();
  try {
    await flush(); assert.equal(releases, 0); assert.equal(handle.stop(), closing); assert.equal(await (channel as any).sendAttachment("chat", attachment), false); assert.equal(prepares, 1);
    gate.resolve(); assert.equal(await pending, phase === "upload" && !fail); await closing; assert.equal(releases, 1);
    assert.equal(uploads, phase === "upload" ? 1 : 0); assert.equal(fallbacks, 0);
  } finally { gate.resolve(); await pending; await closing; }
});

test("Three overlapping Feishu starts retain outgoing media and preserve current delivery fallback", async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let uploads = 0; const fallbacks: string[] = [];
  t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => ({ name: "original.txt", fileType: "file", buffer: Buffer.alloc(0) }));
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async message => { fallbacks.push(message.text); } });
  t.mock.method(channel as any, "uploadAndSendFeishuAttachment", async () => { if (++uploads === 1) { entered.resolve(); await gate.promise; } else if (uploads === 3) throw new Error("current upload failure"); });
  const old = await channel.start({ gateway: {} as any }); const pending = (channel as any).sendAttachment("chat", attachment); await entered.promise;
  const middle = channel.start({ gateway: {} as any }); const latest = channel.start({ gateway: {} as any }); let starts = 0; let handles: any[] = [];
  void middle.then(() => { starts++; }); void latest.then(() => { starts++; });
  try {
    await flush(); assert.equal(starts, 0); gate.resolve(); await pending; handles = await Promise.all([middle, latest]);
    assert.equal(await (channel as any).sendAttachment("chat", attachment), true); assert.equal(await (channel as any).sendAttachment("chat", attachment), false);
    assert.equal(fallbacks.length, 1); assert.match(fallbacks[0], /original.txt/); await old.stop(); assert.equal((channel as any).running, true);
  } finally { gate.resolve(); await pending; if (!handles.length) handles = await Promise.all([middle, latest]); for (const handle of handles) await handle.stop(); }
});

test("Feishu synchronous stop seals deferred attachment preparation", async t => {
  let prepares = 0; t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => { prepares++; throw new Error("must not enter IO"); });
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} }); const handle = await channel.start({ gateway: {} as any });
  const pending = (channel as any).sendAttachment("chat", attachment); const closing = handle.stop();
  await pending; await closing; assert.equal(prepares, 0);
});

for (const image of [false, true]) test(`Feishu retired native upload cannot send media message, image=${image}`, async t => {
  const gate = deferred<string>(); const entered = deferred<void>(); let sends = 0;
  t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => ({ name: "original", fileType: image ? "image" : "file", buffer: Buffer.alloc(0) }));
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, image ? "uploadFeishuImage" : "uploadFeishuFile", async () => { entered.resolve(); return gate.promise; });
  t.mock.method(channel as any, "sendRawMessage", async () => { sends++; return "original-message"; });
  const handle = await channel.start({ gateway: {} as any }); const pending = (channel as any).sendAttachment("chat", attachment); await entered.promise; const closing = handle.stop();
  try { gate.resolve("original-key"); await pending; await closing; assert.equal(sends, 0); }
  finally { gate.resolve("original-key"); await pending; await closing; }
});

for (const image of [false, true]) for (const phase of ["token", "request", "body"]) test(`Feishu native upload ${phase} retains original settlement, image=${image}`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let requests = 0; let sends = 0; let releases = 0;
  t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => ({ name: image ? "original.png" : "original.txt", mimeType: image ? "image/png" : "text/plain", fileType: image ? "image" : "file", buffer: Buffer.alloc(0) }));
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "getTenantAccessToken", async () => { if (phase === "token") { entered.resolve(); await gate.promise; } return "controlled-token"; });
  t.mock.method(channel as any, "sendRawMessage", async () => { sends++; return "original-message"; });
  t.mock.method(globalThis, "fetch", async () => {
    requests++; if (phase === "request") { entered.resolve(); await gate.promise; }
    return { ok: true, async json() { if (phase === "body") { entered.resolve(); await gate.promise; } return { code: 0, data: { image_key: "original-key", file_key: "original-key" } }; } } as any;
  });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).wsClient = { async stop() { releases++; } };
  const pending = (channel as any).sendAttachment("chat", attachment); await entered.promise; const closing = handle.stop();
  try { await flush(); assert.equal(releases, 0); gate.resolve(); await pending; await closing; assert.equal(requests, phase === "token" ? 0 : 1); assert.equal(sends, 0); assert.equal(releases, 1); }
  finally { gate.resolve(); await pending; await closing; }
});

test("Feishu attachment continuation retains original chat predicate", async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let current = true; let uploads = 0;
  t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => { entered.resolve(); await gate.promise; return { name: "original.txt", fileType: "file", buffer: Buffer.alloc(0) }; });
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => { assert.fail("retired chat must not send fallback"); } });
  t.mock.method(channel as any, "uploadAndSendFeishuAttachment", async () => { uploads++; });
  const handle = await channel.start({ gateway: {} as any }); const pending = (channel as any).sendAttachment("chat", attachment, () => current); await entered.promise;
  try { current = false; gate.resolve(); assert.equal(await pending, false); assert.equal(uploads, 0); }
  finally { gate.resolve(); await pending; await handle.stop(); }
});

for (const image of [false, true]) for (const failure of ["none", "upload", "send"]) test(`Feishu current native media result preserves actual delivery, image=${image}, failure=${failure}`, async t => {
  const requests: any[] = []; const fallbacks: string[] = [];
  t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => ({ name: image ? "original.png" : "original.txt", fileType: image ? "image" : "file", buffer: Buffer.alloc(0) }));
  const channel = new FeishuChannel({ appId: "controlled", appSecret: "controlled", connectionMode: "webhook", send: async message => { fallbacks.push(message.text); } });
  t.mock.method(channel as any, "getTenantAccessToken", async () => "controlled-token");
  t.mock.method(globalThis, "fetch", async (url: any, init: any) => {
    requests.push({ url: String(url), init }); const upload = !String(url).includes("/messages");
    const failed = failure === (upload ? "upload" : "send");
    return new Response(JSON.stringify({ code: failed ? 1 : 0, data: { image_key: "image-key", file_key: "file-key", message_id: "message" } }));
  });
  const handle = await channel.start({ gateway: {} as any });
  try {
    assert.equal(await (channel as any).sendAttachment("chat", attachment), failure === "none", "refused media send must not report delivery success");
    assert.equal(requests.length, failure === "upload" ? 1 : 2); assert.equal(fallbacks.length, failure === "none" ? 0 : 1);
    if (failure !== "upload") { const body = JSON.parse(requests[1].init.body); assert.equal(body.msg_type, image ? "image" : "file"); assert.deepEqual(JSON.parse(body.content), image ? { image_key: "image-key" } : { file_key: "file-key" }); }
  } finally { await handle.stop(); }
});
