import assert from "node:assert/strict";
import { request } from "node:http";
import test from "node:test";
import { startGatewayUserDialogStoreHttpServer } from "../../src/gateway/user-dialog/HttpGatewayUserDialogStore.js";

for (const disconnect of [false, true]) for (const fails of [false, true]) test(`dialog HTTP server close drains admitted store operation, disconnect=${disconnect}, fails=${fails}`, async () => {
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  let entered!: () => void; const admitted = new Promise<void>(resolve => { entered = resolve; }); let calls = 0; let ended = false;
  const server = await startGatewayUserDialogStoreHttpServer({ authorizationToken: "fixture", store: {
    ...Object.fromEntries(["put", "remove", "clear", "listLive", "claimLive", "releaseLive", "submitLiveAnswer", "takeLiveAnswer",
      "claimLiveOwner", "renewLiveOwner", "releaseLiveOwner"].map(method => [method, async () => { assert.fail(`unexpected ${method}`); }])),
    async list() { calls++; entered(); await gate; ended = true; if (fails) throw new Error("original store failure"); return []; },
  } as any });
  const client = request(new URL("list", server.url), { method: "POST", headers: { authorization: "Bearer fixture", "content-type": "application/json" } });
  client.on("error", () => {});
  client.end(JSON.stringify({ version: 1, key: { projectRoot: "/fixture", pilotHome: "/fixture", sessionId: "session" } }));
  let closing: Promise<void> | undefined;
  try {
    await admitted;
    let result: Promise<{ status?: number; text: string }> | undefined;
    if (disconnect) {
      const disconnected = new Promise<void>(resolve => client.once("close", resolve)); client.destroy(); await disconnected;
    } else {
      result = new Promise(resolve => client.once("response", response => {
        let text = ""; response.on("data", chunk => { text += chunk; });
        response.on("end", () => resolve({ status: response.statusCode, text }));
      }));
    }
    closing = server.close(); let closed = false; closing.then(() => { closed = true; });
    assert.equal(server.close(), closing, "concurrent close shares completion");
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false, "socket exit cannot substitute for admitted handler settlement");
    assert.equal(ended, false); release(); await closing; assert.equal(ended, true); assert.equal(calls, 1);
    if (result) {
      const response = await result; assert.equal(response.status, fails ? 500 : 200);
      if (fails) assert.equal(JSON.parse(response.text).message, "original store failure");
      else assert.deepEqual(JSON.parse(response.text).result, []);
    }
    await server.close();
  } finally { release(); client.destroy(); await closing?.catch(() => {}); if (!closing) await server.close(); }
});
