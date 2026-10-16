import { priceUsage } from "./usage/cost.js";
import { randomUUID } from "node:crypto";
import type {
  CanonicalModelEvent,
  CanonicalModelRequest,
  ModelRuntime,
  ModelProtocol,
} from "../model/index.js";
import { cloneMessages, downgradeUnsupportedContent, ModelRequestError } from "../model/index.js";
import type { InputModality } from "../model/index.js";
import {
  DEFAULT_SUBAGENT_POLICY,
  type RouterConfig,
  type RouterModelRef,
} from "./config/schema.js";
import type {
  PilotDeckCustomRouter,
  CustomRouterRegistry,
} from "./customRouter/customRouter.js";
import { noopCustomRouterRegistry } from "./customRouter/customRouter.js";
import {
  createNativeRouterFallbackPolicy,
  type RouterFallbackPolicy,
} from "./fallback/runFallbackChain.js";
import {
  createNativeRouterModelInvocationPort,
  type RouterJudgeInvocationPort,
  type RouterModelInvocationPort,
} from "./provider/RouterModelInvocationPort.js";
import type {
  RouterDecision,
  RouterDecisionInput,
  RouterExecuteContext,
  RouterMutationsLog,
  RouterScenarioType,
} from "./protocol/decision.js";
import type { RouterEvent, RouterEventBus } from "./protocol/events.js";
import { decideScenario } from "./scenario/decideScenario.js";
import {
  clampMaxOutputTokensToModelCap,
  createNativeRouterRequestMaterializer,
  type RouterRequestMaterializer,
} from "./policy/RouterRequestMaterializer.js";
import {
  createNativeRouterSessionStateProvider,
  type RouterSessionStatePort,
} from "./session/RouterSessionStatePort.js";
import {
  createNativeRouterProviderHealthPort,
  type RouterProviderHealthPort,
} from "./health/RouterProviderHealthPort.js";
import {
  createZeroUsageState,
  observeEventForZeroUsage,
  shouldRetryZeroUsage,
} from "./retry/zeroUsageRetry.js";
import { classifyAndRoute } from "./tokenSaver/classifyAndRoute.js";
import {
  createNativeRouterTokenMeter,
  type RouterTokenMeter,
} from "./token/RouterTokenMeter.js";
import {
  createNativeRouterRetryPolicy,
  type RouterRetryPolicy,
} from "./policy/RouterRetryPolicy.js";
import {
  createNativeRouterCachePolicy,
  type RouterCachePolicy,
} from "./policy/RouterCachePolicy.js";
import {
  createNativeRouterOrchestrationPolicy,
  type RouterOrchestrationPolicy,
} from "./policy/RouterOrchestrationPolicy.js";
import {
  createNativeRouterUsageObserver,
  type RouterStatsPort,
  type RouterUsageObserver,
} from "./usage/RouterUsageObserver.js";
import {
  collectRequiredInputModalities,
  missingInputModalities,
} from "./utils/mediaRequirements.js";
import type { TelemetryClient } from "../telemetry/index.js";
import { RouterRuntimeError } from "./protocol/errors.js";

export type RouterRuntimeDeps = {
  /**
   * Legacy whole-runtime fallback. New composition injects `modelInvoker`
   * and, when token saving is enabled, `judgeInvoker` instead.
   */
  modelRuntime?: ModelRuntime;
  /** @deprecated Prefer `judgeInvoker`; retained for existing callers. */
  judgeRuntime?: Pick<ModelRuntime, "complete">;
  customRouterRegistry?: CustomRouterRegistry;
  /** Optional skill prompt loader for AutoOrchestrate; receives extension id, returns text. */
  loadSkillPrompt?: (extensionId: string) => Promise<string | undefined>;
  events?: RouterEventBus;
  telemetry?: TelemetryClient;
  now?: () => Date;
  /**
   * Externally-owned volatile session state that survives config-reload cycles.
   * When provided, `shutdown()` will NOT clear it.
   */
  sessionState?: RouterSessionStatePort;
  /** @deprecated Use `sessionState`; kept for compatibility with existing composition. */
  sessionStore?: RouterSessionStatePort;
  /** Optional retry policy provider; native policy is used when omitted. */
  retryPolicy?: RouterRetryPolicy;
  /** Optional session usage/stats observer provider. */
  usageObserver?: RouterUsageObserver;
  /** Optional token estimation provider; native o200k meter is used when omitted. */
  tokenMeter?: RouterTokenMeter;
  /** Optional provider-circuit health policy; native session-scoped health is used when omitted. */
  providerHealth?: RouterProviderHealthPort;
  /** Optional fallback policy provider; native config-driven policy is used when omitted. */
  fallbackPolicy?: RouterFallbackPolicy;
  /** Optional request materializer; native routing/cache materializer is used when omitted. */
  requestMaterializer?: RouterRequestMaterializer;
  /** Optional cache-aware routing provider; native policy is used when omitted. */
  cachePolicy?: RouterCachePolicy;
  /** Optional model invocation provider; native ModelRuntime adapter is used when omitted. */
  modelInvoker?: RouterModelInvocationPort;
  /** Optional judge invocation provider; defaults to a complete-capable model invoker. */
  judgeInvoker?: RouterJudgeInvocationPort;
  /** Optional orchestration admission provider; native config policy is used when omitted. */
  orchestrationPolicy?: RouterOrchestrationPolicy;
  /** Optional Gateway-host restriction applied before provider invocation. */
  isModelAllowed?: (model: RouterModelRef) => boolean;
  /** Optional throwing admission hook used when callers need a precise error code. */
  assertModelAllowed?: (model: RouterModelRef) => void;
};

export type InvalidateStickyResult = {
  previousTier?: string;
  previousProvider?: string;
  previousModel?: string;
  orchestrating: boolean;
};

