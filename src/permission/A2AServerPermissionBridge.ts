import { randomUUID } from "node:crypto";
import type { Gateway } from "../gateway/protocol/types.js";
import type { InteractionConnectionBinding } from "../interaction/index.js";
import type { A2AServerScope, A2AServerScopeRequest } from "./A2AServerScope.js";

type PermissionGateway = Pick<Gateway, "permissionDecide"> & Required<Pick<Gateway,
  "reconnectInteraction" | "disconnectInteraction" | "listPermissions">>;

export class A2AServerPermissionBridgeError extends Error {
  constructor(readonly code: "INVALID_PERMISSION_DECISION" | "STALE_PERMISSION" | "PERMISSION_BRIDGE_CLOSED" | "CAPABILITY_UNAVAILABLE") {
    super({
      INVALID_PERMISSION_DECISION: "Invalid A2A permission decision.",
      STALE_PERMISSION: "A2A permission request is no longer available.",
      PERMISSION_BRIDGE_CLOSED: "A2A permission connection is closed.",
      CAPABILITY_UNAVAILABLE: "A2A permission connection is unavailable.",
    }[code]);
    this.name = "A2AServerPermissionBridgeError";
  }
}

/** One host-bound task connection; all pending approvals stay in the original Gateway. */
export async function createA2AServerPermissionBridge(options: {
  scope: A2AServerScope;
  gateway: PermissionGateway;
  /** Resolved from native task facts by the host, never supplied as a request capability. */
  sessionKey: string;
  authorization: string;
  skillIds?: readonly string[];
}) {
  const { scope, gateway, sessionKey } = options;
  await scope.authorize({ authorization: options.authorization, skillIds: options.skillIds });
  if (!sessionKey?.trim() || !gateway.reconnectInteraction || !gateway.disconnectInteraction
    || !gateway.listPermissions || !gateway.permissionDecide) {
    throw new A2AServerPermissionBridgeError("CAPABILITY_UNAVAILABLE");
  }
  const binding: InteractionConnectionBinding = Object.freeze({ connectionId: `a2a:${randomUUID()}`, generation: 0 });
  const connected = await gateway.reconnectInteraction({ sessionKey, nextBinding: binding });
  if (connected.outcome === "stale_binding" || connected.binding?.connectionId !== binding.connectionId
    || connected.binding.generation !== binding.generation || connected.requests.length) {
    await gateway.disconnectInteraction({ sessionKey, binding });
    throw new A2AServerPermissionBridgeError("CAPABILITY_UNAVAILABLE");
  }
  let closed = false;
  let closing: Promise<void> | undefined;
  let decisions: Promise<void> = Promise.resolve();
  const assertOpen = () => {
    if (closed) throw new A2AServerPermissionBridgeError("PERMISSION_BRIDGE_CLOSED");
  };
  return Object.freeze({
    binding,
    async list(request: A2AServerScopeRequest) {
      await scope.authorize(request);
      assertOpen();
      return gateway.listPermissions({ sessionKey, projectKey: scope.projectRoot });
    },
    async decide(request: A2AServerScopeRequest, decision: { requestId: string; decision: "allow" | "deny" }) {
      await scope.authorize(request);
      assertOpen();
      if (!decision || typeof decision.requestId !== "string" || !decision.requestId.trim()
        || !["allow", "deny"].includes(decision.decision)
        || Object.keys(decision).some(key => key !== "requestId" && key !== "decision")) {
        throw new A2AServerPermissionBridgeError("INVALID_PERMISSION_DECISION");
      }
      const { requestId, decision: choice } = decision;
      const pending = decisions.then(async () => {
        assertOpen();
        const live = await gateway.listPermissions({ sessionKey, projectKey: scope.projectRoot });
        assertOpen();
        if (!live.requests.some(entry => entry.requestId === requestId)) {
          throw new A2AServerPermissionBridgeError("STALE_PERMISSION");
        }
        const result = await gateway.permissionDecide({ sessionKey, requestId, decision: choice, remember: false,
          interactionBinding: binding });
        if (!result.delivered) throw new A2AServerPermissionBridgeError("STALE_PERMISSION");
        return result;
      });
      // Keep the queue usable after rejection; the caller still receives pending's original error.
      decisions = pending.then(() => {}, () => {});
      return pending;
    },
    close(): Promise<void> {
      if (closing) return closing;
      closed = true;
      closing = (async () => {
        const failures: unknown[] = [];
        await decisions;
        try {
          const live = await gateway.listPermissions({ sessionKey, projectKey: scope.projectRoot });
          const results = await Promise.allSettled(live.requests.map(entry => gateway.permissionDecide({
            sessionKey, requestId: entry.requestId, decision: "deny", remember: false,
            interactionBinding: binding, reason: "a2a_task_closed",
          })));
          for (const result of results) if (result.status === "rejected") failures.push(result.reason);
        } catch (error) { failures.push(error); }
        try { await gateway.disconnectInteraction({ sessionKey, binding }); }
        catch (error) { failures.push(error); }
        if (failures.length) throw new AggregateError(failures, "A2A permission cleanup failed.");
      })();
      return closing;
    },
  });
}

export type A2AServerPermissionBridge = Awaited<ReturnType<typeof createA2AServerPermissionBridge>>;
