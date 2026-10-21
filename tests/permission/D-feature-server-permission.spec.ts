import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import test from "node:test";
import { GatewayInteractionCoordinator } from "../../src/gateway/client/GatewayInteractionCoordinator.js";
import { createA2AServerPermissionBridge } from "../../src/permission/A2AServerPermissionBridge.js";
import { createA2AServerScope } from "../../src/permission/A2AServerScope.js";
import type { GatewayPermissionDecision } from "../../src/gateway/permission/GatewayPermissionBus.js";

test("server permission bridge uses original live approvals and rejects scope, replay and remembered grants", async () => {
  const coordinator = new GatewayInteractionCoordinator();
  const bus = coordinator.getPermissionBus();
  const scope = await createA2AServerScope({ token: "test", projectRoot: tmpdir(), skills: ["inspect"] });
  const gateway = {
    reconnectInteraction: coordinator.reconnect.bind(coordinator),
    disconnectInteraction: coordinator.disconnect.bind(coordinator),
    async listPermissions({ sessionKey }: { sessionKey: string }) {
      return { requests: bus.snapshot(sessionKey).map(entry => ({ requestId: entry.requestId,
        toolCallId: entry.toolCallId!, toolName: entry.toolName!, payload: entry.payload })) };
    },
    async permissionDecide(input: Parameters<typeof coordinator.decidePermission>[0]) { return coordinator.decidePermission(input); },
  };
  const request = { authorization: "Bearer test", skillIds: ["inspect"] };
  await assert.rejects(createA2AServerPermissionBridge({ scope, gateway, sessionKey: "task-session",
    authorization: "Bearer wrong" }), { code: "UNAUTHENTICATED" });
  assert.equal(coordinator.getBinding("task-session"), undefined);
  const bridge = await createA2AServerPermissionBridge({ scope, gateway, sessionKey: "task-session", ...request });
  const decisions: GatewayPermissionDecision[] = [];
  const register = (id: string, sessionKey = "task-session") => bus.register(sessionKey, { requestId: id,
    toolCallId: `tool-${id}`, toolName: "write_file", resolve: value => { decisions.push(value); }, reject: assert.fail });
  try {
    register("allow");
    register("other-task", "other-session");
    assert.equal((await bridge.list(request)).requests.length, 1);
    await assert.rejects(bridge.decide({ authorization: "Bearer wrong" }, { requestId: "allow", decision: "allow" }), { code: "UNAUTHENTICATED" });
    await assert.rejects(bridge.decide({ ...request, skillIds: ["write"] }, { requestId: "allow", decision: "allow" }), { code: "SKILL_SCOPE_DENIED" });
    await assert.rejects(bridge.decide(request, { requestId: "other-task", decision: "allow" }), { code: "STALE_PERMISSION" });
    await assert.rejects(bridge.decide(request, { requestId: "allow", decision: "allow", remember: true } as never), { code: "INVALID_PERMISSION_DECISION" });
    await bridge.decide(request, { requestId: "allow", decision: "allow" });
    assert.equal(decisions[0]?.decision, "allow");
    assert.equal(decisions[0]?.remember, false);
    await assert.rejects(bridge.decide(request, { requestId: "allow", decision: "allow" }), { code: "STALE_PERMISSION" });
    register("deny");
    await bridge.decide(request, { requestId: "deny", decision: "deny" });
    assert.equal(decisions[1]?.decision, "deny");
    register("close");
    const close = bridge.close();
    assert.equal(bridge.close(), close);
    await close;
    assert.equal(decisions[2]?.decision, "deny");
    assert.equal(bus.pendingCount("task-session"), 0);
    assert.equal(bus.pendingCount("other-session"), 1);
    await assert.rejects(bridge.list(request), { code: "PERMISSION_BRIDGE_CLOSED" });
  } finally { coordinator.dispose("test_closed"); }
});

test("permission cleanup still disconnects when pending denial fails and retains failure", async () => {
  const scope = await createA2AServerScope({ token: "test", projectRoot: tmpdir(), skills: [] });
  let disconnected = 0;
  const bridge = await createA2AServerPermissionBridge({ scope, sessionKey: "task", authorization: "Bearer test", gateway: {
    reconnectInteraction: input => ({ outcome: "initial", binding: input.nextBinding!, requests: [] }),
    async listPermissions() { return { requests: [{ requestId: "pending", toolCallId: "call", toolName: "write_file" }] }; },
    async permissionDecide() { throw new Error("original permission delivery failed"); },
    disconnectInteraction() { disconnected++; return { disconnected: true, preserveTurn: true }; },
  } });
  const closing = bridge.close();
  await assert.rejects(closing, AggregateError);
  assert.equal(bridge.close(), closing);
  await assert.rejects(bridge.close(), AggregateError);
  assert.equal(disconnected, 1);
});
