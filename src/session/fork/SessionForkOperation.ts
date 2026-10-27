import { isDeepStrictEqual } from "node:util";
import { isAbsolute, resolve } from "node:path";
import { commitTranscript } from "../../agent/runtime/context/CommitReceipt.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence,
  sanitizeSessionIdForPath, type AgentProjectSessionStorage } from "../storage/ProjectSessionStorage.js";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";
import type { ForkOperationFact, ForkOperationScope, ForkOperationState, ProjectSessionForkPort } from "./ProjectSessionForkPort.js";

function validateScope(input: ForkOperationScope): void {
  if (![input.projectRoot, input.pilotHome, input.sourceSessionId, input.operationId].every(value => typeof value === "string" && value.trim())) {
    throw new TypeError("Fork operation requires an exact source scope and operationId");
  }
  if (input.chatDir !== undefined && (typeof input.chatDir !== "string" || !isAbsolute(input.chatDir))) {
    throw new TypeError("Fork native chatDir must be an absolute directory");
  }
}

function fold(entries: readonly AgentTranscriptEntry[], input: ForkOperationScope): ForkOperationState {
  const facts = entries.filter(entry => entry.type === "session_metadata"
    && entry.metadata.forkOperation?.operationId === input.operationId
    && entry.metadata.forkOperation.sourceSessionId === input.sourceSessionId);
  let planned: ForkOperationFact | undefined;
  let completed: ForkOperationFact | undefined;
  for (const entry of facts) {
    if (entry.type !== "session_metadata") continue;
    const fact = entry.metadata.forkOperation!;
    if (entry.sessionId !== input.sourceSessionId || fact.version !== 1 || !fact.payload || !fact.plan?.targetSessionId
      || !fact.plan.result || fact.plan.result.newSessionKey !== fact.plan.targetSessionId || !entry.runtimeCommit?.receiptId
      || entry.runtimeCommit.owner !== "transcript" || !isDeepStrictEqual(entry.runtimeCommit.input, fact)) {
      return { operationId: input.operationId, status: "result_unknown" };
    }
    if (fact.phase === "planned" && !planned && !completed) planned = fact;
    else if (fact.phase === "completed" && planned && !completed
      && isDeepStrictEqual(fact.plan, planned.plan) && isDeepStrictEqual(fact.payload, planned.payload)
      && fact.result?.newSessionKey === planned.plan.targetSessionId) completed = fact;
    else return { operationId: input.operationId, status: "result_unknown" };
  }
  if (!planned) return { operationId: input.operationId, status: "not_found" };
  return structuredClone({ operationId: input.operationId, status: completed ? "completed" : "pending",
    payload: planned.payload, plan: planned.plan, ...(completed ? { result: completed.result } : {}) });
}

async function withWriter<Result>(input: ForkOperationScope & { sourceStorage?: AgentProjectSessionStorage },
  body: (storage: AgentProjectSessionStorage, entries: readonly AgentTranscriptEntry[]) => Promise<Result>): Promise<Result> {
  const owned = !input.sourceStorage;
  if (input.chatDir !== undefined && input.sourceStorage) {
    const chatDir = resolve(input.chatDir), safeId = sanitizeSessionIdForPath(input.sourceSessionId);
    const storage = input.sourceStorage;
    if (resolve(storage.chatDir) !== chatDir || resolve(storage.transcriptPath) !== resolve(chatDir, `${safeId}.jsonl`)
      || resolve(storage.fileHistoryDir) !== resolve(chatDir, safeId, "file-history")
      || resolve(storage.subagentsDir) !== resolve(chatDir, safeId, "subagents") || storage.externalTranscriptStore) {
      throw new TypeError("Fork operation source storage does not match the selected native layout");
    }
  }
  const storage = input.sourceStorage ?? createAgentProjectSessionStorage({ projectRoot: input.projectRoot,
    pilotHome: input.pilotHome, chatDir: input.chatDir, sessionId: input.sourceSessionId });
  try {
    const loaded = owned ? await storage.restore() : await storage.events.read();
    if (loaded.diagnostics.some(item => item.severity === "error")
      || !loaded.entries.length || loaded.entries.some(entry => entry.sessionId !== input.sourceSessionId)) {
      throw new Error("Fork operation requires complete original source history");
    }
    return await body(storage, loaded.entries);
  } finally { if (owned) await storage.dispose(); }
}

