import assert from "node:assert/strict";
import test from "node:test";
import { BlueBubblesChannel } from "../../src/adapters/channel/bluebubbles/BlueBubblesChannel.js";
import { ImPermissionHelper } from "../../src/adapters/channel/protocol/ImPermissionHelper.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const row = { guid: "original-message", chatGuid: "original-chat", text: "original prompt", dateCreated: Date.now() };

for (const restart of [false, true]) test(`BlueBubbles retired poll body cannot dispatch a turn after stop, restart=${restart}`, async t => {
  const body = deferred<any>(); const entered = deferred<void>(); let requests = 0; let turns = 0; let sends = 0;
  t.mock.method(globalThis, "setInterval", () => ({}) as any); t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: any) => {
    if (options?.method === "POST") { sends++; return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as any; }
    requests++; if (requests > 1) return { ok: true, json: async () => [] } as any;
    return { ok: true, json: async () => { entered.resolve(); return body.promise; } } as any;
  });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const deps = { gateway: { async *submitTurn() { turns++; yield { type: "assistant_text_delta", text: "answer" }; } } as any,
    logger: { info() {}, warn() {}, error() {} } };
  const first = await channel.start(deps); await entered.promise; const stopping = first.stop();
  const next = restart ? await channel.start(deps) : undefined;
  try {
    body.resolve([row]); await flush(); await flush();
    assert.equal(turns, 0, "retired body must not admit business after stop/restart"); assert.equal(sends, 0);
  } finally { body.resolve([]); await stopping; await next?.stop(); await first.stop(); }
});

test("BlueBubbles retired stop handle cannot stop a restarted channel generation", async t => {
  let poll!: () => void; let requests = 0;
  t.mock.method(globalThis, "setInterval", (callback: any) => { poll = callback; return {} as any; });
  t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async () => { requests++; return { ok: true, json: async () => [] } as any; });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const deps = { gateway: {} as any, logger: { info() {}, warn() {}, error() {} } };
  const first = await channel.start(deps); await first.stop(); const next = await channel.start(deps); await flush();
  try { await first.stop(); const before = requests; poll(); await flush(); assert.equal(requests, before + 1); }
  finally { await next.stop(); }
});

test("BlueBubbles old turn completion cannot send through restarted generation or clear its active chat", async t => {
  let poll!: () => void; let requests = 0; let turns = 0; const sent: string[] = [];
  const firstGate = deferred<void>(); const secondGate = deferred<void>(); const firstEntered = deferred<void>(); const secondEntered = deferred<void>();
  t.mock.method(globalThis, "setInterval", (callback: any) => { poll = callback; return {} as any; });
  t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: any) => {
    if (options?.method === "POST") { sent.push(JSON.parse(options.body).message); return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as any; }
    return { ok: true, json: async () => ++requests > 2 ? [] : [{ ...row, guid: `message-${requests}` }] } as any;
  });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const deps = { gateway: { async *submitTurn() {
    const turn = ++turns;
    if (turn === 1) { firstEntered.resolve(); await firstGate.promise; }
    if (turn === 2) { secondEntered.resolve(); await secondGate.promise; }
    yield { type: "assistant_text_delta", text: `answer-${turn}` };
  } } as any, logger: { info() {}, warn() {}, error() {} } };
  const first = await channel.start(deps); await firstEntered.promise; const stopping = first.stop();
  const next = await channel.start(deps); await secondEntered.promise;
  try {
    firstGate.resolve(); await flush(); await flush(); assert.deepEqual(sent, []);
    poll(); await flush(); assert.equal(turns, 2, "old finally must not clear current active-chat marker");
    secondGate.resolve(); await flush(); await flush(); assert.deepEqual(sent, ["answer-2"]);
  } finally { firstGate.resolve(); secondGate.resolve(); await stopping; await next.stop(); }
});

test("BlueBubbles stop aborts an admitted original reply and retires its completion", async t => {
  const sending = deferred<void>(); let signal: AbortSignal | undefined; let posts = 0;
  t.mock.method(globalThis, "setInterval", () => ({}) as any); t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: any) => {
    if (options?.method !== "POST") return { ok: true, json: async () => [row] } as any;
    posts++; signal = options.signal; sending.resolve();
    return await new Promise((_resolve, reject) => signal!.addEventListener("abort", () => reject(new Error("original send aborted")), { once: true }));
  });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const handle = await channel.start({ gateway: { async *submitTurn() { yield { type: "assistant_text_delta", text: "answer" }; } } as any,
    logger: { info() {}, warn() {}, error() {} } });
  await sending.promise; await handle.stop(); await flush();
  assert.equal(signal?.aborted, true); assert.equal(posts, 1);
});

