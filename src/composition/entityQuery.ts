import { isDeepStrictEqual } from "node:util";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { logCaughtError } from "./catchLogging.js";
import { isEntityChange, type EntityQuery, type EntitySourcePage, type EntitySourceResolver,
  type EntitySourceScope } from "../agent/runtime/observation/EntityTracking.js";
import { isRuntimeRecord, type RuntimeRecord } from "../agent/runtime/observation/RuntimeObservation.js";

export type EntityQueryAuthorizer = (query: Readonly<EntityQuery>) => Promise<EntitySourceScope>;
type Cursor = { version: 1; binding: string; sourceId: string; cursor: string };

/** Authorization runs on every page, before resolving or reading a domain owner. */
export function createEntityQuery(options: { authorize: EntityQueryAuthorizer; resolve: EntitySourceResolver }) {
  const cursorKey = randomBytes(32);
  return async (query: EntityQuery): Promise<EntitySourcePage & { sourceId?: string; sources: readonly string[] }> => {
    if (!query?.sessionId?.trim() || !query.projectId?.trim()) throw new Error("Entity query requires projectId and sessionId");
    const limit = query.limit ?? 100;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw new Error("Invalid entity query limit");
    const scope = Object.freeze({ ...await options.authorize(Object.freeze({ ...query })) });
    if (scope.projectId !== query.projectId || scope.sessionId !== query.sessionId) throw new Error("Entity authorization scope mismatch");
    const binding = JSON.stringify([scope.projectId, scope.sessionId, scope.actorId ?? null,
      query.entityType ?? null, query.entityId ?? null, query.operationId ?? null, limit]);
    let cursor: Cursor | undefined;
    if (query.cursor) {
      try {
        const bytes = Buffer.from(query.cursor, "base64url");
        const decipher = createDecipheriv("aes-256-gcm", cursorKey, bytes.subarray(0, 12));
        decipher.setAuthTag(bytes.subarray(12, 28));
        cursor = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8")) as Cursor;
        if (cursor?.version !== 1 || cursor.binding !== binding || typeof cursor.sourceId !== "string"
          || typeof cursor.cursor !== "string" || (query.sourceId && query.sourceId !== cursor.sourceId)) throw new Error("Invalid entity query cursor");
      } catch (error) {
        logCaughtError("entity_query.cursor", error);
        throw Object.assign(new Error("Entity query cursor is invalid or no longer available in this process."), { code: "ENTITY_CURSOR_UNAVAILABLE" });
      }
    }
    const available = await options.resolve(scope);
    if (available.some(source => !isDeepStrictEqual(source.scope, scope))
      || new Set(available.map(source => source.id)).size !== available.length) throw new Error("Entity source scope or identity conflict");
    const sources = available.map(source => ({ ...source, id: source.publicId ?? [...source.entityTypes].sort().join("+") }))
      .filter(source => !query.entityType || source.entityTypes.includes("*") || source.entityTypes.includes(query.entityType));
    if (sources.some(source => !/^[a-zA-Z0-9_.:+*-]{1,200}$/.test(source.id))) throw new Error("Invalid public entity source alias");
    if (new Set(sources.map(source => source.id)).size !== sources.length) throw new Error("Entity source aliases conflict");
    const selectedId = query.sourceId ?? cursor?.sourceId;
    const exact = query.entityType ? sources.filter(source => source.entityTypes.includes(query.entityType!)) : [];
    const selected = selectedId ? sources.find(source => source.id === selectedId)
      : exact.length === 1 ? exact[0] : sources.length === 1 ? sources[0] : undefined;
    if (!selected) return { schemaVersion: 1, durability: "memory", completeness: "unavailable",
      reasons: [sources.length > 1 && !selectedId ? "entity_source_required" : "entity_source_unavailable"],
      records: [], sources: sources.map(source => source.id) };
    let page: EntitySourcePage;
    try { page = await selected.read({ scope, entityType: query.entityType, entityId: query.entityId,
      operationId: query.operationId, limit, cursor: cursor?.cursor }); }
    catch (error) {
      logCaughtError("entity_query.source", error);
      throw Object.assign(new Error("Entity source read is unavailable.", { cause: error }), { code: "ENTITY_SOURCE_UNAVAILABLE" });
    }
    if (page.schemaVersion !== 1 || !Array.isArray(page.records) || page.records.length > limit
      || !Array.isArray(page.reasons) || !page.reasons.every(reason => typeof reason === "string")
      || !["memory", "durable"].includes(page.durability)
      || !["complete", "process_local", "incomplete", "unavailable"].includes(page.completeness)) throw new Error("Invalid entity source page");
    for (const record of page.records) {
      if (!isRuntimeRecord(record) || !isEntityChange(record.data.entityChange)
        || record.correlation.projectId !== scope.projectId || record.correlation.sessionId !== scope.sessionId
        || (scope.actorId !== undefined && record.correlation.actorId !== scope.actorId)) throw new Error("Entity source returned foreign scope");
      const change = record.data.entityChange as unknown as import("../agent/runtime/observation/EntityTracking.js").EntityChange;
      if (query.entityType && change.entity.type !== query.entityType || query.entityId && change.entity.id !== query.entityId
        || query.operationId && record.correlation.operationId !== query.operationId) throw new Error("Entity source returned a record outside the requested filter");
    }
    const records = [...new Map(page.records.map(record => [JSON.stringify([record.eventId, record.producerId, record.producerSequence]), project(record, scope)])).values()];
    let nextCursor: string | undefined;
    if (page.nextCursor) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", cursorKey, nonce);
      const body = Buffer.concat([cipher.update(JSON.stringify({ version: 1, binding, sourceId: selected.id,
        cursor: page.nextCursor } satisfies Cursor)), cipher.final()]);
      nextCursor = Buffer.concat([nonce, cipher.getAuthTag(), body]).toString("base64url");
    }
    return { schemaVersion: 1, durability: page.durability, completeness: page.completeness,
      reasons: page.reasons.map(reason => /^[a-zA-Z0-9_.:-]{1,200}$/.test(reason) ? reason : "source_reason_redacted"),
      records, sourceId: selected.id, sources: sources.map(source => source.id),
      nextCursor };
  };
}

