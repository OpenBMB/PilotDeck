/** 默认 sidecar 能力装配：组合模型、工具、上下文与产品策略，不拥有循环状态。 */
import { withInvocationAccounting } from "../modules/llm/accountingModelInvokerPort.js";
import { createDefaultRequestPolicy } from "../request/DefaultRequestPolicy.js";
import { ToolContextBuilder } from "../tools/ToolContextBuilder.js";
import type { RequestPolicyPort } from "../loop/RequestPolicyPort.js";
import type { ToolContextPort } from "../loop/ToolContextPort.js";
import type {
  AgentContextPrepareInput,
  AgentContextRecoveryInput,
  AgentContextToolResultInput,
  AgentContextCaptureTurnInput,
} from "../../context/ContextRuntime.js";
import { NullContextRuntime } from "../../context/NullContextRuntime.js";
import type { CompactionAutoCompactInput } from "../../context/compaction/CompactionPort.js";
import type { LifecycleRuntime } from "../../lifecycle/index.js";
import type { AgentEvent, AgentEventEmitter } from "../protocol/events.js";
import type { AgentRuntimeConfig } from "./AgentRuntimeConfig.js";
import type { OneShotSubagentPort } from "../sub/OneShotSubagentPort.js";
import type {
  PilotDeckElicitationChannel,
  PilotDeckFileUpdateNotifier,
  PilotDeckToolAuditRecorder,
  PilotDeckToolFileHistorySink,
  PilotDeckUserDialogChannel,
} from "../../tool/index.js";
import type { PlanFileManager } from "../../tool/builtin/planFile.js";
import type { PlanTodoPort } from "../../plan-todo/runtime/PlanTodoPort.js";
import type { GoalPort } from "../../goal/protocol/types.js";
import type { ToolAuthorizationPort, ToolPort } from "../modules/protocol.js";
import {
  AGENT_TURN_CAPABILITIES,
  NOOP_CONTEXT,
  type AgentTurnCapabilities,
  type AgentTurnContextPort,
  type ModelRequestMaterializationPort,
  type ModelExecutionPort,
  type ModelMetadataPort,
  type ModelBudgetPort,
  type AuxiliaryModelPort,
  type PermissionPort,
  type LifecycleDispatchPort,
  type ToolResultObserver,
  type ToolExecutionPort,
  type InternalAgentTurnContextPort,
} from "../loop/AgentTurnCapabilities.js";

/**
 * Sidecar-only composition input. It deliberately has no router or legacy
 * dependency bag; the transport supplies consumer ports directly.
 */
export type SidecarAgentLoopPorts = Readonly<{
  /** Required primary-model and raw tool execution consumers. */
  model: ModelExecutionPort;
  toolExecution: ToolPort;
  /** Optional policy and model extensions supplied by the host composition. */
  toolAuthorization?: ToolAuthorizationPort;
  materializePreparedRequest?: ModelRequestMaterializationPort["materializePreparedRequest"];
  metadata?: ModelMetadataPort;
  budget?: ModelBudgetPort;
  auxiliary?: AuxiliaryModelPort;
}>;

/**
 * Sidecar-only composition input. It deliberately has no router, registry,
 * scheduler, or AgentRuntimeDependencies reference. The sidecar receives
 * already-adapted consumer ports from its host composition.
 */
export type SidecarAgentTurnCapabilityComposition = {
  ports: SidecarAgentLoopPorts;
  requestPolicy?: RequestPolicyPort;
  toolContext?: ToolContextPort;
  permission?: PermissionPort;
  context?: AgentTurnContextPort;
  lifecycle?: LifecycleDispatchPort;
  eventEmitter?: AgentEventEmitter;
  drainEvents?: () => AgentEvent[];
  now?: () => Date;
  uuid?: () => string;
  auditRecorder?: PilotDeckToolAuditRecorder;
  elicitation?: PilotDeckElicitationChannel;
  elicitationAvailable?: boolean;
  userDialog?: PilotDeckUserDialogChannel;
  fileHistory?: PilotDeckToolFileHistorySink;
  fileUpdateNotifier?: PilotDeckFileUpdateNotifier;
  planFileManager?: PlanFileManager;
  planTodoManager?: PlanTodoPort;
  goalManager?: GoalPort;
  oneShotSubagentPort?: OneShotSubagentPort;
  toolResultObserver?: ToolResultObserver;
};

