import { parseLoopPluginConfig, parseLoopPluginState } from "../agent/loop/plugins/config.js";
import { readPreparedUsageModes } from "../agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { loadLoopPlugins, type LoopPluginDescriptor } from "../agent/loop/plugins/loader.js";
import {
  createSidecarPorts,
  type SidecarExecution,
  type SidecarExecutionFactory,
} from "../agent/modules/sidecar.js";
import {
  createHostPlanTodoPort,
  createPlanTodoResultObserver,
} from "../agent/modules/capability/index.js";
import { parseAgentLoopSeedStateProjection } from "../agent/modules/checkpoint/index.js";
import { createHostContextRuntime } from "../agent/modules/context/index.js";
import { createHostLifecycleRuntime } from "../agent/modules/lifecycle/index.js";
import { createHostAgentEventBridge } from "../agent/modules/events/index.js";
import { createHostPermissionDecisionPort } from "../agent/modules/permission/index.js";
import { createHostModelBudgetPort } from "../agent/modules/budget/index.js";
import { createHostTurnCallbacks } from "../agent/modules/turn/index.js";
import { resolveRuntimeContextSurface } from "../context/index.js";
import type {
  HostModuleCapabilities,
} from "../agent/modules/protocol.js";
import {
  readHostCapabilityModuleMethods,
  readHostBudgetModuleMethods,
  readHostContextModuleMethods,
  readHostEventModuleMethods,
  readHostLifecycleModuleMethods,
  readHostModelModuleMethods,
  readHostModelUsageMode,
  readHostPermissionModuleMethods,
  readHostTurnModuleMethods,
} from "../agent/modules/protocol.js";
import { AgentLoop } from "../agent/loop/AgentLoop.js";
import type { AgentLoopSavedSteer } from "../agent/loop/AgentLoopInput.js";
import { type ModelMetadataPort } from "../agent/loop/AgentTurnCapabilities.js";
import { createSidecarAgentTurnCapabilities } from "../agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentRuntimeConfig } from "../agent/runtime/AgentRuntimeConfig.js";
import { parseAgentRunMode } from "../agent/protocol/input.js";
import {
  DEFAULT_PERMISSION_MODE,
  createDefaultPermissionContext,
  isPermissionMode,
} from "../permission/index.js";
import type { PermissionRuleSet } from "../permission/index.js";
import type {
  CanonicalContentBlock,
  CanonicalMessage,
  CanonicalMessageMetadata,
  CanonicalThinkingConfig,
  CanonicalToolChoice,
} from "../model/index.js";
import type { AgentModelOverride } from "../agent/protocol/input.js";
import type { TimelinePosition } from "../model/protocol/timeline.js";
import type {
  PilotDeckToolDefinition,
  PilotDeckToolInputSchema,
  PilotDeckToolRuntimeCapability,
} from "../tool/index.js";

/** Host-neutral payload accepted by the default sidecar factory. */
export type SidecarAgentLoopPayload = {
  agent?: Record<string, unknown>;
  task?: Record<string, unknown>;
  messages?: unknown;
  savedSteer?: unknown;
  tools?: unknown;
  hostModules?: HostModuleCapabilities;
  interactionCapabilities?: { elicitationAvailable?: boolean };
  /** Host-owned context projection for a single execution. */
  contextOverride?: {
    systemPrompt?: unknown;
    messages?: unknown;
    metadata?: unknown;
    tools?: unknown;
  };
  permissionContext?: unknown;
  seedState?: unknown;
  /** Volatile host-owned state restored only for the current sidecar session. */
  executionContext?: unknown;
};

/**
 * Default sidecar factory. It maps a generic execute payload to AgentLoop
 * inputs; hosts with different state or module requirements can replace it
 * through `PILOTDECK_AGENT_LOOP_FACTORY`.
 */