function project(record: RuntimeRecord, scope: EntitySourceScope): RuntimeRecord {
  const change = record.data.entityChange as unknown as import("../agent/runtime/observation/EntityTracking.js").EntityChange;
  const safeId = (value: string) => {
    const scoped = /^(?:\/|[A-Za-z]:\\)/.test(scope.projectId) ? value.replaceAll(scope.projectId, "[project]") : value;
    return /(?:\/Users\/|\/home\/|\/tmp\/|[A-Za-z]:\\)|bearer\s|(?:token|password|api[_-]?key)=/i.test(scoped) ? "[redacted]" : scoped;
  };
  return { schemaVersion: 1, eventId: safeId(record.eventId), producerId: safeId(record.producerId),
    producerSequence: record.producerSequence, timestamp: record.timestamp, kind: record.kind, name: safeId(record.name),
    correlation: { traceId: safeId(record.correlation.traceId), spanId: safeId(record.correlation.spanId),
      sessionId: safeId(record.correlation.sessionId!), turnId: record.correlation.turnId && safeId(record.correlation.turnId),
      operationId: record.correlation.operationId && safeId(record.correlation.operationId),
      parentOperationId: record.correlation.parentOperationId && safeId(record.correlation.parentOperationId),
      logicalCallId: record.correlation.logicalCallId && safeId(record.correlation.logicalCallId) },
    data: { entityChange: { entity: { type: safeId(change.entity.type), id: safeId(change.entity.id), owner: safeId(change.entity.owner),
      scope: "authorized-session" }, action: safeId(change.action), phase: change.phase,
      beforeRevision: change.beforeRevision, afterRevision: change.afterRevision,
      receiptId: change.receiptId && safeId(change.receiptId) } } };
}
