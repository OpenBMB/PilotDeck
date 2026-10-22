import { logCaughtError } from "../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import {
  ModelInvocationProviderRegistry,
  createModelRuntimeFromProviderRegistry,
  createNativeModelInvocationProvider,
  snapshotCanonicalModelRequest,
  type ModelInvocationProvider,
  type ModelRuntime,
} from "../model/index.js";
import type { PilotConfigSnapshot } from "../pilot/index.js";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../composition/moduleAssembly.js";
import type { ModelExecutionContext, ModelInvokerPort, PreparedModelInvocation } from "../agent/modules/protocol.js";
import { withInvocationAccounting, modelInvocationIdentityFromContext } from "../agent/modules/llm/accountingModelInvokerPort.js";
import type { RouterJudgeInvocationPort } from "../router/provider/RouterModelInvocationPort.js";
import type { JudgeAccountingScope, ScopedJudgeInvoker } from "../router/provider/JudgeAccountingScope.js";
import { invocationAccounting, type ModelAttemptAccounting, type ModelInvocationAccounting } from "../model/protocol/accounting.js";
import { sameModelInvocationAccounting } from "../session/events/ModelInvocationSettlement.js";
import { modelExecutionDeadline } from "../agent/modules/llm/modelExecutionDeadline.js";
import type { RuntimeCorrelation, RuntimeObservationSink } from "../agent/runtime/observation/RuntimeObservation.js";

export type ProjectModelRuntimeResources = {
  model: ModelRuntime;
  modelProviders: ModelInvocationProviderRegistry;
  /** Non-router prepared judge port over this bundle's original model owner. */
  judgeInvoker: RouterJudgeInvocationPort;
};

export type ProjectModelRuntimeBundleOptions = {
  snapshot: PilotConfigSnapshot;
  /** Compatibility injection for a complete ModelRuntime. The caller retains that runtime's lifecycle. */
  modelFactory?: (snapshot: PilotConfigSnapshot) => ModelRuntime;
  /** Native/provider-profile injection. The bundle owns registered provider disposal. */
  modelInvocationProviderFactory?: (snapshot: PilotConfigSnapshot) => readonly ModelInvocationProvider[];
  /** Shared host observation sink used by the Router usage producer. */
  entityObservationSink?: RuntimeObservationSink;
  /** Trusted project scope carried into the Router usage producer. */
  entityObservationScope?: Readonly<Pick<RuntimeCorrelation, "projectId" | "workspaceId" | "actorId">>;
};

/**
 * Application-scoped LLM provider composition for one project generation.
 * It owns only its invocation-provider registry. Router policy, session
 * selection, request materialization, and telemetry remain outside.
 */
export class ProjectModelRuntimeBundle {
  private modelProviders?: ModelInvocationProviderRegistry;
  private readonly scopeId = randomUUID();
  private pendingProviders: ModelInvocationProvider[] = [];
  private staged = false;
  private disposePromise?: Promise<void>;

  constructor(private readonly options: ProjectModelRuntimeBundleOptions) {}

  stage(): ProjectModelRuntimeResources {
    if (this.staged) {
      throw new Error("ProjectModelRuntimeBundle.stage called more than once.");
    }
    if (this.disposePromise) {
      throw new Error("ProjectModelRuntimeBundle is already disposing.");
    }
    this.staged = true;
    projectModelAssemblyRecords(this.options, this.scopeId);
    const registry = this.modelProviders = new ModelInvocationProviderRegistry();

    if (this.options.modelInvocationProviderFactory) {
      const providers = this.options.modelInvocationProviderFactory(this.options.snapshot);
      this.pendingProviders = [...new Set(providers)];
      providerAssemblyRecords(providers, this.scopeId, hasTrustedEntityObservation(this.options));
      while (this.pendingProviders.length) {
        registry.register(this.pendingProviders[0]!);
        this.pendingProviders.shift();
      }
      const model = createModelRuntimeFromProviderRegistry(registry);
      return {
        model,
        modelProviders: registry,
        judgeInvoker: createPreparedJudgeInvoker(model),
      };
    }
    if (this.options.modelFactory) {
      const model = this.options.modelFactory(this.options.snapshot);
      assertModelMethods(model, "ModelRuntime");
      return { model, modelProviders: registry, judgeInvoker: createPreparedJudgeInvoker(model) };
    }
    for (const provider of Object.values(this.options.snapshot.config.model.providers)) {
      registry.register(createNativeModelInvocationProvider(provider));
    }
    const model = createModelRuntimeFromProviderRegistry(registry);
    return {
      model,
      modelProviders: registry,
      judgeInvoker: createPreparedJudgeInvoker(model),
    };
  }

