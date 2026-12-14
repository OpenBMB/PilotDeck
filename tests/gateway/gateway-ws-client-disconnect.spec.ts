import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";

import { WebSocketServer, type WebSocket as ServerWebSocket } from "ws";

import { GatewayWsClient } from "../../src/gateway/client/GatewayWsClient.js";

test("GatewayWsClient reports disconnects to existing and late observers", async (t) => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  await once(server, "listening");

  const address = server.address();
  assert.ok(address && typeof address === "object");

  let serverSocket: ServerWebSocket | undefined;
  server.on("connection", (socket) => {
    serverSocket = socket;
    socket.once("message", () => {
      socket.send(JSON.stringify({
        type: "hello_ok",
        protocolVersion: "test",
        serverVersion: "test",
        serverInfo: {},
      }));
    });
  });

  const client = new GatewayWsClient({
    url: `ws://127.0.0.1:${address.port}`,
    token: "test-token",
    clientName: "test",
  });
  const disconnected = new Promise<Error>((resolve) => client.onDisconnect(resolve));

  await client.connect();
  assert.ok(serverSocket);
  serverSocket.close();

  const error = await disconnected;
  assert.match(error.message, /Gateway WebSocket closed/);
  assert.throws(
    () => client.request("list_projects", {}),
    /Gateway WebSocket is not connected/,
  );

  let lateError: Error | undefined;
  client.onDisconnect((value) => {
    lateError = value;
  });
  assert.equal(lateError, error);
});

test("GatewayWsClient shares one live connection and coalesces concurrent handshakes", async (t) => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  t.after(() => {
    for (const socket of server.clients) socket.terminate();
    return new Promise<void>((resolve) => server.close(() => resolve()));
  });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  let handshakes = 0;
  server.on("connection", (socket) => {
    socket.once("message", () => {
      handshakes++;
      socket.send(JSON.stringify({ type: "hello_ok", protocolVersion: "test", serverVersion: "test", serverInfo: {} }));
    });
  });
  const client = new GatewayWsClient({ url: `ws://127.0.0.1:${address.port}`, token: "synthetic" });
  const [first, second] = await Promise.all([client.connect(), client.connect()]);
  assert.equal(first, second);
  assert.equal(await client.connect(), first);
  assert.equal(handshakes, 1);
  assert.equal(server.clients.size, 1);
  client.close();
});
