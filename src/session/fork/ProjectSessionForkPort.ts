import type { ProjectSessionStorageProvider } from "../storage/ProjectSessionStorageProvider.js";
import { createProjectSessionDataPlane } from "../storage/ProjectSessionDataPlane.js";
export { ProjectSessionForkUnavailableError } from "../storage/ProjectSessionDataPlane.js";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";

/** Durable fork plan prepared by a Web/application consumer. */
export type ProjectSessionForkInput = {
  projectRoot: string;
  pilotHome: string;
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
    files: { status: "current" | "unavailable"; reason?: string };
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
