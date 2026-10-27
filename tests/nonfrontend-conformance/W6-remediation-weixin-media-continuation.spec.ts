import assert from "node:assert/strict";
import test from "node:test";
import { MessageItemType } from "weixin-ilink";
import { WeixinChannel } from "../../src/adapters/channel/weixin/WeixinChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const image = { type: MessageItemType.IMAGE, image_item: { url: "https://controlled.invalid/image.jpg" } };
const file = { type: MessageItemType.FILE, file_item: { url: "https://controlled.invalid/document.txt", file_name: "document.txt" } };

for (const first of [image, file]) for (const fail of [false, true]) test(`Weixin stopped incoming media refuses next item after admitted save, first=${first.type}, fail=${fail}`, async t => {
  const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json" });
  t.mock.method(channel as any, "loadCredentials", () => null); t.mock.method(channel as any, "startQrLoginInBackground", () => {});
  const gate = deferred<void>(); const entered = deferred<void>(); let saves = 0; let turns = 0;
  // The store is a controlled boundary: no URL fetch, transform, crypto or file write.
  t.mock.method((channel as any).attachmentStore, "saveFromUrl", async () => {
    saves++; if (saves === 1) { entered.resolve(); await gate.promise; if (fail) throw new Error("original save failure"); }
    return { type: "file", path: "/controlled/unopened.txt" };
  });
  t.mock.method(channel as any, "processMessage", async () => { turns++; });
  const handle = await channel.start({ gateway: {} as any });
  const running = (channel as any).dispatchMessage({ from_user_id: "chat", context_token: "original", item_list: [first, file] }); await entered.promise;
  const stopping = handle.stop(); let stopped = false; void stopping.then(() => { stopped = true; });
  try {
    await flush(); assert.equal(stopped, false, "admitted save remains part of preparation drain");
    gate.resolve(); await running; await stopping;
    assert.equal(saves, 1, "retired extraction must not admit another media save"); assert.equal(turns, 0);
  } finally { gate.resolve(); await running; await stopping; }
});

for (const item of [image, file]) test(`Weixin retired incoming transform refuses media processing after stop, type=${item.type}`, async t => {
  const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json" });
  t.mock.method(channel as any, "loadCredentials", () => null); t.mock.method(channel as any, "startQrLoginInBackground", () => {});
  const gate = deferred<void>(); const entered = deferred<void>(); let transforms = 0;
  t.mock.method(channel as any, "decryptWeixinImageOrThrow", (buffer: Buffer) => { transforms++; return buffer; });
  t.mock.method(channel as any, "decryptWeixinFile", (buffer: Buffer) => { transforms++; return buffer; });
  t.mock.method((channel as any).attachmentStore, "saveFromUrl", async (input: any) => { entered.resolve(); await gate.promise; input.transform(Buffer.alloc(0)); return { type: input.type, path: "/controlled/unopened" }; });
  const handle = await channel.start({ gateway: {} as any });
  const running = (channel as any).dispatchMessage({ from_user_id: "chat", item_list: [item] }); await entered.promise;
  const stopping = handle.stop();
  try { gate.resolve(); await running; await stopping; assert.equal(transforms, 0, "retired transform must refuse before media processing"); }
  finally { gate.resolve(); await running; await stopping; }
});

test("Weixin current incoming image/file/text/voice preparation keeps original order and skips unsupported video", async t => {
  const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json" });
  t.mock.method(channel as any, "loadCredentials", () => null); t.mock.method(channel as any, "startQrLoginInBackground", () => {});
  const saved: string[] = []; let turn: any;
  t.mock.method((channel as any).attachmentStore, "saveFromUrl", async (input: any) => { saved.push(input.type); return { type: input.type, path: `/controlled/${input.type}` }; });
  t.mock.method(channel as any, "processMessage", async (_chat: string, _session: string, text: string, _project: unknown, attachments: unknown[]) => { turn = { text, attachments }; });
  const handle = await channel.start({ gateway: {} as any });
  try {
    await (channel as any).dispatchMessage({ from_user_id: "chat", item_list: [image, file,
      { type: MessageItemType.TEXT, text_item: { text: "original" } }, { type: MessageItemType.VOICE, voice_item: { text: "voice" } }, { type: MessageItemType.VIDEO }] });
    assert.deepEqual(saved, ["image", "file"]); assert.deepEqual(turn.attachments.map((value: any) => value.type), ["image", "file"]);
    assert.match(turn.text, /original/); assert.match(turn.text, /voice/); assert.match(turn.text, /Attachment diagnostics/);
  } finally { await handle.stop(); }
});
