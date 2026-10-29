import { logCaughtError } from "../composition/catchLogging.js";
import type { AgentEventEmitter } from "../agent/protocol/events.js";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../composition/moduleAssembly.js";
import { createDeterministicElicitationAnswerer } from "../agent/modules/interaction/index.js";
import { CommandHookExecutor } from "../extension/hooks/execution/CommandHookExecutor.js";
import { HttpHookExecutor } from "../extension/hooks/execution/HttpHookExecutor.js";
import { HookRuntime } from "../extension/hooks/execution/HookRuntime.js";
import type { CallbackHookHandler } from "../extension/hooks/execution/CallbackHookExecutor.js";
import { HookExecutionEventBus } from "../extension/hooks/events/HookExecutionEventBus.js";
import { isPilotDeckHookEvent, type PilotDeckHookEvent } from "../extension/hooks/protocol/events.js";
import type { PilotDeckHooksSettings } from "../extension/hooks/protocol/settings.js";
import { GatewayElicitationChannel } from "../gateway/elicitation/GatewayElicitationChannel.js";
import type { GatewayElicitationBus } from "../gateway/elicitation/GatewayElicitationBus.js";
import type { GatewayUserDialogBus } from "../gateway/user-dialog/GatewayUserDialogBus.js";
import {
  GATEWAY_PERMISSION_CALLBACK_NAME,
  createGatewayPermissionHook,
} from "../gateway/permission/createGatewayPermissionHook.js";
import type { GatewayPermissionBus } from "../gateway/permission/GatewayPermissionBus.js";
import type { GatewayEvent } from "../gateway/protocol/types.js";
import {
  createDefaultInteractionPolicy,
  createProfiledPermissionDecisionPort,
  createStaticInteractionDeadlinePolicy,
  type InteractionDeadlinePolicy,
  type InteractionPolicy,
  type InteractionProfile,
  type InteractionReconnectPort,
} from "../interaction/index.js";
import { LifecycleRuntime } from "../lifecycle/index.js";
import { PermissionRuntime, type PermissionDecisionPort, type PermissionRule } from "../permission/index.js";
import {
  createElicitationChannelFromAnswerer,
  type PilotDeckFileUpdateNotifier,
  type PilotDeckElicitationChannel,
  type ShellPort,
} from "../tool/index.js";

/** Narrow Gateway surface consumed by session interaction composition. */
export type GatewaySessionInteractionFacade = Readonly<{
  permissionBus: GatewayPermissionBus;
  elicitationBus: GatewayElicitationBus;
  userDialogBus?: GatewayUserDialogBus;
  interactionReconnect: InteractionReconnectPort;
  emit(event: GatewayEvent): boolean;
  registerAsyncHook?(input: {
    hookName: string;
    hookEvent: string;
    invocationId: string;
    timeoutMs?: number;
    includeHookEvents: boolean;
  }): void;
  registerConfigChangeHandler?(handler: (payload: {
    changedPaths: string[];
    changeClasses: string[];
  }) => void): () => void;
  registerSessionHookHandler?(handler: (
    event: PilotDeckHookEvent,
    payload: Record<string, unknown>,
  ) => void): () => void;
}>;

/** Scope owner for interaction registrations and the shared hook lifecycle. */
export type SessionInteractionScope = {
  own(dispose: () => void | Promise<void>): unknown;
};

export type SessionInteractionBundleOptions = {
  networkFetch?: typeof fetch;
  hookCwd?: string;
  sessionKey: string;
  profile: InteractionProfile;
  canPrompt: boolean;
  /** The live allow array shared with PermissionContext for this session. */
  permissionRules: PermissionRule[];
  hookSettings: PilotDeckHooksSettings;
  sdkHooks?: {
    url: string;
    headers?: Record<string, string>;
    events: Partial<Record<string, Array<{ matcher?: string; timeout?: number }>>>;
  };
  includeHookEvents?: boolean;
  shell: ShellPort;
  projectRoot: string;
  permissionTimeoutMs?: number;
  questionTimeoutMs?: number;
  eventEmitter?: AgentEventEmitter;
  gateway?: GatewaySessionInteractionFacade;
};

/**
 * Composes session-scoped interaction providers without taking ownership of
 * Gateway pending entries, reconnect state, permission rule storage, or
 * durable interaction audit. Those state owners remain unchanged.
 */
