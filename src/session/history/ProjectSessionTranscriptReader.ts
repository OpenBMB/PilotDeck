import { logCaughtError } from "../diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";
import type { ProjectSessionStorageProvider } from "../storage/ProjectSessionStorageProvider.js";
import { nodeProjectSessionStorageProvider } from "../storage/ProjectSessionStorageProvider.js";
import type { SessionModuleAssemblySnapshot } from "../storage/SessionModuleAssembly.js";
import { readAgentProjectSessionPersistence } from "../storage/ProjectSessionStorage.js";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";
import type {
  SessionTranscriptReaderPort,
  SessionTranscriptReadInput,
  SessionUserPromptDigestInput,
  SessionUserPromptDigestResult,
} from "./SessionTranscriptReaderPort.js";

export type CreateProjectSessionTranscriptReaderOptions = {
  /** Application-selected durable backend; JSONL remains the native default. */
  storageProvider?: ProjectSessionStorageProvider;
};

export type SessionReadSideModuleAssemblySnapshot = SessionModuleAssemblySnapshot;

/** Retain producer records and exact values after pure graph validation. */
export function combineSessionReadSideSnapshots(inputs: readonly SessionReadSideModuleAssemblySnapshot[]): SessionReadSideModuleAssemblySnapshot {
  const records = new Map<string, ModuleAssemblyRecord>();
  const bindings: SessionReadSideModuleAssemblySnapshot["bindings"][number][] = [];
  for (const input of inputs) {
    for (const record of input.records) {
      const previous = records.get(record.instanceId);
      if (previous && previous !== record) throw new TypeError(`Conflicting retained session record: ${record.instanceId}.`);
      records.set(record.instanceId, record);
    }
    for (const binding of input.bindings) {
      if (!input.records.includes(binding.record) || !binding.value || typeof binding.value !== "object") throw new TypeError("Session binding must retain its original producer record and value.");
      if (bindings.some(previous => previous.record === binding.record && previous.value !== binding.value)) throw new TypeError("Conflicting session producer implementation.");
      for (const port of binding.record.provides) for (const method of port.methods) {
        if (typeof Reflect.get(binding.value, method) !== "function") throw new TypeError(`Session producer requires ${method}.`);
      }
      if (!bindings.some(previous => previous.record === binding.record && previous.value === binding.value)) bindings.push(binding);
    }
  }
  const ordered = validateModuleAssembly([...records.values()]);
  return Object.freeze({ records: Object.freeze(ordered.map(record => records.get(record.instanceId)!)),
    bindings: Object.freeze(bindings.map(binding => Object.freeze({ ...binding }))) });
}

export function readSessionReadSideSnapshot(value: object): SessionReadSideModuleAssemblySnapshot | undefined {
  const read = Reflect.get(value, "getModuleAssemblySnapshot");
  if (read === undefined) return undefined;
  if (typeof read !== "function") throw new TypeError("Session producer snapshot must be a function.");
  return combineSessionReadSideSnapshots([Reflect.apply(read, value, [])]);
}

/**
 * Native SessionTranscriptReaderPort provider.
 *
 * Full conversation reads always go through the selected persistence provider.
 * Discovery prompts use the same validated history so a partial preview
 * cannot hide a foreign identity or malformed middle record.
 */
