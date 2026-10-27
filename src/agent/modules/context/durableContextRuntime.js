import { logCaughtError } from "../../../session/diagnostics/catchLog.js";
import { readNativeContextPreparation, recordNativeContextPreparation } from "../../../context/ContextRuntime.js";
import { isAgentLoopResultUnknownError } from "../transport/operationLedger.js";
const DURABLE_CONTEXT_DELEGATE = Symbol("pilotdeck.durable-context-delegate");
/**
 * Durable context recording belongs to one exact AgentSession. Consumers that
 * compose a descendant session must recover the native context provider before
 * binding the descendant's recorder.
 */
export function unwrapDurableContextRuntime(runtime) {
    let current = runtime;
    const seen = new Set();
    while (!seen.has(current)) {
        seen.add(current);
        const delegate = current[DURABLE_CONTEXT_DELEGATE];
        if (!delegate)
            return current;
        current = delegate;
    }
    return current;
}
export function createDurableContextRuntime(delegate, recorder) {
    // Session-owned consumers can defensively request the durable wrapper
    // without creating nested lifecycle brackets around one context operation.
    if (delegate[DURABLE_CONTEXT_DELEGATE]) {
        return delegate;
    }
    const durableDelegate = delegate;
    const runtime = {
        async prepareForModel(input) {
            const { sessionId, turnId } = input;
            let admissionInput;
            try {
                const { abortSignal: _localSignal, ...serializableInput } = input;
                admissionInput = structuredClone(serializableInput);
            }
            catch { /* Optional evidence cannot change durable preparation. */ }
            const stepId = recorder.peekAdmissionStep(turnId);
            const prepared = await durableDelegate.prepareForModel({
                ...input,
                stepId,
            });
            if (prepared.materialization) {
                const materialization = {
                    ...prepared.materialization,
                    stepId: prepared.materialization.stepId ?? stepId,
                };
                await recorder.recordContextMaterialization(sessionId, turnId, materialization);
                const result = { ...prepared, materialization };
                const nativeEvidence = readNativeContextPreparation(prepared);
                if (nativeEvidence && admissionInput) {
                    recordNativeContextPreparation(result, {
                        ...nativeEvidence,
                        producer: "createDurableContextRuntime.prepareForModel/v1",
                        request: { input: admissionInput, output: result },
                        snapshots: { delegate: nativeEvidence, admissionStep: stepId },
                        edges: [{ outputPath: "", relation: "transform", rule: "durable-context-admission-step-and-materialization/v1",
                                sources: [{ kind: "input", path: "" }, { kind: "producer", path: "/snapshots" }] }],
                    });
                }
                return result;
            }
            return prepared;
        },
    };
    if (durableDelegate.applyToolResults) {
        runtime.applyToolResults = (input) => durableDelegate.applyToolResults(input);
    }
    if (durableDelegate.recoverFromModelError) {
        runtime.recoverFromModelError = (input) => durableDelegate.recoverFromModelError(input);
    }
    if (durableDelegate.captureTurn) {
        runtime.captureTurn = (input) => durableDelegate.captureTurn(input);
    }
    if (durableDelegate.dispose) {
        runtime.dispose = () => durableDelegate.dispose();
    }
    if (durableDelegate.tryAutoCompact) {
        runtime.tryAutoCompact = async (input) => {
            const sessionId = input.sessionId ?? "";
            const turnId = input.turnId ?? "";
            const operationId = recorder.nextCompactionOperationId();
            const trigger = input.trigger ?? (input.allowFallbackOnFailure ? "reactive" : "auto");
            await recorder.recordCompactionStarted(sessionId, turnId, {
                operationId,
                trigger,
                messageCount: input.messages.length,
                ...(input.maxContextTokens !== undefined ? { maxContextTokens: input.maxContextTokens } : {}),
            });
            try {
                const execution = input.execution
                    ? {
                        ...input.execution,
                        sessionId,
                        turnId,
                        operationId,
                        ...(input.abortSignal ? { abortSignal: input.abortSignal } : {}),
                    }
                    : undefined;
                const result = await durableDelegate.tryAutoCompact({
                    ...input,
                    trigger,
                    ...(execution ? { execution } : {}),
                });
                input.abortSignal?.throwIfAborted();
                const completion = {
                    operationId,
                    status: result.type,
                    ...(result.type === "compacted"
                        ? {
                            tier: result.tier,
                            ...(result.result?.compactionId ? { compactionId: result.result.compactionId } : {}),
                            messageCount: result.messages.length,
                            ...(result.error ? { error: result.error } : {}),
                        }
                        : { messageCount: input.messages.length }),
                };
                if (result.type === "compacted" && result.result) {
                    if (trigger === "manual" && (result.result.error !== undefined || result.result.summaryMessage === undefined)) {
                        throw new Error("Manual compaction provider returned no useful summary replacement.");
                    }
                    // AgentLoop reports the replacement callback after this provider
                    // returns. Defer the terminal fact until that callback commits the
                    // model-visible replacement surface.
                    recorder.deferCompactionCompletion(sessionId, turnId, completion);
                }
                else if (result.type === "compacted" && trigger === "manual") {
                    // A manual operation has no AgentLoop callback to persist a
                    // best-effort replacement. Do not record success without the
                    // durable result needed by the session-owned command consumer.
                    throw new Error("Manual compaction provider returned no durable replacement result.");
                }
                else {
                    await recorder.recordCompactionCompleted(sessionId, turnId, completion);
                }
                return result;
            }
            catch (error) {
                logCaughtError("src/agent/modules/context/durableContextRuntime.ts:112 createDurableContextRuntime", error, { sessionId: sessionId, turnId: turnId, operationId: operationId });
                if (isAgentLoopResultUnknownError(error)
                    || (error instanceof Error && error.code === "RESULT_UNKNOWN"))
                    throw error;
                await recorder.recordCompactionFailed(sessionId, turnId, {
                    operationId,
                    error: error instanceof Error ? error.message : String(error),
                });
                throw error;
            }
        };
    }
    Object.defineProperty(runtime, DURABLE_CONTEXT_DELEGATE, { value: durableDelegate });
    return runtime;
}
