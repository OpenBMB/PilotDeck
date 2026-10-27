import type {
  AgentTranscriptDiagnostic,
  AgentTranscriptEntry,
} from "../transcript/TranscriptEntry.js";
import type { ReadTranscriptOptions } from "../transcript/TranscriptReader.js";

export type SessionPersistenceReadResult = {
  entries: AgentTranscriptEntry[];
  diagnostics: AgentTranscriptDiagnostic[];
};

export type SessionFormatUpgradeResult = {
  status: "unchanged" | "upgraded";
  fromVersion: 0 | 1;
  toVersion: 1;
  backupPath?: string;
};

export type SessionPersistence = {
  /** Hold exclusive write ownership before restoring or admitting session work. */
  acquireWriter?(): Promise<void>;
  /** Stop accepting writes, drain admitted appends and release write ownership. */
  close?(): Promise<void>;
  /** Capture a JSON value before returning; reject this append on serialization or IO failure. */
  append(entry: AgentTranscriptEntry): Promise<void>;
  /** Return isolated values after draining earlier writes; the selected backend owns read limits. */
  load(options?: ReadTranscriptOptions): Promise<SessionPersistenceReadResult>;
  /** Explicit exclusive format upgrade; reads never rewrite the original history. */
  upgradeFormat?(): Promise<SessionFormatUpgradeResult>;
  /** Drain prior writes; individual append promises report their own errors. No cancellation port. */
  flush(): Promise<void>;
};