/** Build the sidecar consumer view without constructing or accepting a Router. */
export function createSidecarAgentTurnCapabilities(
  config: AgentRuntimeConfig,
  dependencies: SidecarAgentTurnCapabilityComposition,
): AgentTurnCapabilities {
  const context = dependencies.context ?? createNoopAgentTurnContextPort();
  const contextPreparation = Object.freeze({
    prepareForModel: (input: AgentContextPrepareInput) => context.prepareForModel(input),
  });
  const contextRecovery = context.recoverFromModelError
    ? Object.freeze({ recoverFromModelError: (input: AgentContextRecoveryInput) => context.recoverFromModelError!(input) })
    : undefined;
  const contextToolResults = context.applyToolResults
    ? Object.freeze({ applyToolResults: (input: AgentContextToolResultInput) => context.applyToolResults!(input) })
    : undefined;
  const contextCapture = context.captureTurn
    ? Object.freeze({ captureTurn: (input: AgentContextCaptureTurnInput) => context.captureTurn!(input) })
    : undefined;
  const contextCompaction = context.tryAutoCompact
    ? Object.freeze({ tryAutoCompact: (input: CompactionAutoCompactInput) => context.tryAutoCompact!(input) })
    : undefined;
  const toolExecution = createToolExecutionPort(dependencies.ports.toolExecution, {
    auditRecorder: dependencies.auditRecorder,
    fileHistory: dependencies.fileHistory,
    fileUpdateNotifier: dependencies.fileUpdateNotifier,
  });
  const metadata: ModelMetadataPort = dependencies.ports.metadata ?? Object.freeze({});
  const interaction = Object.freeze({
    elicitation: dependencies.elicitation,
    elicitationAvailable: dependencies.elicitationAvailable ?? dependencies.elicitation !== undefined,
    userDialog: dependencies.userDialog,
  });
  const planMode = Object.freeze({
    planFileManager: dependencies.planFileManager,
    planTodoManager: dependencies.planTodoManager,
  });
  const subagent = Object.freeze({ oneShot: dependencies.oneShotSubagentPort });
  const legacyTools = Object.freeze({
    port: toolExecution,
    auditRecorder: dependencies.auditRecorder,
    elicitation: dependencies.elicitation,
    userDialog: dependencies.userDialog,
    fileHistory: dependencies.fileHistory,
    fileUpdateNotifier: dependencies.fileUpdateNotifier,
    planFileManager: dependencies.planFileManager,
    planTodoManager: dependencies.planTodoManager,
    goalManager: dependencies.goalManager,
    permission: dependencies.permission,
    oneShotSubagentPort: dependencies.oneShotSubagentPort,
  });
  const execution = withInvocationAccounting(dependencies.ports.model, dependencies.ports.budget?.estimateUsageCost?.bind(dependencies.ports.budget));
  return Object.freeze({
    [AGENT_TURN_CAPABILITIES]: true as const,
    model: Object.freeze({
      execution,
      materializePreparedRequest: dependencies.ports.materializePreparedRequest,
      metadata,
      budget: dependencies.ports.budget,
      auxiliary: dependencies.ports.auxiliary,
      invoker: execution,
      tokenAccounting: dependencies.ports.budget,
      getModelMaxContextTokens: metadata.getModelMaxContextTokens,
      getModelMaxOutputTokens: metadata.getModelMaxOutputTokens,
      getModelTokenLimits: metadata.getModelTokenLimits,
      getModelProtocol: metadata.getModelProtocol,
      getModelSupportsPromptCache: metadata.getModelSupportsPromptCache,
    }),
    toolExecution,
    requestPolicy: dependencies.requestPolicy ?? createDefaultRequestPolicy(config, { tools: toolExecution, interaction, planMode }),
    toolContext: dependencies.toolContext ?? new ToolContextBuilder(config, {
      planMode, interaction, subagent,
      auxiliary: dependencies.ports.auxiliary,
      goal: dependencies.goalManager,
      events: { emit: dependencies.eventEmitter },
      auditRecorder: dependencies.auditRecorder,
      fileHistory: dependencies.fileHistory,
      fileUpdateNotifier: dependencies.fileUpdateNotifier,
    }, () => dependencies.now?.() ?? new Date()),
    toolResultObserver: dependencies.toolResultObserver,
    toolAuthorization: dependencies.ports.toolAuthorization,
    permission: dependencies.permission,
    interaction,
    planMode,
    subagent,
    goal: dependencies.goalManager,
    contextPreparation,
    contextRecovery,
    contextToolResults,
    contextCapture,
    contextCompaction,
    context,
    tools: legacyTools,
    hooks: Object.freeze({ lifecycle: dependencies.lifecycle }),
    events: Object.freeze({ emit: dependencies.eventEmitter, drain: dependencies.drainEvents }),
    clock: Object.freeze({ now: dependencies.now, uuid: dependencies.uuid }),
  });
}

