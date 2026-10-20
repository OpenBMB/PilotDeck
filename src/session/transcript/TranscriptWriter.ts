import type { CanonicalMessage } from "../../model/index.js";
import type { AgentTurnResult } from "../../agent/protocol/result.js";
import type {
  AgentControlBoundaryTranscriptEntry,
  AgentFileSnapshotRecordedTranscriptEntry,
  AgentStatusMessageTranscriptEntry,
  AgentTranscriptEntry,
  FileHistorySnapshotRecord,
  SessionMetadataValue,
} from "./TranscriptEntry.js";
import type { SessionEventDraft } from "../events/SessionEventStore.js";
import type { FileArtifact } from "../artifacts/FileArtifact.js";
import type { ModelInvocationIdentity, ModelInvocationSettlementQuery } from "../events/ModelInvocationSettlement.js";

export type AgentStatusMessageInput = Pick<
  AgentStatusMessageTranscriptEntry,
  "event" | "kind" | "text" | "detail"
>;

export type AgentTranscriptWriterState = {
  sequence: number;
  lastEntryId: string | null;
};

export type AgentTranscriptWriter = {
  recordSessionEvent(
    sessionId: string,
    turnId: string,
    event: SessionEventDraft,
  ): void | Promise<void>;
  recordAcceptedInput(
    sessionId: string,
    turnId: string,
    messages: CanonicalMessage[],
    metadata?: Record<string, unknown>,
  ): void | Promise<void>;
  recordDurableMessage(sessionId: string, turnId: string, message: CanonicalMessage): void | Promise<void>;
  recordAgentStatusMessage?(sessionId: string, turnId: string, status: AgentStatusMessageInput): void | Promise<void>;
  recordFileArtifacts?(sessionId: string, turnId: string, artifacts: FileArtifact[]): void | Promise<void>;
  recordFileHistorySnapshot?(
    sessionId: string,
    turnId: string,
    snapshot: FileHistorySnapshotRecord,
    snapshotKind: "create" | "update",
  ): void | Promise<void>;
  recordTurnResult(sessionId: string, turnId: string, result: AgentTurnResult): void | Promise<void>;
  recordSessionMetadata?(sessionId: string, turnId: string, metadata: SessionMetadataValue): void | Promise<void>;
  recordFileSnapshot?(
    sessionId: string,
    turnId: string,
    snapshot: Omit<AgentFileSnapshotRecordedTranscriptEntry, "type" | "sessionId" | "turnId" | "sequence" | "createdAt" | "entryId" | "parentEntryId">,
  ): void | Promise<void>;
  recordControlBoundary?(
    sessionId: string,
    turnId: string,
    boundary: AgentControlBoundaryTranscriptEntry["boundary"],
  ): void | Promise<void>;
  /** Atomically append a compaction boundary and its replacement surface. */
  recordCompactionReplacement?(
    sessionId: string,
    turnId: string,
    boundary: Extract<AgentControlBoundaryTranscriptEntry["boundary"], { kind: "compact"; subtype: "compact_boundary" }>,
    messages: CanonicalMessage[],
  ): void | Promise<void>;
  recordEntry?(entry: AgentTranscriptEntry): void | Promise<void>;
  snapshotState?(): AgentTranscriptWriterState;
  /**
   * Return every entry attributed to this operation in durable order, across
   * scopes. An incomplete or unreadable history must reject, rather than look
   * like an empty operation. The caller verifies scope and the complete batch;
   * finding one entry alone does not prove that the operation finished.
   */
  queryCommitEntries?(operationId: string): Promise<readonly AgentTranscriptEntry[]>;
  /** Read a persisted model settlement without recovering or changing the log. */
  queryInvocationAccounting?(identity: ModelInvocationIdentity): Promise<ModelInvocationSettlementQuery>;
  /** Stop accepting writes and wait for any in-flight append to finish. */
  close?(): Promise<void>;
};
