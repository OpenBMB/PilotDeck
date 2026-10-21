import type { CanonicalUsage } from "../../model/index.js";
import type { RouterStatsConfig } from "../config/schema.js";
import { SessionUsageCache } from "../session/sessionUsageCache.js";
import { TokenStatsCollector, type RouterStatsRecord } from "../stats/TokenStatsCollector.js";
import { RuntimeObservation, type RuntimeCorrelation, type RuntimeObservationSink } from "../../agent/runtime/observation/RuntimeObservation.js";

/** One completed routed-model attempt, owned by the usage observer. */
export type RouterUsageObservation = RouterStatsRecord;

/** Compatibility-facing stats surface; provider internals remain replaceable. */
export type RouterStatsPort = Pick<TokenStatsCollector, "observe" | "snapshot" | "flush" | "dispose"> &
  Partial<Pick<TokenStatsCollector, "estimateCost" | "sessionSnapshot" | "modelUsageSnapshot" | "readEntityJournal">>;

/**
 * DSH-style Definition for route usage state and accounting side effects.
 * RouterRuntime owns attempt semantics; an observer owns cache, statistics,
 * persistence and teardown.
 */
export type RouterUsageObserver = {
  readonly stats: RouterStatsPort;
  getSessionUsage(sessionId: string): CanonicalUsage | undefined;
  observeSessionUsage(sessionId: string, usage: CanonicalUsage | undefined): void;
  observeRequest(observation: RouterUsageObservation): void;
  dispose(): Promise<void>;
};

export type NativeRouterUsageObserverOptions = {
  statsConfig?: RouterStatsConfig;
  stats?: TokenStatsCollector;
  sessionUsageCache?: SessionUsageCache;
  entityObservationSink?: RuntimeObservationSink;
  entityObservationScope?: Readonly<Pick<RuntimeCorrelation, "projectId" | "workspaceId" | "actorId">>;
};

/** Native provider preserving the existing in-memory cache and JSONL stats behavior. */
export function createNativeRouterUsageObserver(
  options: NativeRouterUsageObserverOptions = {},
): RouterUsageObserver {
  const stats = options.stats ?? new TokenStatsCollector(options.statsConfig);
  const sessionUsageCache = options.sessionUsageCache ?? new SessionUsageCache();
  const scope = Object.freeze({ ...options.entityObservationScope });
  const sink = options.entityObservationSink;
  const observation = sink && new RuntimeObservation(scope, {
    emit(record) {
      sink.emit(record.data.entityChange ? record : {
        ...record, data: { ...record.data, entityChange: {
          entity: { type: "model.stats.producer", id: record.producerId, owner: "router.stats", scope: JSON.stringify(scope) },
          action: record.name, phase: record.name === "producer.ended" ? "confirmed" : "started",
        } },
      });
    },
    flush: () => sink.flush?.() ?? Promise.resolve(),
  });
  const release = observation?.retainProducer();
  let disposed = false;
  return {
    stats,
    getSessionUsage(sessionId) {
      return sessionUsageCache.get(sessionId);
    },
    observeSessionUsage(sessionId, usage) {
      sessionUsageCache.observe(sessionId, usage);
    },
    observeRequest(observation) {
      stats.observe(observation);
      if (!disposed) recordEntity(observation);
    },
    async dispose() {
      try {
        await stats.flush();
        stats.dispose();
        sessionUsageCache.clear();
      } finally {
        if (!disposed) { disposed = true; release?.(); }
        await observation?.flush();
      }
    },
  };

  function recordEntity(row: RouterStatsRecord): void {
    if (!observation) return;
    const missing = [!row.sessionId?.trim() && "session", !row.invocationId?.trim() && "invocation", !row.attemptId?.trim() && "attempt",
      !scope.projectId?.trim() && "project"].filter(Boolean);
    const entityScope = JSON.stringify({ ...scope, sessionId: row.sessionId });
    observation.record("diagnostic", missing.length ? "model.stats.mapping_gap" : "model.stats.recorded", {
      entityType: missing.length ? "model.stats.source" : "model.attempt",
      entityId: missing.length ? scope.projectId ?? scope.workspaceId ?? "router.stats" : row.attemptId,
      source: "router.stats", durability: "memory", completeness: "incomplete",
      reasons: ["model_stats_not_invocation_history", ...(missing.length ? ["model_stats_identity_gap"] : [])],
      missing, accounting: row,
      entityChange: {
        entity: { type: missing.length ? "model.stats.source" : "model.attempt",
          id: missing.length ? scope.projectId ?? scope.workspaceId ?? "router.stats" : row.attemptId,
          owner: "router.stats", scope: entityScope },
        action: missing.length ? "stats.mapping_gap" : "stats.recorded", phase: missing.length ? "result_unknown" : "confirmed",
        ...(missing.length ? { reason: "model_stats_identity_gap" } : {}),
      },
    }, { ...observation.correlation, sessionId: row.sessionId, turnId: row.turnId, logicalCallId: row.invocationId });
  }
}
