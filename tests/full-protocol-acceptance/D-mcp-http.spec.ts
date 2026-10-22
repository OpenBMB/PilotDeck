import assert from "node:assert/strict";
import { createServer, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
import test from "node:test";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";

for (const transportKind of ["streamable_http", "sse"] as const) {
  test(`D-X08 ${transportKind} real SDK normal, preabort and mutation lost reply never redispatch`, async t => {
    const sockets = new Set<Socket>();
    const clients = new Set<Server>();
    const sse = new Map<string, SSEServerTransport>();
    let calls = 0;
    let effects = 0;
    let notifyCancellation!: () => void;
    const cancellationEntered = new Promise<void>(resolve => { notifyCancellation = resolve; });
    const make = (response: ServerResponse) => {
      const peer = new Server({ name: "D-peer", version: "1" }, { capabilities: { tools: {} } });
      clients.add(peer);
      peer.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: ["marker", "mutate", "cancelMutation"].map(name => ({
        name, inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: name === "marker" },
      })) }));
      peer.setRequestHandler(CallToolRequestSchema, async request => {
        calls++;
        if (request.params.name === "cancelMutation") {
          effects++;
          notifyCancellation();
          return new Promise<never>(() => {});
        }
        if (request.params.name === "mutate") {
          effects++;
          setImmediate(() => { response.destroy(); void peer.close(); });
          return new Promise<never>(() => {});
        }
        return { content: [{ type: "text", text: "actual peer" }] };
      });
      return peer;
    };
    const server = createServer(async (request, response) => {
      try {
        const url = new URL(request.url!, "http://localhost");
        if (request.method === "GET" && url.pathname === "/sse") {
          const wire = new SSEServerTransport("/messages", response);
          sse.set(wire.sessionId, wire);
          response.once("close", () => sse.delete(wire.sessionId));
          await make(response).connect(wire);
          return;
        }
        if (request.method !== "POST") { response.writeHead(405).end(); return; }
        const chunks = [];
        for await (const chunk of request) chunks.push(Buffer.from(chunk));
        const body = JSON.parse(Buffer.concat(chunks).toString());
        if (url.pathname === "/messages") {
          const wire = sse.get(url.searchParams.get("sessionId")!);
          if (!wire) { response.writeHead(404).end(); return; }
          await wire.handlePostMessage(request, response, body);
        } else {
          const wire = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
          const peer = make(response);
          await peer.connect(wire);
          await wire.handleRequest(request, response, body);
        }
      } catch { if (!response.headersSent) response.writeHead(500); response.end(); }
    });
    server.on("connection", socket => { sockets.add(socket); socket.once("close", () => sockets.delete(socket)); });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}/${transportKind === "sse" ? "sse" : "mcp"}`;
    const runtime = new McpRuntime([{ id: "wire", transport: transportKind, url: endpoint }]);
    let replacement: McpRuntime | undefined;
    t.after(async () => {
      await runtime.stop();
      await replacement?.stop();
      await Promise.allSettled([...clients].map(peer => peer.close()));
      for (const socket of sockets) socket.destroy();
      await new Promise<void>(resolve => server.close(() => resolve()));
    });
    assert.equal((await runtime.start())[0]?.status, "ready");
    assert.equal((await runtime.listAllTools()).length, 3);
    const result = await runtime.callTool("wire", "marker", {}, { timeoutMs: 500 });
    assert.match(JSON.stringify(result), /actual peer/);
    await assert.rejects(runtime.callTool("wire", "marker", {}, { signal: AbortSignal.abort(), timeoutMs: 500 }));
    assert.equal(calls, 1);
    const controller = new AbortController();
    const pending = runtime.callTool("wire", "cancelMutation", {}, { signal: controller.signal, timeoutMs: 500 });
    const cancelled = assert.rejects(pending, error => {
      assert.equal((error as { outcome?: string }).outcome, "result_unknown");
      return true;
    });
    await cancellationEntered;
    controller.abort(new Error("D cancellation after original mutation effect"));
    await cancelled;
    assert.equal(calls, 2);
    assert.equal(effects, 1);
    await assert.rejects(runtime.callTool("wire", "mutate", {}, { timeoutMs: 150 }), error => {
      assert.equal((error as { outcome?: string }).outcome, "result_unknown");
      return true;
    });
    assert.equal(effects, 2);
    assert.equal(calls, 3);
    await runtime.stop();
    replacement = new McpRuntime([{ id: "wire", transport: transportKind, url: endpoint }]);
    assert.equal((await replacement.start())[0]?.status, "ready");
    assert.match(JSON.stringify(await replacement.callTool("wire", "marker", {}, { timeoutMs: 500 })), /actual peer/);
    assert.equal(effects, 2);
    assert.equal(calls, 4);
    t.diagnostic(JSON.stringify({ transportKind, calls, effects, protocol: "official SDK negotiated", externalProvider: false }));
  });
}
