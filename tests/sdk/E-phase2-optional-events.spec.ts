import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocketServer } from "ws";
import { query } from "../../packages/sdk/src/index.js";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from "../../packages/sdk/src/gateway-protocol.js";

for (const kind of ["optional-event", "known-fields", "terminal-fields"] as const) {
  test(`SDK wire preserves the existing optional extension mapping: ${kind}`, { timeout: 10_000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "E-optional-event-"));
    const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const requests: string[] = [];
    const extension = { revision: 7, tags: ["future"], nested: { enabled: true } };
    server.on("connection", socket => socket.on("message", raw => {
      const frame = JSON.parse(String(raw));
      if (frame.type === "hello") {
        socket.send(JSON.stringify({ type: "hello_ok", protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION, serverVersion: "local",
          serverInfo: { mode: "remote", capabilities: [] } }));
        return;
      }
      requests.push(frame.method);
      if (frame.method !== "submit_turn") {
        socket.send(JSON.stringify({ type: "response", id: frame.id, ok: true,
          result: frame.method === "new_session" ? { sessionKey: "s" } : {} }));
        return;
      }
      const events = [
        { type: "turn_started", runId: "r" },
        ...(kind === "optional-event" ? [{ type: "future_optional_progress", optional: true, extension }] : []),
        { type: "assistant_text_delta", text: "hello", ...(kind === "known-fields" ? { extension } : {}) },
        { type: "turn_completed", runId: "r", resultType: "success", finishReason: "completed", usage: { inputTokens: 2 },
          ...(kind === "terminal-fields" ? { extension } : {}) },
      ];
      events.forEach((event, seq) => socket.send(JSON.stringify({ type: "event", id: frame.id, seq,
        final: seq === events.length - 1, event })));
    }));
    const run = query({ prompt: "input", options: { gatewayUrl: `ws://127.0.0.1:${address.port}`,
      authToken: "local-only", includePartialMessages: true } });
    t.after(async () => { run.close(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });
    const messages = [];
    for await (const message of run) messages.push(message);
    assert.equal(messages.filter(message => message.type === "result").length, 1);
    assert.deepEqual(messages.filter(message => message.type === "assistant.message").map(message => message.text), ["hello"]);
    const targetType = kind === "optional-event" ? "pilotdeck.future_optional_progress"
      : kind === "known-fields" ? "assistant.message" : "result";
    const target = messages.find(message => message.type === targetType)!;
    assert.ok(target);
    assert.deepEqual(target.extension, extension);
    assert.equal(target.sessionId, "s");
    assert.equal(target.sequence, kind === "optional-event" || kind === "known-fields" ? 1 : 2);
    const result = await run.result();
    assert.equal(result.status, "completed");
    assert.equal("output" in result && result.output, "hello");
    assert.equal("extension" in result, false);
    assert.deepEqual(requests, ["new_session", "submit_turn"]);
    await writeFile(join(root, "acceptance.json"), JSON.stringify({ kind, requests, messages, result }, null, 2));
    t.diagnostic(`artifact=${join(root, "acceptance.json")}`);
  });
}
