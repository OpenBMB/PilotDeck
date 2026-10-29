/**
 * sidecar 内部的单次提交执行内核：在一次 run 中反复调用模型、请求工具执行并处理恢复。
 * 阅读顺序：依赖装配 → run 时间线包装 → runOrdered 阶段编排；恢复与收尾见专用模块。
 * 模型、工具、上下文及宿主服务通过 AgentTurnCapabilities 接入；本文件负责调用顺序和结束条件。
 * yield 提供实时事件，持久化回调交给宿主保存消息，生成器 return 返回最终结果与上下文。
 * Session、权限判定、文件 checkpoint 和持久化由宿主负责；内核通过能力端口协调这些行为。
 */
import { isDeepStrictEqual } from "node:util";
import { constructionScope, domainModuleAssembly } from "../runtime/DomainModuleAssembly.js";
import {
  createFinishReasonStatus,
  createMaxTurnsStatus,
  createTurnAbortedStatus,
  shouldSurfaceAbortStatus,
  stringifyAbortReason
} from "../status/agentLoopStatus.js";
import { AgentEventPump } from "../stream/eventPump.js";
import { RuntimeObservation, observeGenerator } from "../runtime/observation/RuntimeObservation.js";
import { ContextStore } from "../runtime/context/ContextStore.js";
import { appendLoopContext, bindLoopContext, persistLoopMessage, verifySeededSteerProjections } from "../runtime/context/loopContext.js";
import { createLoopComposition } from "./plugins/createLoopComposition.js";
import { CommitLedger } from "./CommitLedger.js";
import { executeToolBatch, commitToolBatch, commitInterruptedToolResults } from "./tools/toolBatchStages.js";
import type { RunContext } from "./RunContext.js";
import { LoopPluginError } from "./plugins/LoopPluginRuntime.js";
import type { LoopPlugin, LoopPluginState } from "./plugins/protocol.js";
import { mergeUsage } from "./model/mergeUsage.js";
import { TurnFinalizer } from "./TurnFinalizer.js";
import { createRunResult, completeRunStop, completeAborted } from "./RunFinalization.js";
import type { RecoveryFrame } from "./recovery/types.js";
import {
  safeFinalTextMessage,
  textFromMessage
} from "./recovery/modelRecoveryMessages.js";
import type { ToolContextPort } from "./ToolContextPort.js";
import { ToolExecution } from "./tools/toolExecution.js";

import {
  ModelProviderError, ModelRequestError, type CanonicalMessage
} from "../../model/index.js";
import type { ModelInvokerPort } from "../modules/protocol.js";
import { agentError } from "../protocol/errors.js";
import type { AgentEvent } from "../protocol/events.js";
import type { AgentTurnResult } from "../protocol/result.js";
import type { AgentRuntimeConfig } from "../runtime/AgentRuntimeConfig.js";
import { TurnTimeline } from "../stream/TurnTimeline.js";
import { withTurnTimeline } from "../stream/withTurnTimeline.js";
import type { AgentLoopInput, AgentStatusMessage } from "./AgentLoopInput.js";
import { type AgentTurnCapabilities } from "./AgentTurnCapabilities.js";
import { collectToolCalls } from "./tools/collectToolCalls.js";
import { completeAbortedResponse } from "./completeAbortedResponse.js";
import { streamModelResponse, assertModelResponseKnown, isModelResultUnknown } from "./model/streamModelResponse.js";
import { LifecycleUnitEvents, type LifecycleUnitDescriptor, type LifecycleUnitEventHandler } from "../lifecycle/lifecycleUnits.js";
import { LoopCommitUnitRuntime, type AgentLoopUnitStage } from "./LoopCommitUnitRuntime.js";
import { AgentLoopResultUnknownError, isAgentLoopResultUnknownError } from "../modules/transport/operationLedger.js";
import { logLoopCatch } from "./catchLogging.js";
import { isTerminalToolError } from "../status/agentLoopStatus.js";

export type { AgentLoopUnitStage, LoopCommitStage } from "./LoopCommitUnitRuntime.js";


export { formatModelRequestFailureMessage, modelFailureAction } from "../status/agentLoopStatus.js";


