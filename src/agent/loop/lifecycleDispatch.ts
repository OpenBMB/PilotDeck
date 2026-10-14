/** 生命周期参数与阻断结果转换；主循环决定调用顺序。 */
import type { PilotDeckHookEvent } from "../../extension/hooks/protocol/events.js";
import type { LifecycleDispatchResult } from "../../lifecycle/index.js";
import type { PilotDeckToolResult } from "../../tool/index.js";
import type { CanonicalMessage } from "../../model/index.js";
import { applySteerMessages } from "../modules/steer/applySteerMessages.js";
import type { AgentEvent } from "../protocol/events.js";
import type { AgentRuntimeConfig } from "../runtime/AgentRuntimeConfig.js";
import { buildTurnEnvironment } from "../turn/TurnEnvironment.js";
import type { AgentLoopInput } from "./AgentLoopInput.js";
import { type AgentTurnCapabilities } from "./AgentTurnCapabilities.js";

export class LifecycleDispatcher {
  constructor(private readonly config: Pick<AgentRuntimeConfig, "cwd" | "env" | "permissionMode">,
    private readonly lifecycle: AgentTurnCapabilities["hooks"]["lifecycle"]) { }

  /** 准备生命周期先提交追加指令，再向钩子提供最新快照；压缩和请求随后消费同一上下文。 */
  async *beforeRequestPreparation(
    input: AgentLoopInput,
    messages: CanonicalMessage[],
  ): AsyncGenerator<AgentEvent, LifecycleDispatchResult, unknown> {
    const pending = await input.host?.steer?.drainSteerMessages?.() ?? [];
    yield* applySteerMessages({ ...input.turn, pending, messages, steer: input.host?.steer });
    const result = await this.dispatchLifecycle(input, "BeforeRequestPreparation", {
      turnId: input.turn.turnId,
      messages: structuredClone(messages),
    });
    messages.push(...result.messages);
    return result;
  }

  /** 统一补齐钩子的会话、目录和权限信息；未配置钩子时返回空效果。 */
  async dispatchLifecycle(
    input: AgentLoopInput,
    event: PilotDeckHookEvent,
    payload: Record<string, unknown>,
  ): Promise<LifecycleDispatchResult> {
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
      env: buildTurnEnvironment(
        this.config.env,
        this.config.cwd,
        input.turn.sessionId,
        input.turn.turnId,
      ),
    }) ?? {
      effects: [],
      messages: [],
      events: [],
      blockingErrors: [],
      nonBlockingErrors: [],
    };
  }
}

export function findLifecycleBlock(result: LifecycleDispatchResult): { reason: string; stopReason?: string } | undefined {
  return result.effects.find(
    (effect): effect is { type: "block"; reason: string; stopReason?: string } => effect.type === "block",
  );
}

/** 从工具结果元数据中读取生命周期阻断；普通工具失败仍留给模型自行处理。 */
export function findToolLifecycleBlock(results: PilotDeckToolResult[]): { reason: string; stopReason?: string } | undefined {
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
