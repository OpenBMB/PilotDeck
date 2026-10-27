/** 请求与预算预览的组装；读取当前配置，不拥有路由或宿主状态。 */
import { isDeepStrictEqual } from "node:util";
import { readNativeContextPreparation, type AgentContextPrepareInput } from "../../../context/ContextRuntime.js";
import type { CompactionBudgetEvaluator } from "../../../context/index.js";
import {
  cloneMessages,
  type CanonicalMessage,
  type CanonicalModelRequest,
} from "../../../model/index.js";
import type { PreparedModelInvocation } from "../../modules/protocol.js";
import type { AgentRuntimeConfig } from "../../runtime/AgentRuntimeConfig.js";
import type { AgentLoopInput } from "../AgentLoopInput.js";
import { type AgentTurnCapabilities } from "../AgentTurnCapabilities.js";
import { finalizePreparedModelRequest, normalizeMessagesWithSources } from "./modelRequestAssembly.js";
import { RuntimeObservation } from "../../runtime/observation/RuntimeObservation.js";
import type { RuntimeCorrelation } from "../../runtime/observation/RuntimeObservation.js";
import { readLoopContext } from "../../runtime/context/loopContext.js";

import { AgentLoopModelState } from "./AgentLoopModelState.js";
import { LifecycleDispatcher } from "../lifecycleDispatch.js";
export type AgentLoopRequestBuilderDependencies = Pick<AgentTurnCapabilities,
  "requestPolicy" | "contextPreparation" | "events"> & {
  model: Pick<AgentTurnCapabilities["model"], "metadata" | "materializePreparedRequest" | "budget">;
  modelState: Pick<AgentLoopModelState, "currentMaxOutputTokens" | "budgetCalibrationFor">;
  lifecycle: LifecycleDispatcher;
};

export class AgentLoopRequestBuilder {
  constructor(
    private readonly config: AgentRuntimeConfig,
    private readonly dependencies: AgentLoopRequestBuilderDependencies,
  ) { }

  /** 刷新工具目录、准备上下文并组装请求；预算预览复用此路径但不发指令加载事件。 */
  async createModelRequest(
    messages: CanonicalMessage[],
    input: AgentLoopInput,
    options: { emitInstructionEvents?: boolean; previewOnly?: boolean; runtimeCorrelation?: RuntimeCorrelation } = {},
  ): Promise<CanonicalModelRequest> {
    const contextRuntime = this.dependencies.contextPreparation;
    const prepareInput = await this.createContextPrepareInput(messages, input, options.previewOnly, options.runtimeCorrelation);
    const { abortSignal: _signal, ...serializablePrepareInput } = prepareInput;
    const beforeContext = structuredClone(serializablePrepareInput);
    const prepared = await contextRuntime.prepareForModel(prepareInput);
    if (!options.previewOnly) {
      // Companion identity belongs to the original result, before policy mutation or cloning.
      const nativePreparation = readNativeContextPreparation(prepared);
      const nativeRequest = nativePreparation?.request as { input?: unknown; output?: unknown } | undefined;
      const reasons = nativePreparation
        ? ["context_preparation_native_evidence_requires_query_validation",
          ...(Array.isArray(nativePreparation.reasons) ? nativePreparation.reasons.filter((reason): reason is string => typeof reason === "string") : []),
          ...(!nativeRequest || !isDeepStrictEqual(nativeRequest.input, beforeContext)
            || !isDeepStrictEqual(nativeRequest.output, prepared) ? ["context_preparation_native_boundary_mismatch"] : [])]
        : ["context_preparation_output_mapping_unavailable"];
      RuntimeObservation.current()?.record("request", "request.transformed", {
        transformation: "context-preparation", mapping: "unavailable", reasons,
        excludedLocalFields: ["abortSignal"],
        ...(nativePreparation ? { nativePreparation } : {}),
        request: { input: beforeContext, output: prepared },
      }, options.runtimeCorrelation);
    }

    if (options.emitInstructionEvents !== false) {
      this.dependencies.events.emit?.({
        type: "instructions_loaded",
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        hasSystemPrompt: !!prepared.systemPrompt,
      });
    }

    const beforePolicy = structuredClone(prepared);
    const finalized = this.dependencies.requestPolicy.finalize(prepared, prepareInput);
    if (!options.previewOnly) RuntimeObservation.current()?.record("request", "request.transformed", {
      transformation: "request-policy-finalize", mapping: "unavailable", reasons: ["request_policy_finalize_output_mapping_unavailable"],
      request: { input: beforePolicy, output: finalized },
    }, options.runtimeCorrelation);
    const beforeAssembly = structuredClone(finalized);
    const assembled = await finalizePreparedModelRequest({
      request: {
        provider: prepareInput.provider,
        model: prepareInput.model,
        messages: [],
        systemPrompt: this.config.systemPrompt,
        tools: [],
        toolChoice: this.config.toolChoice,
        // Recovery state is session-owned and must become the request baseline
        // before a provider applies a narrower explicit cap.
        maxOutputTokens: this.dependencies.modelState.currentMaxOutputTokens(prepareInput.provider, prepareInput.model)
          ?? this.config.maxOutputTokens,
        speed: input.policy?.modelOverride?.speed,
        thinking: input.policy?.modelOverride?.thinking ?? this.config.thinking,
        stream: true,
        metadata: this.config.metadata,
      },
      prepared: finalized,
      fallbackSystemPrompt: this.config.systemPrompt,
    });
    for (const diagnostic of assembled.diagnostics) {
      // eslint-disable-next-line no-console
      console.warn(
        `[pilotdeck] ${diagnostic.code}: ${diagnostic.message} (${diagnostic.mediaType}, ${diagnostic.path})`,
      );
    }

    if (!options.previewOnly) RuntimeObservation.current()?.record("request", "request.transformed", {
      transformation: "request-policy-and-media", mapping: "unavailable", reasons: ["request_policy_and_media_output_mapping_unavailable"],
      request: { input: beforeAssembly, output: assembled.request },
    }, options.runtimeCorrelation);
    return assembled.request;
  }