export type RouterRuntime = {
  validateModelSelection?(model: { provider: string; model: string }, policy?: RouterExecuteContext["managedModelPolicy"]): void;
  decide(input: RouterDecisionInput): Promise<RouterDecision>;
  execute(
    decision: RouterDecision,
    request: CanonicalModelRequest,
    ctx: RouterExecuteContext,
  ): AsyncIterable<CanonicalModelEvent>;
  /** Convenience helper used by agent loop: decide + execute in one call. */
  stream(
    request: CanonicalModelRequest,
    ctx: RouterExecuteContext & { sessionId: string; isMainAgent: boolean; previousTier?: string },
  ): AsyncIterable<CanonicalModelEvent>;
  materializeRequest(decision: RouterDecision, request: CanonicalModelRequest): CanonicalModelRequest;
  /**
   * Clear routing sticky (provider/model/tier) for a session while preserving
   * orchestration state.  Call at the start of each new user turn so the
   * judge re-classifies the fresh message instead of reusing a stale tier.
   */
  invalidateSticky(sessionId: string): InvalidateStickyResult;
  observeUsage(sessionId: string, usage: import("../model/index.js").CanonicalUsage | undefined): void;
  estimateUsageCost(usage: import("../model/index.js").CanonicalUsage | undefined, provider: string, model: string): number | undefined;
  stats: RouterStatsPort;
  shutdown(): Promise<void>;
};

