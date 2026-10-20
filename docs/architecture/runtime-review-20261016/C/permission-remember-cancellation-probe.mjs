import assert from "node:assert/strict";
import { GatewayInteractionCoordinator } from "../../../../src/gateway/client/GatewayInteractionCoordinator.ts";
import { GatewaySessionPermissionRuleSetRegistry } from "../../../../src/gateway/permission/GatewaySessionPermissionRuleSetRegistry.ts";
import { createGatewayPermissionHook } from "../../../../src/gateway/permission/createGatewayPermissionHook.ts";
import { PermissionRuntime } from "../../../../src/permission/decision/PermissionRuntime.ts";
import { createDefaultPermissionContext } from "../../../../src/permission/protocol/types.ts";

const observations = [];
const toolName = "c_audit_ask_tool";
const rule = { source: "session", behavior: "allow", toolName };
const reason = { type: "tool", toolName, message: "Controlled permission consumer." };
let executions = 0;
const tool = {
  name: toolName,
  isReadOnly: () => false,
  checkPermissions: async () => ({
    type: "ask",
    reason,
    request: {
      toolCallId: "overwritten-by-runtime",
      toolName,
      inputSummary: "Controlled input",
      reason,
      options: [{ id: "allow_once", label: "Allow" }, { id: "deny", label: "Deny" }],
    },
  }),
  execute: async () => { executions += 1; throw new Error("Probe must not execute tools."); },
};

for (const order of ["allow-remember", "allow-remember-then-abort", "abort-then-allow-remember"]) {
  const registry = new GatewaySessionPermissionRuleSetRegistry();
  const coordinator = new GatewayInteractionCoordinator({ permissionGrants: registry });
  const bus = coordinator.getPermissionBus();
  const sessionKey = `c-remember-${order}`;
  const lease = registry.acquire(sessionKey);
  const permissionContext = createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: true });
  permissionContext.rules = lease.rules;
  const runtime = new PermissionRuntime();
  const decide = () => runtime.decide(tool, {}, { permissionContext }, "synthetic-policy-consumer");
  const emitted = [];
  let requestNumber = 0;
  const hook = createGatewayPermissionHook({
    sessionKey, bus, permissionRules: lease.rules.allow,
    uuid: () => `${sessionKey}-${++requestNumber}`,
    emit: (event) => { emitted.push(event); return true; },
    timeoutMs: 1_000,
  });
  const start = (signal) => hook({
    signal,
    hookInput: {
      hookEventName: "PermissionRequest", sessionId: sessionKey,
      transcriptPath: "", cwd: process.cwd(), toolName,
      toolCallId: "controlled-call", toolInput: {},
    },
  });
  let overlap;
  try {
    const before = await decide();
    const controller = new AbortController();
    const pending = start(controller.signal);
    const requestId = emitted.at(-1).requestId;
    assert.equal(bus.pendingCount(sessionKey), 1);
    const allow = () => coordinator.decidePermission({ sessionKey, requestId, decision: "allow", remember: true });
    if (order === "abort-then-allow-remember") controller.abort();
    const delivered = allow().delivered;
    const rulesBeforeResume = structuredClone(lease.rules.allow);
    if (order === "allow-remember-then-abort") controller.abort();
    const output = await pending;
    const after = await decide();
    const observation = {
      order, before: before.type, delivered,
      signalAborted: controller.signal.aborted, rulesBeforeResume,
      hookBehavior: output.specific.decision.behavior,
      remembered: structuredClone(lease.rules.allow),
      after: after.type, afterReason: after.reason,
      pending: bus.pendingCount(sessionKey), lifecycle: null,
    };
    observations.push(observation);
    console.log(JSON.stringify({ phase: "decision", ...observation }));
    const granted = order !== "abort-then-allow-remember";
    assert.equal(before.type, "ask");
    assert.equal(delivered, granted);
    assert.deepEqual(rulesBeforeResume, []);
    assert.equal(output.specific.decision.behavior, granted ? "allow" : "deny");
    assert.deepEqual(lease.rules.allow, granted ? [rule] : []);
    assert.equal(after.type, granted ? "allow" : "ask");
    if (granted) assert.deepEqual(after.reason.rule, rule);
    assert.equal(bus.pendingCount(sessionKey), 0);

    overlap = registry.acquire(sessionKey);
    assert.equal(overlap.rules.allow, lease.rules.allow);
    if (granted) {
      const repeat = start(new AbortController().signal);
      assert.equal(coordinator.decidePermission({
        sessionKey, requestId: emitted.at(-1).requestId, decision: "allow", remember: true,
      }).delivered, true);
      await repeat;
      assert.deepEqual(lease.rules.allow, [rule]);
    }
    lease.release();
    lease.release();
    const rulesAfterFirstRelease = structuredClone(coordinator.sessionAllowRules(sessionKey));
    assert.deepEqual(rulesAfterFirstRelease, granted ? [rule] : []);
    assert.equal(registry.size, 1);
    overlap.release();
    assert.equal(registry.size, 0);
    assert.deepEqual(coordinator.sessionAllowRules(sessionKey), []);
    const recreated = registry.acquire(sessionKey);
    assert.deepEqual(recreated.rules.allow, []);
    assert.notEqual(recreated.rules.allow, lease.rules.allow);
    recreated.release();
    observation.lifecycle = { duplicateGrantCount: lease.rules.allow.length,
      rulesAfterFirstRelease, afterFinalReleaseSize: registry.size, recreatedRules: [] };
    console.log(JSON.stringify({ phase: "lifecycle", order, ...observation.lifecycle }));
  } finally {
    overlap?.release();
    lease.release();
    coordinator.dispose("c_probe_complete");
    assert.equal(bus.pendingCount(sessionKey), 0);
    assert.equal(registry.size, 0);
  }
}
assert.equal(executions, 0);
console.log(JSON.stringify({ status: "observed", node: process.version, executions, observations,
  scope: "Direct production components; controlled signal/order/tool permission; no provider, Gateway turn, transport or persistence." }));