export const createSidecarExecution: SidecarExecutionFactory = async ({ request, abortSignal, abortExecution, callModule }) => {
  const payload = asRecord(request.payload) ?? {};
  const agent = asRecord(payload.agent) ?? {};
  const task = asRecord(payload.task) ?? {};
  const contextOverride = asRecord(payload.contextOverride) ?? {};
  const executionContext = asRecord(payload.executionContext);
  const hostModules = asRecord(payload.hostModules);
  const interactionCapabilities = asRecord(payload.interactionCapabilities);
  const modelMethods = readHostModelModuleMethods(asRecord(hostModules?.model)?.methods);
  const modelUsageMode = readHostModelUsageMode(asRecord(hostModules?.model)?.usageMode);
  const preparedUsageModes = readPreparedUsageModes(asRecord(hostModules?.model)?.preparedUsageModes);
  const budgetMethods = readHostBudgetModuleMethods(asRecord(hostModules?.budget)?.methods);
  const turnMethods = readHostTurnModuleMethods(asRecord(hostModules?.turn)?.methods);
  const contextMethods = readHostContextModuleMethods(asRecord(hostModules?.context)?.methods);
  const lifecycleMethods = readHostLifecycleModuleMethods(asRecord(hostModules?.lifecycle)?.methods);
  const eventMethods = readHostEventModuleMethods(asRecord(hostModules?.event)?.methods);
  const capabilityMethods = readHostCapabilityModuleMethods(asRecord(hostModules?.capability)?.methods);
  const permissionMethods = readHostPermissionModuleMethods(asRecord(hostModules?.permission)?.methods);
  const hasOverrideMessages = Object.prototype.hasOwnProperty.call(contextOverride, "messages");
  const sessionId = String(request.sessionId ?? request.operationId);
  const turnId = String(request.turnId ?? request.operationId);
  const savedSteer = payload.savedSteer === undefined ? undefined : readSavedSteer(payload.savedSteer, sessionId);
  if (savedSteer?.length && hasOverrideMessages) {
    throw invalidSavedSteer("Saved Steer recovery requires the original entry mapping; contextOverride.messages replaces it.");
  }
  const cwd = String(agent.cwd ?? payload.cwd ?? process.cwd());
  const permissionContextInput = asRecord(payload.permissionContext) ?? {};
  const permissionMode = isPermissionMode(permissionContextInput.mode)
    ? permissionContextInput.mode
    : isPermissionMode(agent.permissionMode)
      ? agent.permissionMode
      : DEFAULT_PERMISSION_MODE;
  const canPrompt = permissionContextInput.canPrompt === true;
  const bypassAvailable = permissionContextInput.bypassAvailable === true;
  const runMode = parseAgentRunMode(agent.runMode ?? payload.runMode);
  const subagentModel = asSubagentModel(agent.subagentModel ?? payload.subagentModel);
  const requestMaxOutputTokens = agent.requestMaxOutputTokens;
  if (requestMaxOutputTokens !== undefined
    && (typeof requestMaxOutputTokens !== "number" || !Number.isSafeInteger(requestMaxOutputTokens) || requestMaxOutputTokens <= 0)) {
    throw new TypeError("requestMaxOutputTokens must be a positive safe integer.");
  }
  const config: AgentRuntimeConfig = {
    agentLoop: parseLoopPluginConfig(agent.agentLoop),
    provider: String(agent.provider ?? payload.provider ?? "default"),
    model: String(agent.model ?? payload.model ?? "default"),
    cwd,
    systemPrompt: asOptionalString(
      contextOverride.systemPrompt ?? agent.systemPrompt ?? payload.systemPrompt,
    ),
    appendSystemPrompt: asString(agent.appendSystemPrompt ?? payload.appendSystemPrompt),
    planModeInstructions: asString(agent.planModeInstructions ?? payload.planModeInstructions),
    runtimeContextSurface: resolveRuntimeContextSurface(agent.runtimeContextSurface),
    maxOutputTokens: asPositiveInteger(agent.maxOutputTokens ?? payload.maxOutputTokens),
    ...(requestMaxOutputTokens === undefined ? {} : { requestMaxOutputTokens }),
    maxContextTokens: asPositiveInteger(agent.maxContextTokens ?? payload.maxContextTokens),
    thinking: asThinkingConfig(agent.thinking ?? payload.thinking),
    toolChoice: asToolChoice(agent.toolChoice ?? payload.toolChoice),
    maxContextMessages: asPositiveInteger(agent.maxContextMessages ?? payload.maxContextMessages),
    stopOnStructuredOutput: readOptionalBoolean(
      agent.stopOnStructuredOutput ?? payload.stopOnStructuredOutput,
    ),
    jsonSelfCorrect: readOptionalBoolean(agent.jsonSelfCorrect ?? payload.jsonSelfCorrect),
    runMode,
    isSubagent: readOptionalBoolean(agent.isSubagent ?? payload.isSubagent),
    ...(subagentModel ? { subagentModel } : {}),
    permissionMode,
    ...(isPermissionMode(agent.permissionModeBeforePlan)
      ? { permissionModeBeforePlan: agent.permissionModeBeforePlan }
      : {}),
    permissionContext: createDefaultPermissionContext({
      cwd,
      mode: permissionMode,
      canPrompt,
      bypassAvailable,
      rules: asPermissionRules(permissionContextInput.rules),
      additionalWorkingDirectories: asStringArray(permissionContextInput.additionalWorkingDirectories),
    }),
    metadata: mergeMetadata(
      asRecord(agent.metadata),
      executionContext,
      asRecord(contextOverride.metadata),
    ),
  };
  const tools = toolDefinitionsFromDescriptors(
    contextOverride.tools !== undefined ? contextOverride.tools : payload.tools,
  );
  const messages = buildInitialMessages(task, hasOverrideMessages ? contextOverride.messages : payload.messages, hasOverrideMessages);
  const messageEntries = !hasOverrideMessages && payload.messageEntries !== undefined
    ? readMessageEntries(payload.messages, payload.messageEntries) : undefined;
  // Refuse invalid admitted state before plan/model preflight can issue host calls.
  parseAgentLoopSeedStateProjection(payload.seedState);
  const pluginState = parseLoopPluginState(payload.pluginState);
  const moduleBinding = sidecarModuleBinding(request);
  const budget = createHostModelBudgetPort(callModule, moduleBinding, budgetMethods);
  const turnCallbacks = createHostTurnCallbacks(callModule, moduleBinding, turnMethods);
  const context = createSidecarContextComposition(callModule, moduleBinding, contextMethods);
  const permissionPort = createSidecarPermissionComposition(callModule, moduleBinding, permissionMethods);
  const lifecycle = createSidecarLifecycleComposition(callModule, moduleBinding, lifecycleMethods);
  const eventBridge = createSidecarEventComposition(callModule, moduleBinding, eventMethods);
  const planTodo = createSidecarPlanTodoComposition(callModule, moduleBinding, capabilityMethods);
  if (planTodo) await planTodo.initialize(sessionId, turnId);
  const metadata = createHostModelMetadataPort(callModule, moduleBinding, modelMethods);
  const modelOverride = asModelOverride(agent.modelOverride ?? payload.modelOverride);
  if (metadata) {
    await metadata.refresh(modelOverride?.provider ?? config.provider, modelOverride?.model ?? config.model);
  }
  const sidecarPorts = createSidecarCapabilityComposition(callModule, {
    tools,
    binding: moduleBinding,
    modelMethods,
    ...(modelUsageMode ? { usageMode: modelUsageMode } : {}),
    preparedUsageModes,
    ...(metadata ? { onPreparedMetadata: metadata.apply } : {}),
    capabilityMethods,
    deserializeTools: readRequiredToolDefinitions,
    onAbort: abortExecution,
  });
  const dependencies = {
    ports: {
      model: sidecarPorts.model,
      toolExecution: sidecarPorts.toolExecution,
      ...(sidecarPorts.materializePreparedRequest ? { materializePreparedRequest: sidecarPorts.materializePreparedRequest } : {}),
      ...(budget ? { budget } : {}),
      ...(metadata ? { metadata } : {}),
    },
    ...(context ? { context } : {}),
    ...(permissionPort ? { permission: permissionPort } : {}),
    ...(lifecycle ? { lifecycle } : {}),
    ...(eventBridge ? { eventEmitter: eventBridge.emitter } : {}),
    ...(planTodo ? { planTodoManager: planTodo } : {}),
    ...(planTodo ? { toolResultObserver: createPlanTodoResultObserver({ planTodo, sessionId, turnId }) } : {}),
    elicitationAvailable: interactionCapabilities?.elicitationAvailable === true,
  };
  const loop = new AgentLoop(
    config,
    createSidecarAgentTurnCapabilities(config, dependencies),
    await loadLoopPlugins(config.agentLoop, cwd, payload.loopPlugins as LoopPluginDescriptor[] | undefined),
    pluginState,
  );
  return {
    loop,
    input: {
      host: turnCallbacks,
      turn: {
        sessionId,
        turnId,
        messages,
        ...(messageEntries === undefined ? {} : { messageEntries }),
        ...(savedSteer === undefined ? {} : { savedSteer }),
      },
      policy: {
        maxTurns: asPositiveInteger(agent.maxTurns ?? payload.maxTurns),
        runMode,
        permissionMode,
        basePermissionMode: isPermissionMode(payload.basePermissionMode)
          ? payload.basePermissionMode
          : undefined,
        allowPlanModeTools: payload.allowPlanModeTools === true,
        canPrompt,
        canElicit: payload.canElicit === true,
        permissionRules: asPermissionRules(permissionContextInput.rules),
        modelOverride,
      },
      execution: {
        abortSignal,
        identity: {
          runId: request.runId,
          operationId: request.operationId,
          idempotencyKey: request.idempotencyKey,
          operationDeadline: request.operationDeadline,
        },
      },
    },
    ...(eventBridge ? { flush: eventBridge.flush } : {}),
  } as SidecarExecution;
};