export type { AgentLoopInput } from "./AgentLoopInput.js";

function assertRecoveryDeadline(input: AgentLoopInput): void {
  const deadline = input.execution?.identity?.operationDeadline;
  if (deadline && Date.parse(deadline) <= Date.now()) {
    throw new ModelRequestError("DEADLINE_EXCEEDED", "Model operation deadline exceeded before a new step was sent.");
  }
}

export { buildTurnEnvironment } from "../turn/TurnEnvironment.js";

/** messages 是执行后的模型上下文，可能已压缩或移除临时提示，不等于完整事件历史。 */
export type AgentLoopRunResult = {
  result: AgentTurnResult;
  messages: CanonicalMessage[];
  /** Present only when this successful run produced a complete new snapshot. */
  pluginStateCandidate?: LoopPluginState;
};

/**
 * 模型策略状态由插件装配持有；文件 checkpoint 由宿主 runner 管理。
 * runOrdered 持有工作消息窗口；插件实例各自持有本次提交的策略状态。
 */
export class AgentLoop {
  readonly moduleAssembly;
  private readonly tools: ToolExecution;
  private readonly toolContextBuilder: ToolContextPort;
  private readonly eventPump: AgentEventPump;
  private readonly capabilities: AgentTurnCapabilities;
  private readonly modelPort: ModelInvokerPort;
  private readonly unitEvents = new LifecycleUnitEvents<AgentLoopUnitStage>("[agent-loop:unit-observer]");
  private lastUnits: LifecycleUnitDescriptor<AgentLoopUnitStage>[] = [];

  /** 绑定 sidecar 执行端口，并恢复可跨子执行延续的模型状态。 */
  constructor(
    private readonly config: AgentRuntimeConfig,
    capabilities: AgentTurnCapabilities,
    private readonly plugins: readonly LoopPlugin[] = [],
    private pluginState: LoopPluginState = {},
  ) {
    this.moduleAssembly = domainModuleAssembly({ moduleId: "AgentLoop", implementation: this, scope: constructionScope(), methods: ["run"],
      dependencies: [{ port: "ModelInvokerPort", value: capabilities.model.execution, methods: ["prepare", "stream"] },
        { port: "ToolPort", value: capabilities.toolExecution, methods: ["list", "executeAll"] },
        { port: "ContextRuntime", value: capabilities.context, methods: ["prepareForModel"] },
        { port: "RequestPolicyPort", value: capabilities.requestPolicy, methods: ["prepare", "finalize"] },
        { port: "ToolContextPort", value: capabilities.toolContext, methods: ["build"] }],
      state: [{ entity: "loop", field: "plugin-state", kind: "ephemeral", source: "accepted plugin state candidates", revision: "turn boundary", persistenceOwner: "host checkpoint owner" }], entities: [],
      lifecycle: { activate: "constructor", ready: "structural capabilities checked before execution helpers", stopAccepting: "owning runner", drain: "generator return/finally", dispose: "borrowed ports retained by host", rollback: "constructor acquires no external resources" } });
    this.pluginState = structuredClone(pluginState);
    this.capabilities = capabilities;
    this.eventPump = new AgentEventPump(capabilities.events);
    this.toolContextBuilder = capabilities.toolContext;
    this.tools = new ToolExecution(capabilities.toolExecution, this.now, capabilities.events, capabilities.toolResultObserver, this.config);
    this.modelPort = this.capabilities.model.execution;
  }

  /**
   * 对主循环产生的事件、持久化消息及压缩边界统一标注时间线位置。
   * 消费方提前结束遍历时，把 return 传给内层生成器，使其有机会收尾。
   */
  async *run(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
    const parent = input.host?.observation ?? RuntimeObservation.current();
    const observation = parent?.child({ sessionId: input.turn.sessionId, turnId: input.turn.turnId,
      runId: input.execution?.identity?.runId, operationId: input.execution?.identity?.operationId })
      ?? new RuntimeObservation({ sessionId: input.turn.sessionId, turnId: input.turn.turnId,
        runId: input.execution?.identity?.runId, operationId: input.execution?.identity?.operationId });
    try { return yield* observeGenerator(observation, this.runObserved(input)); }
    finally { void observation.flush(); }
  }

