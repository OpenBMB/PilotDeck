import { invocationAccounting, type ModelAttemptAccounting, type ModelInvocationAccounting } from "../../../model/protocol/accounting.js";
import { isDeepStrictEqual } from "node:util";
import { RuntimeObservation } from "../../runtime/observation/RuntimeObservation.js";
import { withInvocationAccounting } from "./accountingModelInvokerPort.js";
import type { ModelInvocationSettlementPort } from "../../../model/protocol/accounting.js";
import type { CanonicalUsageMode } from "../../../model/protocol/canonical.js";
import { ModelRequestError, snapshotCanonicalModelRequest, type CanonicalModelRequest } from "../../../model/index.js";
import type { RouterDecision } from "../../../router/index.js";
import type { RouterRuntime } from "../../../router/RouterRuntime.js";
import { copySupportedUsageModes, NATIVE_SUPPORTED_USAGE_MODES } from "../../../model/streaming/usageMode.js";
import type { AgentRouterRuntime } from "../../runtime/AgentRuntimeDependencies.js";
import type { ModelInvokerPort, PreparedModelInvocation } from "../protocol.js";
import { modelExecutionDeadline } from "./modelExecutionDeadline.js";
import type { JudgeAccountingOwnerFactory } from "../../../router/provider/JudgeAccountingScope.js";
import { logLoopCatch } from "../../loop/catchLogging.js";

export type RouterModelInvokerAdapterOptions = {
  judgeAccountingOwnerFactory?: JudgeAccountingOwnerFactory;
  usageMode?: CanonicalUsageMode;
  consumeAccounting?: NonNullable<ModelInvokerPort["consumeAccounting"]>;
  settlementPort?: ModelInvocationSettlementPort;
  isMainAgent?: boolean;
  projectPath?: string;
  fallbackModels?: ReadonlyArray<{ provider: string; model: string }>;
  managedModelPolicy?: {
    allow: readonly string[];
    deny: readonly string[];
  };
  invocationLogSink?: import("../../../storage/invocationStorage.js").ModelInvocationLogSink;
  workspaceId?: string;
  storageConfigVersion?: string;
  materialize?: (decision: RouterDecision, request: CanonicalModelRequest) => CanonicalModelRequest;
};

const preparedGenerationSymbol = Symbol("pilotdeck.routerPreparedGeneration");
type PreparedGeneration = { provider: string; model: string; generation?: number; usageMode?: CanonicalUsageMode };
type GenerationBoundInvocation = PreparedModelInvocation & { [preparedGenerationSymbol]?: object };