  /** Build the serializable prompt intent used by normal and preview requests. */
  private async createContextPrepareInput(
    messages: CanonicalMessage[],
    input: AgentLoopInput,
    previewOnly?: boolean,
    runtimeCorrelation?: RuntimeCorrelation,
  ): Promise<AgentContextPrepareInput> {
    const normalized = normalizeMessagesWithSources(messages);
    const requestMessages = normalized.messages;
    if (!previewOnly) {
      const snapshot = readLoopContext(input)?.snapshot();
      RuntimeObservation.current()?.record("request", "request.transformed", { transformation: "normalize-assistant",
        contextId: snapshot?.contextId, revision: snapshot?.revision,
        sources: normalized.sources.map((indices, outputIndex) => ({ outputIndex,
          sources: indices.flatMap(index => snapshot?.messages[index] ? [{ messageId: snapshot.messages[index].messageId, version: snapshot.messages[index].version }] : []) })),
        mapping: snapshot ? "complete" : "unavailable",
        reasons: snapshot ? [] : ["context_snapshot_missing"],
        request: { input: messages, output: requestMessages, messages: requestMessages } }, runtimeCorrelation);
    }
    const requestProvider = input.policy?.modelOverride?.provider ?? this.config.provider;
    const requestModel = input.policy?.modelOverride?.model ?? this.config.model;
    const preparation: AgentContextPrepareInput = {
      previewOnly,
      sessionId: input.turn.sessionId,
      turnId: input.turn.turnId,
      cwd: this.config.cwd,
      runtimeContextSurface: this.config.runtimeContextSurface,
      provider: requestProvider,
      model: requestModel,
      protocol: this.dependencies.model.metadata.getModelProtocol?.(requestProvider),
      supportsPromptCache: this.dependencies.model.metadata.getModelSupportsPromptCache?.(requestProvider, requestModel),
      permissionMode: this.config.permissionMode,
      runMode: this.config.runMode ?? "agent",
      additionalWorkingDirectories: this.config.permissionContext.additionalWorkingDirectories,
      messages: cloneMessages(requestMessages),
      tools: [],
      maxMessages: this.config.maxContextMessages,
      customSystemPrompt: this.config.systemPrompt,
      appendSystemPrompt: this.config.appendSystemPrompt,
      abortSignal: input.execution?.abortSignal,
    };
    const { abortSignal: _signal, ...serializablePreparation } = preparation;
    if (!previewOnly) RuntimeObservation.current()?.record("request", "request.transformed", {
      transformation: "prepare-input", mapping: "unavailable", reasons: ["prepare_input_configuration_mapping_unavailable"],
      excludedLocalFields: ["abortSignal"],
      request: { input: requestMessages, output: serializablePreparation },
    }, runtimeCorrelation);
    const beforePolicy = !previewOnly ? structuredClone(serializablePreparation) : undefined;
    const prepared = await this.dependencies.requestPolicy.prepare(preparation, input.policy);
    if (!previewOnly) {
      const { abortSignal: _preparedSignal, ...output } = prepared;
      RuntimeObservation.current()?.record("request", "request.transformed", {
        transformation: "request-policy-prepare", mapping: "unavailable", reasons: ["request_policy_prepare_output_mapping_unavailable"],
        excludedLocalFields: ["abortSignal"], request: { input: beforePolicy, output },
      }, runtimeCorrelation);
    }
    return prepared;
  }

