import { logCatch } from "../tool/catchLogging.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { isEntityChange } from "../agent/runtime/observation/EntityTracking.js";
import { validateSessionExecutionModule } from "./SessionExecutionModule.js";
import { randomUUID } from "node:crypto";
/** One bounded observation buffer per Gateway; provider remains effect owner. */
export class SessionExecutionTracking {
    store;
    observation;
    constructor(store, trustedScope = {}) {
        if (!store)
            throw new Error("Session execution tracking requires a shared entity store");
        this.store = store;
        this.observation = new RuntimeObservation({
            projectId: trustedScope.projectId, workspaceId: trustedScope.workspaceId, actorId: trustedScope.actorId,
        }, this.store);
    }
    /** Compatibility projection; there is no module-local record buffer. */
    query(sessionKey, projectId) {
        const history = this.store.query({ projectId, sessionId: sessionKey, entityType: "session.execution" });
        const records = [];
        const reasons = new Set(history.reasons);
        for (const record of history.records) {
            const projected = projectExecutionRecord(record);
            if (projected)
                records.push(projected);
            else
                reasons.add("invalid_execution_record");
        }
        return {
            schemaVersion: 1, durability: "memory",
            completeness: reasons.size ? "incomplete" : history.completeness,
            reasons: [...reasons], records,
        };
    }
    wrap(provider, resolveTrustedScope) {
        validateSessionExecutionModule(provider);
        return {
            id: provider.id,
            contractVersion: provider.contractVersion,
            probe: () => provider.probe(),
            dispose: () => provider.dispose(),
            ...(provider.getForkCapabilities ? { getForkCapabilities: (source) => provider.getForkCapabilities(source) } : {}),
            ...(provider.forkSession ? { forkSession: (input) => provider.forkSession(input) } : {}),
            ...(provider.deleteSessionStorage ? { deleteSessionStorage: (key) => provider.deleteSessionStorage(key) } : {}),
            createSession: async (binding) => {
                let root = this.observation;
                if (resolveTrustedScope) {
                    let scope;
                    try {
                        scope = resolveTrustedScope(binding);
                    }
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
                let disposal;
                return {
                    ...handle,
                    stop: (reason) => this.observe(root, identity, "stop", () => handle.stop(reason)),
                    dispose: () => disposal ??= this.observe(root, identity, "dispose", () => handle.dispose()),
                };
            },
        };
    }
    async observe(root, identity, operation, invoke) {
        const operationId = randomUUID();
        const current = RuntimeObservation.current();
        const observation = current
            ? root.remote(current.correlation, { sessionId: identity.sessionKey, operationId,
                parentOperationId: current.correlation.operationId })
            : root.child({ sessionId: identity.sessionKey, operationId });
        const append = (phase) => {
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
        }
        catch (error) {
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
function projectExecutionRecord(record) {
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
        || (change.phase !== "started" && change.phase !== "confirmed" && change.phase !== "result_unknown"))
        return undefined;
    return { schemaVersion: 1, eventId: record.eventId, producerId: record.producerId,
        producerSequence: record.producerSequence, entityId: identity.entityId, sessionKey: identity.sessionKey,
        generation: identity.generation, providerId: identity.providerId, operationId,
        operation: change.action, phase: change.phase };
}
