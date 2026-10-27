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
  const entityTypes = Object.freeze(["session.entry", "session.turn", "session.metadata", "session.fork.operation",
    "session.plugin.snapshot", "session.file.snapshot", "session.commit", "interaction.question", "permission.decision", "plan-todo"]);
  return Object.freeze({ id, publicId: "session.entry+session.turn", scope, entityTypes, async read(request: EntitySourceRead): Promise<EntitySourcePage> {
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
    if (request.entityType === "interaction.question" || request.entityType === "permission.decision") {
      reasons.add("interaction_live_recovery_unavailable");
    }
    if (request.entityType === "interaction.question" && loaded.entries.some(entry => entry.type === "question_completed" && entry.status === "cancelled")) {
      reasons.add("question_cancelled_not_answered");
    }
    if (request.entityType === "session.commit") reasons.add("commit_batch_completeness_unavailable");
    if (request.entityType === "session.plugin.snapshot" || request.entityType === "session.fork.operation") {
      reasons.add("persisted_fact_only_business_recovery_not_verified");
    }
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
      .map(entry => projectEntry(entry, scope, id, request.entityType, loaded.entries))
      .filter((record): record is RuntimeRecord => record !== undefined)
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

function projectEntry(entry: AgentTranscriptEntry, scope: EntitySourceScope, producerId: string, requestedType?: string,
  entries: readonly AgentTranscriptEntry[] = []): RuntimeRecord | undefined {
  let entityType = entry.type === "turn_started" || entry.type === "turn_result" ? "session.turn" : "session.entry";
  let entityId = entityType === "session.turn" ? entry.turnId : entry.entryId!;
  let operationId = "operationId" in entry && typeof entry.operationId === "string" ? entry.operationId : entry.runtimeCommit?.operationId;
  let phase: "started" | "confirmed" | "failed" | "result_unknown" = "confirmed";
  let toolCallId: string | undefined;
  if (requestedType === "session.metadata" && entry.type === "session_metadata"
    && Object.keys(entry.metadata).some(key => key !== "forkOperation" && key !== "loopPluginStateHistory")) {
    entityType = requestedType; entityId = entry.sessionId;
  } else if (requestedType === "session.fork.operation" && entry.type === "session_metadata" && entry.metadata.forkOperation) {
    entityType = requestedType; entityId = operationId = entry.metadata.forkOperation.operationId;
    phase = entry.metadata.forkOperation.phase === "planned" ? "started" : "confirmed";
  } else if (requestedType === "session.plugin.snapshot" && entry.type === "session_metadata" && entry.metadata.loopPluginStateHistory) {
    entityType = requestedType; entityId = entry.entryId!;
  } else if (requestedType === "session.file.snapshot" && entry.type === "file_snapshot_recorded") {
    entityType = requestedType; entityId = entry.messageId;
  } else if (requestedType === "session.commit" && entry.runtimeCommit) {
    entityType = requestedType; entityId = entry.runtimeCommit.operationId;
  } else if (requestedType === "interaction.question" && (entry.type === "question_started" || entry.type === "question_completed" || entry.type === "question_failed")) {
    entityType = requestedType; entityId = entry.operationId;
    const started = entries.find(candidate => candidate.type === "question_started" && candidate.operationId === entry.operationId
      && candidate.turnId === entry.turnId && candidate.sequence <= entry.sequence);
    toolCallId = "toolCallId" in entry ? entry.toolCallId : started?.type === "question_started" ? started.toolCallId : undefined;
    phase = entry.type === "question_started" ? "started" : entry.type === "question_failed" ? "failed"
      : entry.status === "answered" ? "confirmed" : "result_unknown";
  } else if (requestedType === "permission.decision" && (entry.type === "permission_started" || entry.type === "permission_completed" || entry.type === "permission_failed")) {
    entityType = requestedType; entityId = entry.operationId; toolCallId = entry.toolCallId;
    phase = entry.type === "permission_started" ? "started" : entry.type === "permission_failed" ? "failed" : "confirmed";
  } else if (requestedType === "plan-todo"
    && (entry.type === "plan_todo_plan_changed" || entry.type === "plan_todo_written" || entry.type === "plan_todo_progressed")) {
    entityType = requestedType;
    entityId = scope.sessionId;
    phase = "confirmed";
  }
  if (requestedType && requestedType !== entityType) return undefined;
  return { schemaVersion: 1, eventId: `${producerId}:entry:${entry.entryId}`, producerId, producerSequence: entry.sequence,
    timestamp: entry.createdAt, kind: "commit", name: "session.entry.persisted",
    correlation: { ...scope, traceId: producerId, spanId: entry.entryId!, turnId: entry.turnId,
      ...(operationId ? { operationId } : {}), ...(toolCallId ? { logicalCallId: toolCallId } : {}) },
    data: { entityType, entityId, source: { entryId: entry.entryId, sequence: entry.sequence, recordKind: entry.type },
      entityChange: { entity: { type: entityType, id: entityId, owner: "session.transcript", scope: JSON.stringify(scope) },
        action: entry.type, phase, afterRevision: entry.sequence, ...(entry.runtimeCommit ? { receiptId: entry.runtimeCommit.receiptId } : {}) } },
  };
}
