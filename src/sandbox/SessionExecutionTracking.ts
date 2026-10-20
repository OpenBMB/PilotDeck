import { logCatch } from "../tool/catchLogging.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../agent/runtime/observation/EntityTracking.js";
import { validateSessionExecutionModule } from "./SessionExecutionModule.js";
import { randomUUID } from "node:crypto";
import type { SessionExecutionHandle, SessionExecutionProvider } from "./SessionExecutionProvider.js";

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
  completeness: "process_local" | "truncated";
  records: ExecutionEntityRecord[];
};

/** One bounded observation buffer per Gateway; provider remains effect owner. */
export class SessionExecutionTracking {
  readonly store: RuntimeEntityStore;
  private readonly observation: RuntimeObservation;

  constructor(capacityOrStore: number | RuntimeEntityStore = 1024) {
    this.store = typeof capacityOrStore === "number" ? new RuntimeEntityStore(capacityOrStore) : capacityOrStore;
    this.observation = new RuntimeObservation({}, this.store);
  }

  /** Compatibility projection; there is no module-local record buffer. */
  query(sessionKey: string): ExecutionEntityHistory {
    const history = this.store.query({ sessionId: sessionKey, entityType: "session.execution" });
    return {
      schemaVersion: 1, durability: "memory",
      completeness: history.completeness === "incomplete" ? "truncated" : "process_local",
      records: history.records.map((record) => {
        const identity = record.data.identity as Pick<ExecutionEntityRecord, "entityId" | "sessionKey" | "generation" | "providerId">;
        const change = record.data.entityChange as { action: ExecutionEntityRecord["operation"]; phase: ExecutionEntityRecord["phase"] };
        return { ...identity, schemaVersion: 1, eventId: record.eventId, producerId: record.producerId,
          producerSequence: record.producerSequence, operationId: record.correlation.operationId!,
          operation: change.action, phase: change.phase };
      }),
    };
  }

  wrap(provider: SessionExecutionProvider): SessionExecutionProvider {
    validateSessionExecutionModule(provider);
    return {
      id: provider.id,
      contractVersion: provider.contractVersion,
      probe: () => provider.probe(),
      dispose: () => provider.dispose(),
      ...(provider.forkSession ? { forkSession: (input: Parameters<NonNullable<SessionExecutionProvider["forkSession"]>>[0]) => provider.forkSession!(input) } : {}),
      ...(provider.deleteSessionStorage ? { deleteSessionStorage: (key: string) => provider.deleteSessionStorage!(key) } : {}),
      createSession: async (binding) => {
        const identity = {
          entityId: randomUUID(), sessionKey: binding.sessionKey,
          generation: binding.generation, providerId: provider.id,
        };
        const handle = await this.observe(identity, "create", () => provider.createSession(binding));
        let disposal: Promise<void> | undefined;
        return {
          ...handle,
          stop: (reason: string) => this.observe(identity, "stop", () => handle.stop(reason)),
          dispose: () => disposal ??= this.observe(identity, "dispose", () => handle.dispose()),
        } satisfies SessionExecutionHandle;
      },
    };
  }

  private async observe<T>(
    identity: Pick<ExecutionEntityRecord, "entityId" | "sessionKey" | "generation" | "providerId">,
    operation: ExecutionEntityRecord["operation"],
    invoke: () => Promise<T>,
  ): Promise<T> {
    const operationId = randomUUID();
    const current = RuntimeObservation.current();
    const observation = current
      ? this.observation.remote(current.correlation, { sessionId: identity.sessionKey, operationId,
          parentOperationId: current.correlation.operationId })
      : this.observation.child({ sessionId: identity.sessionKey, operationId });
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
