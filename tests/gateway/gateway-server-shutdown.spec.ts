import assert from "node:assert/strict";
import test from "node:test";
import net from "node:net";
import http from "node:http";
import { once } from "node:events";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function bounded<T>(promise: Promise<T>, ms = 1000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Gateway owner close exceeded bound")), ms);
    })]);
  } finally { clearTimeout(timer); }
}

async function rebind(port: number) {
  const listener = net.createServer();
  await new Promise<void>((resolve, reject) => {
    listener.once("error", reject); listener.listen(port, "127.0.0.1", resolve);
  });
  await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
}

for (const bytes of ["", "GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\n"]) {
  test(`Gateway owner closes accepted ${bytes ? "partial-header" : "zero-byte"} TCP without waiting for HTTP timeout`, async () => {
    const server = await startGatewayServer({ gateway: {} as Gateway, port: 0, token: "shutdown" });
    const port = Number(new URL(server.url).port);
    const socket = net.createConnection({ port, host: "127.0.0.1" });
    socket.on("error", () => {});
    await once(socket, "connect");
    socket.resume();
    if (bytes) socket.write(bytes);
    await new Promise(resolve => setImmediate(resolve));
    const closed = new Promise<void>(resolve => socket.once("close", () => resolve()));
    const closing = server.close();
    try {
      await bounded(closing);
      await bounded(closed);
      await rebind(port);
      assert.equal(server.close(), closing, "same original close promise");
    } finally { socket.destroy(); await closing; }
  });
}

test("Gateway owner drains an admitted HTTP request before closing its socket and listener", async () => {
  const entered = deferred(), release = deferred();
  let calls = 0;
  const payload = "original accepted response\n".repeat(8192);
  const server = await startGatewayServer({ gateway: {} as Gateway, port: 0, token: "shutdown",
    async feishuWebhook(_request, response, body) {
      calls++; assert.equal(body, "original request"); entered.resolve(); await release.promise;
      response.writeHead(200, { "content-type": "text/plain", "content-length": Buffer.byteLength(payload) });
      response.end(payload); return true;
    } });
  const port = Number(new URL(server.url).port);
  const request = http.request(`${server.url}/feishu/webhook`, { method: "POST", agent: false });
  const response = new Promise<{ status: number; body: string }>((resolve, reject) => {
    request.on("error", reject);
    request.on("response", incoming => {
      const chunks: Buffer[] = []; incoming.on("data", chunk => chunks.push(chunk));
      incoming.on("error", reject); incoming.on("end", () => resolve({ status: incoming.statusCode!, body: Buffer.concat(chunks).toString() }));
    });
  });
  request.end("original request"); await entered.promise;
  let settled = false;
  const closing = server.close(); void closing.then(() => { settled = true; });
  try {
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(settled, false, "accepted request must retain its drain");
    assert.equal(calls, 1);
    release.resolve();
    assert.deepEqual(await bounded(response, 3000), { status: 200, body: payload });
    await bounded(closing); await rebind(port);
  } finally { release.resolve(); request.destroy(); await closing; }
});

test("Gateway owner retains a parsed request while its body is still arriving", async () => {
  let calls = 0;
  const server = await startGatewayServer({ gateway: {} as Gateway, port: 0, token: "shutdown",
    feishuWebhook(_request, response, body) {
      calls++; assert.equal(body, "original body"); response.end("body drained"); return true;
    } });
  const request = http.request(`${server.url}/feishu/webhook`, { method: "POST", agent: false,
    headers: { expect: "100-continue", "content-length": Buffer.byteLength("original body") } });
  const response = new Promise<string>((resolve, reject) => {
    request.on("error", reject); request.on("response", incoming => {
      let body = ""; incoming.on("data", chunk => { body += chunk; }); incoming.on("error", reject); incoming.on("end", () => resolve(body));
    });
  });
  request.flushHeaders(); await once(request, "continue");
  const closing = server.close(); let settled = false; void closing.then(() => { settled = true; });
  try {
    await new Promise(resolve => setTimeout(resolve, 50)); assert.equal(settled, false); assert.equal(calls, 0);
    request.end("original body"); assert.equal(await bounded(response), "body drained");
    await bounded(closing); assert.equal(calls, 1);
  } finally { request.destroy(); await closing; }
});

test("Gateway owner drains every already-admitted pipelined response on the same connection", async () => {
  const both = deferred(), first = deferred(), second = deferred(); let calls = 0;
  const server = await startGatewayServer({ gateway: {} as Gateway, port: 0, token: "shutdown",
    async feishuWebhook(_request, response, body) {
      if (++calls === 2) both.resolve();
      await (body === "1" ? first.promise : second.promise);
      response.end(`original-${body}`); return true;
    } });
  const port = Number(new URL(server.url).port), socket = net.createConnection({ port, host: "127.0.0.1" });
  socket.on("error", () => {}); await once(socket, "connect");
  let data = ""; socket.on("data", chunk => { data += chunk; });
  const closed = new Promise<void>(resolve => socket.once("close", () => resolve()));
  for (const body of ["1", "2"]) socket.write(`POST /feishu/webhook HTTP/1.1\r\nHost: localhost\r\nContent-Length: 1\r\n\r\n${body}`);
  await both.promise;
  const closing = server.close(); let settled = false; void closing.then(() => { settled = true; });
  try {
    first.resolve(); await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(settled, false); assert.match(data, /original-1/); assert.equal(socket.destroyed, false);
    second.resolve(); await bounded(closing); await bounded(closed);
    assert.equal(calls, 2); assert.match(data, /original-2/); await rebind(port);
  } finally { first.resolve(); second.resolve(); socket.destroy(); await closing; }
});