type SidecarModuleBindingInput = {
  runId: string;
  operationId: string;
  idempotencyKey?: string;
};

function sidecarModuleBinding(request: {
  runId: string;
  operationId: string;
  idempotencyKey?: string;
}): SidecarModuleBindingInput {
  return {
    runId: request.runId,
    operationId: request.operationId,
    ...(request.idempotencyKey ? { idempotencyKey: request.idempotencyKey } : {}),
  };
}

/** Each helper owns one host-module adapter; the default factory only assembles them. */
function createSidecarContextComposition(
  callModule: Parameters<typeof createHostContextRuntime>[0],
  binding: SidecarModuleBindingInput,
  methods: ReturnType<typeof readHostContextModuleMethods>,
) {
  return methods.includes("prepare_for_model")
    ? createHostContextRuntime(callModule, binding, methods)
    : undefined;
}

function createSidecarPermissionComposition(
  callModule: Parameters<typeof createHostPermissionDecisionPort>[0],
  binding: SidecarModuleBindingInput,
  methods: ReturnType<typeof readHostPermissionModuleMethods>,
) {
  return methods.includes("decide")
    ? createHostPermissionDecisionPort(callModule, binding)
    : undefined;
}

function createSidecarLifecycleComposition(
  callModule: Parameters<typeof createHostLifecycleRuntime>[0],
  binding: SidecarModuleBindingInput,
  methods: ReturnType<typeof readHostLifecycleModuleMethods>,
) {
  return methods.includes("dispatch")
    ? createHostLifecycleRuntime(callModule, binding)
    : undefined;
}

function createSidecarEventComposition(
  callModule: Parameters<typeof createHostAgentEventBridge>[0],
  binding: SidecarModuleBindingInput,
  methods: ReturnType<typeof readHostEventModuleMethods>,
) {
  return methods.includes("emit")
    ? createHostAgentEventBridge(callModule, binding)
    : undefined;
}

function createSidecarPlanTodoComposition(
  callModule: Parameters<typeof createHostPlanTodoPort>[0],
  binding: SidecarModuleBindingInput,
  methods: ReturnType<typeof readHostCapabilityModuleMethods>,
) {
  return methods.includes("plan_todo")
    ? createHostPlanTodoPort(callModule, binding)
    : undefined;
}