export class SessionInteractionBundle {
  readonly hasGatewayPermissionAnswerer: boolean;
  readonly moduleAssemblyRecords: readonly ModuleAssemblyRecord[];
  readonly policy: InteractionPolicy;
  readonly deadlinePolicy: InteractionDeadlinePolicy;
  readonly permission: PermissionDecisionPort;
  readonly lifecycle: LifecycleRuntime;
  readonly elicitation?: PilotDeckElicitationChannel;
  readonly fileUpdateNotifier?: PilotDeckFileUpdateNotifier;
  readonly ownedElicitation: boolean;
  readonly interactionReconnect?: InteractionReconnectPort;

  private readonly hookRuntime: HookRuntime;
  private readonly hookEventBus: HookExecutionEventBus;
  private readonly configChangeLifecycle?: LifecycleRuntime;
  private readonly fileChangedLifecycle?: LifecycleRuntime;
  private readonly gatewayPermissionCallback?: CallbackHookHandler;
  private attached = false;

  constructor(private readonly options: SessionInteractionBundleOptions) {
    const interactionRecords = interactionAssemblyRecords(options);
    this.policy = createDefaultInteractionPolicy();
    this.deadlinePolicy = createStaticInteractionDeadlinePolicy({
      permissionTimeoutMs: options.permissionTimeoutMs,
      questionTimeoutMs: options.questionTimeoutMs,
    });

    const hasGatewayPermissionAnswerer = Boolean(
      options.gateway
      && options.profile.permissionProvider === "gateway"
      && options.canPrompt,
    );
    this.hasGatewayPermissionAnswerer = hasGatewayPermissionAnswerer;
    this.permission = createProfiledPermissionDecisionPort(new PermissionRuntime(), {
      policy: this.policy,
      mode: options.profile.policyMode,
      hasAnswerer: hasGatewayPermissionAnswerer,
      canPrompt: options.canPrompt,
    });

    const sdkHookSettings = createSdkHookSettings(options.sdkHooks);
    const {
      ConfigChange: sdkConfigChangeHooks,
      FileChanged: sdkFileChangedHooks,
      ...sdkAgentLoopHookSettings
    } = sdkHookSettings;
    const mergedHookSettings = mergeHookSettings(options.hookSettings, sdkAgentLoopHookSettings);
    const hookSettings: PilotDeckHooksSettings = hasGatewayPermissionAnswerer
      ? {
          ...mergedHookSettings,
          PermissionRequest: [
            ...(mergedHookSettings.PermissionRequest ?? []),
            { hooks: [{ type: "callback", name: GATEWAY_PERMISSION_CALLBACK_NAME }] },
          ],
        }
      : mergedHookSettings;
    this.moduleAssemblyRecords = validateModuleAssembly([...interactionRecords, ...hookAssemblyRecords(options.sessionKey, {
      configChange: Boolean(sdkConfigChangeHooks?.length),
      fileChanged: Boolean(sdkFileChangedHooks?.length),
    })]);
    const hookEventBus = new HookExecutionEventBus();
    this.hookEventBus = hookEventBus;
    const gatewayAsyncHookRegistration = options.gateway?.registerAsyncHook;
    const registerAsyncHook = gatewayAsyncHookRegistration && options.sdkHooks
      ? (registration: {
          hookName: string;
          hookEvent: PilotDeckHookEvent;
          invocationId: string;
          timeoutMs?: number;
        }) => gatewayAsyncHookRegistration({
          ...registration,
          includeHookEvents: options.includeHookEvents === true,
        })
      : undefined;
    this.hookRuntime = new HookRuntime(
      hookSettings,
      new CommandHookExecutor(options.shell, options.hookCwd),
      hookEventBus,
      undefined,
      undefined,
      new HttpHookExecutor(options.networkFetch),
      undefined,
      undefined,
      registerAsyncHook,
    );
    this.lifecycle = new LifecycleRuntime(this.hookRuntime);
    this.configChangeLifecycle = sdkConfigChangeHooks?.length
      ? new LifecycleRuntime(new HookRuntime(
          { ConfigChange: sdkConfigChangeHooks },
          new CommandHookExecutor(options.shell, options.hookCwd),
          hookEventBus,
          undefined,
          undefined,
          new HttpHookExecutor(options.networkFetch),
        ))
      : undefined;
    this.fileChangedLifecycle = sdkFileChangedHooks?.length
      ? new LifecycleRuntime(new HookRuntime(
          { FileChanged: sdkFileChangedHooks },
          new CommandHookExecutor(options.shell, options.hookCwd),
          hookEventBus,
          undefined,
          undefined,
          new HttpHookExecutor(options.networkFetch),
          undefined,
          undefined,
          registerAsyncHook,
        ))
      : undefined;
    if (this.fileChangedLifecycle) {
      this.fileUpdateNotifier = {
        didSave: async (update) => {
          await this.fileChangedLifecycle!.dispatch({
            event: "FileChanged",
            baseInput: {
              sessionId: options.sessionKey,
              transcriptPath: "",
              cwd: options.projectRoot,
            },
            payload: {
              filePath: update.relativePath,
              absolutePath: update.absolutePath,
              root: update.root,
              changeType: update.previousContent === null ? "created" : "updated",
            },
            matchQuery: update.relativePath,
          }).catch((caughtError: unknown) => { logCaughtError("cli/SessionInteractionBundle.SessionInteractionBundle:204", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: options?.sessionKey }));});
        },
      };
    }

    if (options.gateway && hasGatewayPermissionAnswerer) {
      this.gatewayPermissionCallback = createGatewayPermissionHook({
        sessionKey: options.sessionKey,
        bus: options.gateway.permissionBus,
        emit: (event) => options.gateway!.emit(event),
        permissionRules: options.permissionRules,
        deadlinePolicy: this.deadlinePolicy,
        policy: this.policy,
        policyMode: options.profile.policyMode,
        canPrompt: options.canPrompt,
      });
    }

    if (options.profile.questionProvider === "deterministic") {
      this.elicitation = createElicitationChannelFromAnswerer(createDeterministicElicitationAnswerer(), {
        policy: this.policy,
        policyMode: options.profile.policyMode,
        canPrompt: options.canPrompt,
      });
    } else if (options.profile.questionProvider === "gateway" && options.gateway) {
      this.elicitation = new GatewayElicitationChannel({
        sessionKey: options.sessionKey,
        bus: options.gateway.elicitationBus,
        emit: (event) => options.gateway!.emit(event),
        dispatchHook: (hookEvent, payload) => {
          this.lifecycle.dispatch({
            event: hookEvent as PilotDeckHookEvent,
            baseInput: { sessionId: options.sessionKey, transcriptPath: "", cwd: options.projectRoot },
            payload,
            matchQuery: hookEvent,
          }).catch((caughtError: unknown) => { logCaughtError("cli/SessionInteractionBundle.SessionInteractionBundle:248", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: options?.sessionKey }));});
        },
        emitAgentEvent: (_type, payload) => {
          options.eventEmitter?.({
            type: "elicitation_requested",
            sessionId: options.sessionKey,
            turnId: "",
            requestId: payload.requestId,
            toolName: payload.toolName,
          });
        },
        deadlinePolicy: this.deadlinePolicy,
        policy: this.policy,
        policyMode: options.profile.policyMode,
        canPrompt: options.canPrompt,
      });
    }
    this.ownedElicitation = this.elicitation !== undefined;
    if (options.gateway && (options.profile.questionProvider === "gateway" || hasGatewayPermissionAnswerer)) {
      this.interactionReconnect = options.gateway.interactionReconnect;
    }
  }

  /**
   * Registers the optional Gateway permission callback at the exact Agent
   * scope. A failing scope ownership operation immediately rolls registration
   * back, leaving no callback able to create future Gateway pending entries.
   */
  attach(scope: SessionInteractionScope, onRollback?: (drain: Promise<void>) => void): void {
    if (this.attached) {
      throw new Error("SessionInteractionBundle is already attached.");
    }
    const disposers: Array<() => void | Promise<void>> = [];
    let disposal: Promise<void> | undefined;
    const dispose = (): Promise<void> => {
      if (disposal) return disposal;
      const cleanup: Promise<unknown>[] = [];
      for (const unregister of [...disposers].reverse()) {
        try {
          cleanup.push(Promise.resolve(unregister()));
        } catch (error) {
          logCaughtError("cli/SessionInteractionBundle.SessionInteractionBundle.attach.dispose:293", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));
          cleanup.push(Promise.reject(error));
        }
      }
      for (const lifecycle of [this.lifecycle, this.configChangeLifecycle, this.fileChangedLifecycle]) {
        if (!lifecycle) continue;
        try {
          cleanup.push(Promise.resolve(lifecycle.dispose()));
        } catch (error) {
          logCaughtError("cli/SessionInteractionBundle.SessionInteractionBundle.attach.dispose:301", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));
          cleanup.push(Promise.reject(error));
        }
      }
      disposal = Promise.allSettled(cleanup).then((results) => { for (const result of results) if (result.status === "rejected") logCaughtError("cli/SessionInteractionBundle.ts.settle:308", result.reason); return results; }).then((results) => {
        this.hookEventBus.dispose();
        const failures = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
        if (failures.length) throw new AggregateError(failures.map((result) => result.reason), "Failed to drain session hooks.");
      });
      return disposal;
    };
    try {
      if (this.gatewayPermissionCallback) {
        const registration = this.hookRuntime.getCallbackExecutor().register(
          GATEWAY_PERMISSION_CALLBACK_NAME,
          this.gatewayPermissionCallback,
        );
        disposers.push(() => registration.dispose());
      }
      if (this.configChangeLifecycle && this.options.gateway?.registerConfigChangeHandler) {
        disposers.push(this.options.gateway.registerConfigChangeHandler((payload) => {
          void this.configChangeLifecycle!.dispatch({
            event: "ConfigChange",
            baseInput: {
              sessionId: this.options.sessionKey,
              transcriptPath: "",
              cwd: this.options.projectRoot,
            },
            payload,
            matchQuery: "ConfigChange",
          }).catch((caughtError: unknown) => { logCaughtError("cli/SessionInteractionBundle.SessionInteractionBundle.attach:322", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));});
        }));
      }
      if (this.options.gateway?.registerSessionHookHandler) {
        disposers.push(this.options.gateway.registerSessionHookHandler((event, payload) => {
          void this.lifecycle.dispatch({
            event,
            baseInput: {
              sessionId: this.options.sessionKey,
              transcriptPath: "",
              cwd: this.options.projectRoot,
            },
            payload,
            matchQuery: event,
          }).catch((caughtError: unknown) => { logCaughtError("cli/SessionInteractionBundle.SessionInteractionBundle.attach:336", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));});
        }));
      }
      scope.own(dispose);
      this.attached = true;
    } catch (error) {
      logCaughtError("cli/SessionInteractionBundle.SessionInteractionBundle.attach:350", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));
      const rollback = dispose();
      onRollback?.(rollback);
      void rollback.catch((cleanupError: unknown) => {
        logCaughtError("cli/SessionInteractionBundle.SessionInteractionBundle.attach:351", cleanupError, () => cleanupError instanceof Error && (cleanupError.name === "AbortError" || cleanupError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));

      });
      throw error;
    }
  }
}

