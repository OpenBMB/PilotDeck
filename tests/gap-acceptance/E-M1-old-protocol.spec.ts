import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { WebSocketServer } from "ws";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";

test("real candidate Gateway 1.1 and current 1.2 reject mismatched peers before any business request", { timeout: 30000 }, async () => {
  const oldRoot = "/tmp/pilotdeck-M1-v2026.10.20-source";
  const oldServer = await import(pathToFileURL(join(oldRoot, "src/gateway/server/GatewayWsConnection.ts")).href);
  const oldClient = await import(pathToFileURL(join(oldRoot, "src/gateway/client/GatewayWsClient.ts")).href);
  const facts = [];
  for (const mode of ["current-to-old", "old-to-current", "old-to-old"] as const) {
    const old = mode !== "old-to-current";
    let describes = 0; let business = 0; const wire: unknown[] = []; const closes: unknown[] = [];
    const gateway = { async describeServer() { describes++; return { capabilities: [] }; },
      async listSessions() { business++; return { sessions: [] }; }, async abortTurn() {} } as unknown as Gateway;
    const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    server.on("connection", socket => {
      const channel = { onMessage: (handler: (message: string) => void) => socket.on("message", data => {
        const message = data.toString(); wire.push(JSON.parse(message)); handler(message);
      }), onClose: (handler: () => void) => socket.on("close", handler), sendText: (message: string) => socket.send(message),
      close: (code?: number, reason?: string) => { closes.push({ code, reason }); socket.close(code, reason); } };
      const Server = old ? oldServer.GatewayWsConnection : GatewayWsConnection;
      new Server(channel, { gateway, token: "candidate-test", serverVersion: old ? "v2026.10.20" : "a6f2fbcd8" });
    });
    await once(server, "listening"); const address = server.address(); assert.ok(address && typeof address !== "string");
    const url = `ws://127.0.0.1:${address.port}`;
    const client = mode === "current-to-old" ? new GatewayTransport({ url, token: "candidate-test" })
      : new oldClient.GatewayWsClient({ url, token: "candidate-test" });
    try {
      if (mode === "old-to-old") {
        const hello = await client.connect(); assert.equal(hello.protocolVersion, "1.1");
        await client.request("list_sessions", {});
        assert.equal(describes, 1); assert.equal(business, 1);
      } else {
        await assert.rejects(client.connect(), /protocol_mismatch/);
        assert.equal(describes, 0); assert.equal(business, 0);
        assert.deepEqual(closes, [{ code: 4001, reason: "protocol_mismatch" }]);
        assert.equal(wire.length, 1);
      }
      facts.push({ mode, wire, closes, describes, business });
    } finally {
      client.close(); for (const socket of server.clients) socket.terminate();
      await new Promise<void>(done => server.close(() => done()));
    }
  }
  await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, "E-M1-old-protocol.json"), JSON.stringify({
    candidate: "96226d85f8a21e9095427085e431488f3cdaed39", current: "a6f2fbcd8", facts,
    boundary: "real archived server/client code over localhost WS; stub business owner, no model; mismatch rejection is not cross-version feature compatibility" }, null, 2));
});
