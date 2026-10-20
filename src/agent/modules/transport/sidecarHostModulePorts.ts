import { createHostModelModule, type HostModelRoutingPort, type HostModelModulePort } from "../llm/hostModelModule.js";
import { finalizeDefaultRequestContext } from "../../request/DefaultRequestPolicy.js";
import type { RequestPolicyPort } from "../../loop/RequestPolicyPort.js";
import type { AgentEvent, AgentEventEmitter } from "../../protocol/events.js";
import type {
  AgentTurnContextPort,
  AuxiliaryModelPort,
  InteractionPort,
  LifecycleDispatchPort,
  ModelBudgetPort,
  ModelMetadataPort,
  PermissionPort,
  PlanModePort,
  SubagentPort,
  ToolExecutionPort,
  ToolResultObserver,
  ModelExecutionPort,
} from "../../loop/AgentTurnCapabilities.js";
import type { GoalPort } from "../../../goal/protocol/types.js";
import type { PermissionContext } from "../../../permission/index.js";
import type { PilotDeckPlanTodoStateHandle } from "../../../tool/protocol/types.js";
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../../../tool/index.js";
import type { AgentExecutionContext, ModuleCallRequest, PreparedModelInvocation } from "../protocol.js";
import type { CanonicalModelRequest } from "../../../model/index.js";
import type { AgentLoopInput } from "../../loop/AgentLoopInput.js";
import type { AgentRuntimeConfig } from "../../runtime/AgentRuntimeConfig.js";
import type { HostToolCheckpoint } from "../checkpoint/hostToolCheckpoint.js";
import type { AgentLoopOperationLedger } from "./operationLedger.js";
import type { AgentLoopSidecarTransportObserver } from "./sidecarTransportObserver.js";
import {
  createSidecarContextRequestIdentityServices,
  createSidecarPermissionRequestContextServices,
  createSidecarToolRuntimeServices,
} from "./sidecarToolContext.js";

export type SidecarModelModulePort = HostModelModulePort;

export type SidecarBudgetModulePort = ModelBudgetPort;

export type SidecarCapabilityModulePort = Readonly<{
  execution: ToolExecutionPort;
  resultObserver?: ToolResultObserver;
  runtimeContext: SidecarToolRuntimeServicesPort;
}>;

export type SidecarPermissionModulePort = Readonly<{
  decision: PermissionPort;
  catalog: ToolCatalogPort;
  requestContext: PermissionRequestContextServicesPort;
}>;

export type SidecarPlanTodoModulePort = Readonly<{
  forSession(sessionId: string): PilotDeckPlanTodoStateHandle | undefined;
}>;

export type ToolCatalogPort = Readonly<{
  list(): readonly PilotDeckToolDefinition[];
}>;

/** Opaque tool-runtime builder consumed by capability dispatch only. */
export type ToolRuntimeContextFactoryPort = Readonly<{
  permissionContext(): PermissionContext;
  toolRuntimeContext(
    value: unknown,
    planTodo?: PilotDeckPlanTodoStateHandle,
    includeOneShotSubagent?: boolean,
    execution?: AgentExecutionContext,
  ): PilotDeckToolRuntimeContext;
  executionContext(call: ModuleCallRequest): AgentExecutionContext;
  contextIdentity(source: Record<string, unknown> | undefined): Record<string, unknown>;
}>;

export type SidecarTurnContextBinding = Readonly<{
  config: AgentRuntimeConfig;
  input: AgentLoopInput;
  checkpoint: HostToolCheckpoint;
}>;

/** Turn-bound context construction service. Raw tool services stay private. */
export type SidecarToolRuntimeServicesPort = Readonly<{
  bindTurn(binding: SidecarTurnContextBinding): ToolRuntimeContextFactoryPort;
}>;

/** Narrow permission consumer view; it cannot inspect capability execution. */
export type PermissionRequestContextPort = Readonly<{
  toolRuntimeContext(value: unknown): PilotDeckToolRuntimeContext;
}>;

export type PermissionRequestContextServicesPort = Readonly<{
  bindTurn(binding: SidecarTurnContextBinding): PermissionRequestContextPort;
}>;

export type ContextRequestIdentityPort = Readonly<{
  contextIdentity(source: Record<string, unknown> | undefined): Record<string, unknown>;
}>;

export type ContextRequestIdentityServicesPort = Readonly<{
  bindTurn(binding: SidecarTurnContextBinding): ContextRequestIdentityPort;
}>;

export type SidecarContextModulePort = Readonly<{
  execution: AgentTurnContextPort;
  requestIdentity: ContextRequestIdentityServicesPort;
}>;
export type SidecarLifecycleModulePort = LifecycleDispatchPort;
export type SidecarEventModulePort = Readonly<{
  emit: AgentEventEmitter;
  drain?: () => AgentEvent[];
}>;