  dispose(): Promise<void> {
    return this.disposePromise ??= (async () => {
      const errors: unknown[] = [];
      for (const provider of this.pendingProviders.splice(0).reverse()) {
        try { await provider.dispose?.(); } catch (error) { logCaughtError("cli/ProjectModelRuntimeBundle.ProjectModelRuntimeBundle.dispose:81", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}); errors.push(error); }
      }
      try { await this.modelProviders?.dispose(); } catch (error) { logCaughtError("cli/ProjectModelRuntimeBundle.ProjectModelRuntimeBundle.dispose:83", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}); errors.push(error); }
      if (errors.length === 1) throw errors[0];
      if (errors.length) throw new AggregateError(errors, "Failed to dispose project model assembly.");
    })();
  }
}

/**
 * Build the token-saver judge from the original model owner. The judge calls
 * the configured provider directly and never re-enters RouterRuntime.
 */
export function createPreparedJudgeInvoker(model: ModelRuntime): RouterJudgeInvocationPort {
  const prepared: ModelInvokerPort = {
    async prepare({ request }) {
      const snapshot = snapshotCanonicalModelRequest(request);
      return { request: snapshot, provider: snapshot.provider, model: snapshot.model };
    },
    async *stream({ prepared: invocation, context }) {
      yield* model.stream(invocation.request, { signal: context.abortSignal });
    },
  };
  // Unscoped calls retain the old process-local compatibility contract.
  return { ...withInvocationAccounting(prepared), forExecution: (child, scope) => createScopedJudgeInvoker(model, child, scope) };
}