export const querySessionForkOperation: NonNullable<ProjectSessionForkPort["queryOperation"]> = async input => {
  validateScope(input);
  const loaded = await readAgentProjectSessionPersistence({ projectRoot: input.projectRoot,
    pilotHome: input.pilotHome, chatDir: input.chatDir, sessionId: input.sourceSessionId });
  if (loaded.diagnostics.some(item => item.severity === "error")
    || loaded.entries.some(entry => entry.sessionId !== input.sourceSessionId)) {
    return { operationId: input.operationId, status: "result_unknown" };
  }
  const state = fold(loaded.entries, input);
  if (state.status === "completed" && !await targetExists(input, state.plan!.targetSessionId)) {
    return { ...state, status: "result_unknown", result: undefined };
  }
  return state;
};

async function targetExists(input: ForkOperationScope, sessionId: string): Promise<boolean> {
  const target = await readAgentProjectSessionPersistence({ projectRoot: input.projectRoot, pilotHome: input.pilotHome, chatDir: input.chatDir, sessionId });
  return target.entries.length > 0 && !target.diagnostics.some(item => item.severity === "error")
    && target.entries.every(entry => entry.sessionId === sessionId);
}

export const prepareSessionForkOperation: NonNullable<ProjectSessionForkPort["prepareOperation"]> = async input => {
  validateScope(input);
  const stable = structuredClone({ payload: input.payload, plan: input.plan });
  if (!stable.payload.fromEntryId?.trim() || typeof stable.payload.resumeAt !== "boolean"
    || typeof stable.payload.restoreFiles !== "boolean" || !stable.plan.targetSessionId?.trim()
    || stable.plan.targetSessionId === input.sourceSessionId || stable.plan.result.newSessionKey !== stable.plan.targetSessionId) {
    throw new TypeError("Invalid fork operation plan");
  }
  return withWriter(input, async (storage, entries) => {
    const previous = fold(entries, input);
    if (previous.status !== "not_found") {
      if (previous.payload && !isDeepStrictEqual(previous.payload, stable.payload)) throw new Error("Fork operation payload conflict");
      return { ...previous, created: false };
    }
    if (stable.plan.sourcePosition && !entries.some(entry => entry.entryId === stable.plan.sourcePosition!.entryId
      && entry.sequence === stable.plan.sourcePosition!.sequence)) throw new Error("Fork operation source cut is not original history");
    const fact: ForkOperationFact = { version: 1, sourceSessionId: input.sourceSessionId, operationId: input.operationId,
      ...stable, phase: "planned" };
    let created = false;
    try { created = await saveFact(storage, input, fact); }
    catch (error) {
      // A racing prepare may already own this operation with another random target.
      // Confirmation can reuse that plan, but must never grant another execution.
      const current = fold((await storage.events.read()).entries, input);
      if (current.payload && isDeepStrictEqual(current.payload, stable.payload)) return { ...current, created: false };
      throw error;
    }
    return { operationId: input.operationId, status: "pending", ...stable, created };
  });
};

export const completeSessionForkOperation: NonNullable<ProjectSessionForkPort["completeOperation"]> = async input => {
  validateScope(input);
  const result = structuredClone(input.result);
  return withWriter(input, async (storage, entries) => {
    const previous = fold(entries, input);
    if (previous.status === "completed") {
      if (!isDeepStrictEqual(previous.result, result)) throw new Error("Fork operation result conflict");
      return previous;
    }
    if (previous.status !== "pending" || !previous.plan || !previous.payload) throw new Error("Fork operation has no confirmed plan");
    if (result.newSessionKey !== previous.plan.targetSessionId) throw new Error("Fork operation target conflict");
    if (Object.entries(previous.plan.result).some(([key, value]) => !isDeepStrictEqual(result[key], value))) {
      throw new Error("Fork operation result differs from the confirmed plan");
    }
    if (!await targetExists(input, previous.plan.targetSessionId)) throw new Error("Fork operation target is not published");
    const fact: ForkOperationFact = { version: 1, sourceSessionId: input.sourceSessionId, operationId: input.operationId,
      payload: previous.payload, plan: previous.plan, phase: "completed", result };
    await saveFact(storage, input, fact);
    return { ...previous, status: "completed", result };
  });
};

async function saveFact(storage: AgentProjectSessionStorage, input: ForkOperationScope, fact: ForkOperationFact): Promise<boolean> {
  const turnId = `fork-operation:${input.operationId}`;
  const event = { type: "session_metadata" as const, metadata: { forkOperation: fact } };
  let saved = false;
  await commitTranscript(storage.transcript, `${turnId}:${fact.phase}`, fact,
    () => { saved = true; return storage.transcript.recordSessionEvent(input.sourceSessionId, turnId, event); },
    { sessionId: input.sourceSessionId, turnId, expectedEntries: [event] });
  return saved;
}
