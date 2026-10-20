import type { ModelInvocationAccounting } from "../../model/protocol/accounting.js";
import type { AgentModelInvocationSettledTranscriptEntry, AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";

export type ModelInvocationIdentity = {
  sessionId: string;
  turnId: string;
  runId: string;
  operationId: string;
  invocationId: string;
};

export type ModelInvocationSettlementQuery =
  | { state: "settled"; accounting: ModelInvocationAccounting }
  | { state: "unknown" };

export function settlementIdentity(entry: ModelInvocationIdentity): ModelInvocationIdentity {
  return {
    sessionId: entry.sessionId,
    turnId: entry.turnId,
    runId: entry.runId,
    operationId: entry.operationId,
    invocationId: entry.invocationId,
  };
}

export function settlementIdentityKey(identity: ModelInvocationIdentity): string {
  return JSON.stringify([
    identity.sessionId,
    identity.turnId,
    identity.runId,
    identity.operationId,
    identity.invocationId,
  ]);
}

export function validateModelInvocationIdentity(identity: ModelInvocationIdentity): void {
  for (const [name, value] of Object.entries(identity)) {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new Error(`Model invocation settlement ${name} must be a non-empty string.`);
    }
  }
}

export function validateModelInvocationAccounting(accounting: ModelInvocationAccounting): void {
  if (!isRecord(accounting)) throw new Error("Model invocation settlement accounting must be an object.");
  if (typeof accounting.invocationId !== "string" || accounting.invocationId.trim().length === 0) {
    throw new Error("Model invocation settlement accounting invocationId must be non-empty.");
  }
  if (accounting.coverage !== "attempts" && accounting.coverage !== "single_attempt_estimate") {
    throw new Error("Model invocation settlement accounting coverage is invalid.");
  }
  if (!Array.isArray(accounting.attempts)) throw new Error("Model invocation settlement attempts must be an array.");
  if (!Number.isFinite(accounting.knownCostUsd) || accounting.knownCostUsd < 0) {
    throw new Error("Model invocation settlement knownCostUsd must be finite and non-negative.");
  }
  if (accounting.completeness !== undefined) {
    if (!isRecord(accounting.completeness)) throw new Error("Model invocation settlement completeness is invalid.");
    for (const field of ["unknownUsageCount", "unknownCostCount", "legacyUnknownCount"] as const) {
      const value = accounting.completeness[field];
      if (!Number.isSafeInteger(value) || value < 0) {
        throw new Error(`Model invocation settlement completeness.${field} is invalid.`);
      }
    }
  }
  const attemptIds = new Set<string>();
  let knownCost = 0;
  for (const attempt of accounting.attempts) {
    if (!isRecord(attempt)) throw new Error("Model invocation settlement attempt is invalid.");
    for (const field of ["attemptId", "provider", "model", "costSource"] as const) {
      if (typeof attempt[field] !== "string" || attempt[field].trim().length === 0) {
        throw new Error(`Model invocation settlement attempt ${field} is invalid.`);
      }
    }
    if (attemptIds.has(attempt.attemptId)) throw new Error(`Model invocation settlement attemptId is duplicated: ${attempt.attemptId}.`);
    attemptIds.add(attempt.attemptId);
    if (attempt.status !== "completed" && attempt.status !== "failed" && attempt.status !== "cancelled") {
      throw new Error("Model invocation settlement attempt status is invalid.");
    }
    if (attempt.usageSource !== "provider" && attempt.usageSource !== "estimated" && attempt.usageSource !== "unknown") {
      throw new Error("Model invocation settlement attempt usageSource is invalid.");
    }
    if (attempt.usage !== undefined) validateUsage(attempt.usage);
    if (attempt.costUsd !== undefined) {
      if (!Number.isFinite(attempt.costUsd) || attempt.costUsd < 0) throw new Error("Model invocation settlement attempt costUsd is invalid.");
      knownCost += attempt.costUsd;
    }
  }
  if (knownCost !== accounting.knownCostUsd) throw new Error("Model invocation settlement knownCostUsd does not match attempt costs.");
}

export function validateModelInvocationSettlementEntry(entry: AgentModelInvocationSettledTranscriptEntry): void {
  if (entry.schemaVersion !== 1) throw new Error("Model invocation settlement schemaVersion is unsupported.");
  validateModelInvocationIdentity({
    sessionId: entry.sessionId,
    turnId: entry.turnId,
    runId: entry.runId,
    operationId: entry.operationId,
    invocationId: entry.invocationId,
  });
  if (entry.accounting.invocationId !== entry.invocationId) {
    throw new Error("Model invocation settlement accounting identity does not match the entry.");
  }
  validateModelInvocationAccounting(entry.accounting);
}

export function sameModelInvocationSettlement(
  left: AgentModelInvocationSettledTranscriptEntry,
  right: AgentModelInvocationSettledTranscriptEntry,
): boolean {
  return stableJson(left.accounting) === stableJson(right.accounting);
}

export function sameModelInvocationAccounting(left: ModelInvocationAccounting, right: ModelInvocationAccounting): boolean {
  return stableJson(left) === stableJson(right);
}

export function findModelInvocationSettlements(
  entries: readonly AgentTranscriptEntry[],
  identity: ModelInvocationIdentity,
): AgentModelInvocationSettledTranscriptEntry[] {
  return entries.filter((entry): entry is AgentModelInvocationSettledTranscriptEntry =>
    entry.type === "model_invocation_settled"
    && entry.sessionId === identity.sessionId
    && entry.turnId === identity.turnId
    && entry.runId === identity.runId
    && entry.operationId === identity.operationId
    && entry.invocationId === identity.invocationId,
  );
}

function validateUsage(usage: unknown): void {
  if (!isRecord(usage)) throw new Error("Model invocation settlement usage is invalid.");
  for (const [key, value] of Object.entries(usage)) {
    if (value === undefined) continue;
    if (typeof value === "number" && (!Number.isFinite(value) || value < 0)) {
      throw new Error(`Model invocation settlement usage.${key} is invalid.`);
    }
  }
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stableJson(value: unknown): string {
  return JSON.stringify(normalizeJson(value));
}

function normalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeJson);
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => [key, normalizeJson(value[key])]),
    );
  }
  return value;
}