/** Host provider adapter from PilotDeck's Router runtime to ModelInvokerPort. */
export function createRouterModelInvokerPort(
  router: AgentRouterRuntime & Pick<RouterRuntime, "getSupportedUsageModes">,
  options: RouterModelInvokerAdapterOptions = {},
): ModelInvokerPort {
  const attempts = new WeakMap<PreparedModelInvocation, Map<string, { records: ModelAttemptAccounting[]; coverage?: ModelInvocationAccounting["coverage"] }>>();
  const generations = new WeakMap<object, PreparedGeneration>();
  const assertGeneration = (binding: PreparedGeneration): void => {
    if (router.getProviderGeneration && (binding.generation === undefined
      || router.getProviderGeneration(binding.provider) !== binding.generation)) {
      throw new ModelRequestError("prepared_provider_replaced", "The prepared model provider generation is no longer active.");
    }
  };
  return withInvocationAccounting({
    preparedUsageModes: NATIVE_SUPPORTED_USAGE_MODES,
    ...(options.usageMode ? { usageMode: options.usageMode } : {}),
    ...(typeof options.consumeAccounting === "function"
      ? { consumeAccounting: options.consumeAccounting.bind(options) } : {}),
    async settleInvocation({ prepared, context }) {
      const entries = attempts.get(prepared)?.get(context.invocationId!);
      if (!entries || (!entries.coverage && !entries.records.length)) return undefined;
      const accounting = invocationAccounting(context.invocationId!, entries.records, entries.coverage ?? "single_attempt_estimate");
      accounting.completeness = { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 0 };
      for (const record of accounting.attempts) {
        if (!record.usageSource || !record.costSource || record.costSource === "legacy_unknown") {
          accounting.completeness.legacyUnknownCount++;
          continue;
        }
        const hasUsage = record.usage && [record.usage.inputTokens, record.usage.outputTokens, record.usage.cacheReadTokens,
          record.usage.cacheWriteTokens, record.usage.totalTokens, record.usage.nativeCost]
          .some(value => typeof value === "number" && Number.isFinite(value) && value >= 0);
        if (record.usageSource === "unknown" || !hasUsage) accounting.completeness.unknownUsageCount++;
        if (record.costSource === "unknown" || typeof record.costUsd !== "number" || !Number.isFinite(record.costUsd) || record.costUsd < 0) {
          accounting.completeness.unknownCostCount++;
        }
      }
      return accounting;
    },
    validateSelection: (model) => router.validateModelSelection?.(model, options.managedModelPolicy),
    async prepare({ request, context, usageModes }): Promise<PreparedModelInvocation> {
      const deadline = modelExecutionDeadline(context);
      let judgeBinding: ReturnType<JudgeAccountingOwnerFactory> | undefined;
      let judgeActive = true;
      let prepareFailed = false;
      let prepareError: unknown;
      try {
        if (!context.modelOverride && options.judgeAccountingOwnerFactory) {
          judgeBinding = options.judgeAccountingOwnerFactory(context);
        }
        const decision = context.modelOverride
          ? {
              provider: context.modelOverride.provider,
              model: context.modelOverride.model,
              scenarioType: "explicit" as const,
              isSubagent: !(options.isMainAgent ?? true),
              orchestrating: false,
              resolvedFrom: "explicit" as const,
              mutations: {},
            }
          : await router.decide({
              request,
              sessionId: context.sessionId,
              isMainAgent: options.isMainAgent ?? true,
              metadata: context.metadata,
              execution: context,
              abortSignal: deadline.signal,
              ...(judgeBinding ? { resolveJudgeAccounting: (child: typeof context) => {
                if (!judgeActive || ["sessionId", "turnId", "runId", "operationId"].some(key =>
                  child[key as keyof typeof context] !== context[key as keyof typeof context])
                  || !child.invocationId?.trim() || child.invocationId === context.invocationId) {
                  throw new ModelRequestError("judge_accounting_scope_invalid", "Judge accounting scope is expired or foreign.");
                }
                return judgeBinding!.resolve(child);
              } } : {}),
            });
        deadline.signal?.throwIfAborted();
        const generation = router.getProviderGeneration?.(decision.provider);
        if (router.getProviderGeneration && generation === undefined) {
          throw new ModelRequestError("prepared_provider_replaced", "The selected model provider has no active generation.");
        }
        const allowed = copySupportedUsageModes(usageModes);
        if (usageModes !== undefined && !allowed) {
          throw new ModelRequestError("model_usage_mode_unsupported", "Invalid allowed usage modes.");
        }
        const supported = options.usageMode || allowed?.length
          ? copySupportedUsageModes(router.getSupportedUsageModes?.(decision.provider, generation)) : undefined;
        const usageMode = options.usageMode ?? allowed?.find(mode => supported?.includes(mode));
        if (options.usageMode && (!supported?.includes(options.usageMode)
          || (allowed !== undefined && !allowed.includes(options.usageMode)))) {
          throw new ModelRequestError("model_usage_mode_unsupported", "The fixed usage mode is not supported by this route and consumer.");
        }
        const binding: PreparedGeneration = { provider: decision.provider, model: decision.model, generation, usageMode };
        const materialized = options.materialize
          ? options.materialize(decision, request)
          : router.materializeRequest
            ? router.materializeRequest(decision, request)
            : { ...request, provider: decision.provider, model: decision.model };
        deadline.signal?.throwIfAborted();
        assertGeneration(binding);
        const prepared: GenerationBoundInvocation = {
          request: snapshotCanonicalModelRequest(materialized),
          provider: decision.provider,
          model: decision.model,
          opaque: decision,
          ...(usageMode ? { usageMode } : {}),
        };
        const capability = {};
        generations.set(capability, binding);
        Object.defineProperty(prepared, preparedGenerationSymbol, { value: capability, enumerable: true });
        return prepared;
      } catch (error) {
        logLoopCatch("model:router-prepare", error, deadline.signal?.aborted ? "debug" : "error", {
          sessionId: context.sessionId, runId: context.runId, operationId: context.operationId, invocationId: context.invocationId,
        });
        prepareFailed = true;
        prepareError = error;
        throw error;
      } finally {
        judgeActive = false;
        try { await judgeBinding?.dispose(); }
        catch (error) {
          logLoopCatch("model:judge-scope-release", error, "warn", {
            sessionId: context.sessionId, runId: context.runId, operationId: context.operationId, invocationId: context.invocationId,
          });
          if (prepareFailed && error !== prepareError) throw new AggregateError([prepareError, error], "Model preparation and judge scope release failed.", { cause: prepareError });
          throw error;
        } finally { deadline.dispose(); }
      }
    },
    stream: ({ prepared, context }) => {
      const capability = (prepared as GenerationBoundInvocation)[preparedGenerationSymbol];
      const binding = capability ? generations.get(capability) : undefined;
      {
        if (!binding || binding.provider !== prepared.provider || binding.provider !== prepared.request.provider
          || binding.model !== prepared.model || binding.model !== prepared.request.model
          || binding.usageMode !== prepared.usageMode) {
          throw new ModelRequestError("prepared_provider_replaced", "The prepared invocation has no provider generation binding in this port.");
        }
        assertGeneration(binding);
      }
      const correlation = { ...context.runtimeCorrelation,
        modelInvocationId: context.invocationId, logicalCallId: context.invocationId };
      RuntimeObservation.current()?.record("request", "model.identity", { mapping: "router-adapter" },
        { ...RuntimeObservation.current()!.correlation, ...correlation });
      const decision = prepared.opaque as RouterDecision | undefined;
      if (!decision) throw new Error("Router model adapter received an unprepared invocation.");
      const records: ModelAttemptAccounting[] = [];
      const accounting: { records: ModelAttemptAccounting[]; coverage?: ModelInvocationAccounting["coverage"] } = { records };
      let entries = attempts.get(prepared);
      if (!entries) { entries = new Map(); attempts.set(prepared, entries); }
      entries.set(context.invocationId!, accounting);
      return router.execute(decision, prepared.request, {
        ...(binding.usageMode ? { usageMode: binding.usageMode } : {}),
        logicalCallId: context.invocationId,
        runtimeCorrelation: context.runtimeCorrelation ? { ...context.runtimeCorrelation,
          modelInvocationId: context.invocationId, logicalCallId: context.invocationId } : undefined,
        onAccountingCoverage: coverage => {
          if (accounting.coverage !== "single_attempt_estimate") accounting.coverage = coverage;
        },
        onAttemptAccounting: attempt => {
          const previous = records.find(record => record.attemptId === attempt.attemptId);
          if (previous && !isDeepStrictEqual(previous, attempt)) {
            throw new ModelRequestError("accounting_attempt_conflict", "Conflicting accounting for the same transport attempt.");
          }
          if (!previous) records.push(structuredClone(attempt));
        },
        sessionId: context.sessionId,
        turnId: context.turnId,
        runId: context.runId,
        caller: options.isMainAgent === false ? "subagent" : "agent",
        workspaceId: context.workspaceId ?? options.workspaceId,
        storageConfigVersion: context.storageConfigVersion ?? options.storageConfigVersion,
        invocationLogSink: context.invocationLogSink ?? options.invocationLogSink,
        projectPath: options.projectPath,
        abortSignal: context.abortSignal,
        fallbackModels: options.fallbackModels,
        managedModelPolicy: options.managedModelPolicy,
      });
    },
  }, router.estimateUsageCost?.bind(router), options.settlementPort);
}
