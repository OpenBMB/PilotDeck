import assert from "node:assert/strict";
import test from "node:test";
import { SessionInteractionBundle } from "../../src/cli/SessionInteractionBundle.js";
import { resolveInteractionProfile, createNativeInteractionReconnectPort } from "../../src/interaction/index.js";
import { GatewayPermissionBus } from "../../src/gateway/permission/GatewayPermissionBus.js";
import { GatewayElicitationBus } from "../../src/gateway/elicitation/GatewayElicitationBus.js";

const options = () => ({ sessionKey: "original-session", profile: resolveInteractionProfile("interactive"), canPrompt: true,
  permissionRules: [], hookSettings: {}, shell: { async execute() { throw new Error("unused"); } }, projectRoot: "/unused" });
const gateway = () => { const reconnect = createNativeInteractionReconnectPort(); return {
  permissionBus: new GatewayPermissionBus(reconnect), elicitationBus: new GatewayElicitationBus(reconnect), interactionReconnect: reconnect,
  emit: () => true,
}; };

test("selected interaction graph rejects missing Gateway dependency before session scope attachment", () => {
  for (const missing of ["emit", "permissionBus", "elicitationBus", "interactionReconnect"]) {
    const selected = gateway();
    delete (selected as unknown as Record<string, unknown>)[missing];
    assert.throws(() => new SessionInteractionBundle({ ...options(), gateway: selected }), /dependency|missing|Invalid/);
  }
});

test("selected interaction graph declares borrowed reconnect and absent Gateway fallback", async () => {
  const selected = gateway(); const bundle = new SessionInteractionBundle({ ...options(), gateway: selected });
  assert.equal(bundle.interactionReconnect, selected.interactionReconnect);
  assert.ok(bundle.moduleAssemblyRecords.some(record => record.provides.some(port => port.port === "interaction-reconnect")));
  assert.ok(bundle.moduleAssemblyRecords.some(record => record.requires.some(dependency => dependency.port === "gateway-question-bus")));
  const cleanups: Array<() => void | Promise<void>> = []; bundle.attach({ own(dispose) { cleanups.push(dispose); } });
  for (const dispose of cleanups) await dispose();
  const absent = new SessionInteractionBundle(options());
  assert.equal(absent.elicitation, undefined); assert.equal(absent.hasGatewayPermissionAnswerer, false);
  assert.ok(absent.moduleAssemblyRecords.some(record => record.optionalCapabilities.some(capability => /fail.closed/i.test(capability.defaultBehavior))));
  const absentCleanups: Array<() => void | Promise<void>> = []; absent.attach({ own(dispose) { absentCleanups.push(dispose); } });
  for (const dispose of absentCleanups) await dispose();
});
