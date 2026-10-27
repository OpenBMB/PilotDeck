import assert from "node:assert/strict";
import test from "node:test";
import { WeixinChannel } from "../../src/adapters/channel/weixin/WeixinChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const credentials = { baseUrl: "https://controlled.invalid", botToken: "fixture-only", accountId: "fixture" };
function fixture(t: test.TestContext) {
  const polls = [deferred<any>(), deferred<any>()]; const extraPoll = deferred<any>(); const entered = [deferred<void>(), deferred<void>()]; let clients = 0;
  const dispatched: unknown[] = []; const statuses: string[] = [];
  const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json", clientFactory() {
    const index = clients++; let count = 0; return { cursor: `cursor-${index}`, async poll() { entered[index].resolve(); return count++ === 0 ? polls[index].promise : extraPoll.promise; },
      async sendTextChunked() { return 1; }, async sendMedia() {}, async getUploadUrl() { return {}; }, async sendTyping() {} };
  } });
  t.mock.method(channel as any, "loadCredentials", () => credentials);
  t.mock.method(channel as any, "saveCredentials", () => {});
  t.mock.method(channel as any, "dispatchMessage", async (msg: unknown) => { dispatched.push(msg); });
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  return { channel, polls, extraPoll, entered, dispatched, statuses, clients: () => clients,
    deps: { gateway: {} as any, reportChannelStatus: (_key: string, value: any) => { statuses.push(value.state); } } as any };
}

test("Weixin stop waits admitted poll and ignores its late messages and error status", async t => {
  const f = fixture(t); const handle = await f.channel.start(f.deps); await f.entered[0].promise;
  const stopping = handle.stop(); let settled = false; void stopping.then(() => { settled = true; });
  try {
    await flush(); assert.equal(settled, false);
    f.polls[0].resolve({ ret: 0, msgs: [{ message_type: 1, from_user_id: "old", context_token: "old" }] });
    await stopping; assert.deepEqual(f.dispatched, []); assert.equal(f.statuses.at(-1), "stopped");
  } finally { f.polls[0].resolve({ ret: 0 }); await stopping; }
});

test("Weixin replacement waits old poll and retired stop handle cannot abort replacement", async t => {
  const f = fixture(t); const old = await f.channel.start(f.deps); await f.entered[0].promise;
  const replacement = f.channel.start(f.deps); let next: any;
  try {
    await flush(); assert.equal(f.clients(), 1); f.polls[0].resolve({ ret: 0 }); next = await replacement;
    await flush(); assert.equal(f.clients(), 2, "replacement must acquire its own client after old poll settles"); await f.entered[1].promise;
    const signal = (f.channel as any).loopAbort.signal;
    await old.stop(); assert.equal(signal.aborted, false, "retired stop cannot cancel current controller");
  } finally { f.polls[0].resolve({ ret: 0 }); next ??= await replacement; const stop = next.stop(); f.extraPoll.resolve({ ret: 0 }); f.polls[1].resolve({ ret: 0 }); await stop; }
});

test("Weixin concurrent stop shares login drain and ignores its late callbacks/result", async t => {
  const gate = deferred<any>(); const entered = deferred<any>(); const reports: any[] = []; let clients = 0; let writes = 0;
  const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json",
    loginWithQR: (async (callbacks: any) => { entered.resolve(callbacks); return gate.promise; }) as any,
    clientFactory() { clients++; throw new Error("retired login cannot acquire client"); } });
  t.mock.method(channel as any, "loadCredentials", () => null); t.mock.method(channel as any, "saveCredentials", () => { writes++; });
  const handle = await channel.start({ gateway: {} as any, reportChannelStatus: (_key: string, report: any) => { reports.push(report); } } as any);
  const callbacks = await entered.promise; const first = handle.stop(); const second = handle.stop();
  let settled = false; void first.then(() => { settled = true; });
  try {
    await flush(); assert.equal(settled, false, "stop must wait for admitted login settlement"); assert.equal(first, second);
    callbacks.onQRCode("controlled-qr"); callbacks.onStatusChange("scanned");
    gate.resolve(credentials); await first; assert.equal(clients, 0); assert.equal(writes, 0);
    assert.equal(reports.filter(report => report.state === "stopped").length, 1);
    assert.equal(reports.some(report => report.qrUrl === "controlled-qr"), false);
  } finally { gate.resolve(credentials); await first; await second; }
});

test("Weixin late expired poll cannot publish expired status after stop admission", async t => {
  const f = fixture(t); const handle = await f.channel.start(f.deps); await f.entered[0].promise;
  const stopping = handle.stop(); f.polls[0].resolve({ errcode: -14 }); await stopping;
  assert.deepEqual(f.statuses, ["connected", "stopped"]);
});

test("Weixin three overlapping starts construct only first and newest clients", async t => {
  const f = fixture(t); const old = await f.channel.start(f.deps); await f.entered[0].promise;
  const middle = f.channel.start(f.deps); const last = f.channel.start(f.deps);
  await flush(); assert.equal(f.clients(), 1); f.polls[0].resolve({ ret: 0 });
  const [retired, next] = await Promise.all([middle, last]);
  try {
    assert.equal(retired.readiness?.state, "failed"); assert.equal(f.clients(), 2); await f.entered[1].promise;
    await retired.stop(); await old.stop(); assert.equal((f.channel as any).loopAbort.signal.aborted, false);
  } finally { const stopping = next.stop(); f.polls[1].resolve({ ret: 0 }); f.extraPoll.resolve({ ret: 0 }); await stopping; }
});

test("Weixin current poll dispatch and shared stop retain original cursor and state", async t => {
  const f = fixture(t); const handle = await f.channel.start(f.deps); await f.entered[0].promise;
  const message = { message_type: 1, from_user_id: "current", context_token: "current-token" };
  f.polls[0].resolve({ ret: 0, msgs: [message] }); await flush(); assert.deepEqual(f.dispatched, [message]);
  const first = handle.stop(); const second = handle.stop(); assert.equal(first, second); f.extraPoll.resolve({ ret: 0 });
  await first; assert.deepEqual(f.statuses, ["connected", "stopped"]);
});
