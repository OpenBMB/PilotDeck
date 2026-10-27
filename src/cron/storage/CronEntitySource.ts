import { isDeepStrictEqual } from "node:util";
import { resolve } from "node:path";
import type { EntitySourcePage, EntitySourceRead, EntitySourceScope, RuntimeEntitySource } from "../../agent/runtime/observation/EntityTracking.js";
import type { RuntimeRecord } from "../../agent/runtime/observation/RuntimeObservation.js";
import type { CronRunRecord, CronTask } from "../protocol/types.js";
import type { CronPaths } from "./CronPaths.js";
import { CronTaskStore } from "./CronTaskStore.js";

/** Read-only projection of the existing Cron task/history/event stores. */
export function createCronEntitySource(options: {
  paths: CronPaths;
  scope: EntitySourceScope;
}): RuntimeEntitySource {
  const scope = Object.freeze({ ...options.scope });
  if (!scope.projectId.trim() || !scope.sessionId.trim()) throw new Error("Cron entity source requires a bound scope");
  if (resolve(scope.projectId) !== resolve(options.paths.projectKey)) throw new Error("Cron entity source project scope mismatch");
  const store = new CronTaskStore(options.paths);
  const id = `cron-store:${options.paths.projectId}`;
  const entityTypes = Object.freeze(["cron.task", "cron.run", "cron.run.event"]);
  return Object.freeze({ id, publicId: "cron.store", scope, entityTypes, read: async (request: EntitySourceRead): Promise<EntitySourcePage> => {
    if (!isDeepStrictEqual(request.scope, scope)) throw new Error("Cron entity source scope mismatch");
    if (!Number.isSafeInteger(request.limit) || request.limit < 1 || request.limit > 1000) throw new Error("Invalid source page limit");
    if (request.entityType && !entityTypes.includes(request.entityType)) return unavailable("cron_entity_type_not_supported");
    if (request.cursor) return unavailable("cron_cursor_not_supported");
    try {
      const tasks = (await store.listTasks()).filter(task => task.sessionKey === scope.sessionId);
      const allRuns = await store.listRuns(1001);
      const runs = allRuns.filter(run => run.sessionKey === scope.sessionId
        && (!run.projectKey || resolve(run.projectKey) === resolve(scope.projectId)));
      const eventRecords: RuntimeRecord[] = [];
      if (!request.entityType || request.entityType === "cron.run.event") {
        for (const run of runs) {
          if (request.operationId && request.operationId !== run.runId) continue;
          if (request.entityId && request.entityId !== run.runId) continue;
          const events = await store.readRunEvents(run.runId);
          if (!events.length || !Number.isFinite(Date.parse(run.startedAt))) return unavailable("cron_source_incomplete");
          // Native events have no event clock or ID: retain persisted file order under the original run.
          for (const [index, event] of events.entries()) {
            const phase = event.type === "error" ? "failed" : event.type === "turn_completed"
              ? run.outcome === "result_unknown" ? "result_unknown" : run.outcome === "completed" ? "confirmed" : "failed"
              : "started";
            const row = record(`run-event:${encodeURIComponent(run.runId)}:${index + 1}`, run.startedAt, index + 1,
              "cron.run.event", run.runId, event.type, phase);
            eventRecords.push({ ...row, producerId: `${id}:run-events:${encodeURIComponent(run.runId)}` });
          }
        }
      }
      const stateRecords = [
        ...tasks.map(taskRecord),
        ...runs.map(runRecord),
      ].sort((left, right) => left.producerSequence - right.producerSequence);
      const records = [...stateRecords, ...eventRecords]
        .filter(record => !request.entityType || change(record).entity.type === request.entityType)
        .filter(record => !request.entityId || change(record).entity.id === request.entityId)
        .filter(record => !request.operationId || record.correlation.operationId === request.operationId);
      const reasons = records.length > request.limit || allRuns.length >= 1001 ? ["cron_history_limit"] : [];
      return { schemaVersion: 1, durability: "durable", completeness: reasons.length ? "incomplete" : "complete", reasons,
        records: records.slice(0, request.limit) };
    } catch (error) {
      if ((error as { code?: string } | null)?.code === "SOURCE_INCOMPLETE") {
        return unavailable("cron_source_incomplete");
      }
      throw Object.assign(new Error("Cron entity source is unavailable.", { cause: error }), { code: "ENTITY_SOURCE_UNAVAILABLE" });
    }
  } });

  function taskRecord(task: CronTask): RuntimeRecord {
    return record(`task:${task.taskId}`, task.updatedAt, task.revision ?? 0, "cron.task", task.taskId,
      "task.observed", task.status === "result_unknown" ? "result_unknown" : "confirmed", task.revision);
  }
  function change(record: RuntimeRecord): { entity: { type: string; id: string } } {
    return record.data.entityChange as unknown as { entity: { type: string; id: string } };
  }
  function runRecord(run: CronRunRecord): RuntimeRecord {
    const phase = run.outcome === "result_unknown" ? "result_unknown" : run.finishedAt ? "confirmed" : "started";
    return record(`run:${run.runId}`, run.finishedAt ?? run.startedAt, Number.isSafeInteger(Date.parse(run.startedAt)) ? Date.parse(run.startedAt) : 0,
      "cron.run", run.runId, "run.observed", phase);
  }
  function record(eventId: string, timestamp: string, sequence: number, type: string, entityId: string, action: string,
    phase: "started" | "confirmed" | "failed" | "result_unknown", afterRevision?: number): RuntimeRecord {
    return { schemaVersion: 1, eventId: `${id}:${eventId}`, producerId: id, producerSequence: Math.max(1, sequence), timestamp,
      kind: "commit", name: "cron.entity.persisted", correlation: { ...scope, traceId: id, spanId: eventId,
        ...(type === "cron.run" || type === "cron.run.event" ? { operationId: entityId } : {}) },
      data: { entityType: type, entityId, source: { store: id }, entityChange: {
        entity: { type, id: entityId, owner: "cron", scope: JSON.stringify(scope) }, action, phase, ...(afterRevision === undefined ? {} : { afterRevision }),
      } } };
  }
  function unavailable(reason: string): EntitySourcePage {
    return { schemaVersion: 1, durability: "durable", completeness: "incomplete", reasons: [reason], records: [] };
  }
}
