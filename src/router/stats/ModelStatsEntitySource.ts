import { isDeepStrictEqual } from "node:util";
import { isAbsolute, resolve } from "node:path";
import type { EntitySourcePage, EntitySourceRead, EntitySourceScope, RuntimeEntitySource } from "../../agent/runtime/observation/EntityTracking.js";
import type { RuntimeRecord } from "../../agent/runtime/observation/RuntimeObservation.js";
import { logCatch } from "../../telemetry/catchLog.js";
import type { RouterStatsRecord, TokenStatsCollector } from "./TokenStatsCollector.js";

type Anchor = { index: number; invocationId: string; attemptId: string; endedAt: string };
type Cursor = { version: 1; binding: string; generation: string; after: number; anchor: Anchor };

/** Stats records are persisted observations, never settlement receipts or complete invocation history. */
export function createModelStatsEntitySource(options: {
  scope: EntitySourceScope;
  projectRoot: string;
  collector?: Partial<Pick<TokenStatsCollector, "readEntityJournal">>;
}): RuntimeEntitySource {
  const scope = Object.freeze({ ...options.scope });
  if (!scope.projectId.trim() || !scope.sessionId.trim() || !isAbsolute(options.projectRoot)) {
    throw new Error("Model stats source requires a bound scope and absolute project root");
  }
  const projectRoot = resolve(options.projectRoot);
  const id = `model-stats:${JSON.stringify([scope.projectId, scope.sessionId])}`;
  const entityTypes = Object.freeze(["model.attempt"]);
  return Object.freeze({ id, scope, entityTypes, async read(request: EntitySourceRead): Promise<EntitySourcePage> {
    if (!isDeepStrictEqual(request.scope, scope)) throw new Error("Model stats source scope mismatch");
    if (!Number.isSafeInteger(request.limit) || request.limit < 1 || request.limit > 1000) throw new Error("Invalid source page limit");
    const empty = (completeness: "unavailable" | "incomplete", reason: string): EntitySourcePage => ({
      schemaVersion: 1, durability: "durable", completeness, reasons: [reason], records: [],
    });
    if (!options.collector?.readEntityJournal) return empty("unavailable", "model_stats_source_unavailable");
    if (request.entityType && !entityTypes.includes(request.entityType)) return empty("unavailable", "entity_type_not_supported");
    const binding = JSON.stringify([id, scope, request.entityType ?? null, request.entityId ?? null,
      request.operationId ?? null, request.limit]);
    const cursor = request.cursor ? decodeCursor(request.cursor, binding) : undefined;
    let journal: ReturnType<TokenStatsCollector["readEntityJournal"]>;
    try { journal = options.collector.readEntityJournal(); }
    catch (error) {
      logCatch("warn", "router.stats.entity_source.read", error);
      return empty("unavailable", "model_stats_journal_unavailable");
    }
    if (!journal.enabled) return empty("unavailable", "model_stats_disabled");
    if (!journal.generation) return empty("unavailable", "model_stats_journal_unavailable");
    if (cursor && (cursor.generation !== journal.generation || journal.lines.length <= cursor.anchor.index)) {
      return empty("incomplete", "model_stats_cursor_expired");
    }
    const reasons = new Set(["model_stats_not_invocation_history", "model_stats_operation_mapping_unavailable",
      "model_stats_trace_mapping_unavailable"]);
    if (journal.retentionMs !== undefined) reasons.add("model_stats_retention_window");
    const lastIndex = cursor?.anchor.index ?? journal.lines.length - 1;
    let anchor: Anchor | undefined;
    const records: { index: number; record: RuntimeRecord }[] = [];
    for (let index = 0; index <= lastIndex; index += 1) {
      const line = journal.lines[index]!;
      if (!line) continue;
      let value: unknown;
      try { value = JSON.parse(line); }
      catch (error) {
        logCatch("debug", "router.stats.entity_source.parse", error);
        reasons.add("model_stats_invalid_row");
        continue;
      }
      if (!value || typeof value !== "object" || Array.isArray(value)) { reasons.add("model_stats_invalid_row"); continue; }
      const row = value as Partial<RouterStatsRecord>;
      if (row.sessionId !== scope.sessionId) continue;
      if (typeof row.projectPath !== "string" || !isAbsolute(row.projectPath)) {
        reasons.add("model_stats_project_mapping_unavailable"); continue;
      }
      if (resolve(row.projectPath) !== projectRoot) continue;
      if (!nonempty(row.invocationId) || !nonempty(row.attemptId) || !nonempty(row.provider) || !nonempty(row.model)
        || typeof row.endedAt !== "string" || !Number.isFinite(Date.parse(row.endedAt))
        || !row.usage || typeof row.usage !== "object" || Array.isArray(row.usage)) {
        reasons.add("model_stats_identity_or_content_gap"); continue;
      }
      anchor = { index, invocationId: row.invocationId, attemptId: row.attemptId, endedAt: row.endedAt };
      if (request.operationId || (request.entityId && row.attemptId !== request.entityId) || index <= (cursor?.after ?? -1)) continue;
      records.push({ index, record: projectRecord(row as RouterStatsRecord, scope) });
    }
    if (cursor && !isDeepStrictEqual(anchor, cursor.anchor)) return empty("incomplete", "model_stats_cursor_expired");
    const page = records.slice(0, request.limit);
    return { schemaVersion: 1, durability: "durable", completeness: "incomplete", reasons: [...reasons],
      records: page.map(item => item.record),
      ...(records.length > page.length && anchor ? { nextCursor: Buffer.from(JSON.stringify({ version: 1, binding,
        generation: journal.generation, after: page.at(-1)!.index, anchor } satisfies Cursor)).toString("base64url") } : {}),
    };
  } });
}

function nonempty(value: unknown): value is string { return typeof value === "string" && value.trim().length > 0; }

function decodeCursor(value: string, binding: string): Cursor {
  const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Cursor;
  if (parsed?.version !== 1 || parsed.binding !== binding || !nonempty(parsed.generation)
    || !Number.isSafeInteger(parsed.after) || parsed.after < 0 || !Number.isSafeInteger(parsed.anchor?.index)
    || parsed.anchor.index < parsed.after || !nonempty(parsed.anchor.invocationId) || !nonempty(parsed.anchor.attemptId)
    || !nonempty(parsed.anchor.endedAt)) {
    throw new Error("Invalid model stats source cursor");
  }
  return parsed;
}

function projectRecord(row: RouterStatsRecord, scope: EntitySourceScope): RuntimeRecord {
  const producerId = `model-stats:${JSON.stringify([scope.projectId, scope.sessionId, row.invocationId, row.attemptId])}`;
  return { schemaVersion: 1, eventId: `${producerId}:recorded`, producerId, producerSequence: 1,
    timestamp: row.endedAt, kind: "diagnostic", name: "model.stats.recorded",
    correlation: { ...scope, traceId: producerId, spanId: `${producerId}:recorded`,
      logicalCallId: row.invocationId, ...(row.turnId ? { turnId: row.turnId } : {}) },
    data: { entityType: "model.attempt", entityId: row.attemptId, source: "router.stats",
      correlationMapping: "projection_identity_only", accounting: row,
      entityChange: { entity: { type: "model.attempt", id: row.attemptId, owner: "router.stats", scope: JSON.stringify(scope) },
        action: "stats.recorded", phase: "confirmed",
        related: [{ type: "model.invocation", id: row.invocationId, owner: "model", scope: JSON.stringify(scope) }] } },
  };
}
