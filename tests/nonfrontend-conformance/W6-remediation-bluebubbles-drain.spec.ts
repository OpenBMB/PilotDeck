import assert from "node:assert/strict";
import test from "node:test";
import { BlueBubblesChannel } from "../../src/adapters/channel/bluebubbles/BlueBubblesChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const row = { guid: "drain-message", chatGuid: "drain-chat", text: "prompt", dateCreated: Date.now() };

for (const phase of ["fetch", "body", "turn", "send"] as const) test(`BlueBubbles stop drains admitted ${phase} and shares repeated completion`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let posts = 0; let turns = 0;
  t.mock.method(globalThis, "setInterval", () => ({}) as any); t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: any) => {
    if (options?.method === "POST") {
      posts++; if (phase === "send") { entered.resolve(); await gate.promise; }
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as any;
    }
    if (phase === "fetch") { entered.resolve(); await gate.promise; }
    return { ok: true, json: async () => {
      if (phase === "body") { entered.resolve(); await gate.promise; }
      return [row];
    } } as any;
  });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const handle = await channel.start({ gateway: { async *submitTurn() {
    turns++; if (phase === "turn") { entered.resolve(); await gate.promise; }
    yield { type: "assistant_text_delta", text: "answer" };
  } } as any, logger: { info() {}, warn() {}, error() {} } });
  await entered.promise;
  const first = handle.stop(); const second = handle.stop(); let settled = false;
  void first.then(() => { settled = true; });
  try {
    await flush(); assert.equal(settled, false, "stop must retain admitted work until its actual settlement");
    assert.equal(first, second, "repeated stop owns the same drain completion");
  } finally { gate.resolve(); await first; await second; }
  assert.equal(turns, phase === "fetch" || phase === "body" ? 0 : 1);
  assert.equal(posts, phase === "send" ? 1 : 0);
});

test("BlueBubbles retired handle drains its old work without stopping a restarted generation", async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let polls = 0; let tick!: () => void;
  t.mock.method(globalThis, "setInterval", (callback: any) => { tick = callback; return {} as any; });
  t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async () => {
    const ordinal = ++polls;
    return { ok: true, json: async () => { if (ordinal === 1) { entered.resolve(); await gate.promise; } return []; } } as any;
  });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const deps = { gateway: {} as any, logger: { info() {}, warn() {}, error() {} } };
  const old = await channel.start(deps); await entered.promise;
  const next = await channel.start(deps); const stopping = old.stop(); let settled = false;
  void stopping.then(() => { settled = true; });
  try {
    await flush(); assert.equal(settled, false); const before = polls; tick(); await flush(); assert.equal(polls, before + 1);
  } finally { gate.resolve(); await stopping; await next.stop(); }
});
