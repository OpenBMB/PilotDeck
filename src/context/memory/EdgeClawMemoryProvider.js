import { canonicalMessagesToMemoryMessages } from "./MemoryResolver.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
export class EdgeClawMemoryProvider {
    options;
    now;
    pendingRetrievals = new Map();
    constructor(options) {
        this.options = options;
        this.now = options.now ?? (() => new Date());
    }
    async retrieve(input) {
        const startedAt = this.now().toISOString();
        this.options.telemetry?.trackFeatureLoopStage({
            module: "memory",
            ownerModule: "memory",
            executionKind: "memory",
            phase: "retrieve",
            loopStage: "loop_start",
            outcome: "success",
            sessionId: input.sessionId,
        });
        if (input.modelCallRequired && (!input.modelCall || !input.modelExecution?.runId || !input.modelExecution.operationId)) {
            return {
                diagnostics: [{
                        code: "memory_model_unavailable",
                        severity: "warning",
                        message: "Memory model execution is unavailable for this turn.",
                    }],
            };
        }
        try {
            const recentMessages = canonicalMessagesToMemoryMessages(input.recentMessages);
            const result = await this.options.service.retrieveContext(input.query, {
                recentMessages,
                workspaceHint: input.projectRoot,
                retrievalMode: this.options.retrievalMode ?? "auto",
                signal: input.signal,
                modelCall: input.modelCall,
                modelExecution: input.modelExecution,
            });
            this.pendingRetrievals.set(input.sessionId, {
                query: input.query,
                startedAt,
                result,
            });
            const systemContext = (result.systemContext ?? result.context ?? "").trim();
            if (!systemContext) {
                this.options.telemetry?.trackFeatureLoopStage({
                    module: "memory",
                    ownerModule: "memory",
                    executionKind: "memory",
                    phase: "retrieve",
                    loopStage: "loop_end",
                    outcome: "success",
                    sessionId: input.sessionId,
                    metadata: { injected: false },
                });
                return {
                    diagnostics: [
                        {
                            code: "memory_context_empty",
                            severity: "info",
                            message: "EdgeClaw memory returned no relevant context.",
                        },
                    ],
                    metadata: { trace: result.trace, debug: result.debug },
                };
            }
            this.options.telemetry?.trackFeatureLoopStage({
                module: "memory",
                ownerModule: "memory",
                executionKind: "memory",
                phase: "retrieve",
                loopStage: "loop_end",
                outcome: "success",
                sessionId: input.sessionId,
                metadata: { injected: true },
            });
            return {
                systemContext,
                diagnostics: [],
                metadata: { trace: result.trace, debug: result.debug },
            };
        }
        catch (error) {
            logCaughtError("context.memory.retrieve", error, { sessionId: input.sessionId }, { expected: input.signal?.aborted === true });
            this.options.telemetry?.trackError(error, {
                module: "memory",
                ownerModule: "memory",
                executionKind: "memory",
                phase: "retrieve",
                loopStage: "loop_end",
                errorCategory: "loop_error",
                sessionId: input.sessionId,
            });
            if (input.modelCall)
                throw error;
            return {
                diagnostics: [
                    {
                        code: "memory_provider_error",
                        severity: "error",
                        message: error instanceof Error ? error.message : String(error),
                    },
                ],
            };
        }
    }
    async captureTurn(input) {
        const normalizedMessages = canonicalMessagesToMemoryMessages(input.messages, {
            includeForkCarryover: false,
        });
        this.options.telemetry?.trackFeatureLoopStage({
            module: "memory",
            ownerModule: "memory",
            executionKind: "memory",
            phase: "capture",
            loopStage: "loop_start",
            outcome: "success",
            sessionId: input.sessionId,
        });
        try {
            this.options.service.captureTurn(normalizedMessages, {
                sessionKey: input.sessionId,
                timestamp: this.now().toISOString(),
                source: this.options.source ?? "pilotdeck",
            });
            this.options.telemetry?.trackFeatureLoopStage({
                module: "memory",
                ownerModule: "memory",
                executionKind: "memory",
                phase: "capture",
                loopStage: "loop_end",
                outcome: "success",
                sessionId: input.sessionId,
            });
        }
        catch (error) {
            logCaughtError("context.memory.capture", error, { sessionId: input.sessionId }, { expected: false });
            this.options.telemetry?.trackFeatureLoopStage({
                module: "memory",
                ownerModule: "memory",
                executionKind: "memory",
                phase: "capture",
                loopStage: "loop_end",
                outcome: "failed",
                errorCategory: "loop_error",
                sessionId: input.sessionId,
            });
            // Memory capture should not break the agent turn.
        }
        this.savePendingCaseTrace(input, normalizedMessages);
    }
    savePendingCaseTrace(input, normalizedMessages) {
        const saveCaseTrace = this.options.service.saveCaseTrace?.bind(this.options.service);
        if (!saveCaseTrace)
            return;
        const pending = this.pendingRetrievals.get(input.sessionId);
        if (!pending)
            return;
        this.pendingRetrievals.delete(input.sessionId);
        const contextPreview = (pending.result.systemContext ?? pending.result.context ?? "").trim();
        try {
            saveCaseTrace({
                sessionKey: input.sessionId,
                query: pending.query,
                startedAt: pending.startedAt,
                finishedAt: this.now().toISOString(),
                status: input.errored ? "error" : "completed",
                retrieval: {
                    intent: pending.result.intent ?? pending.result.debug?.route ?? pending.result.debug?.mode ?? "none",
                    injected: contextPreview.length > 0,
                    contextPreview,
                    trace: pending.result.trace ?? null,
                },
                toolEvents: [],
                assistantReply: extractLastAssistantText(normalizedMessages),
            });
        }
        catch (error) {
            // Trace persistence is observational and must not break memory capture.
            logCaughtError("context.memory.trace_persistence", error, { sessionId: input.sessionId }, { expected: false });
        }
    }
}
function extractLastAssistantText(messages) {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
        const message = messages[index];
        if (message?.role === "assistant" && message.content.trim().length > 0) {
            return message.content;
        }
    }
    return "";
}
