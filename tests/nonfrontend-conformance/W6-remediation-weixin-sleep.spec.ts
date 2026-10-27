import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { WeixinChannel } from "../../src/adapters/channel/weixin/WeixinChannel.js";

function fixture(t: test.TestContext) {
  const timers = new Set<any>();
  t.mock.method(globalThis, "setTimeout", ((callback: () => void) => { const timer = { callback }; timers.add(timer); return timer; }) as any);
  t.mock.method(globalThis, "clearTimeout", ((timer: any) => { timers.delete(timer); }) as any);
  const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json" });
  const controller = (channel as any).loopAbort as AbortController;
  return { channel, controller, timers };
}

test("Weixin retry sleep releases abort listener on every natural timeout", async t => {
  const f = fixture(t);
  for (let index = 0; index < 12; index++) {
    const pending = (f.channel as any).sleep(3000);
    assert.equal(getEventListeners(f.controller.signal, "abort").length, 1);
    const timer = [...f.timers][0]; f.timers.delete(timer); timer.callback(); await pending;
    assert.equal(getEventListeners(f.controller.signal, "abort").length, 0, "completed sleep must retire original abort listener");
  }
});

test("Weixin retry sleep observes already aborted signal without retaining a timer", async t => {
  const f = fixture(t); f.controller.abort();
  let settled = false; const pending = (f.channel as any).sleep(3000).then(() => { settled = true; });
  try { await Promise.resolve(); assert.equal(settled, true); assert.equal(f.timers.size, 0); assert.equal(getEventListeners(f.controller.signal, "abort").length, 0); }
  finally { for (const timer of f.timers) timer.callback(); await pending; }
});

test("Weixin retry sleep cancellation clears exact timer and listener after controller replacement", async t => {
  const f = fixture(t); const pending = (f.channel as any).sleep(3000);
  (f.channel as any).loopAbort = new AbortController(); f.controller.abort(); await pending;
  assert.equal(f.timers.size, 0); assert.equal(getEventListeners(f.controller.signal, "abort").length, 0);
  assert.equal(getEventListeners((f.channel as any).loopAbort.signal, "abort").length, 0);
});
