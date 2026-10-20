import type { PolicyEffect } from "../plugins/protocol.js";
/** 单次 run 的恢复状态与窄能力集合；不持有主循环消息窗口的副本。 */
import type { ContextRecoveryDecision } from "../../../context/index.js";
import type { CanonicalMessage, CanonicalModelError } from "../../../model/index.js";
import { agentError } from "../../protocol/errors.js";
import type { AgentEvent } from "../../protocol/events.js";
import type { AgentRuntimeConfig } from "../../runtime/AgentRuntimeConfig.js";
import { createToolErrorLoopStatus } from "../../status/agentLoopStatus.js";
import type { AgentEventPump } from "../../stream/eventPump.js";
import type { AgentLoopInput, AgentStatusMessage } from "../AgentLoopInput.js";
import type { AgentLoopModelState } from "../model/AgentLoopModelState.js";
import type { AgentLoopRequestBuilder } from "../model/AgentLoopRequestBuilder.js";
import type { AgentTurnCapabilities } from "../AgentTurnCapabilities.js";
import type { LargeFileRepairDecision } from "./LargeFileRepair.js";
import { ModelRecoveryState } from "./ModelRecoveryState.js";
import type { LifecycleDispatcher } from "../lifecycleDispatch.js";
import { stripTrailingErrorPair, TransientRecoveryPrompts } from "./modelRecoveryMessages.js";
import type { RecoveryOutcome } from "./types.js";
import type { TurnTermination } from "../TurnStopOutcome.js";
import { logLoopCatch } from "../catchLogging.js";

export type ModelRecoveryDependencies = {
  config: AgentRuntimeConfig;
  modelState: AgentLoopModelState;
  requests: AgentLoopRequestBuilder;
  contextCompaction: AgentTurnCapabilities["contextCompaction"];
  contextRecovery: AgentTurnCapabilities["contextRecovery"];
  lifecycle: LifecycleDispatcher;
  eventPump: AgentEventPump;
  now: () => Date;
  uuid: () => string | undefined;
  emitStatus: (status: AgentStatusMessage) => Promise<PolicyEffect>;
};

export class ModelRecoveryContext {
  readonly state = new ModelRecoveryState();
  private readonly prompts: TransientRecoveryPrompts;
  constructor(private readonly dependencies: ModelRecoveryDependencies) {
    this.prompts = new TransientRecoveryPrompts(dependencies.uuid);
  }
  get config() { return this.dependencies.config; }
  get modelState() { return this.dependencies.modelState; }
  get requests() { return this.dependencies.requests; }
  get contextCompaction() { return this.dependencies.contextCompaction; }
  get lifecycle() { return this.dependencies.lifecycle; }
  get eventPump() { return this.dependencies.eventPump; }
  get now() { return this.dependencies.now; }
  get emitStatus() { return this.dependencies.emitStatus; }

  appendPrompt(messages: CanonicalMessage[], prompt: string, purpose: string): CanonicalMessage[] {
    messages.push(this.prompts.create(prompt, purpose));
    return messages;
  }
  consumePrompts(messages: CanonicalMessage[]): CanonicalMessage[] { return this.prompts.consume(messages); }
  termination(options: Omit<TurnTermination, "completedAt">): TurnTermination {
    return { ...options, completedAt: this.now().toISOString() };
  }
  missingToolResultRecoveryContext() {
    return { cwd: this.config.cwd, permissionMode: this.config.permissionMode };
  }

  async tryReactiveRecover(input: AgentLoopInput, error: CanonicalModelError, messages: CanonicalMessage[], hasAttemptedCompact: boolean): Promise<ContextRecoveryDecision | undefined> {
    try {
      return await this.dependencies.contextRecovery?.recoverFromModelError({
        sessionId: input.turn.sessionId, turnId: input.turn.turnId, error, messages, hasAttemptedCompact,
      });
    } catch (error) {
      logLoopCatch("agent-loop:context-recovery-probe", error, "info", { sessionId: input.turn.sessionId, turnId: input.turn.turnId });
      // 恢复探测失败沿用不可恢复分支；压缩持久化失败不在这里处理。
      return undefined;
    }
  }

  /** 应用外部大文件策略的决策；策略自身仍拥有其修复次数和工具知识。 */
  async *applyRepairDecision(
    input: AgentLoopInput, messages: CanonicalMessage[], finalMessage: CanonicalMessage | undefined,
    decision: LargeFileRepairDecision, recommendedMaxOutputTokens: number,
    options: { stripCurrentAssistant?: boolean } = {},
  ): AsyncGenerator<PolicyEffect, RecoveryOutcome, unknown> {
    if (decision.type === "stop") {
      const error = agentError("agent_tool_error_loop", decision.reason);
      const termination = this.termination({ type: "error", stopReason: "tool_error", finalMessage, includeStructuredOutput: true, errors: [error] });
      yield await this.emitStatus(createToolErrorLoopStatus({ error }));
      return { type: "stop", messages, finalMessage, termination, captureErrored: true, failure: error };
    }
    if (options.stripCurrentAssistant !== false) {
      if (decision.strip === "error_pair") messages = stripTrailingErrorPair(messages);
      else if (decision.strip === "assistant" && messages.at(-1)?.role === "assistant") messages = messages.slice(0, -1);
    }
    this.appendPrompt(messages, decision.prompt, decision.purpose);
    if (this.modelState.currentMaxOutputTokens(this.config.provider, this.config.model) === undefined
      || this.modelState.currentMaxOutputTokens(this.config.provider, this.config.model)! < recommendedMaxOutputTokens) {
      this.modelState.updateTokenCaps(this.config.provider, this.config.model, { sessionMaxOutputTokens: recommendedMaxOutputTokens });
    }
    yield { type: "turn_continued", sessionId: input.turn.sessionId, turnId: input.turn.turnId, reason: "model_error" };
    return { type: "retry", messages, finalMessage };
  }
}