export function createProjectSessionTranscriptReader(
  options: CreateProjectSessionTranscriptReaderOptions = {},
): SessionTranscriptReaderPort & { getModuleAssemblySnapshot(): SessionReadSideModuleAssemblySnapshot } {
  const storageProvider = options.storageProvider ?? nodeProjectSessionStorageProvider;
  const persistenceSnapshot = readSessionReadSideSnapshot(storageProvider);
  const producers = persistenceSnapshot?.bindings.flatMap(binding => binding.value === storageProvider
    ? binding.record.provides.filter(port => port.methods.includes("create")).map(port => ({ record: binding.record, port })) : []) ?? [];
  if (persistenceSnapshot && producers.length !== 1) throw new TypeError("Exact selected session persistence producer binding is required.");
  const read = async (input: SessionTranscriptReadInput) => {
    const result = await readAgentProjectSessionPersistence({
      projectRoot: input.projectRoot, pilotHome: input.pilotHome, sessionId: input.sessionId,
      storageProvider,
    });
    return {
      entries: result.entries.map((entry) => structuredClone(entry)),
      diagnostics: result.diagnostics.map((diagnostic) => ({ ...diagnostic })),
    };
  };
  const reader: SessionTranscriptReaderPort & { getModuleAssemblySnapshot(): SessionReadSideModuleAssemblySnapshot } = {
    read,
    async readUserPromptDigest(input) {
      const result = await read(input);
      return { prompts: extractUserPromptsFromEntries(result.entries, input) };
    },
    getModuleAssemblySnapshot: () => snapshot,
  };
  const producer = producers[0];
  const instanceId = `session-transcript-reader:${randomUUID()}`;
  const record = validateModuleAssembly([...(persistenceSnapshot?.records ?? []), {
    moduleId: "SessionTranscriptReaderPort", instanceId,
    contract: "SessionTranscriptReaderPort", contractVersion: "1", implementationId: "ProjectSessionTranscriptReader",
    scope: { kind: "process", id: `process:${process.pid}` }, instancePolicy: "parallel", owner: "ProjectSessionTranscriptReader",
    provides: [{ port: "SessionTranscriptReaderPort", version: "1", methods: ["read", "readUserPromptDigest"], capabilities: [] }],
    requires: producer ? [{ providerId: producer.record.instanceId, port: producer.port.port, version: producer.port.version, methods: ["create"] }] : [],
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    state: [{ entity: "session.transcript-reader", field: "backend-selection", kind: "ephemeral", source: "original selected persistence provider",
      revision: "construction selection", persistenceOwner: "selected persistence backend" }],
    lifecycle: { activate: "Select original persistence provider once; metadata never acquires storage.",
      ready: "Stateless reader; selected backend readiness belongs to each original read.", stopAccepting: "Caller controls read admission; no independent stop port.",
      drain: "Await original per-read load, validation and cleanup; errors propagate to caller.",
      dispose: "Original temporary-read helper owns selected backend cleanup; borrowed backends remain lender-owned.",
      rollback: "Original read/validation/cleanup errors propagate; never fall back from the selected backend." },
    observation: { tracking: "incomplete", producer: "ProjectSessionTranscriptReader", entities: [], queryScope: "input project/session on original selected backend",
      gaps: producer ? "Read-only port metadata; no runtime replay, writer lifecycle or history completeness inferred."
        : "Selected persistence provider is opaque; backend dependency and lifecycle remain partial." },
  }]).find(record => record.instanceId === instanceId)!;
  const snapshot = combineSessionReadSideSnapshots([...(persistenceSnapshot ? [persistenceSnapshot] : []), { records: [record], bindings: [{ value: reader, record }] }]);
  return reader;
}

export function extractUserPromptsFromEntries(
  entries: readonly AgentTranscriptEntry[],
  options: Pick<SessionUserPromptDigestInput, "maxPrompts" | "maxPromptLength">,
): string[] {
  const prompts: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (entry.type !== "accepted_input") continue;
    for (const message of entry.messages) {
      for (const block of message.content) {
        if (block.type !== "text" || !block.text.trim() || seen.has(block.text.trim())) continue;
        const text = block.text.trim();
        seen.add(text);
        prompts.push(text.length > options.maxPromptLength ? `${text.slice(0, options.maxPromptLength)}...` : text);
        if (prompts.length >= options.maxPrompts) return prompts;
      }
    }
  }
  return prompts;
}

export function extractUserPromptsFromJsonl(
  source: string,
  options: Pick<SessionUserPromptDigestInput, "maxPrompts" | "maxPromptLength">,
): string[] {
  const seen = new Set<string>();
  const prompts: string[] = [];
  for (const line of source.split(/\r?\n/)) {
    if (!line.includes('"type":"accepted_input"')) continue;
    try {
      const entry = JSON.parse(line) as { messages?: Array<{ content?: Array<{ type?: string; text?: string }> }> };
      for (const message of entry.messages ?? []) {
        for (const block of message.content ?? []) {
          if (block.type !== "text" || typeof block.text !== "string") continue;
          const text = block.text.trim();
          if (!text || seen.has(text)) continue;
          seen.add(text);
          prompts.push(text.length > options.maxPromptLength ? `${text.slice(0, options.maxPromptLength)}...` : text);
          if (prompts.length >= options.maxPrompts) return prompts;
        }
      }
    } catch (caughtError) {
      logCaughtError("src/session/history/ProjectSessionTranscriptReader.ts:89 extractUserPromptsFromJsonl", caughtError, {  });
      // Keep the native lightweight reader's malformed-line behavior.
    }
  }
  return prompts;
}