  private async *runObserved(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
    const timeline = new TurnTimeline(input.turn.turnId);
    const commits = new CommitLedger();
    const composition = createLoopComposition(this.config, this.capabilities, this.pluginState);
    composition.begin(input);
    const startedAt = this.now().toISOString();
    const executionRunId = input.execution?.identity?.runId
      ?? this.capabilities.clock.uuid?.()
      ?? `${input.turn.sessionId}:${input.turn.turnId}`;
    const timelineHost = withTurnTimeline(input.host, timeline);
    // Register against original capabilities: timeline/ledger adapters also install no-op callbacks.
    let orderedInput: AgentLoopInput;
    const commitUnits = new LoopCommitUnitRuntime({ sessionId: input.turn.sessionId, turnId: input.turn.turnId, runId: executionRunId }, this.unitEvents, {
      ...(input.host?.persistence?.onDurableMessage ? { onDurableMessage: timelineHost.persistence.onDurableMessage } : {}),
      ...(input.host?.persistence?.commitMessage ? { commitMessage: timelineHost.persistence.commitMessage } : {}),
      ...(input.host?.persistence?.commitCompaction ? { commitCompaction: timelineHost.persistence.commitCompaction } : {}),
      ...(input.host?.persistence?.onCompactPersisted ? { onCompactPersisted: timelineHost.persistence.onCompactPersisted } : {}),
    }, {
      enabled: () => commits.canClose(),
      execute: () => commits.close(orderedInput, run.state.messages, this.now),
    });
    orderedInput = commits.wrap({ ...input, host: { ...timelineHost, persistence: commitUnits.wrap(timelineHost.persistence) } });
    const run = this.createRunContext(orderedInput, executionRunId, composition, startedAt, commits);
    this.lastUnits = [];
    const unsubscribeUnits = run.plugins.subscribeUnitEvents(event => this.unitEvents.emit(event));
    const generator = this.runOrdered(orderedInput, run);
    let initialized = false;
    let completed = false;
    let terminal: AgentTurnResult | undefined;
    let returned: AgentLoopRunResult | undefined;
    const failures: unknown[] = [];
    try {
      try {
        verifySeededSteerProjections(orderedInput);
        await run.plugins.initialize(orderedInput, run.executionRunId);
        this.lastUnits = [...run.plugins.describeUnits(), ...commitUnits.describeUnits()];
        initialized = true;
        while (true) {
          const next = await generator.next();
          if (next.done) { completed = true; terminal = next.value.result; returned = { ...next.value }; return returned; }
          if (next.value.type === "turn_completed") terminal = next.value.result;
          await run.plugins.observe(next.value);
          yield timeline.event(next.value);
        }
      } catch (error) {
        logLoopCatch("agent-loop:run", error, "error", { runId: run.executionRunId, sessionId: input.turn.sessionId, turnId: input.turn.turnId });
        if (isTerminalToolError(error)) {
          commits.suppressCompensation();
          throw error;
        }
        if (isAgentLoopResultUnknownError(error) || isModelResultUnknown(error)) {
          commits.suppressCompensation();
          throw error;
        }
        if (error && typeof error === "object" && "code" in error && error.code === "INVALID_SAVED_STEER_INPUT") throw error;
        if (!(error instanceof LoopPluginError) && !input.execution?.abortSignal?.aborted) throw error;
        const completion = input.execution?.abortSignal?.aborted
          ? completeAborted(run)
          : completeRunStop(run, run.plugins.stop({ input: orderedInput, messages: run.state.messages, finalMessage: run.state.finalMessage }, error instanceof Error ? error.message : String(error)));
        while (true) {
          const next = await completion.next();
          if (next.done) { terminal = next.value.result; returned = { ...next.value }; return returned; }
          if (next.value.type === "turn_completed") terminal = next.value.result;
          await run.plugins.observe(next.value);
          yield timeline.event(next.value);
        }
      }
    } catch (error) {
      failures.push(error);
      throw error;
    } finally {
      try {
        if (!completed) {
          try { await generator.return(undefined as never); }
          catch (error) {
            logLoopCatch("agent-loop:generator-cleanup", error, "error", { runId: run.executionRunId, sessionId: input.turn.sessionId, turnId: input.turn.turnId });
            if (isTerminalToolError(error) || isAgentLoopResultUnknownError(error) || isModelResultUnknown(error)) commits.suppressCompensation();
            throw error;
          }
        }
        if (initialized) await commitUnits.execute("loop.commit.close-pairs", undefined);
      } catch (error) {
        failures.push(error);
        if (failures.length > 1) throw new AggregateError([...failures], "Execution and generator cleanup failed.");
        throw error;
      } finally {
        await run.plugins.finish(terminal);
        let candidate: LoopPluginState | undefined;
        try {
          if (returned && initialized && terminal?.type === "success" && !input.execution?.abortSignal?.aborted) {
            candidate = run.plugins.snapshot();
          }
        }
        catch (error) { logLoopCatch("agent-loop:state", error, "warn", { runId: run.executionRunId, sessionId: input.turn.sessionId, turnId: input.turn.turnId }); }
        finally {
          try {
            await run.plugins.dispose();
            if (candidate !== undefined && returned && failures.length === 0) {
              this.pluginState = structuredClone(candidate);
              returned.pluginStateCandidate = structuredClone(candidate);
            }
          } catch (error) {
            if (failures.length === 0) throw error;
            const unknown = new AgentLoopResultUnknownError("AgentLoop execution and plugin resource cleanup failed.");
            unknown.cause = new AggregateError([...failures, error], "Execution failures followed by plugin resource cleanup failure.");
            throw unknown;
          }
          finally {
            unsubscribeUnits();
          }
        }
      }
    }
  }