export function createRouterRuntime(
  config: RouterConfig,
  deps: RouterRuntimeDeps,
): RouterRuntime {
  const enabled = config.enabled !== false;
  const isModelAllowed = deps.isModelAllowed ?? (() => true);

  function assertModelAllowed(model: RouterModelRef): void {
    deps.assertModelAllowed?.(model);
    if (isModelAllowed(model)) return;
    throw new RouterRuntimeError(
      "MODEL_POLICY_DENIED",
      `Gateway model policy denies ${model.provider}/${model.model}.`,
      { provider: model.provider, model: model.model },
    );
  }

  function isManagedModelAllowed(
    policy: RouterExecuteContext["managedModelPolicy"],
    model: RouterModelRef,
  ): boolean {
    if (!policy) return true;
    const matches = (selector: string) => selector === "*"
      || selector === `${model.provider}/*`
      || selector === `${model.provider}/${model.model}`;
    if (policy.deny.some(matches)) return false;
    return policy.allow.length === 0 || policy.allow.some(matches);
  }

  function assertSelectionPolicy(model: RouterModelRef, policy: RouterExecuteContext["managedModelPolicy"]): void {
    assertModelAllowed(model);
    if (!isManagedModelAllowed(policy, model)) {
      throw new RouterRuntimeError(
        "SDK_MANAGED_MODEL_DENIED",
        `SDK managedSettings.models denies model ${model.provider}/${model.model}.`,
        { provider: model.provider, model: model.model },
      );
    }
  }
  const statsConfig = {
    ...config.stats,
    enabled: enabled && (config.stats?.enabled ?? false),
    baselineModel: config.stats?.baselineModel
      ?? (config.scenarios?.default
        ? { provider: config.scenarios.default.provider, model: config.scenarios.default.model }
        : undefined),
  };
  const usageObserver = deps.usageObserver ?? createNativeRouterUsageObserver({ statsConfig });
  const tokenMeter = deps.tokenMeter ?? createNativeRouterTokenMeter();
  const fallbackPolicy = deps.fallbackPolicy ?? createNativeRouterFallbackPolicy(config);
  const resolvedModelInvoker = deps.modelInvoker
    ?? (deps.modelRuntime ? createNativeRouterModelInvocationPort(deps.modelRuntime) : undefined);
  if (!resolvedModelInvoker) {
    throw new RouterRuntimeError(
      "model_invoker_missing",
      "RouterRuntime requires a model invocation provider or legacy modelRuntime.",
    );
  }
  const modelInvoker: RouterModelInvocationPort = resolvedModelInvoker;
  const requestMaterializer = deps.requestMaterializer ?? createNativeRouterRequestMaterializer(modelInvoker);
  const cachePolicy = deps.cachePolicy ?? createNativeRouterCachePolicy(config, tokenMeter);
  const stats = usageObserver.stats;
  const orchestrationPolicy = deps.orchestrationPolicy ?? createNativeRouterOrchestrationPolicy(config);
  const providerHealth = deps.providerHealth ?? createNativeRouterProviderHealthPort({
    now: () => (deps.now?.() ?? new Date()).getTime(),
  });
  const sessionState = deps.sessionState ?? deps.sessionStore;
  let ownedSessionState: ReturnType<typeof createNativeRouterSessionStateProvider> | undefined;
  const sessionStore: RouterSessionStatePort = sessionState ?? (ownedSessionState = createNativeRouterSessionStateProvider({
    now: () => (deps.now?.() ?? new Date()).getTime(),
  }));
  const customRouters = deps.customRouterRegistry ?? noopCustomRouterRegistry;
  const judgeRuntime = deps.judgeInvoker
    ?? deps.judgeRuntime
    ?? (modelInvoker.complete
      ? { complete: (request, options) => modelInvoker.complete!(request, options) }
      : undefined);
  if (config.tokenSaver?.enabled && !judgeRuntime) {
    throw new RouterRuntimeError(
      "judge_invoker_missing",
      "Token-saver routing requires a judge invocation provider with complete().",
    );
  }
  const events = deps.events ?? { emit: () => undefined };
  const telemetry = deps.telemetry;
  const retryPolicy = deps.retryPolicy ?? createNativeRouterRetryPolicy(config);
  const healthInput = (sessionId: string, providerId: string) => ({
    sessionId,
    providerId,
    providerGeneration: modelInvoker.getProviderGeneration?.(providerId),
  });

  function missingForModel(
    ref: RouterModelRef,
    required: readonly InputModality[],
  ): InputModality[] {
    if (required.length === 0) {
      return [];
    }
    try {
      return missingInputModalities(
        modelInvoker.getMultimodal(ref.provider, ref.model),
        required,
      );
    } catch {
      return [...required];
    }
  }

  function supportsMediaRequirements(
    ref: RouterModelRef,
    required: readonly InputModality[],
  ): boolean {
    return missingForModel(ref, required).length === 0;
  }

  function findCompatibleFallback(
    scenarioType: RouterScenarioType,
    required: readonly InputModality[],
  ): RouterModelRef | undefined {
    return fallbackPolicy.candidates(scenarioType)
      .find((ref) => supportsMediaRequirements(ref, required));
  }

  function rerouteDecisionForMedia(
    decision: RouterDecision,
    messages: CanonicalModelRequest["messages"],
    mutations: RouterMutationsLog,
  ): RouterMutationsLog {
    const required = collectRequiredInputModalities(messages);
    if (required.length === 0) {
      return mutations;
    }

    const selected: RouterModelRef = {
      id: `${decision.provider}/${decision.model}`,
      provider: decision.provider,
      model: decision.model,
    };
    if (supportsMediaRequirements(selected, required)) {
      return mutations;
    }

    const replacement = findCompatibleFallback(decision.scenarioType, required);
    if (!replacement) {
      return mutations;
    }

    decision.provider = replacement.provider;
    decision.model = replacement.model;
    decision.resolvedFrom = "fallback";
    return {
      ...mutations,
      mediaCapabilityRerouted: {
        required: [...required],
        from: selected.id,
        to: replacement.id || `${replacement.provider}/${replacement.model}`,
      },
    };
  }

  async function resolveCustom(
    input: RouterDecisionInput,
  ): Promise<Partial<RouterDecision> | undefined> {
    if (!config.customRouter) {
      return undefined;
    }
    const router: PilotDeckCustomRouter | undefined = customRouters.lookupRouter(
      config.customRouter.extensionId,
      input.sessionId,
    );
    if (!router) {
      return undefined;
    }
    try {
      return await router.decide({
        ...input,
        context: {
          sessionId: input.sessionId,
          isMainAgent: input.isMainAgent,
          scenarios: Object.keys(config.scenarios ?? {}),
        },
      });
    } catch (error) {
      events.emit({
        type: "pilotdeck_router_custom_failed",
        sessionId: input.sessionId,
        extensionId: config.customRouter.extensionId,
        reason: error instanceof Error ? error.message : String(error),
      });
      return undefined;
    }
  }

  async function decide(input: RouterDecisionInput): Promise<RouterDecision> {
    if (!enabled) {
      return {
        provider: input.request.provider,
        model: input.request.model,
        scenarioType: "default",
        isSubagent: !input.isMainAgent,
        orchestrating: false,
        resolvedFrom: "scenario",
        mutations: {},
      };
    }

    const sticky = sessionStore.get(input.sessionId, !input.isMainAgent);
    const baseUsage = usageObserver.getSessionUsage(input.sessionId);
    const inputWithUsage: RouterDecisionInput = {
      ...input,
      metadata: {
        ...input.metadata,
        lastUsage: input.metadata?.lastUsage ?? {
          inputTokens: baseUsage?.inputTokens,
          outputTokens: baseUsage?.outputTokens,
          totalTokens: baseUsage?.totalTokens,
        },
      },
    };

    const custom = await resolveCustom(inputWithUsage);
    const scenarioOutcome = decideScenario(inputWithUsage, config.scenarios ?? {} as any);

    let scenarioType: RouterScenarioType = scenarioOutcome.scenarioType;
    const previousStickySelection = (input.metadata?.previousProvider && input.metadata.previousModel)
      ? {
        id: `${input.metadata.previousProvider}/${input.metadata.previousModel}`,
        provider: input.metadata.previousProvider,
        model: input.metadata.previousModel,
      }
      : sticky?.stickyProvider && sticky.stickyModel
      ? { id: `${sticky.stickyProvider}/${sticky.stickyModel}`, provider: sticky.stickyProvider, model: sticky.stickyModel }
      : undefined;
    let selection: RouterModelRef | undefined =
      custom?.provider && custom.model
        ? { id: `${custom.provider}/${custom.model}`, provider: custom.provider, model: custom.model }
        : scenarioOutcome.selection;

    let resolvedFrom: RouterDecision["resolvedFrom"] = custom?.provider
      ? "custom"
      : scenarioType === "explicit"
        ? "explicit"
        : "scenario";

    let tokenSaverTier: string | undefined;
    let cacheAwareSwitch: RouterMutationsLog["cacheAwareSwitch"];
    const subagentPolicy = config.tokenSaver?.subagent?.policy ?? DEFAULT_SUBAGENT_POLICY;
    if (
      !custom?.provider &&
      scenarioType !== "explicit" &&
      config.tokenSaver?.enabled &&
      (input.isMainAgent || subagentPolicy !== "skip")
    ) {
      let stickyHit = false;

      if (input.isMainAgent && input.request.messages.length > 1) {
        const mainSticky = sessionStore.get(input.sessionId, false);
        if (mainSticky?.stickyProvider && mainSticky.stickyModel) {
          selection = {
            id: `${mainSticky.stickyProvider}/${mainSticky.stickyModel}`,
            provider: mainSticky.stickyProvider,
            model: mainSticky.stickyModel,
          };
          resolvedFrom = "tokenSaver";
          tokenSaverTier = mainSticky.tokenSaverTier;
          stickyHit = true;
        }
      }

      if (!input.isMainAgent && subagentPolicy === "judge" && input.request.messages.length > 1) {
        const subSticky = sessionStore.get(input.sessionId, true);
        if (subSticky?.stickyProvider && subSticky.stickyModel) {
          selection = {
            id: `${subSticky.stickyProvider}/${subSticky.stickyModel}`,
            provider: subSticky.stickyProvider,
            model: subSticky.stickyModel,
          };
          resolvedFrom = "tokenSaver";
          tokenSaverTier = subSticky.tokenSaverTier;
          stickyHit = true;
        }
      }

      if (!stickyHit) {
        const tokenSaver = await classifyAndRoute({
          config: config.tokenSaver,
          messages: input.request.messages,
          judgeRuntime: judgeRuntime!,
          abortSignal: input.abortSignal,
          previousTier: input.metadata?.previousTier,
          sessionId: input.sessionId,
          telemetry,
        });
        if (tokenSaver) {
          if (tokenSaver.failureReason) {
            events.emit({
              type: "pilotdeck_router_token_saver_failed",
              sessionId: input.sessionId,
              reason: tokenSaver.failureReason,
              fallbackTier: tokenSaver.tier,
              judgeProvider: config.tokenSaver.judge.provider,
              judgeModel: config.tokenSaver.judge.model,
              attempts: tokenSaver.failure?.attempts ?? 1,
              ...(tokenSaver.failure?.code ? { errorCode: tokenSaver.failure.code } : {}),
              ...(tokenSaver.failure?.message ? { errorMessage: tokenSaver.failure.message } : {}),
            });
          }
          if (tokenSaver.selection) {
            selection = tokenSaver.selection;
            resolvedFrom = "tokenSaver";
            const cacheAware = cachePolicy.select({
              current: previousStickySelection,
              next: selection,
              messages: input.request.messages,
              lastUsage: baseUsage,
            });
            selection = cacheAware.selection;
            cacheAwareSwitch = cacheAware.mutation;
          }
          tokenSaverTier = cacheAwareSwitch?.action === "kept_sticky"
            ? (sticky?.tokenSaverTier ?? input.metadata?.previousTier ?? tokenSaver.tier)
            : tokenSaver.tier;
        }
      }
    }

    if (!selection && scenarioOutcome.subagentModelHint) {
      const slash = scenarioOutcome.subagentModelHint.indexOf("/");
      if (slash >= 0) {
        const provider = scenarioOutcome.subagentModelHint.slice(0, slash);
        const model = scenarioOutcome.subagentModelHint.slice(slash + 1);
        if (provider && model) {
          selection = { id: scenarioOutcome.subagentModelHint, provider, model };
          resolvedFrom = "explicit";
        }
      }
    }

    if (!selection) {
      selection = config.scenarios?.default;
      scenarioType = scenarioType === "explicit" ? scenarioType : "default";
    }

    if (!selection) {
      throw new Error("Router: no default scenario configured and no model could be resolved");
    }

    const decision: RouterDecision = {
      provider: selection.provider,
      model: selection.model,
      scenarioType,
      tokenSaverTier,
      isSubagent: scenarioOutcome.isSubagent,
      orchestrating: false,
      resolvedFrom,
      mutations: {},
    };

    const alreadyOrchestrating = sticky?.orchestrating === true;
    const tokenSaverActive = config.tokenSaver?.enabled === true && tokenSaverTier != null;
    const orchGate = tokenSaverActive || alreadyOrchestrating;
    console.log(
      `[router] decision: tier=${tokenSaverTier}, model=${selection.provider}/${selection.model}, orchGate=${orchGate}, alreadyOrch=${alreadyOrchestrating}, resolvedFrom=${resolvedFrom}`,
    );

    let mutations: RouterMutationsLog = {};
    if (cacheAwareSwitch) {
      mutations = { ...mutations, cacheAwareSwitch };
    }
    if (orchGate) {
      const orchestrated = orchestrationPolicy.decide({
        isMainAgent: input.isMainAgent,
        tier: tokenSaverTier,
        alreadyOrchestrating,
      });
      if (orchestrated.applied) {
        mutations = { ...mutations, ...orchestrated.mutations };
        decision.orchestrating = true;
      }
    }

    if (scenarioOutcome.subagentModelHint || decision.isSubagent) {
      mutations = { ...mutations, subagentTagStripped: true };
    }

    const mediaMessages = decision.requestPatch?.messages ?? input.request.messages;
    mutations = rerouteDecisionForMedia(decision, mediaMessages, mutations);

    decision.mutations = mutations;

    sessionStore.set({
      sessionId: input.sessionId,
      isSubagent: !input.isMainAgent,
      tokenSaverTier,
      stickyProvider: decision.provider,
      stickyModel: decision.model,
      orchestrating: decision.orchestrating,
      lastUsage: sticky?.lastUsage,
      updatedAt: (deps.now?.() ?? new Date()).getTime(),
    });

    events.emit({
      type: "pilotdeck_router_decision",
      sessionId: input.sessionId,
      decision,
    });

    return decision;
  }

  async function* execute(
    decision: RouterDecision,
    request: CanonicalModelRequest,
    ctx: RouterExecuteContext,
  ): AsyncIterable<CanonicalModelEvent> {
    ctx = { ...ctx, logicalCallId: ctx.logicalCallId ?? randomUUID() };
    const requestedAttempt: RouterModelRef = {
      id: `${decision.provider}/${decision.model}`,
      provider: decision.provider,
      model: decision.model,
    };
    assertSelectionPolicy(requestedAttempt, ctx.managedModelPolicy);
    const isExecutionModelAllowed = (model: RouterModelRef) =>
      isModelAllowed(model) && isManagedModelAllowed(ctx.managedModelPolicy, model);
    const sessionFallbackAttempts = (ctx.fallbackModels ?? []).map((model) => ({
      id: `${model.provider}/${model.model}`,
      provider: model.provider,
      model: model.model,
    })).filter(isExecutionModelAllowed);
    if (!enabled && sessionFallbackAttempts.length === 0) {
      const routedCachePlan = request.cachePlan &&
        (request.cachePlan.provider === undefined || request.cachePlan.provider === decision.provider) &&
        (request.cachePlan.model === undefined || request.cachePlan.model === decision.model)
        ? request.cachePlan
        : undefined;
      const passthroughRequest: CanonicalModelRequest = {
        ...request,
        provider: decision.provider,
        model: decision.model,
        cacheBreakpoints: request.cachePlan !== undefined
          ? routedCachePlan?.messages
          : request.cacheBreakpoints,
        cachePlan: routedCachePlan,
      };
      const downgradedPassthrough = downgradeRequestForAttempt(
        passthroughRequest,
        { id: `${decision.provider}/${decision.model}`, provider: decision.provider, model: decision.model },
        modelInvoker,
      );
      const cappedPassthroughRequest = clampMaxOutputTokensToModelCap(downgradedPassthrough, modelInvoker);
      let sawErrorEvent = false;
      for await (const item of streamAttempt(cappedPassthroughRequest, modelInvoker, ctx, events)) {
        if (item.kind === "event") {
          if (item.event.type === "error") {
            sawErrorEvent = true;
          }
          yield item.event;
          continue;
        }
        if (item.outcome.error && !sawErrorEvent) {
          yield { type: "error", error: item.outcome.error };
        }
      }
      return;
    }

    // SDK fallbacks are scoped to this session execution and must also work
    // for explicit model selections, where project fallback policy is skipped.
    const fallbackPlan = sessionFallbackAttempts.length > 0
      ? { attempts: sessionFallbackAttempts }
      : fallbackPolicy.plan(decision.scenarioType);
    const baseRequest = requestMaterializer.materialize(decision, request);
    const requiredModalities = collectRequiredInputModalities(baseRequest.messages);
    const candidateAttempts: RouterModelRef[] = [
      requestedAttempt,
      ...fallbackPlan.attempts,
    ].filter(isExecutionModelAllowed).filter((attempt, index, all) =>
      all.findIndex((candidate) =>
        candidate.provider === attempt.provider && candidate.model === attempt.model
      ) === index
    );
    const nativeAttempts: RouterModelRef[] = candidateAttempts
      .filter((attempt) => supportsMediaRequirements(attempt, requiredModalities));
    const downgradedAttempts: RouterModelRef[] = requiredModalities.length > 0
      ? candidateAttempts.filter((attempt) => !supportsMediaRequirements(attempt, requiredModalities))
      : [];
    const attemptPlans: AttemptPlan[] = [
      ...nativeAttempts.map((attempt) => ({ attempt, downgradeUnsupportedMedia: false })),
      ...downgradedAttempts.map((attempt) => ({ attempt, downgradeUnsupportedMedia: true })),
    ];
    let lastBuffered: CanonicalModelEvent[] = [];
    let lastError: import("../model/index.js").CanonicalModelError | undefined;
    let lastAttempt: RouterModelRef | undefined;
    let lastDecision: RouterDecision = decision;
    let lastHasYieldedContent = false;

    if (attemptPlans.length === 0) {
      const missing = missingForModel(requestedAttempt, requiredModalities);
      const error = createUnsupportedMediaError(
        requestedAttempt,
        requiredModalities,
        missing,
        protocolForProvider(modelInvoker, requestedAttempt.provider),
      );
      events.emit({
        type: "pilotdeck_router_execute_failed",
        sessionId: ctx.sessionId,
        turnId: ctx.turnId,
        scenarioType: decision.scenarioType,
        provider: requestedAttempt.provider,
        model: requestedAttempt.model,
        error,
      });
      yield { type: "error", error };
      return;
    }

    outer: for (let attemptIndex = 0; attemptIndex < attemptPlans.length; attemptIndex += 1) {
      if (ctx.abortSignal?.aborted) {
        return;
      }
      const attemptPlan = attemptPlans[attemptIndex];
      const attempt = attemptPlan.attempt;
      const attemptHealth = healthInput(ctx.sessionId, attempt.provider);
      if (
        attemptIndex > 0 &&
        providerHealth.shouldSkip(attemptHealth) &&
        attemptIndex < attemptPlans.length - 1
      ) {
        continue;
      }
      const attemptDecision: RouterDecision = {
        ...decision,
        provider: attempt.provider,
        model: attempt.model,
        resolvedFrom: attemptIndex === 0 ? decision.resolvedFrom : "fallback",
      };
      // Capture the route generation before opening the stream. A retiring
      // provider may report its terminal failure after a replacement has been
      // published; that failure belongs to the retired generation only.
      let attemptRequest = requestMaterializer.materialize(attemptDecision, request);
      if (attemptPlan.downgradeUnsupportedMedia) {
        attemptRequest = downgradeRequestForAttempt(attemptRequest, attempt, modelInvoker);
      }
      lastAttempt = attempt;
      lastDecision = attemptDecision;

      if (decision.isSubagent && config.autoOrchestrate?.subagentMaxTokens) {
        const budget = config.autoOrchestrate.subagentMaxTokens;
        const estimated = tokenMeter.estimateInput(attemptRequest.messages);
        if (estimated > budget) {
          yield {
            type: "error",
            error: {
              provider: attempt.provider,
              protocol: protocolForProvider(modelInvoker, attempt.provider),
              code: "subagent_budget_exceeded",
              message: `Sub-agent budget exceeded (${estimated} estimated tokens > ${budget} limit).`,
              retryable: false,
              userHint: "Reduce the subagent prompt/context, increase the subagent token budget, or split the task into smaller steps.",
            },
          } as CanonicalModelEvent;
          return;
        }
      }

      let zeroUsageAttempt = 0;
      let transientRetryCount = 0;
      while (true) {
        zeroUsageAttempt += 1;
        // Live-stream events. We track whether we've already surfaced any
        // content event (text/thinking/tool) to the consumer; once we have,
        // fallback / retry is no longer safe (would duplicate text).
        let hasYieldedContent = false;
        const pending: CanonicalModelEvent[] = [];
        let outcome: AttemptOutcome | undefined;

        const attemptId = randomUUID();
        const attemptStartedAt = (deps.now?.() ?? new Date()).toISOString();
        const observedEvents: CanonicalModelEvent[] = [];
        let attemptFinished = false;
        try {
          for await (const item of streamAttempt(attemptRequest, modelInvoker, ctx, events)) {
            if (item.kind === "outcome") {
              outcome = item.outcome;
              break;
            }
            const event = item.event;
            observedEvents.push(event);
            if (!hasYieldedContent && isContentEvent(event)) {
              // Flush any framing events queued before the first content delta
              // (request_started / message_start) and the content event itself.
              for (const queued of pending) {
                yield queued;
              }
              pending.length = 0;
              yield event;
              hasYieldedContent = true;
              continue;
            }
            if (hasYieldedContent) {
              yield event;
              continue;
            }
            // Pre-content phase: defer framing events; we may need to swallow
            // them and replay from a fallback attempt.
            pending.push(event);
          }

          attemptFinished = true;
        } finally {
          // 每个真实尝试仅在此结算；包括被消费者关闭或取消的流。
          const observedUsage = outcome?.usage ?? observedEvents.filter((e) => e.type === "usage").at(-1)?.usage;
          const reported = observedUsage && Object.values(observedUsage).some(v => typeof v === "number" && Number.isFinite(v) && v >= 0);
          const usage = reported ? observedUsage : (() => {
            const inputTokens = tokenMeter.estimateInput(attemptRequest.messages);
            const outputTokens = tokenMeter.estimateOutput(outcome?.buffered ?? observedEvents);
            return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
          })();
          const priced = priceUsage(usage!, attempt.provider, attempt.model, statsConfig?.modelPricing);
          const status = ctx.abortSignal?.aborted ? "cancelled" as const
            : outcome?.error || observedEvents.some(e => e.type === "error") ? "failed" as const
            : !attemptFinished ? "cancelled" as const : "completed" as const;
          const usageSource = reported ? "provider" as const : "estimated" as const;
          usageObserver.observeRequest({
            sessionId: ctx.sessionId, turnId: ctx.turnId, projectPath: ctx.projectPath,
            invocationId: ctx.logicalCallId, attemptId, status, usageSource,
            scenarioType: attemptDecision.scenarioType, resolvedFrom: attemptDecision.resolvedFrom,
            provider: attempt.provider, model: attempt.model, tier: decision.tokenSaverTier,
            role: decision.isSubagent ? "subagent" : "main", usage: usage!,
            startedAt: attemptStartedAt, endedAt: (deps.now?.() ?? new Date()).toISOString(),
          });
          ctx.onAttemptAccounting?.({ attemptId, provider: attempt.provider, model: attempt.model,
            status, usage, usageSource, costUsd: priced.breakdown.total, costSource: priced.source });
        }

        if (!outcome) {
          lastHasYieldedContent = hasYieldedContent;
          break outer;
        }

        lastBuffered = outcome.buffered;

        if (outcome.error) {
          lastError = outcome.error;
          providerHealth.recordFailure(attemptHealth);
          if (!hasYieldedContent && fallbackPolicy.isEligible(outcome.error)) {
            if (attemptIndex < attemptPlans.length - 1) {
              const next = attemptPlans[attemptIndex + 1].attempt;
              events.emit({
                type: "pilotdeck_router_fallback",
                sessionId: ctx.sessionId,
                turnId: ctx.turnId,
                scenarioType: attemptDecision.scenarioType,
                attempt: attemptIndex + 1,
                fromProvider: attempt.provider,
                fromModel: attempt.model,
                toProvider: next.provider,
                toModel: next.model,
                error: outcome.error,
              });
              telemetry?.trackFeatureLoopStage({
                module: "router",
                ownerModule: "router",
                phase: "fallback",
                loopStage: "module_event",
                outcome: "success",
                sessionId: ctx.sessionId,
                metadata: {
                  event: "fallback_attempt",
                  scenarioType: attemptDecision.scenarioType,
                  attempt: attemptIndex + 1,
                  fromProvider: attempt.provider,
                  fromModel: attempt.model,
                  toProvider: next.provider,
                  toModel: next.model,
                  errorCode: outcome.error.code,
                },
              });
              continue outer;
            }
          }
          const transientRetryDecision = !hasYieldedContent && fallbackPolicy.isEligible(outcome.error)
            ? retryPolicy.decide({
                kind: "transient",
                attempt: transientRetryCount,
                retryAfterMs: outcome.error.retryAfterMs,
              })
            : undefined;
          if (
            transientRetryDecision?.retry
          ) {
            const retryDecision = transientRetryDecision;
            const delay = retryDecision.delayMs;
            console.warn(
              `[PilotDeck] transientRetry: ${outcome.error.code} (attempt ${transientRetryCount + 1}/${retryDecision.maxAttempts}, delay=${Math.round(delay)}ms)`,
            );
            events.emit({
              type: "pilotdeck_router_transient_retry",
              sessionId: ctx.sessionId,
              turnId: ctx.turnId,
              attempt: transientRetryCount + 1,
              delayMs: Math.round(delay),
              provider: attempt.provider,
              model: attempt.model,
              errorCode: outcome.error.code,
            });
            events.emit({
              type: "pilotdeck_router_retry_progress",
              sessionId: ctx.sessionId,
              turnId: ctx.turnId,
              attempt: transientRetryCount + 1,
              maxAttempts: retryDecision.maxAttempts,
              delayMs: Math.round(delay),
              reason: classifyRetryReason(outcome.error.code),
              provider: attempt.provider,
              model: attempt.model,
            });
            telemetry?.trackFeatureLoopStage({
              module: "router",
              ownerModule: "router",
              phase: "fallback",
              loopStage: "module_event",
              outcome: "success",
              sessionId: ctx.sessionId,
              metadata: {
                event: "transient_retry",
                attempt: transientRetryCount + 1,
                delayMs: Math.round(delay),
                provider: attempt.provider,
                model: attempt.model,
                errorCode: outcome.error.code,
              },
            });
            await abortableDelay(delay, ctx.abortSignal);
            transientRetryCount++;
            continue;
          }
          for (const queued of pending) {
            yield queued;
          }
          lastHasYieldedContent = hasYieldedContent;
          break outer;
        }

        const zeroUsageRetryDecision = !hasYieldedContent && outcome.shouldRetryZeroUsage
          ? retryPolicy.decide({ kind: "zero_usage", attempt: zeroUsageAttempt })
          : undefined;
        if (
          zeroUsageRetryDecision?.retry
        ) {
          const retryDecision = zeroUsageRetryDecision;
          console.warn(
            `[PilotDeck] zeroUsageRetry: empty response from ${attempt.provider}/${attempt.model} ` +
            `(attempt ${zeroUsageAttempt}/${retryDecision.maxAttempts}, session=${ctx.sessionId})`,
          );
          events.emit({
            type: "pilotdeck_router_zero_usage_retry",
            sessionId: ctx.sessionId,
            turnId: ctx.turnId,
            attempt: zeroUsageAttempt,
            provider: attempt.provider,
            model: attempt.model,
          });
          events.emit({
            type: "pilotdeck_router_retry_progress",
            sessionId: ctx.sessionId,
            turnId: ctx.turnId,
            attempt: zeroUsageAttempt,
            maxAttempts: retryDecision.maxAttempts,
            delayMs: retryDecision.delayMs,
            reason: "zero_usage",
            provider: attempt.provider,
            model: attempt.model,
          });
          telemetry?.trackFeatureLoopStage({
            module: "router",
            ownerModule: "router",
            phase: "fallback",
            loopStage: "module_event",
            outcome: "success",
            sessionId: ctx.sessionId,
            metadata: {
              event: "zero_usage_retry",
              attempt: zeroUsageAttempt,
              provider: attempt.provider,
              model: attempt.model,
            },
          });
          await abortableDelay(retryDecision.delayMs, ctx.abortSignal);
          continue;
        }

        providerHealth.recordSuccess(attemptHealth);

        if (!hasYieldedContent) {
          for (const queued of pending) {
            yield queued;
          }
        }

        let finalUsage = outcome.usage;
        if (!finalUsage || (!finalUsage.inputTokens && !finalUsage.outputTokens)) {
          const inputEst = tokenMeter.estimateInput(attemptRequest.messages);
          const outputEst = tokenMeter.estimateOutput(outcome.buffered);
          finalUsage = { inputTokens: inputEst, outputTokens: outputEst, totalTokens: inputEst + outputEst };
        }
        usageObserver.observeSessionUsage(ctx.sessionId, finalUsage);

        return;
      }
    }

    if (lastError && lastAttempt) {
      events.emit({
        type: "pilotdeck_router_execute_failed",
        sessionId: ctx.sessionId,
        turnId: ctx.turnId,
        scenarioType: lastDecision.scenarioType,
        provider: lastAttempt.provider,
        model: lastAttempt.model,
        error: lastError,
      });
      if (!lastHasYieldedContent) {
        for (const event of lastBuffered) {
          if (event.type !== "error") {
            yield event;
          }
        }
      }
      yield { type: "error", error: { ...lastError, provider: lastAttempt.provider, model: lastAttempt.model } };
    }
  }

  async function* stream(
    request: CanonicalModelRequest,
    ctx: RouterExecuteContext & { sessionId: string; isMainAgent: boolean; previousTier?: string },
  ): AsyncIterable<CanonicalModelEvent> {
    const decision = await decide({
      request,
      sessionId: ctx.sessionId,
      isMainAgent: ctx.isMainAgent,
      abortSignal: ctx.abortSignal,
      metadata: ctx.previousTier ? { previousTier: ctx.previousTier } : undefined,
    });
    yield* execute(decision, request, ctx);
  }

  function invalidateSticky(sessionId: string): InvalidateStickyResult {
    if (!enabled) {
      return { orchestrating: false };
    }

    const current = sessionStore.get(sessionId, false);
    const previousTier = current?.tokenSaverTier;
    const previousProvider = current?.stickyProvider;
    const previousModel = current?.stickyModel;
    const orchestrating = current?.orchestrating ?? false;
    if (orchestrating && previousTier) {
      // While orchestrating, preserve the tier sticky so continuation turns
      // don't get re-judged and accidentally downgraded.
      sessionStore.set({
        sessionId,
        isSubagent: false,
        orchestrating,
        tokenSaverTier: previousTier,
        stickyProvider: current?.stickyProvider,
        stickyModel: current?.stickyModel,
        updatedAt: (deps.now?.() ?? new Date()).getTime(),
      });
    } else {
      sessionStore.set({
        sessionId,
        isSubagent: false,
        orchestrating,
        updatedAt: (deps.now?.() ?? new Date()).getTime(),
      });
    }
    return { previousTier, previousProvider, previousModel, orchestrating };
  }

  return {
    validateModelSelection(model, policy) {
      assertSelectionPolicy({ ...model, id: `${model.provider}/${model.model}` }, policy);
      modelInvoker.getCapabilities(model.provider, model.model);
    },
    decide,
    execute,
    stream,
    materializeRequest: (decision, request) => requestMaterializer.materialize(decision, request),
    invalidateSticky,
    observeUsage(sessionId, usage) {
      if (!enabled) return;
      usageObserver.observeSessionUsage(sessionId, usage);
    },
    estimateUsageCost(usage, provider, model) {
      return stats.estimateCost?.(usage, provider, model);
    },
    stats,
    async shutdown() {
      await usageObserver.dispose();
      await tokenMeter.dispose?.();
      await fallbackPolicy.dispose?.();
      await requestMaterializer.dispose?.();
      await cachePolicy.dispose?.();
      await modelInvoker.dispose?.();
      await orchestrationPolicy.dispose?.();
      await providerHealth.dispose?.();
      ownedSessionState?.clear();
    },
  };
}

