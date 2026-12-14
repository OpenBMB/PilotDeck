import { EventEmitter } from "node:events";
import type { TestContext } from "node:test";
import type { Gateway } from "../../src/gateway/protocol/types.js";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import type { TextWebSocketConnection } from "../../src/gateway/server/websocket.js";
import { GatewayBrowserClient, type WebRequestFrame, type WebSocketLike } from "../../src/web/client/index.js";

/** Exercise both production protocol endpoints with a local text transport. */
export async function connectBrowserGateway(t: TestContext, gateway: Partial<Gateway>) {
  const server = new EventEmitter();
  const browser = new EventEmitter();
  const requests: WebRequestFrame[] = [];
  const replies: unknown[] = [];
  const close = (code = 1000, reason = "") => {
    server.emit("close");
    browser.emit("close", { code, reason });
  };
  const transport = {
    onMessage: (receive: (text: string) => void) => server.on("message", receive),
    onClose: (handler: () => void) => server.on("close", handler),
    sendText(data: string) {
      replies.push(JSON.parse(data));
      browser.emit("message", { data });
    },
    close,
  };
  new GatewayWsConnection(transport as unknown as TextWebSocketConnection, {
    token: "synthetic", serverVersion: "test",
    gateway: { describeServer: async () => ({ mode: "in_process" }), ...gateway } as Gateway,
  });
  const socket: WebSocketLike = {
    readyState: 1,
    addEventListener: (name, listener) => browser.on(name, listener),
    send(data) {
      const frame = JSON.parse(data);
      if (frame.type === "request") requests.push(frame);
      server.emit("message", data);
    },
    close,
  };
  let id = 0;
  const client = new GatewayBrowserClient({
    url: "ws://gateway.test/ws", token: "synthetic", webSocketFactory: () => socket, newId: () => String(++id),
  });
  t.after(() => client.close());
  queueMicrotask(() => browser.emit("open"));
  const hello = await client.connect();
  return { client, requests, replies, hello };
}
