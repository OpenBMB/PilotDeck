import { randomUUID } from "node:crypto";
import { logCatch } from "../../../telemetry/catchLog.js";
import { modelExecutionDeadline } from "./modelExecutionDeadline.js";
export function createCompactionModelInvokerAdapter(resolveModelPort, onAccounting) {
    return {
        async *stream(request, signal, context) {
            if (!context || [context.sessionId, context.turnId, context.runId, context.operationId]
                .some(value => typeof value !== "string" || value.trim().length === 0)) {
                throw Object.assign(new Error("Compaction requires the original model execution context and parent operation."), {
                    code: "COMPACTION_EXECUTION_CONTEXT_REQUIRED",
                });
            }
            const invocationId = `${context.runId}:compaction:${randomUUID()}`;
            const signals = [context.abortSignal, signal].filter((value) => value !== undefined);
            const originalExecution = {
                ...context,
                invocationId,
                idempotencyKey: context.idempotencyKey ? `${context.idempotencyKey}:${invocationId}` : undefined,
                abortSignal: signals.length > 1 ? AbortSignal.any(signals) : signals[0],
            };
            const deadline = modelExecutionDeadline(originalExecution);
            const execution = { ...originalExecution, abortSignal: deadline.signal };
            const logContext = { sessionId: execution.sessionId, runId: execution.runId,
                operationId: execution.operationId, invocationId };
            try {
                const port = resolveModelPort();
                if (!port.settleInvocation) {
                    throw Object.assign(new Error("Compaction model port must support invocation settlement."), {
                        code: "COMPACTION_ACCOUNTING_UNAVAILABLE",
                    });
                }
                const prepared = await port.prepare({ request, context: execution });
                const errors = [];
                let iterator;
                let completed = false;
                try {
                    execution.abortSignal?.throwIfAborted();
                    iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
                    while (true) {
                        execution.abortSignal?.throwIfAborted();
                        const next = await iterator.next();
                        if (next.done) {
                            completed = true;
                            break;
                        }
                        execution.abortSignal?.throwIfAborted();
                        yield next.value;
                    }
                    execution.abortSignal?.throwIfAborted();
                }
                catch (error) {
                    errors.push(error);
                    logCatch(execution.abortSignal?.aborted ? "debug" : "warn", "model.compaction.stream", error, logContext);
                }
                finally {
                    if (!completed && iterator) {
                        try {
                            let next = iterator.return ? await iterator.return() : await iterator.next();
                            while (!next.done)
                                next = await iterator.next();
                        }
                        catch (error) {
                            errors.push(error);
                            logCatch("warn", "model.compaction.drain", error, logContext);
                        }
                    }
                    try {
                        const accounting = await port.settleInvocation({ prepared, context: execution });
                        if (!accounting || accounting.invocationId !== invocationId) {
                            throw Object.assign(new Error("Compaction accounting is unavailable or belongs to another invocation."), {
                                code: "COMPACTION_ACCOUNTING_UNAVAILABLE",
                            });
                        }
                        await onAccounting(accounting, execution);
                    }
                    catch (error) {
                        errors.push(error);
                        logCatch("warn", "model.compaction.accounting", error, logContext);
                    }
                    const failures = [...new Set(errors)];
                    if (failures.length === 1)
                        throw failures[0];
                    if (failures.length > 1) {
                        throw new AggregateError(failures, "Compaction model invocation and finalization failed.", { cause: failures[0] });
                    }
                }
            }
            catch (error) {
                logCatch(execution.abortSignal?.aborted ? "debug" : "warn", "model.compaction", error, logContext);
                throw error;
            }
            finally {
                deadline.dispose();
            }
        },
    };
}