type AttemptPlan = {
  attempt: RouterModelRef;
  downgradeUnsupportedMedia: boolean;
};

type AttemptOutcome = {
  buffered: CanonicalModelEvent[];
  error?: import("../model/index.js").CanonicalModelError;
  usage?: import("../model/index.js").CanonicalUsage;
  shouldRetryZeroUsage: boolean;
};

/**
 * "Content" events are the ones that are visible to the end-user / agent
 * loop in a way that can't be retracted: text, thinking, and tool-call
 * material. Once we've yielded any of these to the consumer, fallback /
 * retry would produce duplicates, so we lock in the current attempt.
 */
function isContentEvent(event: CanonicalModelEvent): boolean {
  return (
    event.type === "text_delta" ||
    event.type === "thinking_delta" ||
    event.type === "tool_call_start" ||
    event.type === "tool_call_delta" ||
    event.type === "tool_call_end"
  );
}

function downgradeRequestForAttempt(
  request: CanonicalModelRequest,
  attempt: RouterModelRef,
  modelRuntime: RouterModelInvocationPort,
): CanonicalModelRequest {
  let multimodal: ReturnType<ModelRuntime["getMultimodal"]>;
  try {
    multimodal = modelRuntime.getMultimodal(attempt.provider, attempt.model);
  } catch {
    // Unknown provider/model should still be reported by validateModelRequest.
    return request;
  }
  const messages = cloneMessages(request.messages);
  downgradeUnsupportedContent(messages, multimodal);
  return { ...request, messages };
}

