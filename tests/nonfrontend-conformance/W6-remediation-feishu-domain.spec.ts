import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

for (const domainName of ["feishu", "lark"] as const) test(`Feishu ${domainName} REST requests and resource URLs retain selected domain`, async t => {
  const requests: Array<{ url: URL; options: any }> = []; const downloads: any[] = [];
  t.mock.method(globalThis, "fetch", async (url: any, options: any) => {
    requests.push({ url: new URL(url), options });
    return { ok: true, json: async () => String(url).includes("tenant_access_token")
      ? { code: 0, tenant_access_token: "fixture-token", expire: 7200 }
      : { code: 0, data: { message_id: "fixture-message", reaction_id: "fixture-reaction", image_key: "fixture-image", file_key: "fixture-file" } } } as any;
  });
  const channel = new FeishuChannel({ connectionMode: "webhook", domainName, appId: "fixture", appSecret: "fixture" });
  t.mock.method((channel as any).attachmentStore, "saveFromUrl", async (input: any) => { downloads.push(input); return { type: "file" }; });
  const handle = await channel.start({ gateway: {} as any });
  try {
    assert.equal(await (channel as any).sendTextMessage({ chatId: "chat", text: "original" }), "fixture-message");
    assert.equal(await (channel as any).sendPostMessage("chat", "post", { isFinal: true }), "fixture-message");
    assert.equal(await (channel as any).editTextMessage("message", "edit"), true);
    assert.equal(await (channel as any).editPostMessage("message", "edit post", { isFinal: true }), true);
    const reaction = await (channel as any).addReaction("message"); await (channel as any).removeReaction("message", reaction);
    const prepared = { buffer: Buffer.from("fixture"), name: "fixture.txt", fileType: "file", mimeType: "text/plain" };
    assert.equal(await (channel as any).uploadFeishuFile(prepared), "fixture-file");
    assert.equal(await (channel as any).uploadFeishuImage({ ...prepared, fileType: "image", name: "fixture.png", mimeType: "image/png" }), "fixture-image");
    for (const messageType of ["file", "image"]) await (channel as any).extractIncomingAttachments({ chatId: "chat", messageId: "message/id", messageType,
      content: JSON.stringify({ file_key: "file/key", image_key: "image/key", file_name: "fixture.txt" }) });
    const hostname = domainName === "lark" ? "open.larksuite.com" : "open.feishu.cn";
    assert.equal(requests.length, 9); assert.equal(downloads.length, 2);
    for (const request of requests) assert.equal(request.url.hostname, hostname);
    for (const download of downloads) { assert.equal(new URL(download.url).hostname, hostname); assert.equal(download.headers.Authorization, "Bearer fixture-token"); }
    assert.equal(requests[0].url.pathname, "/open-apis/auth/v3/tenant_access_token/internal");
    assert.equal(requests[1].url.searchParams.get("receive_id_type"), "chat_id");
    assert.equal(requests[1].options.headers.Authorization, "Bearer fixture-token");
  } finally { await handle.stop(); }
});
