import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { createPilotDeckClient } from "../../packages/sdk/src/client.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";
import { GatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";
import type { GatewayUserDialogRequestEvent } from "../../src/gateway/protocol/types.js";

for (const kind of ["input", "select", "confirm", "form"] as const) {
  test(`SDK ${kind} lost acknowledgement reconnect returns original accepted receipt without another handoff`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, "dialog-lost-ack-"));
    const journalPath = path.join(root, "session.dialogs.json");
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    let acknowledgements = 0, handoffs = 0;
    const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
      createSession: () => assert.fail("Dialog response cannot start a model session") }), {
      acknowledgeRecoveredUserDialog: async () => { acknowledgements++; enter(); await held; },
    });
    const controller = new AbortController();
    let publish!: (event: GatewayUserDialogRequestEvent) => void;
    const published = new Promise<GatewayUserDialogRequestEvent>(resolve => { publish = resolve; });
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", projectKey: "/controlled/project",
      bus: gateway.getUserDialogBus(), journal: new GatewayUserDialogJournal(journalPath),
      emit: event => { if (event.type === "user_dialog_request") publish(event); } });
    const request = { toolCallId: "tool", toolName: `request_user_${kind}`, prompt: "Value?", signal: controller.signal };
    const answer = (kind === "input" ? channel.requestInput(request)
      : kind === "select" ? channel.requestSelect({ ...request, choices: [{ value: "original" }] })
      : kind === "confirm" ? channel.requestConfirm(request)
      : channel.requestForm({ ...request, schema: { type: "object", properties: { value: { type: "string" } }, required: ["value"] } }))
      .then(value => { handoffs++; return value; });
    const event = await published;
    const server = await startGatewayServer({ gateway, port: 0, token: "w6-local" });
    const options = { gatewayUrl: server.wsUrl, authToken: server.token, projectKey: "/controlled/project" };
    const original = createPilotDeckClient(options);
    const replacement = createPilotDeckClient(options);
    const value = kind === "confirm" ? true : kind === "form" ? { value: "original" } : "original";
    const input = { sessionId: "session", requestId: event.requestId, wait: event.wait,
      result: { behavior: "answered" as const, value } };
    let submitting: Promise<{ received: boolean; error?: unknown }> | undefined;
    try {
      submitting = original.dialogs.respond(input).then(() => ({ received: true }), error => ({ received: false, error }));
      await entered;
      assert.deepEqual(await answer, { type: "answered", value });
      const ownerReceipt = gateway.getUserDialogBus().priorResponse({ ...input, sessionKey: input.sessionId,
        projectKey: options.projectKey });
      assert.equal(ownerReceipt?.delivered, true);
      original.close();
      const lost = await submitting;
      assert.equal(lost.received, false); assert.ok(lost.error);
      assert.deepEqual(await replacement.dialogs.list({ sessionId: "session" }), []);
      assert.deepEqual(await replacement.dialogs.respond(input), ownerReceipt);
      await assert.rejects(replacement.dialogs.respond({ ...input, result: { behavior: "answered", value: "conflict" } }),
        { code: "user_dialog_response_conflict" });
      controller.abort();
      assert.deepEqual(await replacement.dialogs.respond(input), ownerReceipt);
      assert.equal(acknowledgements, 1); assert.equal(handoffs, 1);
      assert.equal(gateway.getUserDialogBus().pendingCount("session"), 0);
      assert.deepEqual(new GatewayUserDialogJournal(journalPath).recover(), []);
      assert.deepEqual(await readdir(root), []);
    } finally {
      release(); controller.abort(); original.close(); replacement.close();
      await submitting; await server.close(); await gateway.dispose();
      await rm(root, { recursive: true, force: true });
    }
  });
}
