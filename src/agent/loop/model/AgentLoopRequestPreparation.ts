import type { LoopPluginRuntime } from "../plugins/LoopPluginRuntime.js";
import type { RecoveryOutcome } from "../recovery/types.js";
/** 请求与路由阶段编排；上下文压缩由可选插件处理。 */
import { snapshotCanonicalModelRequest, type CanonicalMessage } from "../../../model/index.js";
import type { ModelExecutionContext, ModelInvokerPort, PreparedModelInvocation } from "../../modules/protocol.js";
import type { AgentEvent } from "../../protocol/events.js";
import type { AgentLoopInput } from "../AgentLoopInput.js";
import { AgentLoopRequestBuilder } from "./AgentLoopRequestBuilder.js";
import { LifecycleDispatcher } from "../lifecycleDispatch.js";
import { readLoopContext } from "../../runtime/context/loopContext.js";
import { RuntimeObservation } from "../../runtime/observation/RuntimeObservation.js";

export type ModelRequestPreparationResult = Exclude<RecoveryOutcome, { type: "proceed" | "retry" }> | { type: "retry"; messages: CanonicalMessage[] }
  | { type: "prepared"; messages: CanonicalMessage[]; prepared: PreparedModelInvocation; routedMaxOutputTokens?: number }
  | { type: "aborted"; messages: CanonicalMessage[] };

export class AgentLoopRequestPreparation {
  constructor(
    private readonly requests: AgentLoopRequestBuilder,
    private readonly metadata: import("../AgentTurnCapabilities.js").ModelMetadataPort,
    private readonly modelPort: Pick<ModelInvokerPort, "prepare" | "preparedUsageModes">,
    private readonly lifecycle: LifecycleDispatcher,
    private readonly requestMaxOutputTokens?: number,
  ) {
    if (requestMaxOutputTokens !== undefined
      && (!Number.isSafeInteger(requestMaxOutputTokens) || requestMaxOutputTokens <= 0)) {
      throw new TypeError("requestMaxOutputTokens must be a positive safe integer.");
    }
  }