function hookAssemblyRecords(
  sessionKey: string,
  selected: { configChange: boolean; fileChanged: boolean },
): ModuleAssemblyRecord[] {
  const busId = "session-hooks:event-bus";
  const base = {
    // These versions describe host assembly contracts, not peer negotiation.
    contractVersion: "1", scope: { kind: "session" as const, id: sessionKey },
    instancePolicy: "single" as const, requiredCapabilities: [], optionalCapabilities: [],
    safetyCapabilities: [], alternatives: [], owner: "SessionInteractionBundle",
    observation: {
      tracking: "incomplete" as const, producer: "HookExecutionEventBus", entities: ["hook.execution"],
      queryScope: "session-local subscription", gaps: "Live events only; no durable history or complete query.",
    },
  };
  const records: ModuleAssemblyRecord[] = [{
    ...base, moduleId: "hook-event-bus", instanceId: busId,
    contract: "host.hook-event-bus", implementationId: "HookExecutionEventBus",
    provides: [{ port: "hook-events", version: "1", methods: ["emit", "subscribe"], capabilities: ["shared-events"] }],
    requires: [],
    state: [{ entity: "hook.events", field: "subscriptions", kind: "ephemeral", source: "caller subscriptions", revision: "live", persistenceOwner: "none" }],
    lifecycle: {
      activate: "Construct before hook runtimes.", ready: "Synchronous construction.",
      stopAccepting: "Unregister Gateway handlers and callback before runtime drains.",
      drain: "Await every borrowing HookRuntime through the scope cleanup effect.",
      dispose: "SessionInteractionBundle disposes bus after all runtime drains settle.",
      rollback: "Failed scope attachment starts the same cleanup effect.",
    },
  }];
  for (const role of ["main", ...(selected.configChange ? ["config-change"] : []), ...(selected.fileChanged ? ["file-changed"] : [])]) {
    records.push({
      ...base, moduleId: `session-hooks:${role}`, instanceId: `session-hooks:${role}`,
      contract: "host.hook-runtime", implementationId: "HookRuntime",
      provides: [{ port: "hook-runtime", version: "1", methods: ["run", "dispose"], capabilities: [] }],
      requires: [{ providerId: busId, port: "hook-events", version: "1", methods: ["emit", "subscribe"] }],
      state: [{ entity: `hook.runtime:${role}`, field: "inFlight", kind: "ephemeral", source: "admitted hook runs", revision: "runtime-local", persistenceOwner: "none" }],
      lifecycle: {
        activate: "Construct with the borrowed shared bus.", ready: "Synchronous HookRuntime construction.",
        stopAccepting: "dispose seals HookRuntime admission synchronously.",
        drain: "Await admitted runs and async callbacks before clearing registrations.",
        dispose: "Release owned hook registries; shared bus remains owned by composition.",
        rollback: "Scope attachment failure disposes every selected runtime, then the bus.",
      },
    });
  }
  return records;
}

