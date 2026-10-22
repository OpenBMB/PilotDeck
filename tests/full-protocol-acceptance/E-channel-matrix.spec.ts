import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { ApiServerChannel } from "../../src/adapters/channel/api-server/ApiServerChannel.js";
import { WebhookChannel } from "../../src/adapters/channel/webhook/WebhookChannel.js";

const logger = { info() {}, warn() {}, error() {} };
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test("E-CH14 actual API listener authenticates, rejects busy same-session requests and drains response before close", async () => {
  let resolve!: () => void; let entered!: () => void;
  const gate = new Promise<void>(done => { resolve = done; }); const started = new Promise<void>(done => { entered = done; });
  let calls = 0;
  const gateway = { async *submitTurn() { calls++; entered(); await gate; yield { type: "assistant_text_delta", delta: "accepted response" }; } };
  const adapter = new ApiServerChannel({ host: "127.0.0.1", port: 0, apiKey: "local-only" });
  const handle = await adapter.start({ gateway, logger } as never);
  const server = (adapter as any).server; const endpoint = `http://127.0.0.1:${server.address().port}`;
  const send = (authorized = true) => fetch(endpoint + "/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", ...(authorized ? { authorization: "Bearer local-only" } : {}), "x-hermes-session-id": "same" }, body: JSON.stringify({ messages: [{ role: "user", content: "local request" }] }) });
  try {
    assert.equal((await send(false)).status, 401); assert.equal(calls, 0);
    const response = send(); await started;
    assert.equal((await send()).status, 429); assert.equal(calls, 1);
    let stopped = false; const stopping = Promise.resolve(handle.stop()).then(() => { stopped = true; }); await tick(); assert.equal(stopped, false);
    resolve(); assert.equal((await response).status, 200); await stopping;
    await assert.rejects(fetch(endpoint + "/health"));
  } finally { resolve(); await handle.stop(); }
});

test("E-CH15 actual webhook signed delivery deduplicates and stop drains already admitted inbound work", async () => {
  let release!: () => void; let enter!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; }); const started = new Promise<void>(resolve => { enter = resolve; });
  let calls = 0; let completed = false;
  const gateway = { async *submitTurn() { calls++; enter(); await gate; completed = true; yield { type: "assistant_text_delta", delta: "finished" }; } };
  const adapter = new WebhookChannel({ host: "127.0.0.1", port: 0, secret: "local-signing", routes: { acceptance: { deliver: "log" } } });
  const handle = await adapter.start({ gateway, logger } as never);
  const endpoint = `http://127.0.0.1:${(adapter as any).server.address().port}`;
  const body = JSON.stringify({ text: "acceptance inbound" });
  const signature = "sha256=" + createHmac("sha256", "local-signing").update(body).digest("hex");
  const send = (signed: boolean) => fetch(endpoint + "/webhooks/acceptance", { method: "POST", headers: { "content-type": "application/json", "x-delivery-id": "one", ...(signed ? { "x-hub-signature-256": signature } : {}) }, body });
  try {
    assert.equal((await send(false)).status, 401); assert.equal(calls, 0);
    assert.equal((await send(true)).status, 200); await started;
    assert.equal((await (await send(true)).json()).status, "duplicate"); assert.equal(calls, 1);
    let stopped = false; const stopping = Promise.resolve(handle.stop()).then(() => { stopped = true; });
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(stopped, false, "stop must await the Gateway operation accepted before the HTTP acknowledgement");
    release(); await stopping; assert.equal(completed, true);
  } finally { release(); await tick(); await handle.stop(); }
});