  /** 准备失败只返回终止原因；整个提交的结果和终态事件由主循环生成。 */
  async *prepare(
    input: AgentLoopInput,
    messages: CanonicalMessage[],
    modelContext: ModelExecutionContext,
    plugins?: LoopPluginRuntime,
  ): AsyncGenerator<AgentEvent, ModelRequestPreparationResult, unknown> {
    const initial = readLoopContext(input)?.snapshot();
    const parent = modelContext.runtimeCorrelation ?? RuntimeObservation.current()?.correlation;
    const correlation = parent && { ...parent,
      contextId: initial?.contextId, contextRevision: initial?.revision,
      logicalCallId: modelContext.invocationId, modelInvocationId: modelContext.invocationId };
    // 组装提示词和工具列表，再由模型端口决定实际路由及请求参数。
    let request = await this.requests.createModelRequest(messages, input, { runtimeCorrelation: correlation });
    if (plugins) {
      const before = snapshotCanonicalModelRequest(request);
      const frame = { input, messages, request };
      const instructions = yield* plugins.dispatch("instructionsLoaded", frame);
      if (instructions.type !== "proceed") return instructions;
      const outcome = yield* plugins.dispatch("requestBuilt", frame);
      messages = outcome.messages; request = frame.request;
      RuntimeObservation.current()?.record("request", "request.transformed", {
        transformation: "request-built-plugins", mapping: "unavailable",
        reasons: ["plugin_output_mapping_unavailable"], request: { input: before, output: request },
      }, correlation);
      if (outcome.type !== "proceed") return outcome;
    }
    if (input.execution?.abortSignal?.aborted) return { type: "aborted", messages };
    yield {
      type: "model_request_started",
      sessionId: input.turn.sessionId,
      turnId: input.turn.turnId,
      model: request.model,
      provider: request.provider,
    };

    const snapshot = readLoopContext(input)?.snapshot();
    if (snapshot && modelContext.runtimeCorrelation) modelContext.runtimeCorrelation = { ...modelContext.runtimeCorrelation,
      contextId: snapshot.contextId, contextRevision: snapshot.revision, modelInvocationId: modelContext.invocationId };
    const usageModes = this.modelPort.preparedUsageModes;
    const beforeRouting = snapshotCanonicalModelRequest(request);
    let prepared = await this.modelPort.prepare({ request, context: modelContext,
      ...(usageModes?.length ? { usageModes: [...usageModes] } : {}),
    });
    const routedProvider = prepared.provider;
    const routedModel = prepared.model;
    prepared = { ...prepared, request: { ...prepared.request, provider: routedProvider, model: routedModel } };
    RuntimeObservation.current()?.record("request", "request.transformed", {
      transformation: "model-preparation", mapping: "unavailable",
      reasons: ["model_preparation_output_mapping_unavailable"], request: { input: beforeRouting, output: prepared.request },
    }, correlation);
    const routedLimits = this.metadata.getModelTokenLimits?.(routedProvider, routedModel);
    const routedMaxOutputTokens = prepared.maxOutputTokens ?? routedLimits?.maxOutputTokens;

    if (plugins) {
      const before = snapshotCanonicalModelRequest(prepared.request);
      const frame = { input, messages, request: prepared.request, prepared };
      const outcome = yield* plugins.dispatch("requestRouted", frame);
      messages = outcome.messages;
      if (outcome.type !== "proceed") return outcome;
      prepared = { ...prepared, request: snapshotCanonicalModelRequest(frame.request) };
      RuntimeObservation.current()?.record("request", "request.transformed", {
        transformation: "request-routed-plugins", mapping: "unavailable",
        reasons: ["plugin_output_mapping_unavailable"], request: { input: before, output: prepared.request },
      }, correlation);
    }

    if (this.requestMaxOutputTokens !== undefined) {
      const beforeCap = snapshotCanonicalModelRequest(prepared.request);
      const limits = this.metadata.getModelTokenLimits?.(prepared.provider, prepared.model);
      const candidates = [this.requestMaxOutputTokens, prepared.request.maxOutputTokens,
        prepared.maxOutputTokens, limits?.maxOutputTokens,
        this.metadata.getModelMaxOutputTokens?.(prepared.provider, prepared.model)]
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
      prepared = { ...prepared, request: { ...prepared.request,
        maxOutputTokens: Math.min(...candidates.map(value => Math.floor(value))),
      } };
      RuntimeObservation.current()?.record("request", "request.transformed", {
        transformation: "output-cap-adjustment", mapping: "unavailable", reasons: ["output_cap_configuration_mapping_unavailable"],
        caps: { requested: this.requestMaxOutputTokens, candidates },
        request: { input: beforeCap, output: prepared.request },
      }, correlation);
    }
    if (input.execution?.abortSignal?.aborted) return { type: "aborted", messages };
    const current = readLoopContext(input)?.snapshot();
    if (current && modelContext.runtimeCorrelation) modelContext.runtimeCorrelation = { ...modelContext.runtimeCorrelation,
      contextId: current.contextId, contextRevision: current.revision };
    RuntimeObservation.current()?.record("request", "request.canonical", { request: prepared.request,
      contextId: current?.contextId, revision: current?.revision, logicalCallId: modelContext.invocationId,
      contextSources: current?.messages.map(({ messageId, version }) => ({ messageId, version })),
      sourceMapping: { status: "unavailable", scope: "context-to-canonical-messages",
        reasons: ["prepare_input_configuration_mapping_unavailable", "request_policy_prepare_output_mapping_unavailable",
          "context_preparation_output_mapping_unavailable", "request_policy_finalize_output_mapping_unavailable", "request_policy_and_media_output_mapping_unavailable",
          ...(this.requestMaxOutputTokens === undefined ? [] : ["output_cap_configuration_mapping_unavailable"]),
          "model_preparation_output_mapping_unavailable", ...(plugins ? ["plugin_output_mapping_unavailable"] : [])] },
      provenance: "Context refs are a baseline only; unavailable output mappings prevent exact provenance reconstruction" },
      modelContext.runtimeCorrelation);
    return { type: "prepared", messages, prepared, routedMaxOutputTokens };
  }
}
