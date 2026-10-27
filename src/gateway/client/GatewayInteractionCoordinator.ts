import {
  createNativeInteractionReconnectPort,
  type InteractionConnectionBinding,
  type InteractionReconnectPort,
} from "../../interaction/index.js";
import { permissionEntryToRule } from "../../permission/index.js";
import { GatewayElicitationBus } from "../elicitation/GatewayElicitationBus.js";
import { GatewayPermissionBus } from "../permission/GatewayPermissionBus.js";
import {
  GatewaySessionPermissionRuleSetRegistry,
  type GatewaySessionPermissionGrantPort,
} from "../permission/GatewaySessionPermissionRuleSetRegistry.js";
import type {
  GatewayDisconnectInteractionInput,
  GatewayDisconnectInteractionResult,
  GatewayElicitationResponseInput,
  GatewayPermissionDecisionInput,
  GatewayReconnectInteractionInput,
  GatewayReconnectInteractionResult,
  GatewaySessionPermissionGrantInput,
} from "../protocol/types.js";
import type { GatewayInteractionCoordinatorPort } from "./GatewayInteractionCoordinatorPort.js";

export type GatewayInteractionCoordinatorOptions = {
  reconnectPort?: InteractionReconnectPort;
  elicitationBus?: GatewayElicitationBus;
  permissionBus?: GatewayPermissionBus;
  permissionGrants?: GatewaySessionPermissionGrantPort;
  onElicitationDelivered?: (sessionKey: string, requestId: string) => void;
};

/**
 * Native owner for live, reconnectable Gateway interactions.
 *
 * Durable permission rules remain in the supplied session grant provider;
 * Router/Agent lifecycle remains with the Gateway host. This coordinator only
 * settles and cleans up the volatile host round-trips tied to those owners.
 */
export class GatewayInteractionCoordinator implements GatewayInteractionCoordinatorPort {
  private readonly reconnectPort: InteractionReconnectPort;
  private readonly elicitationBus: GatewayElicitationBus;
  private readonly permissionBus: GatewayPermissionBus;
  private readonly permissionGrants: GatewaySessionPermissionGrantPort;

  constructor(private readonly options: GatewayInteractionCoordinatorOptions = {}) {
    this.reconnectPort = options.reconnectPort ?? createNativeInteractionReconnectPort();
    this.elicitationBus = options.elicitationBus ?? new GatewayElicitationBus(this.reconnectPort);
    this.permissionBus = options.permissionBus ?? new GatewayPermissionBus(this.reconnectPort);
    this.permissionGrants = options.permissionGrants ?? new GatewaySessionPermissionRuleSetRegistry();
  }

  getElicitationBus(): GatewayElicitationBus {
    return this.elicitationBus;
  }

  getPermissionBus(): GatewayPermissionBus {
    return this.permissionBus;
  }

  getReconnectPort(): InteractionReconnectPort {
    return this.reconnectPort;
  }

  getBinding(sessionKey: string): InteractionConnectionBinding | undefined {
    return this.reconnectPort.currentBinding(sessionKey);
  }

  reconnect(input: GatewayReconnectInteractionInput): GatewayReconnectInteractionResult {
    if (!input.nextBinding) {
      return { outcome: "stale_binding", requests: [] };
    }
    return this.reconnectPort.reconnect(input.sessionKey, input.nextBinding, input.previousBinding);
  }

  reconnectForTurn(
    sessionKey: string,
    binding: InteractionConnectionBinding,
  ): GatewayReconnectInteractionResult {
    const currentBinding = this.reconnectPort.currentBinding(sessionKey);
    if (currentBinding && currentBinding.connectionId !== binding.connectionId) {
      return { outcome: "stale_binding", requests: [] };
    }
    return this.reconnectPort.reconnect(sessionKey, binding, currentBinding);
  }

  disconnect(input: GatewayDisconnectInteractionInput): GatewayDisconnectInteractionResult {
    const disconnected = this.reconnectPort.disconnect(input.sessionKey, input.binding);
    return {
      disconnected,
      preserveTurn: disconnected && (
        this.elicitationBus.hasPendingSession(input.sessionKey)
        || this.permissionBus.hasPendingSession(input.sessionKey)
      ),
    };
  }