  snapshotPluginState(): LoopPluginState { return structuredClone(this.pluginState); }

  /** Describes the current or most recently initialized run, limited to Loop units. */
  describeUnits(): LifecycleUnitDescriptor<AgentLoopUnitStage>[] { return structuredClone(this.lastUnits); }

  subscribeUnitEvents(handler: LifecycleUnitEventHandler<AgentLoopUnitStage>): () => void { return this.unitEvents.subscribe(handler); }

  /**
   * 主循环：请求前生命周期 → 压缩/准备请求 → 路由并复核预算 → 流式调用模型
   * → 等待调用后 hook 并检查恢复条件 → 无工具时收尾，或执行工具并将结果带入下一次迭代。
   * 各恢复分支可直接 continue；turnCount 并非所有模型请求（含重试）的总数。
   */
  private async *runOrdered(input: AgentLoopInput, run: RunContext): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
    let modelInvocationSequence = 0;
    const emitStatus = (status: AgentStatusMessage) => run.finalizer.status(status);
    // 普通助手消息先取得宿主保存确认，再应用 Context 并公开事件。
    const commitAssistantMessage = async function* (message: CanonicalMessage): AsyncGenerator<AgentEvent, CanonicalMessage, unknown> {
      await persistLoopMessage(input, message);
      const projected = appendLoopContext(input, run.state.messages, [message], "M06.assistant");
      const saved = projected[projected.length - 1];
      yield { type: "assistant_message", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: saved };
      return saved;
    };
    const createAbortStatus = (): AgentStatusMessage | undefined => {
      if (!shouldSurfaceAbortStatus(input.execution?.abortSignal?.reason)) return undefined;
      return createTurnAbortedStatus({ reason: stringifyAbortReason(input.execution?.abortSignal?.reason) });
    };