function createScopedJudgeInvoker(model: ModelRuntime, child: ModelExecutionContext, scope: JudgeAccountingScope): ScopedJudgeInvoker {
  const context = { ...child };
  const identity = modelInvocationIdentityFromContext(context);
  if (typeof scope?.settlementPort?.record !== "function" || typeof scope.settlementPort.query !== "function"
    || typeof scope.consumeAccounting !== "function" || typeof scope.observeAttempt !== "function") {
    throw new Error("Native judge requires its original settlement, consumer and observer capabilities.");
  }
  const capability = Symbol("scopedJudgePreparation");
  let invocation: PreparedModelInvocation | undefined;
  let originalRequest: import("../model/index.js").CanonicalModelRequest | undefined;
  let started = false;
  let drained = false;
  let closed = false;
  let facts: ModelInvocationAccounting | undefined;
  let factsError: unknown;
  let settlement: Promise<ModelInvocationAccounting> | undefined;
  const validate = (execution: ModelExecutionContext, prepared?: PreparedModelInvocation) => {
    const actual = modelInvocationIdentityFromContext(execution);
    if (Object.keys(identity).some(key => actual[key as keyof typeof identity] !== identity[key as keyof typeof identity])
      || (prepared && (!invocation || !(prepared as PreparedModelInvocation & { [capability]?: boolean })[capability]
        || JSON.stringify(prepared.request) !== JSON.stringify(originalRequest)
        || prepared.provider !== originalRequest?.provider || prepared.model !== originalRequest?.model || prepared.usageMode !== undefined
        || prepared.request.provider !== originalRequest?.provider || prepared.request.model !== originalRequest?.model))) {
      throw new Error("Judge invocation does not match its original child capability.");
    }
  };
  const confirm = async () => {
    if (!facts) throw factsError ?? new Error("Judge transport accounting is unavailable.");
    await scope.settlementPort.record(identity, structuredClone(facts));
    const result = await scope.settlementPort.query(identity);
    if (result.state !== "settled" || !sameModelInvocationAccounting(result.accounting, facts)) {
      throw new Error("Judge settlement was not confirmed by its original owner.");
    }
    return structuredClone(result.accounting);
  };
  return {
    async prepare({ request, context: execution }) {
      validate(execution);
      if (closed || invocation) throw new Error("Judge preparation capability is closed or already used.");
      // Query is also the session owner's admission check, before any send.
      const prior = await scope.settlementPort.query(identity);
      if (prior.state !== "unknown") throw new Error("Judge child invocation is already settled.");
      context.abortSignal?.throwIfAborted();
      const snapshot = snapshotCanonicalModelRequest(request);
      originalRequest = snapshot;
      invocation = { request: snapshot, provider: snapshot.provider, model: snapshot.model };
      Object.defineProperty(invocation, capability, { value: true, enumerable: true });
      return invocation;
    },
    async *stream({ prepared, context: execution }) {
      validate(execution, prepared);
      if (closed || started || !invocation) throw new Error("Judge stream capability is closed or already used.");
      // Recheck original owner after asynchronous prepare and before transport.
      const prior = await scope.settlementPort.query(identity);
      if (prior.state !== "unknown") throw new Error("Judge child invocation is already settled.");
      const deadline = modelExecutionDeadline(context);
      started = true;
      let iterator: AsyncIterator<import("../model/index.js").CanonicalModelEvent> | undefined;
      let primary: unknown;
      let failed = false;
      try {
        deadline.signal?.throwIfAborted();
        iterator = model.stream(prepared.request, {
          signal: deadline.signal,
          onTransportAccounting(attempts: readonly ModelAttemptAccounting[]) {
            const next = invocationAccounting(identity.invocationId, [...attempts]);
            if (new Set(attempts.map(attempt => attempt.attemptId)).size !== attempts.length
              || attempts.some(attempt => !attempt.attemptId.trim())) throw new Error("Judge transport contains invalid attempt identities.");
            if (facts) {
              if (!sameModelInvocationAccounting(facts, next)) {
                factsError = new Error("Judge transport accounting callbacks conflict.");
                throw factsError;
              }
              return;
            }
            facts = structuredClone(next);
            try {
              for (const attempt of facts.attempts) scope.observeAttempt(structuredClone(attempt), context);
            } catch (error) {
              factsError = error;
              logCaughtError("cli/ProjectModelRuntimeBundle.judge.observe", error, "error", () => identity);
              throw error;
            }
          },
        })[Symbol.asyncIterator]();
        while (true) {
          const next = await iterator.next();
          if (next.done) break;
          yield next.value;
        }
      } catch (error) {
        primary = error; failed = true;
        logCaughtError("cli/ProjectModelRuntimeBundle.judge.stream", error, context.abortSignal?.aborted ? "debug" : "warn", () => identity);
      } finally {
        try {
          let next = await iterator?.return?.();
          while (next && !next.done) next = await iterator!.next();
        } catch (error) {
          logCaughtError("cli/ProjectModelRuntimeBundle.judge.drain", error, "warn", () => identity);
          primary = failed ? new AggregateError([primary, error], "Judge stream and drain failed.", { cause: primary }) : error;
          failed = true;
        } finally { drained = true; deadline.dispose(); }
        if (failed) throw primary;
      }
    },
    async settleInvocation({ prepared, context: execution }) {
      validate(execution, prepared);
      if (!started || !drained) throw new Error("Judge settlement requires actual transport drain.");
      if (factsError) throw factsError;
      settlement ??= confirm().catch(error => {
        logCaughtError("cli/ProjectModelRuntimeBundle.judge.settle", error, "error", () => identity);
        throw error;
      }).finally(() => { closed = true; });
      return settlement;
    },
  };
}

