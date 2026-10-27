/** 自动压缩是可选阶段策略；只有装配本插件才创建预算与压缩状态。 */
import { snapshotCanonicalModelRequest } from "../../../../model/index.js";
import { isFatalCompactionError, logAutoCompactFailure } from "../../compaction/compactionSupport.js";
import { stopAfterCompactionOverflow } from "../../compaction/stopAfterCompactionOverflow.js";
import { policyHook } from "./policyPlugin.js";
import { isAgentLoopResultUnknownError } from "../../../modules/transport/operationLedger.js";
export function createCompactionPolicy(env) {
    let pendingContextBudget;
    let preRoutingMaxContextTokens;
    const ctx = env.contextCompaction;
    const calculations = {
        async *beforeRequest(frame) {
            const input = frame.input;
            let messages = frame.messages;
            // 路由前按当前基线评估上下文；压缩改变消息窗口后，旧 token 校准失效。
            pendingContextBudget = undefined;
            preRoutingMaxContextTokens = env.modelState.preRoutingMaxContextTokens();
            if (ctx?.tryAutoCompact) {
                try {
                    const reservedOutputTokens = env.modelState.getReservedOutputTokens();
                    const preRouteBudgetRequest = await env.requests.createBudgetRequest(input, messages, {
                        maxContextTokens: preRoutingMaxContextTokens,
                        reservedOutputTokens,
                    });
                    const compact = yield* env.eventPump.awaitCompactionWithEvents(ctx.tryAutoCompact({
                        sessionId: input.turn.sessionId,
                        turnId: input.turn.turnId,
                        ...compactionExecutionContext(input),
                        messages,
                        abortSignal: input.execution?.abortSignal,
                        budgetStage: "pre_route",
                        maxContextTokens: preRoutingMaxContextTokens,
                        reservedOutputTokens,
                        budgetRequest: preRouteBudgetRequest,
                        budgetPreparation: await env.requests.createBudgetPreparation(messages, input),
                        budgetCalibration: env.modelState.budgetCalibrationFor(preRouteBudgetRequest.provider, preRouteBudgetRequest.model),
                        budgetEvaluator: env.requests.createBudgetEvaluator(input, {
                            maxContextTokens: preRoutingMaxContextTokens,
                            reservedOutputTokens,
                        }),
                    }));
                    if (compact.type === "compacted") {
                        messages = compact.messages;
                        env.modelState.clearCalibration();
                        yield { type: "loop_compact", compact: compact };
                        yield {
                            type: "turn_continued",
                            sessionId: input.turn.sessionId,
                            turnId: input.turn.turnId,
                            reason: "auto_compact",
                        };
                        if (compact.error) {
                            return yield* stopAfterCompactionOverflow(input, compact, messages, frame.finalMessage, env);
                        }
                    }
                    pendingContextBudget = compact.snapshot;
                }
                catch (error) {
                    logAutoCompactFailure("pre-routing", input.turn, error);
                    if (isFatalCompactionError(error) || isModelDeadlineError(error) || isAgentLoopResultUnknownError(error))
                        throw error;
                    // Auto-compaction must never block the model call — proceed with
                    // the original messages if evaluation or summarization fails.
                }
                yield* env.eventPump.drainEventBuffer();
            }
            return { type: "proceed", messages, finalMessage: frame.finalMessage };
        },
        async *requestRouted(frame) {
            const input = frame.input;
            let messages = frame.messages;
            const prepared = frame.prepared;
            let request = frame.request;
            const decision = { provider: prepared.provider, model: prepared.model };
            const routedProvider = prepared.provider, routedModel = prepared.model;
            // 路由后的模型窗口可能不同；必要时重新压缩，并更新已准备请求中的上下文。
            let emittedContextBudget = false;
            if (ctx?.tryAutoCompact) {
                const routedMaxCtx = prepared.maxContextTokens ?? env.modelState.currentMaxContextTokens(routedProvider, routedModel);
                const currentBudgetMaxCtx = preRoutingMaxContextTokens;
                if (routedMaxCtx !== undefined && routedMaxCtx !== currentBudgetMaxCtx) {
                    try {
                        const reservedOutputTokens = env.modelState.getReservedOutputTokens(routedProvider, routedModel);
                        const recompact = yield* env.eventPump.awaitCompactionWithEvents(ctx.tryAutoCompact({
                            sessionId: input.turn.sessionId,
                            turnId: input.turn.turnId,
                            ...compactionExecutionContext(input),
                            messages,
                            abortSignal: input.execution?.abortSignal,
                            budgetStage: "routed",
                            maxContextTokens: routedMaxCtx,
                            reservedOutputTokens,
                            budgetRequest: await env.requests.createBudgetRequest(input, messages, {
                                decision,
                                baseRequest: request,
                                prepared,
                                maxContextTokens: routedMaxCtx,
                                reservedOutputTokens,
                            }),
                            budgetPreparation: await env.requests.createBudgetPreparation(messages, input),
                            budgetCalibration: env.modelState.budgetCalibrationFor(routedProvider, routedModel),
                            budgetEvaluator: env.requests.createBudgetEvaluator(input, {
                                decision,
                                baseRequest: request,
                                prepared,
                                maxContextTokens: routedMaxCtx,
                                reservedOutputTokens,
                            }),
                        }));
                        if (recompact.type === "compacted") {
                            messages = recompact.messages;
                            env.modelState.clearCalibration();
                            yield { type: "loop_compact", compact: recompact };
                            request = await env.requests.createModelRequest(messages, input);
                            request = env.modelState.applyTokenCapsToRequest(request, routedProvider, routedModel);
                            prepared.request = snapshotCanonicalModelRequest(await env.requests.materializePreparedRequest(prepared, request));
                            yield {
                                type: "turn_continued",
                                sessionId: input.turn.sessionId,
                                turnId: input.turn.turnId,
                                reason: "auto_compact",
                            };
                            if (recompact.error) {
                                yield {
                                    type: "context_budget",
                                    sessionId: input.turn.sessionId,
                                    turnId: input.turn.turnId,
                                    snapshot: recompact.snapshot,
                                };
                                return yield* stopAfterCompactionOverflow(input, recompact, messages, frame.finalMessage, env);
                            }
                        }
                        yield {
                            type: "context_budget",
                            sessionId: input.turn.sessionId,
                            turnId: input.turn.turnId,
                            snapshot: recompact.snapshot,
                        };
                        emittedContextBudget = true;
                    }
                    catch (error) {
                        logAutoCompactFailure("post-routing", input.turn, error);
                        if (isFatalCompactionError(error) || isModelDeadlineError(error) || isAgentLoopResultUnknownError(error))
                            throw error;
                        // Post-routing compaction must never block the model call.
                    }
                }
            }
            if (pendingContextBudget && !emittedContextBudget) {
                yield {
                    type: "context_budget",
                    sessionId: input.turn.sessionId,
                    turnId: input.turn.turnId,
                    snapshot: pendingContextBudget,
                };
            }
            frame.request = prepared.request;
            return { type: "proceed", messages, finalMessage: frame.finalMessage };
        },
    };
    return { hooks: { beforeRequest: policyHook("beforeRequest", calculations.beforeRequest), requestRouted: policyHook("requestRouted", calculations.requestRouted) } };
}
function compactionExecutionContext(input) {
    const identity = input.execution?.identity;
    if (!identity?.runId?.trim() || !identity.operationId?.trim())
        return {};
    return {
        execution: {
            sessionId: input.turn.sessionId,
            turnId: input.turn.turnId,
            runId: identity.runId,
            operationId: identity.operationId,
            ...(identity.idempotencyKey !== undefined ? { idempotencyKey: identity.idempotencyKey } : {}),
            ...(identity.operationDeadline !== undefined ? { operationDeadline: identity.operationDeadline } : {}),
            ...(input.execution?.workspaceId !== undefined ? { workspaceId: input.execution.workspaceId } : {}),
            ...(input.execution?.storageConfigVersion !== undefined ? { storageConfigVersion: input.execution.storageConfigVersion } : {}),
            ...(input.execution?.abortSignal !== undefined ? { abortSignal: input.execution.abortSignal } : {}),
        },
    };
}
function isModelDeadlineError(error) {
    return typeof error === "object" && error !== null
        && "code" in error && error.code === "DEADLINE_EXCEEDED";
}
