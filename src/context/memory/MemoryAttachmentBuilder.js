import { logCaughtError } from "../../session/diagnostics/catchLog.js";
/**
 * Build attachment messages from MemoryResolver output. Used by both:
 *   - PromptAssembler input (Phase 6): turn-start memory section
 *   - CompactionEngine.buildPostCompactMessages: post-compact reinjection
 *
 * Legacy failures become diagnostics. Native model failures retain the original
 * error after invocation finalization so preparation cannot outlive its call.
 */
export class MemoryAttachmentBuilder {
    resolver;
    constructor(resolver) {
        this.resolver = resolver;
    }
    async build(input) {
        if (input.signal?.aborted) {
            return { attachments: [], diagnostics: [] };
        }
        const controller = new AbortController();
        const detachAbort = forwardAbort(input.signal, controller);
        const timeoutMs = input.timeoutMs;
        const timer = timeoutMs && timeoutMs > 0
            ? setTimeout(() => controller.abort(new Error(`Memory retrieval timed out after ${timeoutMs}ms.`)), timeoutMs)
            : undefined;
        // A native memory call owns a model invocation. Once cancelled, its resolver
        // must finish stream drain, settlement, and accounting delivery before this
        // preparation step can complete. Legacy resolvers retain the old race-based
        // compatibility behavior because they may not observe the signal.
        const nativeRetrieval = input.modelCall !== undefined;
        try {
            const retrieval = this.resolver.retrieve({ ...input, signal: controller.signal });
            const result = nativeRetrieval
                ? await retrieval
                : await Promise.race([retrieval, waitForAbort(controller.signal)]);
            if (controller.signal.aborted) {
                return {
                    attachments: [],
                    diagnostics: input.signal?.aborted
                        ? []
                        : [{
                                code: "memory_provider_error",
                                severity: "warning",
                                message: timeoutMs && timeoutMs > 0
                                    ? `MemoryResolver.retrieve timed out after ${timeoutMs}ms.`
                                    : "MemoryResolver.retrieve was aborted.",
                            }],
                };
            }
            if (!result.systemContext || result.systemContext.trim().length === 0) {
                return { attachments: [], diagnostics: result.diagnostics ?? [] };
            }
            const attachments = [
                {
                    role: "user",
                    content: [
                        {
                            type: "text",
                            text: `<memory-context>\n${result.systemContext.trim()}\n</memory-context>`,
                        },
                    ],
                },
            ];
            return { attachments, diagnostics: result.diagnostics ?? [] };
        }
        catch (error) {
            logCaughtError("context.memory_attachment.retrieve", error, { sessionId: input.sessionId }, { expected: input.signal?.aborted === true });
            if (nativeRetrieval)
                throw error;
            if (controller.signal.aborted) {
                if (input.signal?.aborted) {
                    return { attachments: [], diagnostics: [] };
                }
                return {
                    attachments: [],
                    diagnostics: [{
                            code: "memory_provider_error",
                            severity: "warning",
                            message: timeoutMs && timeoutMs > 0
                                ? `MemoryResolver.retrieve timed out after ${timeoutMs}ms.`
                                : "MemoryResolver.retrieve was aborted.",
                        }],
                };
            }
            return {
                attachments: [],
                diagnostics: [
                    {
                        code: "memory_provider_error",
                        severity: "warning",
                        message: `MemoryResolver.retrieve failed: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
        finally {
            if (timer)
                clearTimeout(timer);
            detachAbort?.();
        }
    }
}
function forwardAbort(source, target) {
    if (!source)
        return undefined;
    if (source.aborted) {
        target.abort(source.reason);
        return () => { };
    }
    const onAbort = () => target.abort(source.reason);
    source.addEventListener("abort", onAbort, { once: true });
    return () => source.removeEventListener("abort", onAbort);
}
async function waitForAbort(signal) {
    if (signal.aborted) {
        throwAbortError(signal.reason);
    }
    return await new Promise((_, reject) => {
        const onAbort = () => {
            signal.removeEventListener("abort", onAbort);
            reject(createAbortError(signal.reason));
        };
        signal.addEventListener("abort", onAbort, { once: true });
    });
}
function throwAbortError(reason) {
    throw createAbortError(reason);
}
function createAbortError(reason) {
    if (reason instanceof Error)
        return reason;
    const message = typeof reason === "string" && reason ? reason : "Operation aborted.";
    return new DOMException(message, "AbortError");
}