export type SidecarToolContextPorts = Readonly<{
  model?: AuxiliaryModelPort;
  interaction?: InteractionPort;
  planMode?: PlanModePort;
  subagent?: SubagentPort;
  goal?: GoalPort;
  toolExecution?: Pick<ToolExecutionPort, "auditRecorder" | "fileHistory" | "fileUpdateNotifier">;
  /** Host event sink used for transient tool progress. */
  eventEmitter?: AgentEventEmitter;
  clock?: Readonly<{ now?: () => Date }>;
}>;

/** The only domain composition shape consumed by a sidecar turn. */
export type SidecarModuleComposition = Readonly<{
  requestPolicy: Pick<RequestPolicyPort, "finalize">;
  model: SidecarModelModulePort;
  budget?: SidecarBudgetModulePort;
  interaction?: Readonly<{ elicitationAvailable: boolean }>;
  capability: SidecarCapabilityModulePort;
  permission?: SidecarPermissionModulePort;
  planTodo?: SidecarPlanTodoModulePort;
  context?: SidecarContextModulePort;
  lifecycle?: SidecarLifecycleModulePort;
  event?: SidecarEventModulePort;
}>;

/**
 * Narrow host capability view consumed by one sidecar protocol turn.
 *
 * 宿主显式装配模型、工具和策略模块；transport 只消费这些独立端口。
 */
export type SidecarHostModulePorts = Readonly<{
  model: ModelExecutionPort;
  /** Host-only routing view used to bind model execution per turn. */
  routing?: Pick<HostModelRoutingPort, "invalidateSticky" | "materializeRequest">;
  metadata?: ModelMetadataPort;
  budget?: ModelBudgetPort;
  toolExecution: ToolExecutionPort;
  toolResultObserver?: ToolResultObserver;
  permission?: PermissionPort;
  context?: AgentTurnContextPort;
  lifecycle?: LifecycleDispatchPort;
  eventEmitter?: AgentEventEmitter;
  drainEvents?: () => AgentEvent[];
  auxiliaryModel?: AuxiliaryModelPort;
  interaction?: InteractionPort;
  planMode?: PlanModePort;
  subagent?: SubagentPort;
  goal?: GoalPort;
  toolRuntimeServices?: Pick<ToolExecutionPort, "auditRecorder" | "fileHistory" | "fileUpdateNotifier">;
  clock?: Readonly<{ now?: () => Date }>;
}>;

/** Immutable transport-only identity. It deliberately excludes domain ports and messages. */
export type SidecarTransportTurn = Readonly<{
  sessionId: string;
  turnId: string;
  runId: string;
  operationId: string;
  idempotencyKey?: string;
  operationDeadline?: string;
}>;

/** Transport/session-owned facts; never part of a domain capability view. */
export type SidecarTransportContext = Readonly<{
  operationLedger?: AgentLoopOperationLedger;
  transportObserver?: AgentLoopSidecarTransportObserver;
}>;

/** 将宿主模块端口装配为一次 sidecar 执行所需的协议服务。 */
export function createSidecarModuleComposition(
  ports: SidecarHostModulePorts,
): SidecarModuleComposition {
  const toolContext = Object.freeze({
    model: ports.auxiliaryModel,
    interaction: ports.interaction,
    planMode: ports.planMode,
    subagent: ports.subagent,
    goal: ports.goal,
    toolExecution: ports.toolRuntimeServices,
    eventEmitter: ports.eventEmitter,
    clock: ports.clock,
  });
  const runtimeContext = createSidecarToolRuntimeServices(toolContext);
  const permissionContext = createSidecarPermissionRequestContextServices(toolContext);
  const contextIdentity = createSidecarContextRequestIdentityServices(toolContext);
  return Object.freeze({
    requestPolicy: Object.freeze({ finalize: finalizeDefaultRequestContext }),
    model: createHostModelModule(ports),
    ...(ports.budget ? { budget: ports.budget } : {}),
    ...(ports.interaction?.elicitationAvailable === true || ports.interaction?.elicitation
      ? { interaction: Object.freeze({ elicitationAvailable: true }) }
      : {}),
    capability: Object.freeze({
      execution: ports.toolExecution,
      resultObserver: ports.toolResultObserver,
      runtimeContext,
    }),
    ...(ports.permission
      ? {
          permission: Object.freeze({
            decision: ports.permission,
            catalog: Object.freeze({ list: () => ports.toolExecution.list() }),
            requestContext: permissionContext,
          }),
        }
      : {}),
    ...(ports.context ? { context: Object.freeze({ execution: ports.context, requestIdentity: contextIdentity }) } : {}),
    ...(ports.planMode?.planTodoManager ? {
      planTodo: Object.freeze({
        forSession: (sessionId: string) => ports.planMode?.planTodoManager?.forSession(sessionId),
      }),
    } : {}),
    ...(ports.lifecycle ? { lifecycle: ports.lifecycle } : {}),
    ...(ports.eventEmitter ? {
      event: Object.freeze({
        emit: ports.eventEmitter,
        ...(ports.drainEvents ? { drain: ports.drainEvents } : {}),
      }),
    } : {}),
  });
}