function interactionAssemblyRecords(options: SessionInteractionBundleOptions): readonly ModuleAssemblyRecord[] {
  const gatewayPermission = Boolean(options.gateway && options.profile.permissionProvider === "gateway" && options.canPrompt);
  const gatewayQuestion = Boolean(options.gateway && options.profile.questionProvider === "gateway");
  const gatewayMethods = {
    "gateway-emitter": { value: options.gateway, methods: ["emit"] },
    "gateway-permission-bus": { value: options.gateway?.permissionBus, methods: ["register", "hasPending"] },
    "gateway-question-bus": { value: options.gateway?.elicitationBus, methods: ["register", "hasPending"] },
    "interaction-reconnect": { value: options.gateway?.interactionReconnect,
      methods: ["reconnect", "register", "snapshot", "isCurrent", "disconnect", "currentBinding", "disposeOwner", "dispose"] },
  };
  const borrowedIds = options.gateway && (gatewayPermission || gatewayQuestion)
    ? ["gateway-emitter", "interaction-reconnect", ...(gatewayPermission ? ["gateway-permission-bus"] : []), ...(gatewayQuestion ? ["gateway-question-bus"] : [])] : [];
  for (const id of borrowedIds) {
    const selection = gatewayMethods[id as keyof typeof gatewayMethods];
    for (const method of selection.methods) {
      if (typeof (selection.value as unknown as Record<string, unknown> | undefined)?.[method] !== "function") {
        throw new TypeError(`Selected interaction dependency ${id} is missing ${method}.`);
      }
    }
  }
  // These are the local host Port contracts, independent of Gateway wire versions.
  return validateModuleAssembly([
    { id: "permission", implementation: "createProfiledPermissionDecisionPort/PermissionRuntime", methods: ["decide"], entities: ["permission.decision"] },
    { id: "interaction-policy", implementation: "createDefaultInteractionPolicy", methods: ["decide"], entities: [] },
    { id: "interaction-deadline", implementation: "createStaticInteractionDeadlinePolicy", methods: ["resolve"], entities: [] },
    ...(options.profile.questionProvider === "deterministic" || (options.profile.questionProvider === "gateway" && options.gateway) ? [{ id: "interaction-question",
      implementation: options.profile.questionProvider === "gateway" ? "GatewayElicitationChannel" : "createElicitationChannelFromAnswerer/createDeterministicElicitationAnswerer",
      methods: ["askUser", "dispose"], entities: ["interaction.question"] }] : []),
    ...borrowedIds.map(id => ({ id, implementation: id === "interaction-reconnect" ? "Gateway selected InteractionReconnectPort" : `Gateway selected ${id}`,
      methods: gatewayMethods[id as keyof typeof gatewayMethods].methods, entities: [] })),
  ].map(selection => ({
    moduleId: selection.id, instanceId: selection.id, contract: `host.${selection.id}`, contractVersion: "1",
    implementationId: selection.implementation, scope: { kind: "session" as const, id: options.sessionKey }, instancePolicy: "single" as const,
    provides: [{ port: selection.id, version: "1", methods: selection.methods, capabilities: [] }],
    requires: selection.id === "permission" || selection.id === "interaction-question" ? [
      { providerId: "interaction-policy", port: "interaction-policy", version: "1", methods: ["decide"] },
      ...(selection.id === "interaction-question" && options.profile.questionProvider === "gateway"
        ? [{ providerId: "interaction-deadline", port: "interaction-deadline", version: "1", methods: ["resolve"] }] : []),
      ...((selection.id === "permission" && gatewayPermission) || (selection.id === "interaction-question" && gatewayQuestion)
        ? ["gateway-emitter", "interaction-reconnect", selection.id === "permission" ? "gateway-permission-bus" : "gateway-question-bus"]
          .map(id => ({ providerId: id, port: id, version: "1", methods: gatewayMethods[id as keyof typeof gatewayMethods].methods })) : []),
    ] : [],
    requiredCapabilities: [], optionalCapabilities: selection.id === "permission" && !options.gateway ? [{
      providerId: "gateway-emitter", port: "gateway-emitter", capability: "answerer", defaultBehavior: "Fail closed for approval; no Gateway question provider is created.",
    }] : [], safetyCapabilities: [], alternatives: [], owner: borrowedIds.includes(selection.id) ? "Gateway owner; borrowed by SessionInteractionBundle" : "SessionInteractionBundle",
    state: [{ entity: selection.id, field: "binding", kind: "ephemeral" as const, source: "host-selected profile and session rules",
      revision: "session binding", persistenceOwner: "session.transcript for durable decisions/questions; host for rules" }],
    lifecycle: { activate: "Construct the selected local Port after validating this record.", ready: "Synchronous policy binding; question gateway is borrowed.",
      stopAccepting: "Session scope closes tool admission before releasing interaction providers.", drain: "Session waits admitted tool/question operations and hook cleanup.",
      dispose: "Owned question channel is disposed by Agent scope; policies own no external resources.", rollback: "Failed session composition releases its original resource lease." },
    observation: { tracking: "runtime-record" as const, producer: "durablePermissionAudit/durableElicitationChannel", entities: selection.entities,
      queryScope: "Bound session shared sink plus original transcript source.", gaps: "No fabricated past decisions; no business effect receipt. Pure policies have no independent entity." },
  })));
}

