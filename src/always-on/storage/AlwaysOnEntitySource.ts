import { isDeepStrictEqual } from "node:util";
import { resolve } from "node:path";
import type { EntitySourcePage, EntitySourceRead, EntitySourceScope, RuntimeEntitySource } from "../../agent/runtime/observation/EntityTracking.js";
import type { RuntimeRecord } from "../../agent/runtime/observation/RuntimeObservation.js";
import type { AlwaysOnPhaseEvent } from "../protocol/types.js";
import { deriveDiscoverySessionKey, deriveWorkspaceSessionKey, deriveExecutionSessionKey,
  deriveReportSessionKey, deriveApplySessionKey } from "../protocol/phaseSessionKey.js";
import type { AlwaysOnPaths } from "./AlwaysOnPaths.js";
import { AlwaysOnEventStore } from "./AlwaysOnEventStore.js";
import { DiscoveryPlanStore } from "./DiscoveryPlanStore.js";
import { WorkCycleStore } from "./WorkCycleStore.js";

/** Read-only projection of the existing Always-On plan/cycle/event stores. */
export function createAlwaysOnEntitySource(options: {
  paths: AlwaysOnPaths;
  scope: EntitySourceScope;
}): RuntimeEntitySource {
  const scope = Object.freeze({ ...options.scope });
  if (!scope.projectId.trim() || !scope.sessionId.trim()) throw new Error("Always-On entity source requires a bound scope");
  if (resolve(scope.projectId) !== resolve(options.paths.projectKey)) throw new Error("Always-On entity source project scope mismatch");
  const id = `always-on-store:${options.paths.projectId}`;
  const entityTypes = Object.freeze(["always-on.phase", "always-on.plan", "always-on.cycle"]);
  const events = new AlwaysOnEventStore(options.paths);
  const plans = new DiscoveryPlanStore(options.paths);
  const cycles = new WorkCycleStore(options.paths);
  return Object.freeze({ id, publicId: "always-on.store", scope, entityTypes, read: async (request: EntitySourceRead): Promise<EntitySourcePage> => {
    if (!isDeepStrictEqual(request.scope, scope)) throw new Error("Always-On entity source scope mismatch");
    if (!Number.isSafeInteger(request.limit) || request.limit < 1 || request.limit > 1000) throw new Error("Invalid source page limit");
    if (request.entityType && !entityTypes.includes(request.entityType)) return unavailable("always_on_entity_type_not_supported");
    if (request.cursor) return unavailable("always_on_cursor_not_supported");
    try {
      const allEvents = await events.readEvents({ limit: 1001 });
      const projectEvents = allEvents.filter(event => resolve(event.projectKey) === resolve(scope.projectId));
      let parentRunId = scope.sessionId;
      if (scope.sessionId.startsWith("always-on/")) {
        // Match original persisted phase admission through the producer's exact forward derivation.
        const parents = new Set(projectEvents.filter(event => {
          const derive = event.phase === "discovery_started" ? deriveDiscoverySessionKey
            : event.phase === "workspace_started" ? deriveWorkspaceSessionKey
            : event.phase === "execution_started" ? deriveExecutionSessionKey
            : event.phase === "report_started" ? deriveReportSessionKey
            : event.phase === "apply_started" ? deriveApplySessionKey : undefined;
          return derive?.(event.projectKey, event.runId) === scope.sessionId;
        }).map(event => event.runId));
        if (parents.size !== 1) return unavailable("always_on_session_mapping_incomplete");
        parentRunId = [...parents][0]!;
      }
      const phaseEvents = projectEvents.filter(event => event.runId === parentRunId);
      const planIndex = await plans.readIndex();
      const cycleIndex = await cycles.readIndex();
      const records = [
        ...phaseEvents.map(eventRecord),
        ...planIndex.plans.filter(plan => plan.sourceRunId === parentRunId).map(plan => stateRecord("always-on.plan", plan.id, plan.status, plan.createdAt)),
        ...cycleIndex.cycles.filter(cycle => cycle.createdByRunId === parentRunId).map(cycle => stateRecord("always-on.cycle", cycle.id, cycle.status, cycle.createdAt)),
      ].filter(record => !request.entityType || change(record).entity.type === request.entityType)
        .filter(record => !request.entityId || change(record).entity.id === request.entityId)
        .filter(record => !request.operationId || record.correlation.operationId === request.operationId)
        .sort((left, right) => left.timestamp.localeCompare(right.timestamp));
      const reasons = records.length > request.limit || allEvents.length >= 1001 ? ["always_on_history_limit"] : [];
      return { schemaVersion: 1, durability: "durable", completeness: reasons.length ? "incomplete" : "complete", reasons, records: records.slice(0, request.limit) };
    } catch (error) {
      if ((error as { code?: string } | null)?.code === "SOURCE_INCOMPLETE") return unavailable("always_on_source_incomplete");
      throw Object.assign(new Error("Always-On entity source is unavailable.", { cause: error }), { code: "ENTITY_SOURCE_UNAVAILABLE" });
    }
  } });

  function eventRecord(event: AlwaysOnPhaseEvent): RuntimeRecord {
    const phase = event.phase === "run_failed" ? "failed" : event.phase === "run_completed" || event.phase === "apply_completed" ? "confirmed" : "started";
    return record(`phase:${event.eventId}`, event.timestamp, Date.parse(event.timestamp), "always-on.phase", event.runId,
      event.phase, phase, event.runId);
  }
  function change(record: RuntimeRecord): { entity: { type: string; id: string } } {
    return record.data.entityChange as unknown as { entity: { type: string; id: string } };
  }
  function stateRecord(type: string, entityId: string, action: string, timestamp: string): RuntimeRecord {
    return record(`${type}:${entityId}`, timestamp, Date.parse(timestamp), type, entityId, action, "confirmed", entityId);
  }
  function record(eventId: string, timestamp: string, sequence: number, type: string, entityId: string, action: string,
    phase: "started" | "confirmed" | "failed" | "result_unknown", operationId?: string): RuntimeRecord {
    return { schemaVersion: 1, eventId: `${id}:${eventId}`, producerId: id, producerSequence: Math.max(1, sequence), timestamp,
      kind: "commit", name: "always_on.entity.persisted", correlation: { ...scope, traceId: id, spanId: eventId, ...(operationId ? { operationId } : {}) },
      data: { entityType: type, entityId, source: { store: id }, entityChange: { entity: { type, id: entityId, owner: "always-on", scope: JSON.stringify(scope) }, action, phase } } };
  }
  function unavailable(reason: string): EntitySourcePage {
    return { schemaVersion: 1, durability: "durable", completeness: "incomplete", reasons: [reason], records: [] };
  }
}
