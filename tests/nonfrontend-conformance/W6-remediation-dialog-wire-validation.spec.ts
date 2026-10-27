import assert from "node:assert/strict";
import test from "node:test";
import { createPilotDeckClient } from "../../packages/sdk/src/client.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";

const confirmation = { id: "receipt", waitId: "request", operationId: "tool", generation: "original",
  level: "process-local", accepted: true, handoff: "confirmed", consumption: "unavailable" };

test("SDK rejects malformed dialog receipt enums over actual Gateway WebSocket without replay", async () => {
  let response: unknown; let sends = 0;
  const server = await startGatewayServer({ port: 0, token: "w6-local",
    gateway: { describeServer: async () => ({}), respondUserDialog: async () => { sends++; return response; } } as unknown as Gateway });
  const client = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token });
  const input = { sessionId: "session", requestId: "request", result: { behavior: "answered" as const, value: "value" } };
  try {
    for (const malformed of [null, {}, { delivered: "true" }, { delivered: true, recovered: "yes" },
      { delivered: true, reason: "future-reason" }, { delivered: true, confirmation: { ...confirmation, level: "future-level" } },
      { delivered: true, confirmation: { ...confirmation, handoff: "future-handoff" } },
      { delivered: true, confirmation: { ...confirmation, consumption: "confirmed" } },
      { delivered: true, confirmation: { ...confirmation, accepted: false } },
      { delivered: true, confirmation: { ...confirmation, generation: "" } }]) {
      response = malformed;
      const before = sends;
      await assert.rejects(client.dialogs.respond(input), { code: "validation_error" });
      assert.equal(sends, before + 1);
    }
    response = { delivered: true, confirmation };
    assert.deepEqual(await client.dialogs.respond(input), response);
    response = { delivered: false };
    assert.deepEqual(await client.dialogs.respond(input), response);
  } finally { client.close(); await server.close(); }
});

test("SDK Gateway dialog wire keeps original identity and one handoff across invalid and duplicate answers", async () => {
  const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: () => assert.fail("dialog control cannot create a model session") }));
  const controller = new AbortController();
  let publish!: (event: any) => void;
  const published = new Promise<any>(resolve => { publish = resolve; });
  const channel = new GatewayUserDialogChannel({ sessionKey: "session", projectKey: "/project",
    bus: gateway.getUserDialogBus(), emit(event) { if (event.type === "user_dialog_request") publish(event); } });
  const answer = channel.requestInput({ toolCallId: "original-tool", toolName: "request_user_input", prompt: "Value?", signal: controller.signal });
  const request = await published;
  const server = await startGatewayServer({ gateway, port: 0, token: "w6-local" });
  const client = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: "/project" });
  const input = { sessionId: "session", requestId: request.requestId, wait: request.wait,
    result: { behavior: "answered" as const, value: "original answer" } };
  try {
    await assert.rejects(client.dialogs.respond({ ...input, result: { behavior: "future" } as never }), { code: "validation_error" });
    assert.equal(gateway.getUserDialogBus().pendingCount("session"), 1);
    await assert.rejects(client.dialogs.respond({ ...input, wait: { ...input.wait!, generation: "stale" } }), { code: "user_dialog_identity_mismatch" });
    const first = await client.dialogs.respond(input);
    assert.equal(first.delivered, true); assert.equal(first.confirmation?.operationId, "original-tool");
    assert.deepEqual(await answer, { type: "answered", value: "original answer" });
    assert.deepEqual(await client.dialogs.respond(input), first);
    await assert.rejects(client.dialogs.respond({ ...input, result: { behavior: "answered", value: "conflict" } }), { code: "user_dialog_response_conflict" });
    assert.equal(gateway.getUserDialogBus().pendingCount("session"), 0);
  } finally { controller.abort(); await client.close(); await server.close(); gateway.dispose(); }
});
