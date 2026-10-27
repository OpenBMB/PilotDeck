import { buildTurnEnvironment } from "../turn/TurnEnvironment.js";
export class LifecycleDispatcher {
    config;
    lifecycle;
    constructor(config, lifecycle) {
        this.config = config;
        this.lifecycle = lifecycle;
    }
    /** 统一补齐钩子的会话、目录和权限信息；未配置钩子时返回空效果。 */
    async dispatchLifecycle(input, event, payload) {
        const identity = input.execution?.identity;
        const execution = identity?.runId && identity.operationId
            ? {
                sessionId: input.turn.sessionId,
                turnId: input.turn.turnId,
                runId: identity.runId,
                operationId: identity.operationId,
                ...(identity.idempotencyKey ? { idempotencyKey: identity.idempotencyKey } : {}),
            }
            : undefined;
        return this.lifecycle?.dispatch({
            event,
            baseInput: {
                sessionId: input.turn.sessionId,
                transcriptPath: "",
                cwd: this.config.cwd,
                permissionMode: this.config.permissionMode,
            },
            payload,
            matchQuery: event,
            signal: input.execution?.abortSignal,
            ...(execution ? { execution } : {}),
            env: buildTurnEnvironment(this.config.env, this.config.cwd, input.turn.sessionId, input.turn.turnId),
        }) ?? {
            effects: [],
            messages: [],
            events: [],
            blockingErrors: [],
            nonBlockingErrors: [],
        };
    }
}
export function findLifecycleBlock(result) {
    return result.effects.find((effect) => effect.type === "block");
}
/** 从工具结果元数据中读取生命周期阻断；普通工具失败仍留给模型自行处理。 */
export function findToolLifecycleBlock(results) {
    for (const result of results) {
        const lifecycle = result.metadata?.lifecycle;
        if (isRecord(lifecycle) && isRecord(lifecycle.blocked) && typeof lifecycle.blocked.reason === "string") {
            return {
                reason: lifecycle.blocked.reason,
                stopReason: typeof lifecycle.blocked.stopReason === "string" ? lifecycle.blocked.stopReason : undefined,
            };
        }
    }
    return undefined;
}
function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