  rejectPendingTurn(sessionKey: string, reason: string): void {
    drainInteractionCleanup([
      () => this.elicitationBus.rejectSession(sessionKey, reason),
      () => this.permissionBus.denySession(sessionKey, reason),
    ]);
  }

  closeSession(sessionKey: string, reason: string): void {
    drainInteractionCleanup([
      () => this.rejectPendingTurn(sessionKey, reason),
      () => this.reconnectPort.disposeOwner(sessionKey),
      () => this.permissionGrants.closeSession(sessionKey),
    ]);
  }

  respondElicitation(input: GatewayElicitationResponseInput): { delivered: boolean } {
    validateInteractionIdentity(input);
    const answer = input.answer;
    if (!isRecord(answer) || (answer.type !== "answered" && answer.type !== "cancelled")) {
      throw interactionValidationError("A valid elicitation answer type is required.");
    }
    if (answer.type === "cancelled") {
      if (answer.reason !== undefined && typeof answer.reason !== "string") {
        throw interactionValidationError("Elicitation cancellation reason must be a string.");
      }
    } else {
      if (!isRecord(answer.answers) || !Object.values(answer.answers).every(value => typeof value === "string"
        || Array.isArray(value) && value.every(item => typeof item === "string"))) {
        throw interactionValidationError("Elicitation answers must contain strings or string arrays.");
      }
      if (answer.annotations !== undefined && (!isRecord(answer.annotations)
        || !Object.values(answer.annotations).every(value => isRecord(value)
          && (value.preview === undefined || typeof value.preview === "string")
          && (value.notes === undefined || typeof value.notes === "string")))) {
        throw interactionValidationError("Elicitation annotations must contain optional preview and notes strings.");
      }
    }
    const entry = this.elicitationBus.consume(input.sessionKey, input.requestId, input.interactionBinding);
    if (!entry) return { delivered: false };
    entry.resolve(input.answer);
    this.options.onElicitationDelivered?.(input.sessionKey, input.requestId);
    return { delivered: true };
  }

  decidePermission(input: GatewayPermissionDecisionInput): { delivered: boolean } {
    validateInteractionIdentity(input);
    if ((input.decision !== "allow" && input.decision !== "deny")
      || (input.remember !== undefined && typeof input.remember !== "boolean")
      || (input.reason !== undefined && typeof input.reason !== "string")) {
      throw interactionValidationError("A valid permission decision, boolean remember and string reason are required.");
    }
    const entry = this.permissionBus.consume(input.sessionKey, input.requestId, input.interactionBinding);
    if (!entry) return { delivered: false };
    entry.resolve({
      requestId: input.requestId,
      decision: input.decision,
      remember: input.remember,
      reason: input.reason,
    });
    return { delivered: true };
  }

  grantSessionPermission(input: GatewaySessionPermissionGrantInput): { granted: boolean; entry?: string } {
    const rule = permissionEntryToRule(input.entry, "allow", "session");
    if (!rule.toolName) return { granted: false };
    this.permissionGrants.grant(input.sessionKey, rule);
    return { granted: true, entry: input.entry };
  }

  sessionAllowRules(sessionKey: string) {
    return this.permissionGrants.allowRules(sessionKey);
  }

  dispose(reason: string): void {
    drainInteractionCleanup([
      () => this.permissionGrants.dispose(),
      () => this.elicitationBus.dispose(reason),
      () => this.permissionBus.dispose(reason),
      () => this.reconnectPort.dispose(),
    ]);
  }
}

function drainInteractionCleanup(cleanups: Array<() => void>): void {
  const errors: unknown[] = [];
  for (const cleanup of cleanups) {
    try { cleanup(); }
    catch (error) { errors.push(error); }
  }
  if (errors.length) throw new AggregateError(errors, "Failed to clean up Gateway interactions.");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function interactionValidationError(message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code: "validation_error" });
}

function validateInteractionIdentity(input: unknown): void {
  if (!isRecord(input) || typeof input.sessionKey !== "string" || !input.sessionKey.trim()
    || typeof input.requestId !== "string" || !input.requestId.trim()) {
    throw interactionValidationError("sessionKey and requestId must be non-empty strings.");
  }
}
