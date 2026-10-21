import assert from "node:assert/strict";
import test from "node:test";
import { createQueryWithTransport } from "../../packages/sdk/src/client.js";
import { PilotDeckError, type PilotDeckQuery } from "../../packages/sdk/src/types.js";
import type { GatewayTransportClient } from "../../packages/sdk/src/transport.js";
import { GatewayWsConnection, type GatewayTextConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from "../../src/gateway/protocol/version.js";

const controls: { name: string; method: string; invoke: (query: PilotDeckQuery) => Promise<unknown> }[] = [
  { name: "permission", method: "set_permission_mode", invoke: query => query.setPermissionMode("plan") },
  { name: "mcp-permission", method: "set_mcp_permission_mode_override", invoke: query => query.setMcpPermissionModeOverride("server", "auto") },
  { name: "model-set", method: "session_model_set", invoke: query => query.setModel("test/model") },
  { name: "model-clear", method: "session_model_clear", invoke: query => query.setModel() },
  { name: "thinking", method: "set_session_thinking", invoke: query => query.setMaxThinkingTokens(32) },
  { name: "flags", method: "apply_flag_settings", invoke: query => query.applyFlagSettings({ effortLevel: "high" }) },
  { name: "settings", method: "update_settings", invoke: query => query.updateSettings("localSettings", {}) },
  { name: "rewind", method: "rewind_files", invoke: query => query.rewindFiles("entry") },
];

for (const control of controls) test(`Query control keeps original missing port rejection: ${control.name}`, async () => {
  let receive!: (message: string) => void;
  const pending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  let hello!: () => void;
  const calls: string[] = [];
  const replies: Record<string, unknown>[] = [];
  let sequence = 0;
  const channel: GatewayTextConnection = { onMessage(handler) { receive = handler; }, onClose() {}, close() {},
    sendText(message) {
      const frame = JSON.parse(message);
      if (frame.type === "hello_ok") { hello(); return; }
      replies.push(frame);
      const waiter = pending.get(frame.id)!;
      pending.delete(frame.id);
      if (frame.ok) waiter.resolve(frame.result);
      else waiter.reject(new PilotDeckError(frame.error));
    } };
  new GatewayWsConnection(channel, { token: "local", serverVersion: "local", gateway: {
    async describeServer() { return { mode: "remote", capabilities: [] }; },
    async newSession() { return { sessionKey: "s" }; },
    async modelCatalogList() { return { items: [{ id: "test/model", provider: "test", model: "model" }] }; },
  } as unknown as Gateway });
  let connected = false;
  const transport: GatewayTransportClient = {
    async connect() {
      if (!connected) {
        await new Promise<void>(resolve => {
          hello = resolve;
          receive(JSON.stringify({ type: "hello", protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION, token: "local", clientName: "test", clientVersion: "fixture" }));
        });
        connected = true;
      }
      return { mode: "remote", capabilities: [] };
    },
    request(method, params) {
      calls.push(method);
      return new Promise((resolve, reject) => {
        const id = String(++sequence);
        pending.set(id, { resolve, reject });
        receive(JSON.stringify({ type: "request", id, method, params }));
      });
    },
    stream() { return { async *[Symbol.asyncIterator]() {
      yield { type: "turn_started", runId: "r" };
      yield { type: "turn_completed", resultType: "success", finishReason: "completed", runId: "r" };
    } }; }, close() {},
  };
  const query = createQueryWithTransport("input", { projectKey: "p", enableFileCheckpointing: true }, transport);
  try {
    if (control.name === "rewind") await query.result();
    else await query.next();
    await assert.rejects(control.invoke(query), { code: "CAPABILITY_UNAVAILABLE" });
    assert.equal(calls.filter(method => method === control.method).length, 1);
    assert.equal(replies.filter(frame => (frame.error as { code?: string } | undefined)?.code === "CAPABILITY_UNAVAILABLE").length, 1);
    assert.equal(pending.size, 0);
  } finally { query.close(); }
});

for (const name of ["model-catalog", "settings-connect"] as const) test(`closing a Query fences the pending ${name} control continuation`, async () => {
  let release!: () => void;
  let entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const ready = new Promise<void>(resolve => { entered = resolve; });
  const calls: string[] = [];
  const transport: GatewayTransportClient = {
    async connect() {
      if (name === "settings-connect") { entered(); await gate; }
      return { mode: "remote", capabilities: [] };
    },
    async request(method) {
      calls.push(method);
      if (method === "model_catalog_list") { entered(); await gate; return { items: [{ id: "test/model", provider: "test", model: "model" }] }; }
      return { sessionKey: "s" };
    },
    stream() { return { async *[Symbol.asyncIterator]() { yield { type: "turn_started", runId: "r" }; } }; },
    close() {},
  };
  const query = createQueryWithTransport("input", { projectKey: "p" }, transport);
  if (name === "model-catalog") await query.next();
  const outcome = (name === "model-catalog" ? query.setModel("test/model") : query.updateSettings("localSettings", {}))
    .then(() => undefined, (error: unknown) => error);
  await ready;
  query.close();
  const before = [...calls];
  release();
  const result = await outcome;
  assert.deepEqual(calls, before);
  assert.ok(result instanceof PilotDeckError);
  assert.equal(result.code, "transport_error");
});
