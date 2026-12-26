import { grantScope, proposeProjectRules, saveProjectGrant } from "../../permission/policy/projectGrants.js";
import { approvalScope, type ApprovalReviewer } from "../../permission/review/ApprovalReviewer.js";
import { randomUUID } from "node:crypto";
import type { CallbackHookHandler } from "../../extension/hooks/execution/CallbackHookExecutor.js";
import type { PilotDeckHookSyncOutput } from "../../extension/hooks/protocol/output.js";
import type { PermissionRule } from "../../permission/protocol/types.js";
import type { GatewayEvent } from "../protocol/types.js";
import type { GatewayPermissionBus, GatewayPermissionDecision } from "./GatewayPermissionBus.js";

export const GATEWAY_PERMISSION_CALLBACK_NAME = "pilotdeck.gateway.permission";

export type CreateGatewayPermissionHookOptions = {
  /** PilotDeck session this hook owns. Used to scope bus pending entries. */
  sessionKey: string;
  /** Shared permission bus where decisions arrive from the Web UI. */
  bus: GatewayPermissionBus;
  /**
   * Pump a {@link GatewayEvent} into the active `submitTurn` stream so the
   * Web UI sees a `permission_request` event and can show a banner.
   * Returns true when the event was delivered, false when no active turn
   * sink exists (in which case the hook auto-denies — there's nowhere to
   * surface the prompt).
   */
  emit: (event: GatewayEvent) => boolean;
  /**
   * Live `permissionRules.allow` array shared with the session's
   * `PermissionContext`. When the user grants with `remember=true` the
   * hook pushes a session-scoped allow rule here so subsequent calls to
   * the same tool inside this session short-circuit the ask path.
   */
  permissionRules: PermissionRule[];
  /** Inject a deterministic UUID for tests. */
  uuid?: () => string;
  reviewer?: ApprovalReviewer;
  project?: { key: string; env: NodeJS.ProcessEnv; onApproved?: (rules: string[]) => void };
};

/**
 * Build a callback hook handler that bridges the agent's PermissionRequest
 * lifecycle event to the Web UI's permission banner. The full round-trip:
 *
 *   1. `ToolRuntime.runTool()` decides `ask` for an un-whitelisted tool.
 *   2. `dispatchLifecycle("PermissionRequest", ...)` runs the registered
 *      callback hook (this handler).
 *   3. Handler emits a `permission_request` GatewayEvent into the
 *      active `submitTurn` queue, mints a `requestId`, and parks itself
 *      on a Promise registered with the GatewayPermissionBus.
 *   4. The client calls `permissionDecide` and the bus resolves the Promise.
 *   5. On `saveRules`, revalidate the server proposal and save it for this
 *      project before authorizing execution. Legacy channel decisions with
 *      `remember` only affect the live session.
 *   6. Return a hook output containing `specific.decision`, which the
 *      HookRuntime turns into a `permission_request_result` effect that
 *      ToolRuntime maps back into an allow/deny final decision.
 *
 * If there's no active submit-turn sink for the session (which would
 * mean nobody can see the banner), the hook denies immediately — better
 * a clean denial than a silent hang.
 */
