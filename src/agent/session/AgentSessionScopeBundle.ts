import type { AgentContextRuntime } from "../../context/ContextRuntime.js";
import { createDefaultInteractionPolicy, createNativeInteractionReconnectPort } from "../../interaction/index.js";
import { PermissionRuntime } from "../../permission/index.js";
import { ConcurrentToolScheduler, ToolRuntime } from "../../tool/index.js";
import type { PilotDeckElicitationChannel } from "../../tool/elicitation/PilotDeckElicitationChannel.js";
import type { AgentEventEmitter } from "../protocol/events.js";
import type { AgentRuntimeDependencies } from "../runtime/AgentRuntimeDependencies.js";
import { AgentRuntimeScope } from "../scope/AgentRuntimeScope.js";
import { createSidecarSubagentProvider } from "../sub/SubagentProvider.js";
import { SubagentProviderRegistry } from "../sub/SubagentProviderRegistry.js";
import type { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
import { sessionModuleAssembly } from "../../session/storage/SessionModuleAssembly.js";
import type { ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";

/** Native session inputs before ToolRuntime and scope defaults are composed. */
export type AgentSessionScopeBundleDependencies = Omit<AgentRuntimeDependencies, "tools"> & {
  tools: Partial<AgentRuntimeDependencies["tools"]> & Pick<AgentRuntimeDependencies["tools"], "registry">;
};

export type AgentSessionScopeBundleOptions = {
  observation?: RuntimeObservation;
  sessionId: string;
  dependencies: AgentSessionScopeBundleDependencies;
  context?: AgentContextRuntime;
  elicitation?: PilotDeckElicitationChannel;
  eventEmitter?: AgentEventEmitter;
  ownedScope?: boolean;
  ownedToolRegistry?: boolean;
  /** Transfers an injected reconnect provider to the session scope. */
  ownedInteractionReconnect?: boolean;
};

export type AgentSessionScopeBundleResources = {
  moduleAssemblyRecords: readonly ModuleAssemblyRecord[];
  scope: AgentRuntimeScope;
  ownsScope: boolean;
  permission: NonNullable<AgentRuntimeDependencies["permission"]>;
  interactionPolicy: NonNullable<AgentRuntimeDependencies["interactionPolicy"]>;
  interactionDeadlinePolicy: AgentRuntimeDependencies["interactionDeadlinePolicy"];
  interactionReconnect: AgentRuntimeDependencies["interactionReconnect"];
  scheduler: NonNullable<AgentRuntimeDependencies["tools"]["scheduler"]>;
  subagentProvider: AgentRuntimeDependencies["subagentProvider"];
  subagentProviders: AgentRuntimeDependencies["subagentProviders"];
  ownedSubagentProvider: boolean;
};

/**
 * Composes the native service providers scoped to one AgentSession.
 *
 * It deliberately does not own Session persistence, durable event recording,
 * or AgentLoop construction. Those remain with AgentSessionRuntimeBundle and
 * createAgentSession respectively.
 */
export class AgentSessionScopeBundle {
  constructor(private readonly options: AgentSessionScopeBundleOptions) {}

  compose(): AgentSessionScopeBundleResources {
    const dependencies = this.options.dependencies;
    const registryMethods = ["list", "get", "isHidden", "getUnavailable", "listUnavailableEntries"];
    const lifecycle = { activate: "Select original session services before scope publication.", ready: "Validate actual structural methods before creating the scheduler.",
      stopAccepting: "Handle and scope own admission cutoff.", drain: "Await active tools before scope release.",
      dispose: "Scope releases only transferred services.", rollback: "Existing session rollback releases acquired scope." };
    const registry = sessionModuleAssembly({ moduleId: "session.tool-registry", scope: { kind: "session", id: this.options.sessionId },
      implementationId: "selected-tool-registry", owner: "AgentSessionScopeBundle", port: dependencies.tools.registry,
      requiredMethods: registryMethods, optionalMethods: ["register", "dispose"], lifecycle, entities: [],
      state: [{ entity: "tool.registry", field: "definitions", kind: "projection", source: "selected session catalogue",
        revision: "registry owner registration", persistenceOwner: "original tool composition" }] });
    const permission = dependencies.permission ?? new PermissionRuntime();
    const interactionPolicy = dependencies.interactionPolicy ?? createDefaultInteractionPolicy();
    const interactionDeadlinePolicy = dependencies.interactionDeadlinePolicy;
    const createsScope = dependencies.scope === undefined;
    const createsInteractionReconnect = dependencies.interactionReconnect === undefined && createsScope;
    const interactionReconnect = dependencies.interactionReconnect
      ?? (createsScope ? createNativeInteractionReconnectPort() : undefined);
    const selectedReconnect = dependencies.scope?.services.interactionReconnect ?? interactionReconnect;
    const reconnectRecord = selectedReconnect ? sessionModuleAssembly({
      moduleId: "session.interaction-reconnect", scope: { kind: "session", id: this.options.sessionId },
      implementationId: selectedReconnect === interactionReconnect && createsInteractionReconnect
        ? "createNativeInteractionReconnectPort" : "selected-interaction-reconnect-port",
      owner: "AgentSessionScopeBundle", port: selectedReconnect,
      requiredMethods: ["reconnect", "register", "snapshot", "isCurrent", "disconnect", "currentBinding", "disposeOwner", "dispose"],
      lifecycle: { ...lifecycle, dispose: createsScope
        && (createsInteractionReconnect || this.options.ownedInteractionReconnect === true)
        ? "Original session scope disposes the transferred reconnect provider."
        : "Original injected scope or caller retains provider disposal ownership." },
      entities: [], state: [{ entity: "interaction.reconnect", field: "pending-bindings", kind: "ephemeral",
        source: "selected reconnect provider", revision: "original connection generation/request identity",
        persistenceOwner: "original provider; native fallback is process_local" }],
    }) : undefined;

    const configuredSubagentProviders = dependencies.subagentProviders;
    const subagentProvider = dependencies.subagentProvider
      ?? configuredSubagentProviders?.list()[0]
      ?? (configuredSubagentProviders ? undefined : createSidecarSubagentProvider());
    const ownedSubagentProvider = dependencies.ownedSubagentProvider === true
      || (dependencies.subagentProvider === undefined
        && configuredSubagentProviders === undefined
        && createsScope);
    const subagentProviders = configuredSubagentProviders
      ?? (createsScope ? new SubagentProviderRegistry() : undefined);
    if (subagentProviders && configuredSubagentProviders === undefined && subagentProvider) {
      subagentProviders.register(subagentProvider.name, subagentProvider, {
        dispose: ownedSubagentProvider
          ? (provider) => provider.dispose?.()
          : () => undefined,
      });
    }

    const toolRuntime = new ToolRuntime(
      dependencies.tools.registry,
      permission,
      dependencies.lifecycle,
      this.options.eventEmitter,
      this.options.observation,
    );
    const runtimeRecord = sessionModuleAssembly({ moduleId: "session.tool-runtime", scope: { kind: "session", id: this.options.sessionId },
      implementationId: "ToolRuntime", owner: "AgentSessionScopeBundle", port: toolRuntime, requiredMethods: ["execute"],
      dependencies: [registry], requires: [{ providerId: registry.instanceId, port: registry.provides[0].port, version: "1", methods: registryMethods }],
      lifecycle, entities: ["tool.execution"], state: [{ entity: "tool.execution", field: "active-invocation", kind: "ephemeral",
        source: "original ToolRuntime", revision: "original operation/call", persistenceOwner: "business recorder owns durable effects" }] });
    const scheduler = dependencies.tools.scheduler
      ?? new ConcurrentToolScheduler(toolRuntime, dependencies.tools.registry);
    const scope = dependencies.scope ?? AgentRuntimeScope.createRoot({
      router: dependencies.router,
      permission,
      interactionPolicy,
      interactionDeadlinePolicy,
      interactionReconnect,
      toolRegistry: dependencies.tools.registry,
      toolScheduler: scheduler,
      toolRuntime,
      context: this.options.context,
      lifecycle: dependencies.lifecycle,
      promptContributions: dependencies.promptContributions?.registry,
      elicitation: this.options.elicitation,
      ...(subagentProvider ? { subagentProvider } : {}),
      subagentProviders,
    }, {
      name: `agent-session:${this.options.sessionId}`,
      ownedToolRegistry: this.options.ownedToolRegistry === true,
      ownedContext: dependencies.ownedContext === true,
      ownedPromptContributions: dependencies.promptContributions?.owned === true,
      ownedLifecycle: dependencies.ownedLifecycle === true,
      ownedElicitation: dependencies.ownedElicitation === true,
      // A fallback port is created for this session. Injected ports remain
      // caller-owned unless their ownership was explicitly transferred.
      ownedInteractionReconnect: this.options.ownedInteractionReconnect === true || createsInteractionReconnect,
      // The registry owns provider disposal; the lookup token must not do it
      // a second time during scope teardown.
      ownedSubagentProvider: false,
      ownedSubagentProviders: subagentProviders !== undefined
        && configuredSubagentProviders === undefined
        && createsScope,
    });

    return {
      moduleAssemblyRecords: Object.freeze([registry, runtimeRecord, ...(reconnectRecord ? [reconnectRecord] : [])]),
      scope,
      ownsScope: createsScope || this.options.ownedScope === true,
      permission,
      interactionPolicy,
      interactionDeadlinePolicy,
      interactionReconnect,
      scheduler,
      subagentProvider,
      subagentProviders,
      ownedSubagentProvider,
    };
  }
}
