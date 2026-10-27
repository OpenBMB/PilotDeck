import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
function fixture(options: { gate?: Promise<void>; failStart?: boolean; failStop?: boolean } = {}) {
  const clients: any[] = []; const entered = deferred<void>(); const startupFailure = new Error("original SDK startup failure"); const stopFailure = new Error("original SDK stop failure");
  class WSClient {
    stops = 0; dispatcher: any;
    constructor(readonly config: any) { clients.push(this); }
    async start({ eventDispatcher }: any) {
      this.dispatcher = eventDispatcher;
      if (clients.indexOf(this) === 0) { entered.resolve(); await options.gate; if (options.failStart) throw startupFailure; }
    }
    async stop() { this.stops++; if (options.failStop) throw stopFailure; }
  }
  const sdk = { WSClient, EventDispatcher: class { register(callbacks: any) { return callbacks; } }, Domain: { Lark: "fixture-lark", Feishu: "fixture-feishu" } };
  const url = new URL("../../src/adapters/channel/feishu/FeishuChannel.ts", import.meta.url); const nativeRequire = createRequire(url);
  const source = ts.transpileModule(readFileSync(url, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const exports: any = {};
  vm.runInNewContext(source, { exports, require(name: string) { return name === "@larksuiteoapi/node-sdk" ? sdk : nativeRequire(name); },
    setTimeout, clearTimeout, console, Date, Buffer, URL, AbortController, AbortSignal }, { filename: "original-feishu-channel.cjs" });
  const channel = new exports.FeishuChannel({ connectionMode: "stream", domainName: "lark", appId: "fixture", appSecret: "fixture", send: async () => {} });
  return { channel, clients, entered, startupFailure, stopFailure };
}

for (const failStart of [false, true]) test(`Feishu replacement waits pending SDK startup then releases old client once, startup fails=${failStart}`, async () => {
  const gate = deferred<void>(); const f = fixture({ gate: gate.promise, failStart });
  const first = f.channel.start({ gateway: {} }); await f.entered.promise;
  const next = f.channel.start({ gateway: {} }); let settled = false; void next.then(() => { settled = true; });
  let oldHandle: any; let nextHandle: any;
  try {
    await flush(); assert.equal(settled, false, "replacement must retain old SDK startup before acquiring another client");
    gate.resolve(); oldHandle = await first; nextHandle = await next;
    assert.equal(f.clients.length, 2); assert.equal(f.clients[0].stops, 1); assert.equal(f.clients[1].stops, 0);
    assert.equal(oldHandle.readiness.state, "failed", "retired startup must not advertise readiness");
    assert.equal(nextHandle.readiness.state, "ready"); await oldHandle.stop(); assert.equal(f.clients[1].stops, 0);
  } finally { gate.resolve(); oldHandle ??= await first; nextHandle ??= await next; await oldHandle.stop(); await nextHandle.stop(); }
});

test("Feishu failed SDK startup releases acquired client before webhook fallback", async () => {
  const f = fixture({ failStart: true }); const handle = await f.channel.start({ gateway: {} });
  try { assert.equal(f.clients[0].stops, 1); assert.equal(handle.readiness.state, "ready"); assert.match(handle.readiness.reason, /fallback/); }
  finally { await handle.stop(); }
  assert.equal(f.clients[0].stops, 1);
});

test("Feishu SDK startup rollback retains both original failures", async () => {
  const f = fixture({ failStart: true, failStop: true }); let error: any;
  try { await f.channel.start({ gateway: {} }); } catch (caught) { error = caught; }
  assert.ok(error, "failed rollback cannot become ready fallback");
  assert.deepEqual(Array.from(error.errors ?? []), [f.startupFailure, f.stopFailure]); assert.equal(f.clients[0].stops, 1);
});

test("Feishu successful SDK handle keeps domain, ignores retired dispatcher and shares stop failure", async () => {
  const f = fixture({ failStop: true }); const handle = await f.channel.start({ gateway: {} });
  assert.equal(f.clients[0].config.domain, "fixture-lark");
  const first = handle.stop(); const second = handle.stop(); assert.equal(first, second);
  await assert.rejects(first, error => error === f.stopFailure); await assert.rejects(second, error => error === f.stopFailure);
  assert.equal(f.clients[0].stops, 1);
  f.clients[0].dispatcher["im.message.receive_v1"]({ message: { chat_id: "chat", message_type: "text", content: JSON.stringify({ text: "retired" }), message_id: "retired" } });
  assert.equal(f.channel.inboundBatches.size, 0);
});

test("Feishu three overlapping starts construct only the first and newest SDK clients", async () => {
  const gate = deferred<void>(); const f = fixture({ gate: gate.promise });
  const first = f.channel.start({ gateway: {} }); await f.entered.promise;
  const middle = f.channel.start({ gateway: {} }); const last = f.channel.start({ gateway: {} });
  gate.resolve(); const handles = await Promise.all([first, middle, last]);
  try {
    assert.equal(f.clients.length, 2); assert.equal(f.clients[0].stops, 1);
    assert.equal(handles[0].readiness.state, "failed"); assert.equal(handles[1].readiness.state, "failed"); assert.equal(handles[2].readiness.state, "ready");
    await handles[0].stop(); await handles[1].stop(); assert.equal(f.clients[1].stops, 0);
  } finally { for (const handle of handles) await handle.stop(); }
  assert.equal(f.clients[1].stops, 1);
});

test("Feishu replacement release failure preserves unavailable admission without constructing new SDK", async () => {
  const f = fixture({ failStop: true }); const handle = await f.channel.start({ gateway: {} });
  await assert.rejects(f.channel.start({ gateway: {} }), error => error === f.stopFailure);
  assert.equal(f.clients.length, 1); assert.equal(f.clients[0].stops, 1);
  const response = { status: 0, writeHead(status: number) { this.status = status; }, end() {} };
  await f.channel.handleWebhook({}, response, JSON.stringify({ chatId: "chat", text: "must not enter", eventId: "failed-replacement" }));
  assert.equal(response.status, 503); await handle.stop();
});