/**
 * Live attempt — yields each model event the moment it arrives, then yields
 * a final `{ outcome }` sentinel with retry/usage metadata. The previous
 * implementation `await`-ed the entire stream into `buffered[]` before
 * returning, which silently broke streaming UX (TUI/CLI saw the assistant
 * text appear in one burst at the end of the turn).
 *
 * Trade-off: zero-usage retry and provider fallback can only fire BEFORE we
 * yield any content. If a provider crashes mid-stream after we've already
 * surfaced text, we can't transparently fall back without leaking duplicate
 * text. This matches OpenAI's / Anthropic's own clients.
 */
async function* streamAttempt(
  request: CanonicalModelRequest,
  modelRuntime: RouterModelInvocationPort,
  ctx: RouterExecuteContext,
  events: RouterEventBus,
): AsyncGenerator<
  | { kind: "event"; event: CanonicalModelEvent }
  | { kind: "outcome"; outcome: AttemptOutcome }
> {
  const buffered: CanonicalModelEvent[] = [];
  const state = createZeroUsageState();
  let providerError: import("../model/index.js").CanonicalModelError | undefined;
  const abortSignal = ctx.abortSignal;

  try {
    for await (const event of modelRuntime.stream(request, {
      signal: abortSignal,
      ...(ctx.invocationLogSink && ctx.workspaceId ? {
        invocation: {
          sink: ctx.invocationLogSink,
          context: {
            workspaceId: ctx.workspaceId,
            sessionId: ctx.sessionId,
            turnId: ctx.turnId,
            runId: ctx.runId ?? ctx.turnId,
            logicalCallId: ctx.logicalCallId ?? randomUUID(),
            runtimeCorrelation: ctx.runtimeCorrelation,
            caller: ctx.caller ?? "agent",
            ...(ctx.subSessionId ? { subSessionId: ctx.subSessionId } : {}),
            ...(ctx.parentToolCallId ? { parentToolCallId: ctx.parentToolCallId } : {}),
            ...(ctx.storageConfigVersion ? { storageConfigVersion: ctx.storageConfigVersion } : {}),
          },
        },
      } : {}),
      onRetryProgress(progress) {
        events.emit({
          type: "pilotdeck_router_retry_progress",
          sessionId: ctx.sessionId,
          turnId: ctx.turnId,
          attempt: progress.attempt,
          maxAttempts: progress.maxAttempts,
          delayMs: progress.delayMs,
          reason: progress.reason,
          provider: progress.provider,
          model: progress.model,
        });
      },
    })) {
      if (abortSignal?.aborted) {
        throwAbortError(abortSignal.reason);
      }
      observeEventForZeroUsage(state, event);
      buffered.push(event);
      if (event.type === "error") {
        providerError = event.error;
      }
      yield { kind: "event", event };
    }
  } catch (error) {
    if (abortSignal?.aborted) {
      throw error;
    }
    const fromError = (error as { error?: import("../model/index.js").CanonicalModelError })?.error;
    const protocol = protocolForProvider(modelRuntime, request.provider);
    providerError = fromError ?? canonicalizeModelRequestError(error, request, protocol) ?? {
      provider: request.provider,
      protocol,
      code: classifyNetworkErrorCode(error),
      message: error instanceof Error ? error.message : String(error),
      retryable: isNetworkTransient(error),
    };
  }

  yield {
    kind: "outcome",
    outcome: {
      buffered,
      error: providerError,
      usage: state.observedUsage,
      shouldRetryZeroUsage: shouldRetryZeroUsage(state),
    },
  };
}

