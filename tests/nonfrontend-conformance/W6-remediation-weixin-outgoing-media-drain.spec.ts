import assert from "node:assert/strict";
import test from "node:test";
import { WeixinChannel } from "../../src/adapters/channel/weixin/WeixinChannel.js";
import { ImAttachmentDelivery } from "../../src/adapters/channel/protocol/ImAttachmentDelivery.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const attachment = { type: "file", name: "original.txt", content: "b3JpZ2luYWw=" };
function fixture(t: test.TestContext) {
  const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json" });
  t.mock.method(channel as any, "loadCredentials", () => null); t.mock.method(channel as any, "startQrLoginInBackground", () => {});
  return channel;
}

for (const phase of ["prepare", "upload"]) for (const fail of [false, true]) test(`Weixin stop drains outgoing media ${phase}, fail=${fail}`, async t => {
  const channel = fixture(t); const gate = deferred<void>(); const entered = deferred<void>(); let prepares = 0; let uploads = 0; let fallbacks = 0;
  // Preserve original delivery orchestration while replacing IO/crypto boundaries.
  t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => {
    prepares++; if (phase === "prepare") { entered.resolve(); await gate.promise; if (fail) throw new Error("original preparation failure"); }
    return { name: "original.txt", fileType: "file", buffer: Buffer.alloc(0) };
  });
  t.mock.method(channel as any, "uploadAndSendWeixinMedia", async () => { uploads++; if (phase === "upload") { entered.resolve(); await gate.promise; if (fail) throw new Error("original upload failure"); } });
  t.mock.method(channel as any, "sendReply", async () => { fallbacks++; return true; });
  const handle = await channel.start({ gateway: {} as any });
  (channel as any).client = {}; (channel as any).contextTokens.set("chat", "original-token");
  const sending = (channel as any).sendAttachment("chat", attachment); await entered.promise;
  const first = handle.stop(); const second = handle.stop(); let stopped = false; void first.then(() => { stopped = true; });
  try {
    await flush(); assert.equal(stopped, false, "stop must await admitted media orchestration"); assert.equal(first, second);
    assert.equal(await (channel as any).sendAttachment("chat", attachment), false); assert.equal(prepares, 1);
    gate.resolve(); const result = await sending; await first;
    assert.equal(uploads, phase === "upload" ? 1 : 0, "retired preparation cannot enter upload");
    assert.equal(fallbacks, 0, "retired delivery cannot send a fallback");
    assert.equal(result, phase === "upload" && !fail); assert.equal((channel as any).mediaCalls.size, 0);
  } finally { gate.resolve(); await sending; await first; }
});

test("Weixin replacement waits admitted media and current delivery preserves original fallback policy", async t => {
  const channel = fixture(t); const gate = deferred<void>(); const entered = deferred<void>(); let uploads = 0; const fallbacks: string[] = [];
  t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => ({ name: "original.txt", fileType: "file", buffer: Buffer.alloc(0) }));
  t.mock.method(channel as any, "uploadAndSendWeixinMedia", async () => { if (++uploads === 1) { entered.resolve(); await gate.promise; } else if (uploads === 3) throw new Error("current upload failure"); });
  t.mock.method(channel as any, "sendReply", async (_chat: string, text: string) => { fallbacks.push(text); return true; });
  const old = await channel.start({ gateway: {} as any }); (channel as any).client = {}; (channel as any).contextTokens.set("chat", "old-token");
  const sending = (channel as any).sendAttachment("chat", attachment); await entered.promise;
  const replacement = channel.start({ gateway: {} as any }); let started = false; void replacement.then(() => { started = true; }); let next: any;
  try {
    await flush(); assert.equal(started, false); gate.resolve(); await sending; next = await replacement;
    (channel as any).client = {}; (channel as any).contextTokens.set("chat", "new-token");
    assert.equal(await (channel as any).sendAttachment("chat", attachment), true);
    assert.equal(await (channel as any).sendAttachment("chat", attachment), false);
    assert.equal(fallbacks.length, 1); assert.match(fallbacks[0], /original.txt/); await old.stop();
  } finally { gate.resolve(); await sending; next ??= await replacement; await next.stop(); }
});

test("Weixin stop before deferred media preparation refuses IO admission", async t => {
  const channel = fixture(t); let prepares = 0;
  t.mock.method(ImAttachmentDelivery.prototype as any, "prepare", async () => { prepares++; throw new Error("must not prepare stopped media"); });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).client = {}; (channel as any).contextTokens.set("chat", "original");
  const sending = (channel as any).sendAttachment("chat", attachment); const stopping = handle.stop();
  try { assert.equal(await sending, false); await stopping; assert.equal(prepares, 0); }
  finally { await sending; await stopping; }
});
