import { logCatch } from "../tool/catchLogging.js";
import { RuntimeObservation, type RuntimeCorrelation, type RuntimeRecord } from "../agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore, isEntityChange, type EntityHistory } from "../agent/runtime/observation/EntityTracking.js";
import { validateSessionExecutionModule } from "./SessionExecutionModule.js";
import { randomUUID } from "node:crypto";
import type { SessionExecutionHandle, SessionExecutionProvider, TrustedSessionBinding } from "./SessionExecutionProvider.js";

/** Experimental, process-local evidence. Never a durable commit receipt. */
export type ExecutionEntityRecord = {
  schemaVersion: 1;
  eventId: string;
  producerId: string;
  producerSequence: number;
  entityId: string;
  sessionKey: string;
  generation: number;
  providerId: string;
  operationId: string;
  operation: "create" | "stop" | "dispose";
  phase: "started" | "confirmed" | "result_unknown";
};

export type ExecutionEntityHistory = {
  schemaVersion: 1;
  durability: "memory";
  completeness: EntityHistory["completeness"];
  reasons: string[];
  records: ExecutionEntityRecord[];
};

export type SessionExecutionTrackingScope = Pick<RuntimeCorrelation, "projectId" | "workspaceId" | "actorId">;

/** One bounded observation buffer per Gateway; provider remains effect owner. */
export class SessionExecutionTracking {
  readonly store: RuntimeEntityStore;
  private readonly observation: RuntimeObservation;

  constructor(store: RuntimeEntityStore, trustedScope: SessionExecutionTrackingScope = {}) {
    if (!store) throw new Error("Session execution tracking requires a shared entity store");
    this.store = store;
    this.observation = new RuntimeObservation({
      projectId: trustedScope.projectId, workspaceId: trustedScope.workspaceId, actorId: trustedScope.actorId,
    }, this.store);
  }

  /** Compatibility projection; there is no module-local record buffer. */
  query(sessionKey: string, projectId?: string): ExecutionEntityHistory {
    const history = this.store.query({ projectId, sessionId: sessionKey, entityType: "session.execution" });
    const records: ExecutionEntityRecord[] = [];
    const reasons = new Set(history.reasons);
    for (const record of history.records) {
      const projected = projectExecutionRecord(record);
      if (projected) records.push(projected);
      else reasons.add("invalid_execution_record");
    }
    return {
      schemaVersion: 1, durability: "memory",
      completeness: reasons.size ? "incomplete" : history.completeness,
      reasons: [...reasons], records,
    };
  }

  wrap(provider: SessionExecutionProvider,
    resolveTrustedScope?: (binding: TrustedSessionBinding) => SessionExecutionTrackingScope | undefined,
  ): SessionExecutionProvider {
    validateSessionExecutionModule(provider);
    return {
      id: provider.id,
      contractVersion: provider.contractVersion,
      probe: () => provider.probe(),
      dispose: () => provider.dispose(),
      ...(provider.getForkCapabilities ? { getForkCapabilities: (source?: TrustedSessionBinding) => provider.getForkCapabilities!(source) } : {}),
      ...(provider.forkSession ? { forkSession: (input: Parameters<NonNullable<SessionExecutionProvider["forkSession"]>>[0]) => provider.forkSession!(input) } : {}),
      ...(provider.deleteSessionStorage ? { deleteSessionStorage: (key: string) => provider.deleteSessionStorage!(key) } : {}),
      createSession: async (binding) => {
        let root = this.observation;
        if (resolveTrustedScope) {
          let scope: SessionExecutionTrackingScope | undefined;
          try { scope = resolveTrustedScope(binding); }
          catch (error) {
            logCatch("warn", "sandbox.SessionExecutionTracking.resolveTrustedScope", error, {
              sessionKey: binding.sessionKey, generation: binding.generation, providerId: provider.id,
            });
          }
          root = new RuntimeObservation({
            projectId: scope?.projectId, workspaceId: scope?.workspaceId, actorId: scope?.actorId,
          }, this.store);
        }
        const identity = {
          entityId: randomUUID(), sessionKey: binding.sessionKey,
          generation: binding.generation, providerId: provider.id,
        };
        const handle = await this.observe(root, identity, "create", () => provider.createSession(binding));
        let disposal: Promise<void> | undefined;
        return {
          ...handle,
          stop: (reason: string) => this.observe(root, identity, "stop", () => handle.stop(reason)),
          dispose: () => disposal ??= this.observe(root, identity, "dispose", () => handle.dispose()),
        } satisfies SessionExecutionHandle;
      },
    };
  }

  private async observe<T>(
    root: RuntimeObservation,
    identity: Pick<ExecutionEntityRecord, "entityId" | "sessionKey" | "generation" | "providerId">,
    operation: ExecutionEntityRecord["operation"],
    invoke: () => Promise<T>,
  ): Promise<T> {
    const operationId = randomUUID();
    const current = RuntimeObservation.current();
    const observation = current
      ? root.remote(current.correlation, { sessionId: identity.sessionKey, operationId,
          parentOperationId: current.correlation.operationId })
      : root.child({ sessionId: identity.sessionKey, operationId });
    const append = (phase: ExecutionEntityRecord["phase"]) => {
      observation.record("lifecycle", "entity.lifecycle", { identity, entityChange: {
        entity: { type: "session.execution", id: identity.entityId, owner: "session-execution-provider",
          scope: identity.sessionKey }, action: operation, phase,
      } });
    };
    append("started");
    try {
      const result = await invoke();
      append("confirmed");
      return result;
    } catch (error) {
      // The entity-only sink rejects diagnostics; use the caller's logger/stderr.
      logCatch("warn", "sandbox.SessionExecutionTracking.observe.catch102", error, {
        sessionKey: identity.sessionKey, generation: identity.generation, providerId: identity.providerId, operationId,
      });
      // A rejected provider call does not prove that no external effect occurred.
      append("result_unknown");
      throw error;
    }
  }
}

function projectExecutionRecord(record: RuntimeRecord): ExecutionEntityRecord | undefined {
  const identity = record.data.identity;
  const change = record.data.entityChange;
  const operationId = record.correlation.operationId;
  if (!identity || typeof identity !== "object" || Array.isArray(identity)
    || !("entityId" in identity) || typeof identity.entityId !== "string" || !identity.entityId
    || !("sessionKey" in identity) || typeof identity.sessionKey !== "string" || !identity.sessionKey
    || !("generation" in identity) || typeof identity.generation !== "number"
    || !Number.isSafeInteger(identity.generation) || identity.generation < 0
    || !("providerId" in identity) || typeof identity.providerId !== "string" || !identity.providerId
    || !operationId || !isEntityChange(change)
    || change.entity.owner !== "session-execution-provider"
    || change.entity.id !== identity.entityId || change.entity.scope !== identity.sessionKey
    || record.correlation.sessionId !== identity.sessionKey
    || (change.action !== "create" && change.action !== "stop" && change.action !== "dispose")
    || (change.phase !== "started" && change.phase !== "confirmed" && change.phase !== "result_unknown")) return undefined;
  return { schemaVersion: 1, eventId: record.eventId, producerId: record.producerId,
    producerSequence: record.producerSequence, entityId: identity.entityId, sessionKey: identity.sessionKey,
    generation: identity.generation, providerId: identity.providerId, operationId,
    operation: change.action, phase: change.phase };
}