    while (true) {
      if (input.execution?.abortSignal?.aborted) {
        return yield* completeAborted(run, createAbortStatus);
      }
      assertRecoveryDeadline(input);

      // 阶段 1：准备生命周期接收追加上下文；主循环只处理取消和阻断。
      const beforeRequest = yield* run.plugins.dispatch("beforeRequest", { input, messages: run.state.messages, finalMessage: run.state.finalMessage });
      run.state.finalMessage = beforeRequest.finalMessage;
      if (beforeRequest.type === "stop") return yield* completeRunStop(run, beforeRequest);
      if (beforeRequest.type === "retry" || input.execution?.abortSignal?.aborted) continue;

      // 阶段 2–3：准备模块处理压缩与路由；主循环接收工作窗口并决定是否终止。
      const modelContext = {
        runtimeCorrelation: RuntimeObservation.current()?.correlation,
        invocationId: `${run.executionRunId}:model:${++modelInvocationSequence}`,
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        runId: run.executionRunId,
        operationId: input.execution?.identity?.operationId,
        idempotencyKey: input.execution?.identity?.idempotencyKey,
        operationDeadline: input.execution?.identity?.operationDeadline,
        workspaceId: input.execution?.workspaceId,
        storageConfigVersion: input.execution?.storageConfigVersion,
        invocationLogSink: input.host?.invocationLogSink,
        abortSignal: input.execution?.abortSignal,

      };
      const preparation = yield* run.preparation.prepare(input, run.state.messages, modelContext, run.plugins);
      if (preparation.type === "stop") return yield* completeRunStop(run, preparation);
      if (preparation.type === "retry") continue;
      if (preparation.type === "aborted") {
        return yield* completeAborted(run, createAbortStatus);
      }
      const { prepared, routedMaxOutputTokens } = preparation;
      const request = prepared.request;
      const decision = { provider: prepared.provider, model: prepared.model };
      const ctx = this.capabilities.contextCompaction;

      // 阶段 4：流模块转发事件并组装响应；本层处理取消、错误与恢复。
      const beforeModel = yield* run.plugins.dispatch("beforeModel", { input, messages: run.state.messages, request, prepared });
      if (input.execution?.abortSignal?.aborted) return yield* completeAborted(run, createAbortStatus);
      if (beforeModel.type === "stop") return yield* completeRunStop(run, beforeModel);
      assertRecoveryDeadline(input);
      const response = yield* streamModelResponse(prepared, modelContext, this.modelPort);
      const { assembled } = response;
      // 已报告的用量与消息是否可提交无关；在结算或钩子可能取消前仅聚合一次。
      run.state.usage = mergeUsage(run.state.usage, assembled.usage);
      const accounting = await this.modelPort.settleInvocation?.({ prepared, context: modelContext });
      assertModelResponseKnown(response);
      const afterModel = yield* run.plugins.dispatch("afterModel", { input, messages: run.state.messages, request, prepared, assembled, modelOutcome: response, accounting });
      if (afterModel.type === "stop") return yield* completeRunStop(run, afterModel);

      // 流可能在取消后正常结束而不抛错，因此消费组装结果前仍需检查取消。
      if (input.execution?.abortSignal?.aborted) {
        return yield* completeAbortedResponse(input, assembled, run, createAbortStatus);
      }

      let assistantMessage = assembled.message;
      const toolCalls = collectToolCalls(assistantMessage);

      // 阶段 5：等待调用方策略；循环只处理通用生命周期阻断。
      const invocationHooks = yield* run.plugins.dispatch("afterInvocation", {
        input,
        messages: run.state.messages, assembled, request, prepared, accounting,
      });
      if (input.execution?.abortSignal?.aborted) {
        return yield* completeAbortedResponse(input, assembled, run, createAbortStatus);
      }
      if (invocationHooks.type === "stop") return yield* completeRunStop(run, invocationHooks);
      if (invocationHooks.type === "retry") continue;
      run.state.finalMessage = assistantMessage;
      const consumed = yield* run.plugins.dispatch("requestConsumed", { input, messages: run.state.messages, finalMessage: run.state.finalMessage });
      if (response.type === "thrown") {
        const error = response.error;
        if (input.execution?.abortSignal?.aborted) {
          return yield* completeAbortedResponse(input, assembled, run);
        }
        const frame = { input, messages: run.state.messages, finalMessage: run.state.finalMessage, assembled, request, prepared, modelOutcome: response, error: { message: error instanceof Error ? error.message : String(error), details: error instanceof ModelProviderError ? error.error : undefined } };
        const outcome = yield* run.plugins.dispatch("modelError", frame);
        if (input.execution?.abortSignal?.aborted) return yield* completeAborted(run, createAbortStatus);
        if (outcome.type === "retry") continue;
        return yield* completeRunStop(run, outcome.type === "stop" ? outcome : run.plugins.stop(frame, frame.error.message));
      }


      // 恢复可能替换消息窗口；每个阶段调用时重新读取当前状态。
      const createRecoveryFrame = (): RecoveryFrame => ({
        input, messages: run.state.messages, finalMessage: run.state.finalMessage, assembled, assistantMessage, toolCalls, request, decision, routedMaxOutputTokens,
      });
      // 阶段 6：恢复模块处理响应完整性；主循环决定继续请求或终止。
      {
        const recovered = yield* run.plugins.dispatch("beforeMessageCommit", createRecoveryFrame());
        run.state.finalMessage = recovered.finalMessage;
        if (recovered.type === "stop") {
          return yield* completeRunStop(run, recovered);
        }
        if (recovered.type === "retry") continue;
      }

      if (input.execution?.abortSignal?.aborted) return yield* completeAborted(run, createAbortStatus);
      // 没有恢复策略接管时，不完整调用必须停止，不能落入工具执行。
      if (assembled.error?.streamInterruption || (!assembled.hasMessageEnd && !assembled.error) || assembled.finishReason === "unknown" || assembled.hasRepairedToolCalls) {
        run.state.finalMessage = safeFinalTextMessage(assistantMessage, toolCalls);
        const outcome = run.plugins.stop({ input, messages: run.state.messages, finalMessage: run.state.finalMessage }, "Model response is incomplete; enable a recovery plugin to retry.");
        return yield* completeRunStop(run, outcome);
      }
      if (toolCalls.length > 0 && !assembled.error) {
        const beforeTools = yield* run.plugins.dispatch("beforeTools", createRecoveryFrame());
        run.state.finalMessage = beforeTools.finalMessage;
        if (beforeTools.type === "stop") return yield* completeRunStop(run, beforeTools);
        if (beforeTools.type === "retry") continue;
        if (input.execution?.abortSignal?.aborted) return yield* completeAborted(run, createAbortStatus);
      }

      // 通过前面的完整性检查后进入消息历史；后续错误恢复可能再裁剪工作上下文。
      const finalIsAssistant = isDeepStrictEqual(run.state.finalMessage, assistantMessage);
      const savedAssistant = yield* commitAssistantMessage(assistantMessage);
      if (finalIsAssistant) run.state.finalMessage = savedAssistant;
      assistantMessage = savedAssistant;
      if (assembled.error && toolCalls.length > 0) {
        yield* commitInterruptedToolResults(input, run.state.messages, toolCalls, this.now, this.config);
      }

      {
        const recovered = yield* run.plugins.dispatch(assembled.error ? "modelError" : "afterMessageCommit", createRecoveryFrame());
        run.state.finalMessage = recovered.finalMessage;
        if (recovered.type === "stop") {
          return yield* completeRunStop(run, recovered);
        }
        if (recovered.type === "retry") continue;
      }

      if (input.execution?.abortSignal?.aborted) return yield* completeAborted(run, createAbortStatus);
      if (assembled.error) {
        return yield* completeRunStop(run, run.plugins.stop({ input, messages: run.state.messages, finalMessage: safeFinalTextMessage(assistantMessage, toolCalls) }, assembled.error.message));
      }

      // 阶段 7A：无工具调用时检查恢复与完成生命周期。
      if (toolCalls.length === 0) {
        const assistantText = textFromMessage(assistantMessage);

        const recovered = yield* run.plugins.dispatch("beforeStop", createRecoveryFrame());
        run.state.finalMessage = recovered.finalMessage;
        if (recovered.type === "stop") {
          return yield* completeRunStop(run, recovered);
        }
        if (recovered.type === "retry") continue;
        if (input.execution?.abortSignal?.aborted) return yield* completeAborted(run, createAbortStatus);
        // Stop 钩子的阻断效果会转为错误结果；正常结束仍需经过该生命周期检查。
        const stopHooks = yield* run.plugins.dispatch("beforeComplete", createRecoveryFrame());
        if (input.execution?.abortSignal?.aborted) return yield* completeAborted(run, createAbortStatus);
        if (stopHooks.type === "stop") return yield* completeRunStop(run, stopHooks);
        if (stopHooks.type === "retry") continue;
        const finishStatus = createFinishReasonStatus(assembled.finishReason, assistantText);
        if (finishStatus) {
          yield await emitStatus(finishStatus);
        }

        const result = createRunResult(run, {
          type: "success",
          stopReason: "completed",
          includeStructuredOutput: true,
        });
        return yield* run.finalizer.complete(result, run.state.messages, result.type === "error");
      }

      // 阶段 7B：执行工具批次；等待期间持续转发进度和子代理状态。
      yield { type: "tool_calls_detected", sessionId: input.turn.sessionId, turnId: input.turn.turnId, calls: toolCalls };
      if (input.execution?.abortSignal?.aborted) {
        return yield* completeAborted(run);
      }

      const results = yield* executeToolBatch({
        contextBuilder: this.toolContextBuilder, tools: this.tools, config: this.config, now: this.now,
        onCompleted: results => run.commits.recordResults(results),
      }, input, toolCalls, assembled, {
        sessionId: input.turn.sessionId, turnId: input.turn.turnId, runId: run.executionRunId,
        operationDeadline: input.execution?.identity?.operationDeadline, abortSignal: input.execution?.abortSignal,
      });
      const committed = yield* commitToolBatch({
        config: this.config, now: this.now, eventPump: this.eventPump,
        contextToolResults: this.capabilities.contextToolResults,
      }, input, { messages: run.state.messages, finalMessage: run.state.finalMessage, permissionDenials: run.state.permissionDenials, structuredOutput: run.state.structuredOutput }, toolCalls, results, assembled, run.plugins);
      run.state.finalMessage = committed.finalMessage;
      run.state.permissionDenials = committed.permissionDenials;
      run.state.structuredOutput = committed.structuredOutput;
      if (input.execution?.abortSignal?.aborted) return yield* completeAborted(run, createAbortStatus);
      if (committed.type === "stop") {
        return yield* completeRunStop(run, committed);
      }
      if (committed.type === "retry") continue;

      const nextTurnCount = run.state.turnCount + 1;
      if (input.policy?.maxTurns && nextTurnCount > input.policy?.maxTurns) {
        const maxTurnsError = agentError(
          "agent_max_turns_reached",
          `Reached maximum number of turns (${input.policy?.maxTurns}).`,
          undefined,
          "Max turn limit reached. Increase maxTurns in config or break the task into smaller steps.",
        );
        const result = createRunResult(run, {
          type: "max_turns",
          stopReason: "max_turns",
          turns: nextTurnCount,
          errors: [maxTurnsError],
          includeStructuredOutput: true,
        });
        const status = createMaxTurnsStatus({ maxTurns: input.policy?.maxTurns, error: maxTurnsError });
        yield await emitStatus(status);
        return yield* run.finalizer.complete(result, run.state.messages, result.type === "error");
      }

      run.state.turnCount = nextTurnCount;
      yield { type: "turn_continued", sessionId: input.turn.sessionId, turnId: input.turn.turnId, reason: "next_turn" };
    }
  }

  /** 每次 run 唯一的初始化入口；顺序与原内联初始化保持一致。 */
  private createRunContext(input: AgentLoopInput, executionRunId: string,
    composition: ReturnType<typeof createLoopComposition>, startedAt: string, commits: CommitLedger): RunContext {
    const context = new ContextStore(input.turn.messages, undefined, { entries: input.turn.messageEntries });
    bindLoopContext(input, context);
    const state: RunContext["state"] = {
      get messages() { return context.messages(); }, turnCount: 1, usage: {},
      permissionDenials: [], structuredOutput: undefined, finalMessage: undefined,
    };
    const finalizer = new TurnFinalizer(input, this.capabilities.contextCapture, this.now);
    const policyRuntime = composition.runtime(this.plugins, this.pluginState, state, finalizer, this.eventPump, this.now);
    return { context, commits, state, startedAt, executionRunId, plugins: policyRuntime, finalizer, preparation: composition.preparation };
  }

  private readonly now = (): Date => this.capabilities.clock.now?.() ?? new Date();
}
