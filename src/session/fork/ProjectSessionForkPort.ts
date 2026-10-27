import type { ProjectSessionStorageProvider } from "../storage/ProjectSessionStorageProvider.js";
import { createProjectSessionDataPlane } from "../storage/ProjectSessionDataPlane.js";
export { ProjectSessionForkUnavailableError } from "../storage/ProjectSessionDataPlane.js";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";
import type { AgentProjectSessionStorage } from "../storage/ProjectSessionStorage.js";

export type ForkOperationPayload = Readonly<{
  fromEntryId: string; resumeAt: boolean; restoreFiles: boolean; resumeDropsTurn?: string; title?: string;
}>;
export type ForkOperationPlan = Readonly<{
  sourcePosition?: { readonly entryId: string; readonly sequence: number };
  targetSessionId: string;
  result: Readonly<Record<string, unknown>>;
}>;
export type ForkOperationFact = Readonly<{
  version: 1; sourceSessionId: string; operationId: string; payload: ForkOperationPayload; plan: ForkOperationPlan;
  phase: "planned" | "completed";
  result?: Readonly<Record<string, unknown>>;
}>;
export type ForkOperationScope = {
  projectRoot: string; pilotHome: string; sourceSessionId: string; operationId: string;
  /** Owner-resolved absolute native directory; standard sanitized JSONL/auxiliary layout only, not external persistence. */
  chatDir?: string;
};
export type ForkOperationState = {
  operationId: string; status: "not_found" | "pending" | "completed" | "result_unknown";
  payload?: ForkOperationPayload; plan?: ForkOperationPlan; result?: Readonly<Record<string, unknown>>;
};

/** Durable fork plan prepared by a Web/application consumer. */
export type ProjectSessionForkInput = {
  projectRoot: string;
  pilotHome: string;
  /** Same native layout as ForkOperationScope.chatDir; caller validates adapter paths before forwarding. */
  chatDir?: string;
  sourceSessionId: string;
  targetSessionId: string;
  /** Original logical cut, excluding later closure facts carried only for validity. */
  sourcePosition?: { readonly entryId: string; readonly sequence: number };
  /** Target-session entries, including the fork metadata entry. */
  entries: readonly AgentTranscriptEntry[];
  /** Host execution-storage retargeting for copied child transcript references. */
  transformAuxiliaryEntry?: (entry: AgentTranscriptEntry) => AgentTranscriptEntry;
};

/**
 * Provider-owned durable fork transaction.
 *
 * The caller owns fork-point selection and user-facing metadata. The selected
 * persistence provider owns writing the target stream, any auxiliary artifact
 * transfer, and publication/cleanup semantics for its own backend.
 */
export type ProjectSessionForkResult = {
  /** Each owner reports its own recovery; auxiliary copying proves none of these. */
  recovery?: {
    history: { status: "restored" | "unavailable"; entryId?: string; sequence?: number; reason?: string };
    plugins: { status: "restored" | "unavailable"; entryId?: string; sequence?: number; reason?: string };
    files: { status: "current" | "partial" | "unavailable"; reason?: string; messageId?: string;
      checkpoint?: import("../filesystem/ForkFileCheckpoint.js").ForkFileCheckpoint;
      filesChanged?: readonly string[]; missing?: readonly string[]; conflicts?: readonly string[];
      coverage?: "tracked_only"; complete?: false };
    world: { status: "unavailable"; reason?: string };
  };
  auxiliary: {
    completeness: "complete" | "incomplete";
    scopes: readonly {
      scope: "tool-results" | "file-history" | "subagents";
      status: "copied" | "absent" | "unavailable" | "failed";
      reason?: string;
    }[];
  };
};

export type ProjectSessionForkPort = {
  fork(input: ProjectSessionForkInput): Promise<void | ProjectSessionForkResult>;
  prepareOperation?(input: ForkOperationScope & { payload: ForkOperationPayload; plan: ForkOperationPlan;
    sourceStorage?: AgentProjectSessionStorage }): Promise<ForkOperationState & { created: boolean }>;
  completeOperation?(input: ForkOperationScope & { result: Readonly<Record<string, unknown>>;
    sourceStorage?: AgentProjectSessionStorage }): Promise<ForkOperationState>;
  queryOperation?(input: ForkOperationScope): Promise<ForkOperationState>;
};

export type CreateProjectSessionForkPortOptions = {
  storageProvider?: ProjectSessionStorageProvider;
};

/** Raised instead of falling back to JSONL for a selected backend. */
/** @deprecated Resolve ProjectSessionDataPlane once in application composition. */
export function createProjectSessionForkPort(
  options: CreateProjectSessionForkPortOptions = {},
): ProjectSessionForkPort {
  return createProjectSessionDataPlane(options).fork;
}
