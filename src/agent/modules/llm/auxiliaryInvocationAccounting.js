import { logCatch } from "../../../telemetry/catchLog.js";
/** Delivers a completion copy locally; neither stats nor durable settlement. */
export function createAuxiliaryAccountingConsumer(resolveObservation) {
    return async (accounting, context) => {
        try {
            for (const key of ["sessionId", "turnId", "runId", "operationId", "invocationId"]) {
                if (typeof context[key] !== "string" || context[key].trim().length === 0) {
                    throw Object.assign(new Error("Auxiliary accounting requires the original execution identity."), {
                        code: "AUXILIARY_ACCOUNTING_CONTEXT_REQUIRED",
                    });
                }
            }
            if (accounting.invocationId !== context.invocationId) {
                throw Object.assign(new Error("Auxiliary accounting does not match its execution invocation."), {
                    code: "AUXILIARY_ACCOUNTING_IDENTITY_MISMATCH",
                });
            }
            const observation = resolveObservation();
            if (!observation || typeof observation.deliver !== "function") {
                throw Object.assign(new Error("Auxiliary accounting requires a local delivery consumer."), {
                    code: "AUXILIARY_ACCOUNTING_CONSUMER_UNAVAILABLE",
                });
            }
            await observation.deliver("request", "model.auxiliary.completed", {
                delivery: "process_local",
                durability: "unconfirmed",
                accounting: structuredClone(accounting),
            }, {
                ...observation.correlation,
                ...context.runtimeCorrelation,
                sessionId: context.sessionId,
                turnId: context.turnId,
                runId: context.runId,
                operationId: context.operationId,
                modelInvocationId: context.invocationId,
                logicalCallId: context.invocationId,
            });
        }
        catch (error) {
            logCatch("error", "model:auxiliary-accounting-delivery", error, {
                sessionId: context.sessionId, runId: context.runId,
                operationId: context.operationId, invocationId: context.invocationId,
            });
            throw error;
        }
    };
}