function createSidecarCapabilityComposition(
  callModule: Parameters<typeof createSidecarPorts>[0],
  options: NonNullable<Parameters<typeof createSidecarPorts>[1]> & { preparedUsageModes?: readonly import("../model/protocol/canonical.js").CanonicalUsageMode[] },
) {
  const ports = createSidecarPorts(callModule, options);
  return { ...ports, model: {
    ...ports.model,
    preparedUsageModes: options.preparedUsageModes,
    prepare: (input: Parameters<typeof ports.model.prepare>[0]) => ports.model.prepare({
      ...input,
      usageModes: input.usageModes?.filter(mode => options.preparedUsageModes?.includes(mode)),
    }),
  } };
}

type HostModelMetadataPort = ModelMetadataPort & Readonly<{
  refresh(provider: string, model: string): Promise<void>;
  apply(value: unknown, expectedRoute?: { provider: string; model: string }): void;
}>;

function createHostModelMetadataPort(
  callModule: Parameters<typeof createSidecarPorts>[0],
  binding: SidecarModuleBindingInput,
  methods: ReturnType<typeof readHostModelModuleMethods>,
): HostModelMetadataPort | undefined {
  if (!methods.includes("get_metadata")) return undefined;
  const snapshots = new Map<string, ReturnType<typeof readModelMetadataSnapshot>>();
  const key = (provider: string, model: string) => `${provider}\u0000${model}`;
  const apply = (value: unknown, expectedRoute?: { provider: string; model: string }): void => {
    const snapshot = readModelMetadataSnapshot(value);
    if (expectedRoute && (snapshot.provider !== expectedRoute.provider || snapshot.model !== expectedRoute.model)) {
      throw new Error("Host model metadata response does not match the prepared route.");
    }
    snapshots.set(key(snapshot.provider, snapshot.model), snapshot);
  };
  const read = (provider: string, model: string) => snapshots.get(key(provider, model));
  return Object.freeze({
    async refresh(provider, model) {
      const response = await callModule({
        runId: binding.runId,
        operationId: binding.operationId,
        idempotencyKey: binding.idempotencyKey,
        requestId: `model-metadata-${provider}-${model}`,
        module: "model",
        payload: { operation: "get_metadata", provider, model },
      });
      if (!response.ok) {
        throw new Error(
          typeof response.error?.message === "string"
            ? response.error.message
            : response.code ?? "Host model metadata lookup failed.",
        );
      }
      const snapshot = readModelMetadataSnapshot(response.payload?.metadata);
      if (snapshot.provider !== provider || snapshot.model !== model) {
        throw new Error("Host model metadata response does not match the requested route.");
      }
      snapshots.set(key(provider, model), snapshot);
    },
    apply,
    getModelMaxContextTokens: (provider, model) => read(provider, model)?.maxContextTokens,
    getModelMaxOutputTokens: (provider, model) => read(provider, model)?.maxOutputTokens,
    getModelTokenLimits: (provider, model) => read(provider, model)?.tokenLimits,
    getModelProtocol: (provider) => {
      for (const snapshot of snapshots.values()) {
        if (snapshot.provider === provider && snapshot.protocol !== undefined) return snapshot.protocol;
      }
      return undefined;
    },
    getModelSupportsPromptCache: (provider, model) => read(provider, model)?.supportsPromptCache,
  });
}

function readModelMetadataSnapshot(value: unknown): {
  provider: string;
  model: string;
  maxContextTokens?: number;
  maxOutputTokens?: number;
  tokenLimits?: { maxContextTokens: number; maxOutputTokens?: number };
  protocol?: "anthropic" | "openai" | "openai-responses" | "google";
  supportsPromptCache?: boolean;
} {
  const record = asRecord(value);
  const provider = asString(record?.provider);
  const model = asString(record?.model);
  if (!provider || !model) throw new Error("Host model metadata response must include provider and model.");
  const maxContextTokens = optionalPositiveInteger(record?.maxContextTokens, "maxContextTokens");
  const maxOutputTokens = optionalPositiveInteger(record?.maxOutputTokens, "maxOutputTokens");
  const tokenLimitsRecord = asRecord(record?.tokenLimits);
  const tokenLimits = tokenLimitsRecord
    ? {
        maxContextTokens: requiredPositiveInteger(tokenLimitsRecord.maxContextTokens, "tokenLimits.maxContextTokens"),
        ...(tokenLimitsRecord.maxOutputTokens !== undefined
          ? { maxOutputTokens: requiredPositiveInteger(tokenLimitsRecord.maxOutputTokens, "tokenLimits.maxOutputTokens") }
          : {}),
      }
    : undefined;
  const protocol = record?.protocol;
  if (protocol !== undefined && protocol !== "anthropic" && protocol !== "openai" && protocol !== "openai-responses" && protocol !== "google") {
    throw new Error("Host model metadata response contains an invalid protocol.");
  }
  if (record?.supportsPromptCache !== undefined && typeof record.supportsPromptCache !== "boolean") {
    throw new Error("Host model metadata response contains an invalid prompt-cache capability.");
  }
  return {
    provider,
    model,
    ...(maxContextTokens !== undefined ? { maxContextTokens } : {}),
    ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
    ...(tokenLimits ? { tokenLimits } : {}),
    ...(protocol !== undefined ? { protocol } : {}),
    ...(typeof record?.supportsPromptCache === "boolean" ? { supportsPromptCache: record.supportsPromptCache } : {}),
  };
}

