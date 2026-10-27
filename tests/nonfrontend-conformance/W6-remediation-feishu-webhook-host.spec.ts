import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";
import { startPilotDeckServer } from "../../src/cli/pilotdeckServer.js";

function fallbackChannel(loadFails: boolean) {
  let releases = 0;
  const sdk = { WSClient: class { async start() { throw new Error("controlled SDK startup failure"); } async stop() { releases++; } },
    EventDispatcher: class { register(callbacks: unknown) { return callbacks; } } };
  const url = new URL("../../src/adapters/channel/feishu/FeishuChannel.ts", import.meta.url);
  const nativeRequire = createRequire(url);
  const source = ts.transpileModule(readFileSync(url, "utf8"), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  const exports: any = {};
  vm.runInNewContext(source, { exports, require(name: string) {
    if (name !== "@larksuiteoapi/node-sdk") return nativeRequire(name);
    if (loadFails) throw new Error("controlled SDK unavailable");
    return sdk;
  }, setTimeout, clearTimeout, console, Date, Buffer, URL, AbortController, AbortSignal });
  return { channel: new exports.FeishuChannel({ connectionMode: "stream", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } }) as FeishuChannel,
    releases: () => releases };
}

async function fixture(t: test.TestContext) {
  const pilotHome = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "feishu-host-"));
  const turns: string[] = [];
  const server = await startPilotDeckServer({ pilotHome, host: "127.0.0.1", port: 0,
    gateway: { async *submitTurn(input: { message: string }) { turns.push(input.message); } } as any });
  t.after(async () => { try { await server.close(); } finally { await rm(pilotHome, { recursive: true, force: true }); } });
  const post = async (payload: unknown) => {
    const response = await fetch(`${server.url}/feishu/webhook`, { method: "POST", body: JSON.stringify(payload) });
    const body = await response.text();
    return { status: response.status, body: response.status === 200 ? JSON.parse(body) : body };
  };
  return { server, turns, post };
}

const tick = () => new Promise<void>(resolve => setTimeout(resolve, 10));
for (const profile of ["webhook", "startup-fallback", "unavailable-sdk-fallback"] as const) {
  test(`Feishu actual HTTP host serves challenge, event deduplication and removal: ${profile}`, { timeout: 10000 }, async t => {
    const f = await fixture(t);
    const fallback = profile === "webhook" ? undefined : fallbackChannel(profile === "unavailable-sdk-fallback");
    const channel = fallback?.channel ?? new FeishuChannel({ connectionMode: "webhook", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } });
    await f.server.hotStartChannel(channel);
    assert.deepEqual(await f.post({ type: "url_verification", challenge: "original-challenge" }), { status: 200, body: { challenge: "original-challenge" } });
    const event = { header: { event_id: "original-event", event_type: "im.message.receive_v1" },
      event: { message: { chat_id: "original-chat", message_type: "text", content: JSON.stringify({ text: "original message" }) } } };
    assert.deepEqual(await f.post(event), { status: 200, body: { ok: true } });
    for (let i = 0; i < 100 && f.turns.length === 0; i++) await tick();
    assert.deepEqual(f.turns, ["original message"]);
    assert.deepEqual(await f.post(event), { status: 200, body: { ok: true, deduped: true } });
    await tick(); assert.deepEqual(f.turns, ["original message"]);
    if (fallback) assert.equal(fallback.releases(), profile === "startup-fallback" ? 1 : 0);
    await f.server.reconcileChannels({ channels: [], managedChannelKeys: ["feishu"] });
    assert.equal((await f.post(event)).status, 404);
    assert.deepEqual(f.turns, ["original message"]);
  });
}

for (const token of [undefined, "wrong-token"]) test(`Feishu configured verification token rejects unverified challenge: ${token}`, { timeout: 10000 }, async t => {
  const f = await fixture(t);
  await f.server.hotStartChannel(new FeishuChannel({ connectionMode: "webhook", verifyToken: "expected-token", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } }));
  const challenge = await f.post({ type: "url_verification", challenge: "unverified", token });
  assert.equal(challenge.body.challenge, undefined, "unverified challenge must not be echoed");
});

for (const token of [undefined, "wrong-token"]) for (const profile of ["direct", "v2", "v1"]) {
  test(`Feishu configured verification token rejects unverified message: ${profile}/${token}`, { timeout: 10000 }, async t => {
    const f = await fixture(t);
    await f.server.hotStartChannel(new FeishuChannel({ connectionMode: "webhook", verifyToken: "expected-token", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } }));
    const shapes: Record<string, unknown> = {
      direct: { chatId: "chat", text: "unverified direct", eventId: "direct", token },
      v2: { header: { token, event_id: "v2", event_type: "im.message.receive_v1" }, event: { message: { chat_id: "chat", message_type: "text", content: '{"text":"unverified v2"}' } } },
      v1: { token, uuid: "v1", event: { chat_id: "chat", text: "unverified v1" } },
    };
    assert.deepEqual(await f.post(shapes[profile]), { status: 200, body: { ok: true } });
    await tick(); assert.deepEqual(f.turns, []);
  });
}

test("Feishu actual HTTP host accepts matching configured verification token", { timeout: 10000 }, async t => {
  const f = await fixture(t);
  await f.server.hotStartChannel(new FeishuChannel({ connectionMode: "webhook", verifyToken: "expected-token", send: async () => {}, liveReplyOptions: { turnTimeoutMs: 0 } }));
  await tick(); assert.deepEqual(f.turns, []);
  assert.deepEqual(await f.post({ type: "url_verification", challenge: "verified", token: "expected-token" }), { status: 200, body: { challenge: "verified" } });
  assert.deepEqual(await f.post({ header: { token: "expected-token", event_id: "verified", event_type: "im.message.receive_v1" },
    event: { message: { chat_id: "chat", message_type: "text", content: '{"text":"verified message"}' } } }), { status: 200, body: { ok: true } });
  for (let i = 0; i < 100 && f.turns.length === 0; i++) await tick();
  assert.deepEqual(f.turns, ["verified message"]);
});
