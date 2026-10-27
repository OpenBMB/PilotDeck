import assert from "node:assert/strict";
import test from "node:test";
import { BlueBubblesChannel } from "../../src/adapters/channel/bluebubbles/BlueBubblesChannel.js";
import { BlueBubblesSessionMapper } from "../../src/adapters/channel/bluebubbles/BlueBubblesSessionMapper.js";

const flush = () => new Promise<void>(resolve => setImmediate(resolve));
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }

for (const lateAdvance of [false, true]) test(`BlueBubbles rewinds concurrent cursor after preadmission failure, late advance=${lateAdvance}`, async t => {
  let tick!: () => void; let polls = 0; let mappings = 0;
  const gate = deferred<void>(); const entered = deferred<void>(); const lateGate = deferred<void>(); const messages: string[] = []; const cursors: number[] = [];
  const timestamp = Math.floor(Date.now() / 1000) + 1;
  const rows = [
    { guid: "first-admitted", chatGuid: "first-chat", text: "first", dateCreated: timestamp },
    { guid: "retry-before-admission", chatGuid: "retry-chat", text: "/new retry", dateCreated: timestamp + 1 },
    { guid: "newer-admitted", chatGuid: "newer-chat", text: "newer", dateCreated: timestamp + 2 },
  ];
  const mapper = new BlueBubblesSessionMapper({ activeByChatId: {} }, () => {
    if (++mappings === 1) throw new Error("original uuid failure after concurrent advance");
    return "retry-session";
  });
  t.mock.method(globalThis, "setInterval", (callback: any) => { tick = callback; return {} as any; });
  t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async (url: any) => {
    const cursor = Number(new URL(url).searchParams.get("after")); cursors.push(cursor);
    const batch = ++polls === 1 ? rows.slice(0, 2) : polls === 2 ? rows.slice(2) : rows.filter(row => row.dateCreated > cursor);
    return { ok: true, json: async () => batch } as any;
  });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture", mapper });
  const handle = await channel.start({ gateway: { async *submitTurn(input: any) {
    messages.push(input.message); if (input.message === "first") { entered.resolve(); await gate.promise; }
    if (lateAdvance && input.message === "newer") await lateGate.promise;
  } } as any, logger: { info() {}, warn() {}, error() {} } });
  try {
    await entered.promise; tick(); await flush(); assert.deepEqual(messages, ["first", "newer"]);
    gate.resolve(); await flush(); await flush(); assert.equal(mappings, 1);
    lateGate.resolve(); await flush(); await flush();
    tick(); await flush(); await flush();
    assert.deepEqual(messages, ["first", "newer", "retry"], "later cursor must not exclude the original unadmitted message");
    assert.ok(cursors[2] <= cursors[0]);
    tick(); await flush(); assert.equal(messages.length, 3, "rewind must not replay admitted original GUIDs");
  } finally { gate.resolve(); lateGate.resolve(); await handle.stop(); }
});

test("BlueBubbles retries the original message after mapper failure before Gateway admission", async t => {
  let tick!: () => void; let mappings = 0; const turns: any[] = [];
  const mapper = new BlueBubblesSessionMapper({ activeByChatId: {} }, () => {
    if (++mappings === 1) throw new Error("original uuid source unavailable");
    return "retry-session";
  });
  t.mock.method(globalThis, "setInterval", (callback: any) => { tick = callback; return {} as any; });
  t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async () => ({ ok: true, json: async () => [
    { guid: "same-original-guid", chatGuid: "chat", text: "/new original prompt", dateCreated: Date.now() },
  ] }) as any);
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture", mapper });
  const handle = await channel.start({ gateway: { async *submitTurn(input: any) { turns.push(input); } } as any,
    logger: { info() {}, warn() {}, error() {} } });
  try {
    await flush(); assert.equal(turns.length, 0); assert.equal(mappings, 1);
    tick(); await flush(); await flush();
    assert.equal(turns.length, 1, "failed preadmission must not permanently mark the original GUID seen");
    assert.equal(turns[0].sessionKey, "bluebubbles:chat=chat:s_retry-session"); assert.equal(turns[0].message, "original prompt");
    tick(); await flush(); assert.equal(turns.length, 1, "successfully admitted original GUID remains deduplicated");
  } finally { await handle.stop(); }
});

test("BlueBubbles does not replay a turn whose Gateway iterator failed after admission", async t => {
  let tick!: () => void; let turns = 0;
  t.mock.method(globalThis, "setInterval", (callback: any) => { tick = callback; return {} as any; });
  t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: any) => options?.method === "POST" ? { ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as any : ({ ok: true, json: async () => [
    { guid: "accepted-original-guid", chatGuid: "chat", text: "original prompt", dateCreated: Date.now() },
  ] }) as any);
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const handle = await channel.start({ gateway: { async *submitTurn() { turns++; throw new Error("original admitted failure"); } } as any,
    logger: { info() {}, warn() {}, error() {} } });
  try { await flush(); tick(); await flush(); assert.equal(turns, 1); }
  finally { await handle.stop(); }
});