function optionalPositiveInteger(value: unknown, field: string): number | undefined {
  if (value === undefined) return undefined;
  return requiredPositiveInteger(value, field);
}

function requiredPositiveInteger(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`Host model metadata response contains an invalid ${field}.`);
  }
  return value;
}

type ToolDescriptor = {
  name: string;
  description: string;
  kind: PilotDeckToolDefinition["kind"];
  inputSchema: PilotDeckToolInputSchema;
  readOnly: boolean;
  concurrencySafe: boolean;
  requiresUserInteraction: boolean;
  requiredRuntimeCapabilities: PilotDeckToolRuntimeCapability[];
};

function buildInitialMessages(
  task: Record<string, unknown>,
  rawMessages: unknown,
  explicitOverride = false,
): CanonicalMessage[] {
  if ((explicitOverride || rawMessages !== undefined) && !Array.isArray(rawMessages)) {
    throw new TypeError("Initial messages must be an array.");
  }
  const messages = Array.isArray(rawMessages) ? rawMessages.flatMap(toCanonicalMessages) : [];
  if (explicitOverride) return messages;
  const taskPrompt = asString(task.prompt ?? task.instruction ?? task.description);
  if (messages.length > 0) return messages;
  if (taskPrompt) return [{ role: "user", content: [{ type: "text", text: taskPrompt }] }];
  return [{ role: "user", content: [{ type: "text", text: JSON.stringify(task) }] }];
}

export function readMessageEntries(rawMessages: unknown, rawEntries: unknown): Array<{ entryId: string; position: number } | null> {
  if (!Array.isArray(rawMessages) || !Array.isArray(rawEntries) || rawMessages.length !== rawEntries.length) {
    throw new Error("Initial entry mapping length mismatch");
  }
  return rawMessages.flatMap((message, index) => {
    const entry = rawEntries[index];
    if (entry !== null && (!asRecord(entry) || typeof entry.entryId !== "string" || !entry.entryId
      || !Number.isSafeInteger(entry.position) || entry.position < 0)) throw new Error("Invalid initial entry mapping");
    return toCanonicalMessages(message).length ? [entry === null ? null : { entryId: entry.entryId, position: entry.position }] : [];
  });
}

export function readSavedSteer(value: unknown, sessionId: string): readonly AgentLoopSavedSteer[] {
  if (!Array.isArray(value)) throw invalidSavedSteer("Saved Steer recovery must be an array.");
  const requiredText = (text: unknown): text is string => typeof text === "string" && text.trim().length > 0;
  return Object.freeze(value.map(raw => {
    const item = asRecord(raw);
    const message = asRecord(item?.message);
    const receipt = asRecord(item?.receipt);
    if (!item || item.sessionId !== sessionId || !requiredText(item.sourceTurnId) || !requiredText(item.itemId)
      || !message || (message.role !== "user" && message.role !== "assistant") || !Array.isArray(message.content)
      || !receipt || !requiredText(receipt.receiptId) || !requiredText(receipt.operationId)
      || !requiredText(receipt.owner) || receipt.confirmation !== "entries"
      || !Array.isArray(receipt.entries) || receipt.entries.length === 0) {
      throw invalidSavedSteer("Saved Steer recovery requires a same-session item and confirmed entry receipt.");
    }
    const entries = receipt.entries.map(rawEntry => {
      const entry = asRecord(rawEntry);
      if (!entry || !requiredText(entry.entryId) || !Number.isSafeInteger(entry.sequence) || (entry.sequence as number) < 0
        || !requiredText(entry.recordKind)) throw invalidSavedSteer("Saved Steer recovery has an invalid receipt entry.");
      return Object.freeze({ entryId: entry.entryId, sequence: entry.sequence as number, recordKind: entry.recordKind });
    });
    return Object.freeze({ sessionId, sourceTurnId: item.sourceTurnId, itemId: item.itemId,
      message: structuredClone(message) as CanonicalMessage,
      receipt: Object.freeze({ receiptId: receipt.receiptId, operationId: receipt.operationId, owner: receipt.owner,
        confirmation: "entries" as const, entries: Object.freeze(entries) }) });
  }));
}

function invalidSavedSteer(message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code: "INVALID_SAVED_STEER_INPUT" });
}

function toCanonicalMessages(rawMessage: unknown): CanonicalMessage[] {
  const message = asRecord(rawMessage);
  if (!message || (message.role !== "user" && message.role !== "assistant")) {
    throw new TypeError("Initial message role must be user or assistant.");
  }
  if (typeof message.content !== "string" && !Array.isArray(message.content)
    && !(message.content === undefined && Array.isArray(message.images))) {
    throw new TypeError("Initial message content must be text or an array.");
  }
  if (message.images !== undefined && !Array.isArray(message.images)) {
    throw new TypeError("Initial message images must be an array.");
  }
  const role = message.role;
  const content: CanonicalContentBlock[] = [];
  if (typeof message.content === "string" && message.content) content.push({ type: "text", text: message.content });
  if (Array.isArray(message.content)) content.push(...message.content.flatMap(toCanonicalContentBlocks));
  if (Array.isArray(message.images)) content.push(...message.images.flatMap(toCanonicalContentBlocks));
  const metadata = canonicalMessageMetadata(message.metadata);
  return [{ role, content, ...(metadata ? { metadata } : {}) }];
}