export function createGatewayPermissionHook(
  options: CreateGatewayPermissionHookOptions,
): CallbackHookHandler {
  return async ({ hookInput, signal }) => {
    const toolName = typeof hookInput.toolName === "string" ? hookInput.toolName : "UnknownTool";
    const toolCallId = typeof hookInput.toolCallId === "string"
      ? hookInput.toolCallId
      : typeof hookInput.toolUseId === "string"
        ? hookInput.toolUseId
        : "";
    const payload = "toolInput" in hookInput
      ? hookInput.toolInput
      : "input" in hookInput
        ? hookInput.input
        : {};
    const scope = approvalScope.getStore();
    if (scope && options.reviewer && scope.toolCallId === toolCallId && scope.request.toolName === toolName) {
      const review = await options.reviewer(scope, signal);
      scope.record = review;
      signal?.throwIfAborted();
      scope.signal?.throwIfAborted();
      if (review.reason === "denied") {
        return { type: "sync", specific: { hookEventName: "PermissionRequest",
          decision: { behavior: "deny", message: "Guardian denied the proposed action." },
        } } satisfies PilotDeckHookSyncOutput;
      }
      if (review.reason === "approved") {
        // A review is strictly one-shot. Never create a session or personal grant.
        return { type: "sync", specific: { hookEventName: "PermissionRequest", decision: { behavior: "allow" } } } satisfies PilotDeckHookSyncOutput;
      }
    }
    const requestId = options.uuid ? options.uuid() : randomUUID();

    const grant = grantScope.getStore();
    const project = options.project;
    const canSave = project && grant?.eligible && grant.toolCallId === toolCallId && grant.tool === toolName
      && scope?.record?.reason !== "manual";
    const proposedRules = canSave ? proposeProjectRules(toolName, payload, grant.context) : [];
    const delivered = options.emit({
      type: "permission_request",
      requestId,
      toolName,
      payload,
      ...(grant ? { proposedRules } : {}),
      ...(scope?.record ? { reviewReason: scope.record.reason } : {}),
    });

    if (!delivered) {
      return {
        type: "sync",
        specific: {
          hookEventName: "PermissionRequest",
          decision: {
            behavior: "deny",
            message: "Permission prompt could not be delivered to the Web UI.",
          },
        },
      } satisfies PilotDeckHookSyncOutput;
    }

    let onAbort: (() => void) | undefined;
    const decision = await new Promise<GatewayPermissionDecision>((resolve, reject) => {
      options.bus.register(options.sessionKey, {
        requestId,
        toolCallId,
        toolName,
        resolve,
        reject,
      });
      if (signal) {
        if (signal.aborted) {
          reject(new Error("Hook aborted before permission decision."));
          return;
        }
        onAbort = () => reject(new Error("Hook aborted before permission decision."));
        signal.addEventListener("abort", onAbort, { once: true });
      }
    }).finally(() => {
      if (signal && onAbort) signal.removeEventListener("abort", onAbort);
    });

    if (decision.decision === "allow" && decision.saveRules === true) {
      let saved = false;
      if (canSave && proposedRules.length && !signal?.aborted) {
        try {
          saved = saveProjectGrant(project.key, toolName, payload, grant.context, proposedRules, project.env);
        } catch {
          // A failed write must not authorize this call or create a live grant.
        }
      }
      if (!saved) return {
        type: "sync", specific: { hookEventName: "PermissionRequest", decision: {
          behavior: "deny", message: "The project permission could not be saved. Check the current rules and retry.",
        } },
      } satisfies PilotDeckHookSyncOutput;
    } else if (!grant && decision.decision === "allow" && decision.remember) {
      // Mutate the live array shared with PermissionContext.rules.allow
      // so the next tool.checkPermissions() / decide() in this same turn
      // walks the allow branch instead of asking again.
      const rules = extractSessionAllowRules(hookInput.permissionSuggestions, toolName);
      const rulesToRemember = rules.length > 0
        ? rules
        : [{ source: "session" as const, behavior: "allow" as const, toolName }];

      for (const rule of rulesToRemember) {
        const alreadyAllowed = options.permissionRules.some(
          (existing) =>
            existing.behavior === "allow"
            && existing.toolName === rule.toolName
            && existing.pattern === rule.pattern,
        );
        if (!alreadyAllowed) {
          options.permissionRules.push(rule);
        }
      }
    }

    if (canSave && decision.decision === "allow" && proposedRules.length) project.onApproved?.(proposedRules);
    return {
      type: "sync",
      specific: {
        hookEventName: "PermissionRequest",
        decision:
          decision.decision === "allow"
            ? { behavior: "allow" }
            : { behavior: "deny", message: decision.reason },
      },
    } satisfies PilotDeckHookSyncOutput;
  };
}

function extractSessionAllowRules(value: unknown, fallbackToolName: string): PermissionRule[] {
  if (!Array.isArray(value)) return [];
  const allowSession = value.find((option) =>
    isRecord(option) && option.id === "allow_session" && Array.isArray(option.rules)
  );
  if (!isRecord(allowSession) || !Array.isArray(allowSession.rules)) return [];

  return allowSession.rules.flatMap((candidate) => {
    if (!isRecord(candidate)) return [];
    const toolName = typeof candidate.toolName === "string" && candidate.toolName
      ? candidate.toolName
      : fallbackToolName;
    if (!toolName) return [];
    return [{
      source: "session" as const,
      behavior: "allow" as const,
      toolName,
      ...(typeof candidate.pattern === "string" && candidate.pattern ? { pattern: candidate.pattern } : {}),
    }];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