function createToolExecutionPort(
  port: ToolPort,
  extensions: Omit<ToolExecutionPort, keyof ToolPort>,
): Readonly<ToolExecutionPort> {
  // Do not spread the injected port: implementations can keep methods on a
  // prototype or rely on `this`. The narrow frozen view preserves both cases.
  return Object.freeze({
    list: () => port.list.call(port),
    ...(port.refresh ? { refresh: () => port.refresh!.call(port) } : {}),
    executeAll: (calls, context, execution) => port.executeAll.call(port, calls, context, execution),
    ...extensions,
  });
}

export function createAgentTurnContextPort(runtime: {
  prepareForModel: AgentTurnContextPort["prepareForModel"];
  recoverFromModelError?: NonNullable<AgentTurnContextPort["recoverFromModelError"]>;
  applyToolResults?: NonNullable<AgentTurnContextPort["applyToolResults"]>;
  captureTurn?: NonNullable<AgentTurnContextPort["captureTurn"]>;
  tryAutoCompact?: NonNullable<AgentTurnContextPort["tryAutoCompact"]>;
}): AgentTurnContextPort {
  return Object.freeze({
    prepareForModel: (input) => runtime.prepareForModel.call(runtime, input),
    ...(runtime.recoverFromModelError
      ? { recoverFromModelError: (input: AgentContextRecoveryInput) => runtime.recoverFromModelError!.call(runtime, input) }
      : {}),
    ...(runtime.applyToolResults
      ? { applyToolResults: (input: AgentContextToolResultInput) => runtime.applyToolResults!.call(runtime, input) }
      : {}),
    ...(runtime.captureTurn
      ? { captureTurn: (input: AgentContextCaptureTurnInput) => runtime.captureTurn!.call(runtime, input) }
      : {}),
    ...(runtime.tryAutoCompact
      ? { tryAutoCompact: (input: CompactionAutoCompactInput) => runtime.tryAutoCompact!.call(runtime, input) }
      : {}),
  });
}

function createNoopAgentTurnContextPort(): AgentTurnContextPort {
  // Keep the established fallback semantics in composition. AgentLoop sees
  // only the narrow port, while isolated kernels without a session context
  // still receive NullContextRuntime's tool-pair-safe max-message handling.
  const runtime = new NullContextRuntime();
  const port: InternalAgentTurnContextPort = {
    [NOOP_CONTEXT]: true,
    prepareForModel: (input) => runtime.prepareForModel(input),
  };
  return Object.freeze(port);
}

export function createLifecycleDispatchPort(runtime: LifecycleRuntime): LifecycleDispatchPort {
  return Object.freeze({
    dispatch: (input) => runtime.dispatch.call(runtime, input),
  });
}