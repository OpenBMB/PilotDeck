import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";
import type {
  SessionPersistence,
  SessionPersistenceReadResult,
} from "./SessionPersistence.js";

export class InMemorySessionPersistence implements SessionPersistence {
  private readonly storedEntries: AgentTranscriptEntry[] = [];

  get entries(): AgentTranscriptEntry[] {
    return structuredClone(this.storedEntries);
  }

  async append(entry: AgentTranscriptEntry): Promise<void> {
    this.storedEntries.push(JSON.parse(JSON.stringify(entry)) as AgentTranscriptEntry);
  }

  async load(): Promise<SessionPersistenceReadResult> {
    return { entries: this.entries, diagnostics: [] };
  }

  flush(): Promise<void> {
    return Promise.resolve();
  }
}