  /** 预算准备信息可跨端口传递；取消信号由调用参数单独携带，不混入准备快照。 */
  async createBudgetPreparation(
    messages: CanonicalMessage[],
    input: AgentLoopInput,
  ): Promise<Omit<AgentContextPrepareInput, "abortSignal">> {
    const { abortSignal: _abortSignal, ...preparation } = await this.createContextPrepareInput(messages, input, true);
    return preparation;
  }

  /** 压缩候选走完整请求组装再估算，覆盖系统提示词、工具 schema 和路由后的参数。 */
  createBudgetEvaluator(
    input: AgentLoopInput,
    options: {
      decision?: { provider: string; model: string };
      baseRequest?: CanonicalModelRequest;
      prepared?: PreparedModelInvocation;
      maxContextTokens?: number;
      reservedOutputTokens: number;
    },
  ): CompactionBudgetEvaluator | undefined {
    const tokenAccounting = this.dependencies.model.budget;
    const evaluateRequestBudget = tokenAccounting?.evaluateRequestBudget;
    const maxContextTokens = options.maxContextTokens;
    if (!evaluateRequestBudget || !maxContextTokens) {
      return undefined;
    }
    let lastObservation: ReturnType<NonNullable<CompactionBudgetEvaluator["getLastObservation"]>>;
    const evaluator: CompactionBudgetEvaluator = async (candidateMessages) => {
      const candidateRequest = await this.createBudgetRequest(input, candidateMessages, options);
      const calibration = this.dependencies.modelState.budgetCalibrationFor(candidateRequest.provider, candidateRequest.model);
      const snapshot = await evaluateRequestBudget.call(tokenAccounting, candidateRequest, {
        maxContextTokens,
        reservedOutputTokens: options.reservedOutputTokens,
        signal: input.execution?.abortSignal,
        calibration,
      });
      lastObservation = {
        request: structuredClone(candidateRequest),
        maxContextTokens,
        reservedOutputTokens: options.reservedOutputTokens,
        ...(calibration ? { calibration: structuredClone(calibration) } : {}),
      };
      return snapshot;
    };
    evaluator.getLastObservation = () => lastObservation && structuredClone(lastObservation);
    return evaluator;
  }

  /** 仅构造预算预览请求，不调用模型；已路由时沿用该路由物化候选上下文。 */
  async createBudgetRequest(
    input: AgentLoopInput,
    candidateMessages: CanonicalMessage[],
    options: {
      decision?: { provider: string; model: string };
      baseRequest?: CanonicalModelRequest;
      prepared?: PreparedModelInvocation;
      maxContextTokens?: number;
      reservedOutputTokens: number;
    },
  ): Promise<CanonicalModelRequest> {
    let candidateRequest = await this.createModelRequest(candidateMessages, input, {
      emitInstructionEvents: false,
      previewOnly: true,
    });
    if (options.prepared && options.baseRequest) {
      const materializedRequest = {
        ...options.baseRequest,
        messages: candidateRequest.messages,
        systemPrompt: candidateRequest.systemPrompt,
        tools: candidateRequest.tools,
        cacheBreakpoints: candidateRequest.cacheBreakpoints,
        cachePlan: candidateRequest.cachePlan,
      };
      candidateRequest = await this.materializePreparedRequest(options.prepared, materializedRequest);
    } else if (options.decision) {
      candidateRequest = {
        ...candidateRequest,
        provider: options.decision.provider,
        model: options.decision.model,
      };
    }
    return candidateRequest;
  }

  /** 压缩后仍沿用已经选定的模型；由路由层重新物化请求或保留端口准备好的参数。 */
  async materializePreparedRequest(
    prepared: PreparedModelInvocation,
    candidate: CanonicalModelRequest,
  ): Promise<CanonicalModelRequest> {
    const routedCandidate = {
      ...candidate,
      provider: prepared.provider,
      model: prepared.model,
    };
    if (this.dependencies.model.materializePreparedRequest) {
      return await this.dependencies.model.materializePreparedRequest(prepared, routedCandidate);
    }
    // A prepared execution port owns all provider-specific request controls.
    // Compaction only replaces the canonical message window; replacing the
    // prompt, tools, cache plan, or output cap here would undo preparation.
    return {
      ...prepared.request,
      messages: routedCandidate.messages,
      cacheBreakpoints: routedCandidate.cacheBreakpoints,
      cachePlan: routedCandidate.cachePlan,
      provider: prepared.provider,
      model: prepared.model,
    };
  }
}