/**
 * Message metadata affects model-visible lifecycle behavior (for example,
 * synthetic runtime context and transient prompt expiry). Keep the canonical
 * subset across the sidecar boundary without accepting host-private fields.
 */
function canonicalMessageMetadata(value: unknown): CanonicalMessageMetadata | undefined {
  const source = asRecord(value);
  if (!source) return undefined;
  const metadata: CanonicalMessageMetadata = {};
  if (typeof source.model === "string") metadata.model = source.model;
  if (typeof source.synthetic === "boolean") metadata.synthetic = source.synthetic;
  if (typeof source.transient === "boolean") metadata.transient = source.transient;
  if (typeof source.transientId === "string") metadata.transientId = source.transientId;
  if (typeof source.toolCallId === "string") metadata.toolCallId = source.toolCallId;
  if (typeof source.compactReplacement === "boolean") metadata.compactReplacement = source.compactReplacement;
  if (typeof source.compactSnapshotId === "string") metadata.compactSnapshotId = source.compactSnapshotId;
  if (typeof source.purpose === "string") metadata.purpose = source.purpose;
  if (typeof source.queueItemId === "string") metadata.queueItemId = source.queueItemId;
  const forkCarryover = asRecord(source.forkCarryover);
  if (typeof forkCarryover?.sourceSessionId === "string") {
    metadata.forkCarryover = {
      sourceSessionId: forkCarryover.sourceSessionId,
      ...(typeof forkCarryover.sourceTurnId === "string" ? { sourceTurnId: forkCarryover.sourceTurnId } : {}),
    };
  }
  return Object.keys(metadata).length > 0 ? metadata : undefined;
}

