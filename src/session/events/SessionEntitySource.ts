import { isDeepStrictEqual } from "node:util";
import type { EntitySourceScope, RuntimeEntitySource, EntitySourceRead, EntitySourcePage } from "../../agent/runtime/observation/EntityTracking.js";
import type { RuntimeRecord } from "../../agent/runtime/observation/RuntimeObservation.js";
import type { SessionEventStore } from "./SessionEventStore.js";
import { validateSessionEventLog } from "./SessionEventLogValidation.js";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";

type Cursor = { version: 1; binding: string; after: number; anchor: { sequence: number; entryId: string } };

/** Read-only copies of original committed facts; this adapter never confirms a business effect. */
export function createSessionEntitySource(options: {
  scope: EntitySourceScope;
  reader?: Pick<SessionEventStore, "read">;
  durability: "memory" | "durable";
}): RuntimeEntitySource {
  const scope = Object.freeze({ ...options.scope });
  if (!scope.projectId.trim() || !scope.sessionId.trim()) throw new Error("Session entity source requires a bound scope");
  const id = `session-transcript:${JSON.stringify([scope.projectId, scope.sessionId])}`;
  const entityTypes = Object.freeze(["session.entry", "session.turn"]);
  return Object.freeze({ id, scope, entityTypes, async read(request: EntitySourceRead): Promise<EntitySourcePage> {
    if (!isDeepStrictEqual(request.scope, scope)) throw new Error("Session entity source scope mismatch");
    if (!Number.isSafeInteger(request.limit) || request.limit < 1 || request.limit > 1000) throw new Error("Invalid source page limit");
    const empty = (completeness: "unavailable" | "incomplete", reason: string): EntitySourcePage => ({
      schemaVersion: 1, durability: options.durability, completeness, reasons: [reason], records: [],
    });
    if (!options.reader) return empty("unavailable", "session_source_unavailable");
    if (request.entityType && !entityTypes.includes(request.entityType)) return empty("unavailable", "entity_type_not_supported");
    const binding = JSON.stringify([id, scope, request.entityType ?? null, request.entityId ?? null, request.operationId ?? null, request.limit]);
    const cursor = request.cursor ? decodeCursor(request.cursor, binding) : undefined;
    const loaded = await options.reader.read();
    if (loaded.entries.some(entry => entry.sessionId !== scope.sessionId)) throw new Error("Session entity source contains foreign scope");
    validateSessionEventLog(loaded.entries);
    const reasons = new Set<string>();
    if (loaded.diagnostics.length) reasons.add("session_read_diagnostics");
    if (loaded.entries.some(entry => !entry.entryId || !Number.isFinite(Date.parse(entry.createdAt)))) reasons.add("session_entry_mapping_gap");
    if (loaded.entries.some((entry, index) => entry.sequence !== (loaded.entries[index - 1]?.sequence ?? 0) + 1)) {
      reasons.add("session_sequence_gap");
    }
    const last = loaded.entries.at(-1);
    const anchor = cursor?.anchor ?? (last?.entryId ? { sequence: last.sequence, entryId: last.entryId } : undefined);
    if (cursor && !loaded.entries.some(entry => entry.sequence === cursor.anchor.sequence && entry.entryId === cursor.anchor.entryId)) {
      return empty("incomplete", "session_cursor_anchor_missing");
    }
    if (!anchor) return { schemaVersion: 1, durability: options.durability,
      completeness: reasons.size ? "incomplete" : options.durability === "durable" ? "complete" : "process_local",
      reasons: [...reasons], records: [] };
    const records = loaded.entries.filter(entry => entry.sequence <= anchor.sequence && entry.entryId && Number.isFinite(Date.parse(entry.createdAt)))
      .map(entry => projectEntry(entry, scope, id))
      .filter(record => record.producerSequence > (cursor?.after ?? 0)
        && (!request.entityType || record.data.entityType === request.entityType)
        && (!request.entityId || record.data.entityId === request.entityId)
        && (!request.operationId || record.correlation.operationId === request.operationId));
    const page = records.slice(0, request.limit);
    return { schemaVersion: 1, durability: options.durability,
      completeness: reasons.size ? "incomplete" : options.durability === "durable" ? "complete" : "process_local",
      reasons: [...reasons], records: page,
      ...(records.length > page.length ? { nextCursor: Buffer.from(JSON.stringify({ version: 1, binding,
        after: page.at(-1)!.producerSequence, anchor } satisfies Cursor)).toString("base64url") } : {}),
    };
  } });
}

function decodeCursor(value: string, binding: string): Cursor {
  const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Cursor;
  if (parsed?.version !== 1 || parsed.binding !== binding || !Number.isSafeInteger(parsed.after) || parsed.after < 1
    || !Number.isSafeInteger(parsed.anchor?.sequence) || parsed.anchor.sequence < parsed.after
    || typeof parsed.anchor.entryId !== "string" || !parsed.anchor.entryId) throw new Error("Invalid session source cursor");
  return parsed;
}

function projectEntry(entry: AgentTranscriptEntry, scope: EntitySourceScope, producerId: string): RuntimeRecord {
  const entityType = entry.type === "turn_started" || entry.type === "turn_result" ? "session.turn" : "session.entry";
  const entityId = entityType === "session.turn" ? entry.turnId : entry.entryId!;
  return { schemaVersion: 1, eventId: `${producerId}:entry:${entry.entryId}`, producerId, producerSequence: entry.sequence,
    timestamp: entry.createdAt, kind: "commit", name: "session.entry.persisted",
    correlation: { ...scope, traceId: producerId, spanId: entry.entryId!, turnId: entry.turnId,
      ...("operationId" in entry && typeof entry.operationId === "string" ? { operationId: entry.operationId }
        : entry.runtimeCommit ? { operationId: entry.runtimeCommit.operationId } : {}) },
    data: { entityType, entityId, source: { entryId: entry.entryId, sequence: entry.sequence, recordKind: entry.type },
      entityChange: { entity: { type: entityType, id: entityId, owner: "session.transcript", scope: JSON.stringify(scope) },
        action: entry.type, phase: "confirmed", ...(entry.runtimeCommit ? { receiptId: entry.runtimeCommit.receiptId } : {}) } },
  };
}
