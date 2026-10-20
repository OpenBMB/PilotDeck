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
  ) {}

  /** 准备失败只返回终止原因；整个提交的结果和终态事件由主循环生成。 */
  async *prepare(
    input: AgentLoopInput,
    messages: CanonicalMessage[],
    modelContext: ModelExecutionContext,
    plugins?: LoopPluginRuntime,
  ): AsyncGenerator<AgentEvent, ModelRequestPreparationResult, unknown> {
    // 组装提示词和工具列表，再由模型端口决定实际路由及请求参数。
    let request = await this.requests.createModelRequest(messages, input);
    if (plugins) {
      const frame = { input, messages, request };
      const instructions = yield* plugins.dispatch("instructionsLoaded", frame);
      if (instructions.type !== "proceed") return instructions;
      const outcome = yield* plugins.dispatch("requestBuilt", frame);
      messages = outcome.messages; request = frame.request;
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
    let prepared = await this.modelPort.prepare({ request, context: modelContext,
      ...(usageModes?.length ? { usageModes: [...usageModes] } : {}),
    });
    const routedProvider = prepared.provider;
    const routedModel = prepared.model;
    prepared = { ...prepared, request: { ...prepared.request, provider: routedProvider, model: routedModel } };
    const routedLimits = this.metadata.getModelTokenLimits?.(routedProvider, routedModel);
    const routedMaxOutputTokens = prepared.maxOutputTokens ?? routedLimits?.maxOutputTokens;

    if (plugins) {
      const frame = { input, messages, request: prepared.request, prepared };
      const outcome = yield* plugins.dispatch("requestRouted", frame);
      messages = outcome.messages;
      if (outcome.type !== "proceed") return outcome;
      prepared = { ...prepared, request: snapshotCanonicalModelRequest(frame.request) };
    }

    if (input.execution?.abortSignal?.aborted) return { type: "aborted", messages };
    const current = readLoopContext(input)?.snapshot();
    if (current && modelContext.runtimeCorrelation) modelContext.runtimeCorrelation = { ...modelContext.runtimeCorrelation,
      contextId: current.contextId, contextRevision: current.revision };
    RuntimeObservation.current()?.record("request", "request.canonical", { request: prepared.request,
      contextId: current?.contextId, revision: current?.revision, logicalCallId: modelContext.invocationId,
      sources: current?.messages.map(({ messageId, version }) => ({ messageId, version })),
      provenance: "request.transformed records; opaque preparation and plugin mappings remain unavailable" },
      modelContext.runtimeCorrelation);
    return { type: "prepared", messages, prepared, routedMaxOutputTokens };
  }
}
