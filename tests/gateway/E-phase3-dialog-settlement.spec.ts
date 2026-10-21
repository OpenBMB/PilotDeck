import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";
import type { GatewayUserDialogRequestEvent } from "../../src/gateway/protocol/types.js";

for (const kind of ["input", "select", "confirm", "form"] as const) {
  test(`${kind} consumed answer settles its original owner when recovery acknowledgement fails`, async () => {
    const failure = new Error("recovery store list unavailable");
    const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
      createSession: () => assert.fail("dialog response must not create a session") }), {
      acknowledgeRecoveredUserDialog: async () => { throw failure; },
    });
    const bus = gateway.getUserDialogBus();
    const controller = new AbortController();
    let publish!: (event: GatewayUserDialogRequestEvent) => void;
    const published = new Promise<GatewayUserDialogRequestEvent>(resolve => { publish = resolve; });
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      emit: event => { if (event.type === "user_dialog_request") publish(event); } });
    const request = { toolCallId: "tool", toolName: `request_user_${kind}`, prompt: "value?", signal: controller.signal };
    const answer = kind === "input" ? channel.requestInput(request)
      : kind === "select" ? channel.requestSelect({ ...request, choices: [{ value: "value" }] })
      : kind === "confirm" ? channel.requestConfirm(request)
      : channel.requestForm({ ...request, schema: { type: "object", properties: { value: { type: "string" } }, required: ["value"] } });
    const event = await published;
    const value = kind === "confirm" ? true : kind === "form" ? { value: "value" } : "value";
    try {
      await assert.rejects(gateway.respondUserDialog({ sessionKey: "session", requestId: event.requestId,
        result: { behavior: "answered", value } }), error => error === failure);
      assert.equal(bus.pendingCount("session"), 0);
      const settled = await Promise.race([answer.then(result => ({ result })), delay(100).then(() => ({ result: undefined }))]);
      assert.deepEqual(settled.result, { type: "answered", value });
      controller.abort();
      assert.deepEqual(await answer, { type: "answered", value });
    } finally {
      controller.abort();
      await gateway.dispose();
    }
  });
}