function canonicalizeModelRequestError(
  error: unknown,
  request: CanonicalModelRequest,
  protocol: ModelProtocol,
): import("../model/index.js").CanonicalModelError | undefined {
  if (!(error instanceof ModelRequestError)) {
    return undefined;
  }

  return {
    provider: request.provider,
    protocol,
    code: error.code,
    message: error.message,
    retryable: false,
    raw: error.details,
  };
}

function protocolForProvider(modelRuntime: RouterModelInvocationPort, providerId: string): ModelProtocol {
  try {
    return modelRuntime.getProviderProtocol(providerId) ?? "openai";
  } catch {
    return "openai";
  }
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  if (signal.aborted) {
    throwAbortError(signal.reason);
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError(signal.reason));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function throwAbortError(reason?: unknown): never {
  throw createAbortError(reason);
}

function createAbortError(reason?: unknown): Error {
  if (reason instanceof Error) return reason;
  const message = typeof reason === "string" && reason ? reason : "Operation aborted.";
  return new DOMException(message, "AbortError");
}

function isNetworkTransient(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("econnreset") ||
    msg.includes("econnrefused") ||
    msg.includes("etimedout") ||
    msg.includes("epipe") ||
    msg.includes("socket hang up") ||
    msg.includes("network") ||
    msg.includes("dns") ||
    msg.includes("fetch failed") ||
    msg.includes("abort") ||
    error.name === "TimeoutError" ||
    error.name === "AbortError"
  );
}