function toCanonicalContentBlocks(value: unknown): CanonicalContentBlock[] {
  const block = asRecord(value);
  if (!block) throw new TypeError("Initial message block must be an object.");
  const timeline = canonicalTimelinePosition(block.timeline);
  if (block.type === "text" && typeof block.text === "string") {
    return [{
      type: "text",
      text: block.text,
      ...(typeof block.blockId === "string" ? { blockId: block.blockId } : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (block.type === "thinking" && typeof block.text === "string") {
    return [{
      type: "thinking",
      text: block.text,
      ...(typeof block.blockId === "string" ? { blockId: block.blockId } : {}),
      ...(typeof block.signature === "string" ? { signature: block.signature } : {}),
      ...(typeof block.reasoningContent === "string" ? { reasoningContent: block.reasoningContent } : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (block.type === "tool_call" && typeof block.id === "string" && typeof block.name === "string") {
    return [{
      type: "tool_call",
      id: block.id,
      name: block.name,
      input: block.input ?? {},
      ...(block.raw !== undefined ? { raw: block.raw } : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (block.type === "tool_result" && typeof block.toolCallId === "string") {
    if (!Array.isArray(block.content) && typeof block.content !== "string") {
      throw new TypeError("Initial tool result content must be text or an array.");
    }
    const content: CanonicalContentBlock[] = Array.isArray(block.content)
      ? block.content.flatMap(toCanonicalContentBlocks)
      : typeof block.content === "string"
        ? [{ type: "text", text: block.content }]
        : [];
    return [{
      type: "tool_result",
      toolCallId: block.toolCallId,
      content: content as any,
      ...(block.isError === true ? { isError: true } : {}),
      ...(block.raw !== undefined ? { raw: block.raw } : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (block.type === "image" && block.source === "base64" && typeof block.data === "string" && typeof block.mimeType === "string") {
    return [{
      type: "image",
      source: "base64",
      mimeType: block.mimeType,
      data: block.data,
      ...(asNonNegativeFiniteNumber(block.bytes) !== undefined ? { bytes: asNonNegativeFiniteNumber(block.bytes) } : {}),
      ...(block.detail === "auto" || block.detail === "low" || block.detail === "high"
        ? { detail: block.detail }
        : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (block.type === "image" && block.source === "url" && typeof block.data === "string" && typeof block.mimeType === "string") {
    return [{
      type: "image",
      source: "url",
      mimeType: block.mimeType,
      data: block.data,
      ...(asNonNegativeFiniteNumber(block.bytes) !== undefined ? { bytes: asNonNegativeFiniteNumber(block.bytes) } : {}),
      ...(block.detail === "auto" || block.detail === "low" || block.detail === "high"
        ? { detail: block.detail }
        : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (
    block.type === "pdf"
    && block.source === "base64"
    && typeof block.data === "string"
    && block.mimeType === "application/pdf"
    && asNonNegativeFiniteNumber(block.bytes) !== undefined
  ) {
    return [{
      type: "pdf",
      source: "base64",
      data: block.data,
      mimeType: "application/pdf",
      bytes: asNonNegativeFiniteNumber(block.bytes)!,
      ...(asPositiveInteger(block.pages) !== undefined ? { pages: asPositiveInteger(block.pages) } : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (
    block.type === "audio"
    && (block.source === "base64" || block.source === "url")
    && typeof block.data === "string"
    && typeof block.mimeType === "string"
  ) {
    return [{
      type: "audio",
      source: block.source,
      data: block.data,
      mimeType: block.mimeType,
      ...(asNonNegativeFiniteNumber(block.bytes) !== undefined ? { bytes: asNonNegativeFiniteNumber(block.bytes) } : {}),
      ...(asNonNegativeFiniteNumber(block.durationSeconds) !== undefined
        ? { durationSeconds: asNonNegativeFiniteNumber(block.durationSeconds) }
        : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (
    block.type === "tool_result_reference"
    && typeof block.toolCallId === "string"
    && typeof block.path === "string"
    && asNonNegativeFiniteNumber(block.originalBytes) !== undefined
    && typeof block.preview === "string"
    && typeof block.hasMore === "boolean"
  ) {
    return [{
      type: "tool_result_reference",
      toolCallId: block.toolCallId,
      path: block.path,
      originalBytes: asNonNegativeFiniteNumber(block.originalBytes)!,
      preview: block.preview,
      hasMore: block.hasMore,
      ...(block.isError === true ? { isError: true } : {}),
      ...(typeof block.readFilePath === "string" ? { readFilePath: block.readFilePath } : {}),
      ...(typeof block.mimeType === "string" ? { mimeType: block.mimeType } : {}),
      ...(typeof block.reason === "string" ? { reason: block.reason } : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (
    block.type === "media_reference"
    && typeof block.path === "string"
    && asNonNegativeFiniteNumber(block.originalBytes) !== undefined
    && typeof block.preview === "string"
    && typeof block.hasMore === "boolean"
    && typeof block.mimeType === "string"
    && (block.mediaType === "image" || block.mediaType === "pdf" || block.mediaType === "audio")
  ) {
    return [{
      type: "media_reference",
      path: block.path,
      originalBytes: asNonNegativeFiniteNumber(block.originalBytes)!,
      preview: block.preview,
      hasMore: block.hasMore,
      mimeType: block.mimeType,
      mediaType: block.mediaType,
      ...(typeof block.toolCallId === "string" ? { toolCallId: block.toolCallId } : {}),
      ...(asPositiveInteger(block.pages) !== undefined ? { pages: asPositiveInteger(block.pages) } : {}),
      ...(block.detail === "auto" || block.detail === "low" || block.detail === "high"
        ? { detail: block.detail }
        : {}),
      ...(typeof block.reason === "string" ? { reason: block.reason } : {}),
      ...(timeline ? { timeline } : {}),
    }];
  }
  if (block.type === "image_url") {
    const url = asRecord(block.image_url)?.url;
    if (typeof url === "string") {
      const match = /^data:([^;]+);base64,(.+)$/.exec(url);
      if (match) return [{ type: "image", source: "base64", mimeType: match[1]!, data: match[2]! }];
    }
  }
  throw new TypeError("Invalid or unsupported initial message block.");
}

function canonicalTimelinePosition(value: unknown): TimelinePosition | undefined {
  const source = asRecord(value);
  if (
    source?.version !== 1
    || typeof source.turnId !== "string"
    || typeof source.id !== "string"
    || !Number.isInteger(source.order)
    || !Number.isInteger(source.revision)
  ) {
    return undefined;
  }
  return {
    version: 1,
    turnId: source.turnId,
    id: source.id,
    ...(typeof source.previousId === "string" ? { previousId: source.previousId } : {}),
    order: source.order as number,
    revision: source.revision as number,
    ...(Number.isInteger(source.offset) ? { offset: source.offset as number } : {}),
  };
}

function mergeMetadata(
  ...sources: Array<Record<string, unknown> | undefined>
): Record<string, unknown> | undefined {
  const present = sources.filter((source): source is Record<string, unknown> => source !== undefined);
  if (present.length === 0) return undefined;
  return Object.assign({}, ...present);
}

function readToolDescriptors(value: unknown): ToolDescriptor[] {
  const record = asRecord(value);
  const items = Array.isArray(value) ? value : Array.isArray(record?.available) ? record.available : [];
  return items.flatMap((item) => {
    const descriptor = asRecord(item);
    const name = asString(descriptor?.name);
    if (!descriptor || !name) return [];
    const kind = isToolKind(descriptor.kind) ? descriptor.kind : "custom";
    const requiresUserInteraction = descriptor.requiresUserInteraction === true;
    const requiredRuntimeCapabilities = new Set(
      readToolRuntimeCapabilities(descriptor.requiredRuntimeCapabilities),
    );
    if (kind === "agent") requiredRuntimeCapabilities.add("subagent_fork");
    if (requiresUserInteraction) requiredRuntimeCapabilities.add("user_interaction");
    return [{
      name,
      description: asString(descriptor.description) ?? "Host capability",
      kind,
      inputSchema: asInputSchema(descriptor.inputSchema ?? descriptor.input_schema),
      readOnly: descriptor.readOnly === true,
      concurrencySafe: descriptor.concurrencySafe === true,
      requiresUserInteraction,
      requiredRuntimeCapabilities: [...requiredRuntimeCapabilities],
    }];
  });
}

function toolDefinitionsFromDescriptors(value: unknown): PilotDeckToolDefinition[] {
  return readToolDescriptors(value).map((descriptor) => ({
    name: descriptor.name,
    description: descriptor.description,
    kind: descriptor.kind,
    requiredRuntimeCapabilities: descriptor.requiredRuntimeCapabilities,
    inputSchema: descriptor.inputSchema,
    isReadOnly: () => descriptor.readOnly,
    isConcurrencySafe: () => descriptor.concurrencySafe,
    requiresUserInteraction: () => descriptor.requiresUserInteraction,
    execute: async () => ({ content: [{ type: "text", text: "Capability is executed by the host module." }] }),
  } satisfies PilotDeckToolDefinition));
}

/** A live catalog is protocol input, so malformed responses must fail closed. */
function readRequiredToolDefinitions(value: unknown): PilotDeckToolDefinition[] {
  const record = asRecord(value);
  const entries = Array.isArray(value) ? value : record?.available;
  if (!Array.isArray(entries)) {
    throw new Error("Host tool catalog response must contain a tools array.");
  }
  const descriptors = readToolDescriptors(entries);
  if (descriptors.length !== entries.length || new Set(descriptors.map((tool) => tool.name)).size !== descriptors.length) {
    throw new Error("Host tool catalog response contains an invalid or duplicate tool descriptor.");
  }
  return toolDefinitionsFromDescriptors(entries);
}

function readToolRuntimeCapabilities(value: unknown): PilotDeckToolRuntimeCapability[] {
  if (!Array.isArray(value)) return [];
  return value.filter((capability): capability is PilotDeckToolRuntimeCapability =>
    capability === "always_on_run_context"
    || capability === "plan_workflow"
    || capability === "subagent_fork"
    || capability === "user_interaction");
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string")
    ? [...value]
    : [];
}

function asPositiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

function asPositiveFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function asNonNegativeFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function asModelOverride(value: unknown): AgentModelOverride | undefined {
  const override = asRecord(value);
  const provider = asString(override?.provider);
  const model = asString(override?.model);
  if (!provider || !model) return undefined;
  return {
    provider,
    model,
    ...(typeof override?.temperature === "number" && Number.isFinite(override.temperature)
      ? { temperature: override.temperature }
      : {}),
    ...(typeof override?.speed === "number" && Number.isFinite(override.speed)
      ? { speed: override.speed }
      : {}),
    ...(asThinkingConfig(override?.thinking) ? { thinking: asThinkingConfig(override?.thinking) } : {}),
  };
}

function asThinkingConfig(value: unknown): CanonicalThinkingConfig | undefined {
  if (value === undefined) return undefined;
  const thinking = asRecord(value);
  if (!thinking || typeof thinking.enabled !== "boolean") return undefined;
  const modes: NonNullable<CanonicalThinkingConfig["mode"]>[] = [
    "default", "off", "minimal", "low", "medium", "high", "xhigh", "max",
  ];
  return {
    enabled: thinking.enabled,
    ...(typeof thinking.mode === "string" && modes.includes(thinking.mode as NonNullable<CanonicalThinkingConfig["mode"]>)
      ? { mode: thinking.mode as NonNullable<CanonicalThinkingConfig["mode"]> }
      : {}),
    ...(asPositiveInteger(thinking.budgetTokens) !== undefined
      ? { budgetTokens: asPositiveInteger(thinking.budgetTokens) }
      : {}),
    ...(typeof thinking.preserve === "boolean" ? { preserve: thinking.preserve } : {}),
    ...(typeof thinking.splitReasoning === "boolean" ? { splitReasoning: thinking.splitReasoning } : {}),
  };
}

function asToolChoice(value: unknown): CanonicalToolChoice | undefined {
  if (value === "auto" || value === "none" || value === "required") return value;
  const choice = asRecord(value);
  return choice?.type === "tool" && asString(choice.name)
    ? { type: "tool", name: asString(choice.name)! }
    : undefined;
}

function asSubagentModel(value: unknown): AgentRuntimeConfig["subagentModel"] | undefined {
  if (value === undefined) return undefined;
  const model = asRecord(value);
  if (!model) throw new Error("agent.subagentModel must be an object.");
  const provider = asString(model.provider);
  if (!provider) throw new Error("agent.subagentModel.provider must be a non-empty string.");
  const modelName = asString(model.model);
  if (!modelName) throw new Error("agent.subagentModel.model must be a non-empty string.");
  return {
    provider,
    model: modelName,
    ...(model.maxContextTokens === undefined
      ? {}
      : { maxContextTokens: asRequiredPositiveInteger(model.maxContextTokens, "agent.subagentModel.maxContextTokens") }),
    ...(model.maxOutputTokens === undefined
      ? {}
      : { maxOutputTokens: asRequiredPositiveInteger(model.maxOutputTokens, "agent.subagentModel.maxOutputTokens") }),
  };
}

function asRequiredPositiveInteger(value: unknown, field: string): number {
  const parsed = asPositiveInteger(value);
  if (parsed === undefined) throw new Error(`${field} must be a positive integer.`);
  return parsed;
}

function readOptionalBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function asInputSchema(value: unknown): PilotDeckToolInputSchema {
  const schema = asRecord(value);
  return schema?.type === "object" ? schema as PilotDeckToolInputSchema : { type: "object" };
}

function asPermissionRules(value: unknown): Partial<PermissionRuleSet> | undefined {
  const rules = asRecord(value);
  if (!rules) return undefined;
  return {
    allow: Array.isArray(rules.allow) ? rules.allow as PermissionRuleSet["allow"] : undefined,
    deny: Array.isArray(rules.deny) ? rules.deny as PermissionRuleSet["deny"] : undefined,
    ask: Array.isArray(rules.ask) ? rules.ask as PermissionRuleSet["ask"] : undefined,
  };
}

function isToolKind(value: unknown): value is PilotDeckToolDefinition["kind"] {
  return value === "filesystem" || value === "shell" || value === "network" || value === "mcp"
    || value === "session" || value === "agent" || value === "structured_output" || value === "custom";
}

export default createSidecarExecution;