const MODEL_CONTRACT_VERSION = "1";
const MODEL_METHODS = ["stream", "complete", "getCapabilities", "getMultimodal", "getProviderProtocol", "getProviderBaseUrl"] as const;
const REGISTRY_METHODS = ["register", "replace", "unregister", "acquire", "stream", "complete", "getCapabilities", "getMultimodal",
  "getProviderProtocol", "getProviderBaseUrl", "getProviderGeneration", "getSupportedUsageModes", "dispose"] as const;

function assertModelMethods(value: ModelRuntime | ModelInvocationProvider, contract: string): void {
  for (const method of MODEL_METHODS) {
    if (typeof value?.[method] !== "function") throw new TypeError(`${contract} is missing ${method}.`);
  }
  if (contract === "ModelInvocationProvider" && "dispose" in value && value.dispose !== undefined && typeof value.dispose !== "function") {
    throw new TypeError(`${contract} has an invalid optional dispose method.`);
  }
}

function modelRecord(scopeId: string, instanceId: string, implementationId: string, borrowed: boolean,
  hasObservationSink = false): ModuleAssemblyRecord {
  const observation = {
    tracking: hasObservationSink ? "runtime-record" as const : "incomplete" as const,
    producer: "RouterUsageObserver",
    entities: ["model.attempt"],
    queryScope: "project-generation model selection; session/invocation/attempt identity is attached by RouterRuntime",
    gaps: hasObservationSink
      ? "Provider attempts are projected through the native RouterUsageObserver into the supplied shared sink; custom usage observers and process-local retention remain outside this record."
      : "The shared RuntimeObservation sink is optional; provider attempts are only queryable when the native RouterUsageObserver is installed with the host sink and trusted project scope.",
  };
  return {
    moduleId: "M12", instanceId, contract: borrowed ? "ModelRuntime" : "ModelInvocationProvider",
    contractVersion: MODEL_CONTRACT_VERSION, implementationId, scope: { kind: "project", id: scopeId }, instancePolicy: "parallel",
    provides: [{ port: borrowed ? "model-runtime" : "model-invocation", version: MODEL_CONTRACT_VERSION, methods: [...MODEL_METHODS], capabilities: [] }],
    requires: borrowed ? [] : [{ providerId: "model:registry", port: "model-registry", version: MODEL_CONTRACT_VERSION, methods: ["register", "acquire", "dispose"] }],
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    owner: borrowed ? "modelFactory caller" : "ProjectModelRuntimeBundle / ModelInvocationProviderRegistry",
    state: [{ entity: instanceId, field: "route/leases", kind: "ephemeral", source: borrowed ? "Caller-selected ModelRuntime" : "Original provider registry",
      revision: borrowed ? "Caller-owned; generation capability not inferred" : "Registry-assigned generation", persistenceOwner: "none; Context/Transcript and M13 retain their original owners" }],
    lifecycle: {
      activate: borrowed ? "Invoke selected modelFactory; returned runtime remains borrowed." : "Create selected provider then register the validated route.",
      ready: "Required methods validated before publication; no network readiness inferred.",
      stopAccepting: borrowed ? "Caller owns admission and cancellation." : "Original registry disposal seals route acquisition.",
      drain: borrowed ? "Caller owns actual drain; no release capability inferred." : "Original registry awaits active and retired route leases.",
      dispose: borrowed ? "Never dispose borrowed runtime here." : "Registry owns registered providers; optional provider dispose does not certify external release.",
      rollback: borrowed ? "Caller retains the borrowed runtime on validation failure; bundle only releases its own empty registry."
        : "Factory owns partial resources until return; bundle releases returned unregistered providers in reverse order, then original registry.",
    },
    observation,
  };
}

