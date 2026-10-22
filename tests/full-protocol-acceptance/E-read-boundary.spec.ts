import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";

test("installed public read rejects closed admission and discards deadline or closed-connection late results", async () => {
  const consumer = process.env.E_F234_CONSUMER; assert.ok(consumer);
  const api = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/index.js")).href);
  const pending: Array<() => void> = [];
  let calls = 0, settled = 0;
  const gateway = { describeServer: async () => ({ mode: "in_process", capabilities: [] }), listSessions: async (input: { projectKey: string }) => {
    calls++;
    if (input.projectKey === "new") return { sessions: [{ sessionKey: "new-session" }] };
    await new Promise<void>(resolve => pending.push(resolve)); settled++;
    return { sessions: [{ sessionKey: "late-old-session" }] };
  } } as unknown as Gateway;
  const server = await startGatewayServer({ gateway, port: 0, token: "local-read" });
  const transports: any[] = [];
  const make = (timeout = 30000) => { const transport = new api.GatewayTransport({ url: server.wsUrl, token: server.token, requestTimeoutMs: timeout }); transports.push(transport); return transport; };
  const untilCalls = async (value: number) => { for (let i = 0; i < 100 && calls < value; i++) await new Promise(resolve => setTimeout(resolve, 5)); assert.equal(calls, value); };
  try {
    const closed = make(); closed.close();
    await assert.rejects(closed.connect()); assert.equal(calls, 0);
    const expired = make(50); await expired.connect();
    const timed = expired.request("list_sessions", { projectKey: "old" });
    await untilCalls(1); await assert.rejects(timed, (error: any) => error.code === "timeout");
    assert.equal(settled, 0);
    pending.shift()!(); await new Promise(resolve => setTimeout(resolve, 20)); assert.equal(settled, 1);
    assert.deepEqual(await expired.request("list_sessions", { projectKey: "new" }), { sessions: [{ sessionKey: "new-session" }] });
    const abandoned = make(); await abandoned.connect();
    const read = abandoned.request("list_sessions", { projectKey: "old" });
    await untilCalls(3); const rejected = assert.rejects(read, /closed/); abandoned.close(); await rejected;
    pending.shift()!(); await new Promise(resolve => setTimeout(resolve, 20)); assert.equal(settled, 2);
    const next = make(); await next.connect();
    assert.deepEqual(await next.request("list_sessions", { projectKey: "new" }), { sessions: [{ sessionKey: "new-session" }] });
    assert.equal(calls, 4);
    console.log(JSON.stringify({ consumer, receiverStarted: 2, receiverDrained: 2, latePublishedAsSuccess: 0, profile: "local read Port has no signal; Gateway request timeout/transport close abandons observation only" }));
  } finally { for (const resolve of pending) resolve(); for (const transport of transports) transport.close(); await server.close(); }
});
