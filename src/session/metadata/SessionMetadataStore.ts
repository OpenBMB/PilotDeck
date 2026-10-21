import { logCaughtError } from "../diagnostics/catchLog.js";
import type { AgentTranscriptWriter } from "../transcript/TranscriptWriter.js";
import type { SessionMetadataValue } from "../transcript/TranscriptEntry.js";
import { snapshotCandidate } from "./snapshotCandidate.js";

export type SessionMetadataStoreOptions = {
  transcript: AgentTranscriptWriter;
  sessionId: string;
  now?: () => Date;
};

export class SessionMetadataStore {
  private readonly now: () => Date;
  private metadata: SessionMetadataValue = {};
  private writeTail: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(private readonly options: SessionMetadataStoreOptions) {
    this.now = options.now ?? (() => new Date());
  }

  getSnapshot(): SessionMetadataValue {
    return cloneMetadata(this.metadata);
  }

  async saveTitle(title: string, turnId = "metadata"): Promise<void> {
    await this.record(turnId, { title, titleSource: "user", titleSourceTurnId: turnId, updatedAt: this.now().toISOString() });
  }

  async saveAiTitle(
    aiTitle: string,
    turnId = "metadata",
    provenance: Pick<SessionMetadataValue, "titleProviderId" | "titleModel" | "titleMessageSequences"> = {},
  ): Promise<void> {
    const candidate = snapshotCandidate({ aiTitle, ...provenance, updatedAt: this.now().toISOString() });
    await this.enqueue(async () => {
      if (this.metadata.title) {
        // A custom title is the durable user pin. Keep its source semantics
        // intact even if a previously-started provider finishes late.
        await this.persist(turnId, candidate);
        return;
      }
      await this.persist(turnId, {
        ...candidate,
        titleSource: candidate.titleProviderId ? "provider" : "fallback",
        titleSourceTurnId: turnId,
      });
    });
  }

  async saveTag(tag: string, turnId = "metadata"): Promise<void> {
    await this.record(turnId, { tag, updatedAt: this.now().toISOString() });
  }

  async savePullRequest(
    linkedPullRequest: NonNullable<SessionMetadataValue["linkedPullRequest"]>,
    turnId = "metadata",
  ): Promise<void> {
    await this.record(turnId, { linkedPullRequest, updatedAt: this.now().toISOString() });
  }

  async saveMode(mode: NonNullable<SessionMetadataValue["mode"]>, turnId = "metadata"): Promise<void> {
    await this.record(turnId, { mode, updatedAt: this.now().toISOString() });
  }

  /**
   * Restore previously-loaded metadata into the in-memory snapshot without
   * writing to the transcript. Called during resume to seed the store from
   * the replayed metadata.
   */
  restoreFromReplay(metadata: SessionMetadataValue): void {
    this.metadata = mergeMetadata(this.metadata, snapshotCandidate(metadata));
  }

  /**
   * Re-append the current metadata snapshot as a new session_metadata entry
   * at the tail of the transcript. This ensures `readSessionLite()` (which
   * reads head + tail) can see the latest metadata without scanning the
   * entire file. Legacy calls this `reAppendSessionMetadata()`.
   */
  async reappendTail(turnId = "metadata-reappend"): Promise<void> {
    await this.enqueue(async () => {
      const snapshot = this.getSnapshot();
      const hasValues = Object.values(snapshot).some((value) => value !== undefined);
      if (!hasValues) {
        return;
      }
      if (!this.options.transcript.recordSessionMetadata) {
        return;
      }
      await this.options.transcript.recordSessionMetadata(
        this.options.sessionId,
        turnId,
        { ...snapshot, isSnapshot: true, updatedAt: this.now().toISOString() },
      );
    });
  }

  async record(turnId: string, metadata: SessionMetadataValue): Promise<void> {
    const candidate = snapshotCandidate(metadata);
    await this.enqueue(() => this.persist(turnId, candidate));
  }

  private async persist(turnId: string, candidate: SessionMetadataValue): Promise<void> {
    if (!this.options.transcript.recordSessionMetadata) {
      throw new Error("Transcript writer does not support session metadata entries.");
    }
    await this.options.transcript.recordSessionMetadata(this.options.sessionId, turnId, candidate);
    this.metadata = mergeMetadata(this.metadata, candidate);
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    if (this.closed) return Promise.reject(new Error("Session metadata store is closed"));
    const write = this.writeTail.then(operation);
    this.writeTail = write.catch((caughtError: unknown) => { logCaughtError("src/session/metadata/SessionMetadataStore.ts:114 SessionMetadataStore.enqueue", caughtError, { sessionId: this.options.sessionId }); return undefined; });
    return write;
  }

  close(): Promise<void> {
    this.closed = true;
    return this.writeTail;
  }
}

export function mergeMetadata(first: SessionMetadataValue, second: SessionMetadataValue): SessionMetadataValue {
  const { loopPluginStateHistory: _firstPluginState, forkOperation: _firstFork, ...previous } = first;
  const { loopPluginStateHistory: _secondPluginState, forkOperation: _secondFork, ...next } = second;
  return {
    ...previous,
    ...next,
    title: second.title ?? first.title,
    linkedPullRequest: second.linkedPullRequest ?? first.linkedPullRequest,
  };
}

function cloneMetadata(metadata: SessionMetadataValue): SessionMetadataValue {
  const snapshot = structuredClone(metadata);
  return { ...snapshot, linkedPullRequest: snapshot.linkedPullRequest };
}
