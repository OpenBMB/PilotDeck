import { randomUUID, timingSafeEqual } from "node:crypto";
import type { A2AServerTaskBinding, A2AServerWait } from "../session/events/A2AObservation.js";

export type A2AServerTaskAuthVerifier = (input: Readonly<{
  binding: A2AServerTaskBinding; wait: A2AServerWait; proof: string;
}>) => boolean | Promise<boolean>;

export type A2AServerContinuationConfiguration = Readonly<{
  kind: "input" | "permission" | "auth";
  prompt: string;
  ttlMs?: number;
  authVerifier?: A2AServerTaskAuthVerifier;
}>;

export type A2AServerContinuationPolicy = Readonly<{
  produce(input: Readonly<{ binding: A2AServerTaskBinding; message: Record<string, unknown> }>): A2AServerWait;
  validate(input: Readonly<{
    binding: A2AServerTaskBinding; wait: A2AServerWait; message: Record<string, unknown>;
    metadata?: Record<string, unknown>; authProof?: string;
  }>): Promise<Readonly<{ action: "run" | "reject" }>>;
}>;

export class A2AServerContinuationError extends Error {
  constructor(readonly code: "INVALID_CONTINUATION_POLICY" | "INVALID_TASK_CONTINUATION" | "TASK_WAIT_EXPIRED" | "TASK_AUTH_REQUIRED") {
    super({
      INVALID_CONTINUATION_POLICY: "Invalid A2A task continuation policy.",
      INVALID_TASK_CONTINUATION: "Invalid A2A task continuation.",
      TASK_WAIT_EXPIRED: "The A2A task wait has expired.",
      TASK_AUTH_REQUIRED: "Independent task authentication is required.",
    }[code]);
    this.name = "A2AServerContinuationError";
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function boundMessage(binding: A2AServerTaskBinding, message: Record<string, unknown>, followup: boolean): boolean {
  return nonempty(message.messageId) && message.role === "ROLE_USER"
    && (followup ? message.taskId === binding.taskId : message.taskId === undefined || message.taskId === binding.taskId)
    && (message.contextId === undefined || message.contextId === binding.contextId);
}

function validateWait(binding: A2AServerTaskBinding, sourceRunId: string, wait: A2AServerWait, message: Record<string, unknown>): void {
  if (!wait || !nonempty(wait.waitId) || !nonempty(wait.requestId) || !nonempty(wait.sourceMessageId)
    || !nonempty(sourceRunId) || wait.sourceRunId !== sourceRunId
    || typeof wait.createdAt !== "string" || typeof wait.expiresAt !== "string"
    || !Number.isFinite(Date.parse(wait.createdAt)) || !Number.isFinite(Date.parse(wait.expiresAt))
    || Date.parse(wait.expiresAt) <= Date.parse(wait.createdAt) || Date.parse(wait.createdAt) > Date.now()
    || !record(wait.request) || !boundMessage(binding, message, true) || message.messageId === wait.sourceMessageId) {
    throw new A2AServerContinuationError("INVALID_TASK_CONTINUATION");
  }
  if (Date.now() >= Date.parse(wait.expiresAt)) throw new A2AServerContinuationError("TASK_WAIT_EXPIRED");
}

/** Validates input only; the original wait facts must separately prove terminal drain and fresh consumption. */
export async function validateA2AServerExecutingInputContinuation(input: Readonly<{
  binding: A2AServerTaskBinding; sourceRunId: string; wait: A2AServerWait; message: Record<string, unknown>;
}>): Promise<Readonly<{ action: "run" }>> {
  const { binding, sourceRunId, wait, message } = input;
  validateWait(binding, sourceRunId, wait, message);
  if (wait.kind !== "input" || wait.request.profile !== "executing_input"
    || wait.request.toolName !== "request_user_input" || !nonempty(wait.request.toolCallId)
    || !Array.isArray(message.parts) || !message.parts.some(part => record(part) && nonempty(part.text))) {
    throw new A2AServerContinuationError("INVALID_TASK_CONTINUATION");
  }
  return { action: "run" };
}

/** Approval admits new input only. It grants nothing to the old request or any future tool call. */
export async function validateA2AServerExecutingPermissionContinuation(input: Readonly<{
  binding: A2AServerTaskBinding; sourceRunId: string; wait: A2AServerWait; message: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}>): Promise<Readonly<{ action: "run" | "reject" }>> {
  const { binding, sourceRunId, wait, message, metadata } = input;
  validateWait(binding, sourceRunId, wait, message);
  if (wait.kind !== "permission" || wait.request.profile !== "executing_permission"
    || !nonempty(wait.request.toolName) || !nonempty(wait.request.toolCallId)
    || (metadata !== undefined && !record(metadata))) {
    throw new A2AServerContinuationError("INVALID_TASK_CONTINUATION");
  }
  const decision = metadata?.permissionDecision;
  if (!record(decision) || Object.keys(decision).length !== 2 || decision.requestId !== wait.requestId
    || !["allow", "deny"].includes(decision.decision as string)) {
    throw new A2AServerContinuationError("INVALID_TASK_CONTINUATION");
  }
  if (decision.decision === "deny") return { action: "reject" };
  if (!Array.isArray(message.parts) || !message.parts.some(part => record(part) && nonempty(part.text))) {
    throw new A2AServerContinuationError("INVALID_TASK_CONTINUATION");
  }
  return { action: "run" };
}

/** A separate host credential for task admission; never use the server Bearer here. */
export function createA2AServerTaskTokenVerifier(token: string): A2AServerTaskAuthVerifier {
  if (!nonempty(token) || /[\r\n]/.test(token)) throw new A2AServerContinuationError("INVALID_CONTINUATION_POLICY");
  const credential = Buffer.from(token, "utf8");
  return ({ proof }) => {
    const supplied = Buffer.from(typeof proof === "string" ? proof : "", "utf8");
    return supplied.length === credential.length && timingSafeEqual(supplied, credential);
  };
}

/** Stateless policy only. The original transcript owns wait publication and once consumption. */
export function createA2AServerContinuationPolicy(configuration: A2AServerContinuationConfiguration): A2AServerContinuationPolicy {
  const ttlMs = configuration?.ttlMs ?? 15 * 60 * 1000;
  if (!configuration || !["input", "permission", "auth"].includes(configuration.kind)
    || !nonempty(configuration.prompt) || !Number.isSafeInteger(ttlMs) || ttlMs <= 0
    || (configuration.kind === "auth" && typeof configuration.authVerifier !== "function")) {
    throw new A2AServerContinuationError("INVALID_CONTINUATION_POLICY");
  }
  const { kind, prompt, authVerifier } = configuration;
  return Object.freeze({
    produce({ binding, message }) {
      if (!boundMessage(binding, message, false)) throw new A2AServerContinuationError("INVALID_TASK_CONTINUATION");
      const createdAt = Date.now();
      if (!Number.isSafeInteger(createdAt + ttlMs) || createdAt + ttlMs > 8.64e15) throw new A2AServerContinuationError("INVALID_CONTINUATION_POLICY");
      const requestId = randomUUID();
      return Object.freeze({ waitId: randomUUID(), kind, requestId, sourceMessageId: message.messageId as string,
        sourceRunId: binding.runId, createdAt: new Date(createdAt).toISOString(), expiresAt: new Date(createdAt + ttlMs).toISOString(),
        request: Object.freeze({ profile: "host_admission", prompt, ...(kind === "auth" ? { challengeId: requestId } : {}) }),
      });
    },
    async validate({ binding, wait, message, metadata, authProof }) {
      validateWait(binding, binding.runId, wait, message);
      if (wait.kind !== kind || wait.request.profile !== "host_admission" || !nonempty(wait.request.prompt)
        || (metadata !== undefined && !record(metadata))) {
        throw new A2AServerContinuationError("INVALID_TASK_CONTINUATION");
      }
      if (kind === "permission") {
        const decision = metadata?.permissionDecision;
        if (!record(decision) || Object.keys(decision).length !== 2
          || decision.requestId !== wait.requestId || !["allow", "deny"].includes(decision.decision as string)) {
          throw new A2AServerContinuationError("INVALID_TASK_CONTINUATION");
        }
        return { action: decision.decision === "allow" ? "run" : "reject" };
      }
      if (kind === "auth") {
        if (wait.request.challengeId !== wait.requestId || metadata?.challengeId !== wait.requestId || !nonempty(authProof)) {
          throw new A2AServerContinuationError("TASK_AUTH_REQUIRED");
        }
        let verified = false;
        try { verified = await authVerifier!({ binding, wait, proof: authProof }) === true; } catch { /* Public errors never carry verifier credentials. */ }
        if (!verified) throw new A2AServerContinuationError("TASK_AUTH_REQUIRED");
      } else if (!Array.isArray(message.parts) || !message.parts.some(part => record(part) && nonempty(part.text))) {
        throw new A2AServerContinuationError("INVALID_TASK_CONTINUATION");
      }
      return { action: "run" };
    },
  });
}
