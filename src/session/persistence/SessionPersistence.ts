import type {
  AgentTranscriptDiagnostic,
  AgentTranscriptEntry,
} from "../transcript/TranscriptEntry.js";

export type SessionPersistenceReadResult = {
  entries: AgentTranscriptEntry[];
  diagnostics: AgentTranscriptDiagnostic[];
};

export type SessionPersistence = {
  /** Hold exclusive write ownership before restoring or admitting session work. */
  acquireWriter?(): Promise<void>;
  /** Stop accepting writes, drain admitted appends and release write ownership. */
  close?(): Promise<void>;
  /** Capture a JSON value before returning; reject this append on serialization or IO failure. */
  append(entry: AgentTranscriptEntry): Promise<void>;
  /** Return isolated values after draining earlier writes. JSONL may include read diagnostics. */
  load(): Promise<SessionPersistenceReadResult>;
  /** Drain prior writes; individual append promises report their own errors. No cancellation port. */
  flush(): Promise<void>;
};