function classifyNetworkErrorCode(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const msg = error.message.toLowerCase();
  if (msg.includes("timeout") || error.name === "TimeoutError") return "timeout";
  if (msg.includes("abort") || error.name === "AbortError") return "aborted";
  return "network_error";
}

function classifyRetryReason(errorCode: string): "rate_limit" | "server_error" | "network_error" | "zero_usage" | "overloaded" {
  if (errorCode === "rate_limit_error") return "rate_limit";
  if (errorCode === "overloaded_error") return "overloaded";
  if (errorCode === "server_error") return "server_error";
  if (errorCode === "network_error" || errorCode === "timeout") return "network_error";
  return "server_error";
}

function createUnsupportedMediaError(
  attempt: RouterModelRef,
  required: readonly InputModality[],
  missing: readonly InputModality[],
  protocol: ModelProtocol,
): import("../model/index.js").CanonicalModelError {
  const missingText = (missing.length > 0 ? missing : required).join(", ");
  const requiredText = required.join(", ");
  return {
    provider: attempt.provider,
    protocol,
    code: "unsupported_modality",
    message:
      `Router could not find a configured fallback model for ${attempt.provider}/${attempt.model} ` +
      `that supports required input modalities: ${requiredText}. Missing: ${missingText}.`,
    retryable: false,
  };
}