function createSdkHookSettings(
  config: SessionInteractionBundleOptions["sdkHooks"],
): PilotDeckHooksSettings {
  if (!config) return {};
  const settings: PilotDeckHooksSettings = {};
  for (const [event, matchers] of Object.entries(config.events)) {
    if (!isPilotDeckHookEvent(event)) continue;
    settings[event] = (matchers ?? []).map((matcher, index) => ({
      ...(matcher.matcher ? { matcher: matcher.matcher } : {}),
      hooks: [{
        type: "http" as const,
        url: appendSdkHookSelector(config.url, event, index),
        ...(config.headers ? { headers: { ...config.headers } } : {}),
      }],
    }));
  }
  return settings;
}

function mergeHookSettings(base: PilotDeckHooksSettings, extra: PilotDeckHooksSettings): PilotDeckHooksSettings {
  const merged: PilotDeckHooksSettings = { ...base };
  for (const [event, matchers] of Object.entries(extra)) {
    const hookEvent = event as PilotDeckHookEvent;
    merged[hookEvent] = [...(base[hookEvent] ?? []), ...(matchers ?? [])];
  }
  return merged;
}

function appendSdkHookSelector(url: string, event: string, matcher: number): string {
  const endpoint = new URL(url);
  endpoint.searchParams.set("event", event);
  endpoint.searchParams.set("matcher", String(matcher));
  return endpoint.toString();
}