function registryRecord(scopeId: string, hasObservationSink = false): ModuleAssemblyRecord {
  return {
    ...modelRecord(scopeId, "model:registry", "ModelInvocationProviderRegistry", false, hasObservationSink),
    contract: "ModelInvocationProviderRegistry",
    requires: [],
    provides: [{ port: "model-registry", version: MODEL_CONTRACT_VERSION, methods: [...REGISTRY_METHODS], capabilities: [] }],
    state: [{ entity: "model.provider-registry", field: "routes/generations/leases", kind: "authority", source: "Original ModelInvocationProviderRegistry",
      revision: "Registry-assigned generation", persistenceOwner: "none; process-local route ownership only" }],
    lifecycle: {
      activate: "Construct the original process-local provider registry after host selection validation.",
      ready: "Synchronous construction; provider registration is validated separately.",
      stopAccepting: "Original registry dispose seals new route acquisition.",
      drain: "Original registry awaits active and retired route leases.",
      dispose: "Original registry disposes its registered providers; borrowed model runtime remains caller-owned.",
      rollback: "Original registry releases registered providers; bundle owns only returned unregistered providers.",
    },
  };
}

export function projectModelAssemblyRecords(options: ProjectModelRuntimeBundleOptions, scopeId: string): readonly ModuleAssemblyRecord[] {
  const hasObservationSink = hasTrustedEntityObservation(options);
  const registry = registryRecord(scopeId, hasObservationSink);
  const factoryRecord = (borrowed: boolean): ModuleAssemblyRecord => ({
    ...modelRecord(scopeId, borrowed ? "model:runtime-factory" : "model:provider-factory", borrowed ? "caller-supplied:ModelRuntimeFactory" : "caller-supplied:ModelInvocationProviderFactory", borrowed, hasObservationSink),
    contract: borrowed ? "(PilotConfigSnapshot) => ModelRuntime" : "(PilotConfigSnapshot) => readonly ModelInvocationProvider[]",
    requires: [],
    owner: "Caller supplies factory; ProjectModelRuntimeBundle owns selection only",
    provides: [{ port: "model-factory", version: MODEL_CONTRACT_VERSION, methods: ["call"], capabilities: [] }],
    state: [{ entity: "model.factory", field: "selection", kind: "ephemeral", source: "Host-selected factory and configuration snapshot",
      revision: "This bundle instance", persistenceOwner: "Caller owns factory internals; no persistent state declared" }],
    lifecycle: {
      ...modelRecord(scopeId, "unused", "factory", borrowed, hasObservationSink).lifecycle,
      activate: "Invoke the selected caller-supplied factory once with the original configuration snapshot.",
      ready: "Validate returned methods and route identities before publication; factory internals are undeclared.",
    },
  });
  if (options.modelInvocationProviderFactory) {
    if (typeof options.modelInvocationProviderFactory !== "function") throw new TypeError("modelInvocationProviderFactory must be a function.");
    return validateModuleAssembly([registry, factoryRecord(false)]);
  }
  if (options.modelFactory) {
    if (typeof options.modelFactory !== "function") throw new TypeError("modelFactory must be a function.");
    return validateModuleAssembly([registry, factoryRecord(true)]);
  }
  return validateModuleAssembly([registry, ...Object.values(options.snapshot.config.model.providers).map(provider => {
    if (typeof provider.id !== "string" || !provider.id.trim()) throw new TypeError("Native model provider requires a non-empty route id.");
    return modelRecord(scopeId, `model:provider:${provider.id}`, "createNativeModelInvocationProvider", false, hasObservationSink);
  })]);
}

function hasTrustedEntityObservation(options: ProjectModelRuntimeBundleOptions): boolean {
  return typeof options.entityObservationSink?.emit === "function"
    && typeof options.entityObservationScope?.projectId === "string"
    && options.entityObservationScope.projectId.trim().length > 0;
}

function providerAssemblyRecords(providers: readonly ModelInvocationProvider[], scopeId: string, hasObservationSink = false): readonly ModuleAssemblyRecord[] {
  return validateModuleAssembly([registryRecord(scopeId, hasObservationSink), ...providers.map(provider => {
    assertModelMethods(provider, "ModelInvocationProvider");
    if (typeof provider.providerId !== "string" || !provider.providerId.trim()) throw new TypeError("ModelInvocationProvider requires a non-empty route id.");
    return modelRecord(scopeId, `model:provider:${provider.providerId}`, "host-selected:ModelInvocationProvider", false, hasObservationSink);
  })]);
}