test("BlueBubbles restart cannot route new text into a retired permission wait", async t => {
  const firstGate = deferred<void>(); const captured = deferred<void>(); let turns = 0; let answers = 0; let requests = 0;
  t.mock.method(globalThis, "setInterval", () => ({}) as any); t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: any) => {
    if (options?.method === "POST") { captured.resolve(); return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as any; }
    return { ok: true, json: async () => [{ ...row, guid: `message-${++requests}` }] } as any;
  });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const deps = { gateway: { async *submitTurn() {
    if (++turns === 1) {
      yield { type: "permission_request", requestId: "old", toolName: "read_file", payload: {} };
      await firstGate.promise;
    }
  }, async respondPermission() { answers++; return {}; } } as any, logger: { info() {}, warn() {}, error() {} } };
  const first = await channel.start(deps); await captured.promise; const stopping = first.stop();
  const next = await channel.start(deps);
  try { await flush(); await flush(); assert.equal(turns, 2); assert.equal(answers, 0); }
  finally { firstGate.resolve(); await stopping; await next.stop(); await flush(); }
});

test("BlueBubbles overlapping polls retain ordinary messages queued behind the same active chat", async t => {
  let poll!: () => void; let requests = 0; const messages: string[] = []; const gate = deferred<void>(); const entered = deferred<void>();
  t.mock.method(globalThis, "setInterval", (callback: any) => { poll = callback; return {} as any; });
  t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: any) => {
    if (options?.method === "POST") return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as any;
    const ordinal = ++requests;
    return { ok: true, json: async () => [{ ...row, guid: `message-${ordinal}`, text: `prompt-${ordinal}` }] } as any;
  });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const handle = await channel.start({ gateway: { async *submitTurn(input: any) {
    messages.push(input.message); if (messages.length === 1) { entered.resolve(); await gate.promise; }
  } } as any, logger: { info() {}, warn() {}, error() {} } });
  try {
    await entered.promise; poll(); poll(); await flush();
    assert.equal(requests, 3, "polling must remain available for replies to active waits");
    gate.resolve(); await flush(); await flush(); await flush();
    assert.deepEqual(messages, ["prompt-1", "prompt-2", "prompt-3"]);
  } finally { gate.resolve(); await handle.stop(); }
});

test("BlueBubbles concurrent poll still delivers permission reply while its original turn waits", async t => {
  let poll!: () => void; let polls = 0; let turns = 0; let answers = 0;
  const waiting = deferred<void>(); const answered = deferred<void>(); const completed = deferred<void>();
  const confirm = ImPermissionHelper.prototype.confirmInitialPrompt;
  t.mock.method(ImPermissionHelper.prototype, "confirmInitialPrompt", function (this: ImPermissionHelper, ...args: Parameters<typeof confirm>) {
    confirm.apply(this, args);
    if (args[1] && args[2] === "original-request") waiting.resolve();
  });
  t.mock.method(globalThis, "setInterval", (callback: any) => { poll = callback; return {} as any; });
  t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: any) => {
    if (options?.method === "POST") return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as any;
    return { ok: true, json: async () => [{ ...row, guid: `message-${++polls}`, text: polls === 1 ? "original" : "1" }] } as any;
  });
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const handle = await channel.start({ gateway: { async *submitTurn() {
    turns++; yield { type: "permission_request", requestId: "original-request", toolName: "read_file", payload: {} };
    await answered.promise; completed.resolve();
  }, async permissionDecide(input: any) { assert.equal(input.requestId, "original-request"); answers++; answered.resolve(); return { delivered: true }; } } as any,
    logger: { info() {}, warn() {}, error() {} } });
  try { await waiting.promise; poll(); await flush(); await flush(); assert.equal(answers, 1); assert.equal(turns, 1); await completed.promise; }
  finally { answered.resolve(); await handle.stop(); }
});

test("BlueBubbles stop retires queued ordinary messages without replaying the admitted turn", async t => {
  let poll!: () => void; let polls = 0; let turns = 0; const entered = deferred<void>(); const gate = deferred<void>();
  t.mock.method(globalThis, "setInterval", (callback: any) => { poll = callback; return {} as any; });
  t.mock.method(globalThis, "clearInterval", () => {});
  t.mock.method(globalThis, "fetch", async () => ({ ok: true, json: async () => [{ ...row, guid: `message-${++polls}` }] }) as any);
  const channel = new BlueBubblesChannel({ serverUrl: "http://fixture.invalid", password: "fixture" });
  const handle = await channel.start({ gateway: { async *submitTurn() { turns++; entered.resolve(); await gate.promise; } } as any,
    logger: { info() {}, warn() {}, error() {} } });
  try {
    await entered.promise; poll(); await flush(); const stopping = handle.stop(); gate.resolve(); await stopping; await flush(); await flush();
    assert.equal(turns, 1);
  } finally { gate.resolve(); await handle.stop(); }
});
