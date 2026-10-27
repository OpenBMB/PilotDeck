import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { qrScanForWeComBotInfo } from "../../src/cli/commands/gatewaySetup.js";

for (const stage of ["generation headers", "generation body", "query body"] as const) {
  test(`setup QR total timeout aborts original local ${stage} wait`, async () => {
    const sockets = new Set<import("node:net").Socket>();
    let requests = 0; let aborted = 0; let unblocked = false;
    const server = createServer((request, response) => {
      requests++;
      const generation = request.url?.startsWith("/generate");
      if (generation && stage === "query body") {
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify({ data: { scode: "original", auth_url: "http://local.invalid/qr" } }));
        return;
      }
      if (stage !== "generation headers") { response.setHeader("Content-Type", "application/json"); response.write('{"data":'); }
      const fallback = setTimeout(() => {
        unblocked = true;
        response.end(stage === "generation headers" ? '{}' : '{} }');
      }, 500);
      response.on("close", () => { clearTimeout(fallback); });
    });
    server.on("connection", socket => { sockets.add(socket); socket.on("close", () => sockets.delete(socket)); });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address() as import("node:net").AddressInfo;
    try {
      const result = await qrScanForWeComBotInfo({ timeoutMs: 150, pollIntervalMs: 1,
        fetchImpl: (url, init) => {
          init?.signal?.addEventListener("abort", () => { aborted++; }, { once: true });
          const path = String(url).includes("generate") ? "generate" : "query";
          return fetch(`http://127.0.0.1:${address.port}/${path}`, init);
        },
      });
      assert.equal(result, null); assert.ok(aborted >= 1, "deadline must abort original fetch/body signal");
      assert.equal(unblocked, false, "timeout completes before server fallback releases the stalled operation");
      assert.equal(requests, stage === "query body" ? 2 : 1);
    } finally { for (const socket of sockets) socket.destroy(); await new Promise<void>(resolve => server.close(() => resolve())); }
  });
}

test("setup QR successful original credentials survive pending polls and cleanup does not abort settled requests", async () => {
  let calls = 0; let aborts = 0;
  const result = await qrScanForWeComBotInfo({ timeoutMs: 1000, pollIntervalMs: 0,
    fetchImpl: async (_url, init) => {
      init?.signal?.addEventListener("abort", () => { aborts++; });
      calls++;
      const data = calls === 1 ? { scode: "original", auth_url: "http://local.invalid/qr" }
        : calls === 2 ? { status: "waiting" } : { status: "success", bot_info: { botid: "original-id", secret: "local-fixture" } };
      return new Response(JSON.stringify({ data }));
    },
  });
  assert.deepEqual(result, { botId: "original-id", secret: "local-fixture" });
  assert.equal(calls, 3); assert.equal(aborts, 0);
});

test("setup QR total timeout interrupts default poll sleep without admitting another request", async () => {
  let calls = 0;
  const result = await qrScanForWeComBotInfo({ timeoutMs: 60, pollIntervalMs: 1000,
    fetchImpl: async () => {
      calls++;
      return new Response(JSON.stringify({ data: calls === 1 ? { scode: "original", auth_url: "http://local.invalid/qr" } : { status: "waiting" } }));
    },
  });
  assert.equal(result, null); assert.equal(calls, 2);
});

test("setup QR successful return retires its original deadline timer", async () => {
  let calls = 0; let aborts = 0;
  const result = await qrScanForWeComBotInfo({ timeoutMs: 30,
    fetchImpl: async (_url, init) => {
      init?.signal?.addEventListener("abort", () => { aborts++; });
      return new Response(JSON.stringify({ data: ++calls === 1 ? { scode: "original", auth_url: "http://local.invalid/qr" }
        : { status: "success", bot_info: { botid: "id", secret: "fixture" } } }));
    },
  });
  assert.deepEqual(result, { botId: "id", secret: "fixture" });
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(aborts, 0); assert.equal(calls, 2);
});
