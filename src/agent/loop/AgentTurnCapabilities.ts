/** 循环消费的能力契约与身份标记；默认实现由 runtime 装配。 */
import type { RequestPolicyPort } from "./RequestPolicyPort.js";
import type { ToolContextPort } from "./ToolContextPort.js";
import type {
  AgentContextPrepareInput,
  AgentPreparedContext,
  AgentContextRecoveryInput,
  AgentContextToolResultInput,
  AgentContextToolResultResult,
  AgentContextCaptureTurnInput,
} from "../../context/ContextRuntime.js";
import type { TokenAccountingRuntime } from "../../context/index.js";
import type { AutoCompactResult, CompactionAutoCompactInput } from "../../context/compaction/CompactionPort.js";
import type { LifecycleRuntime } from "../../lifecycle/index.js";
import type { ModelProtocol } from "../../model/index.js";
import type { PermissionDecisionPort } from "../../permission/index.js";
import type { AgentEvent, AgentEventEmitter } from "../protocol/events.js";
import type { OneShotSubagentPort } from "../sub/OneShotSubagentPort.js";
import type {
  PilotDeckElicitationChannel,
  PilotDeckFileUpdateNotifier,
  PilotDeckToolAuditRecorder,
  PilotDeckToolFileHistorySink,
  PilotDeckToolDefinition,
  PilotDeckUserDialogChannel,
} from "../../tool/index.js";
import type { PlanFileManager } from "../../tool/builtin/planFile.js";
import type { PlanTodoPort } from "../../plan-todo/runtime/PlanTodoPort.js";
import type { GoalPort } from "../../goal/protocol/types.js";
import type {
  ModelInvokerPort,
  ModelExecutionContext,
  PreparedModelInvocation,
  ToolAuthorizationPort,
  ToolPort,
} from "../modules/protocol.js";
import type { CanonicalModelEvent, CanonicalModelRequest, CanonicalUsage } from "../../model/index.js";

export const AGENT_TURN_CAPABILITIES = Symbol("pilotdeck.agent-turn-capabilities");

export type ModelRouteIdentity = Readonly<{
  provider: string;
  model: string;
}>;

export type ModelRequestMaterializationPort = Readonly<{
  materializePreparedRequest?(
    prepared: PreparedModelInvocation,
    request: CanonicalModelRequest,
    context?: ModelExecutionContext,
  ): CanonicalModelRequest | Promise<CanonicalModelRequest>;
}>;

/** Primary model execution contract consumed by the loop. */
export type ModelExecutionPort = ModelInvokerPort;

/** Model metadata lookup kept independent from execution and routing policy. */
export type ModelMetadataPort = Readonly<{
  getModelMaxContextTokens?: (provider: string, model: string) => number | undefined;
  getModelMaxOutputTokens?: (provider: string, model: string) => number | undefined;
  getModelTokenLimits?: (provider: string, model: string) => {
    maxContextTokens: number;
    maxOutputTokens?: number;
  } | undefined;
  getModelProtocol?: (provider: string) => ModelProtocol | undefined;
  getModelSupportsPromptCache?: (provider: string, model: string) => boolean | undefined;
}>;

/** 上下文容量计量与模型费用估算；不包含美元额度策略。 */
export type ModelBudgetPort = Readonly<{
  estimateRequestInput?: (
    ...args: Parameters<TokenAccountingRuntime["estimateRequestInput"]>
  ) => number | Promise<number>;
  evaluateRequestBudget?: TokenAccountingRuntime["evaluateRequestBudget"];
  estimateUsageCost?: (
    usage: CanonicalUsage | undefined,
    provider: string,
    model: string,
  ) => number | undefined | Promise<number | undefined>;
}>;

/** Secondary model client for tools and subagent helpers. */
export type AuxiliaryModelOwnerFactory = (parent: ModelExecutionContext) => {
  readonly modelPort: ModelInvokerPort;
  dispose(): void | Promise<void>;
};

export type AuxiliaryModelPort = Readonly<{
  stream(request: CanonicalModelRequest, signal?: AbortSignal): AsyncIterable<CanonicalModelEvent>;
  /** Host-local binding to the admitted parent operation. */
  forExecution?(parent: ModelExecutionContext): AuxiliaryModelPort;
  /** Optional composition-time turn binding for legacy providers. */
  forTurn?(context: { sessionId: string; turnId: string; projectPath?: string }): AuxiliaryModelPort;
}>;

export type AgentTurnContextPort = Pick<
  {
    prepareForModel(input: AgentContextPrepareInput): Promise<AgentPreparedContext>;
    recoverFromModelError?(input: AgentContextRecoveryInput): Promise<import("../../context/index.js").ContextRecoveryDecision>;
    applyToolResults?(input: AgentContextToolResultInput): Promise<AgentContextToolResultResult>;
    captureTurn?(input: AgentContextCaptureTurnInput): Promise<void>;
    tryAutoCompact?(input: CompactionAutoCompactInput): Promise<AutoCompactResult>;
  },
  "prepareForModel" | "recoverFromModelError" | "applyToolResults" | "captureTurn" | "tryAutoCompact"
>;

export type ContextPreparationPort = Pick<AgentTurnContextPort, "prepareForModel">;
export type ContextRecoveryPort = Required<Pick<AgentTurnContextPort, "recoverFromModelError">>;
export type ContextToolResultPort = Required<Pick<AgentTurnContextPort, "applyToolResults">>;
export type ContextCapturePort = Required<Pick<AgentTurnContextPort, "captureTurn">>;
export type ContextCompactionPort = Required<Pick<AgentTurnContextPort, "tryAutoCompact">>;

export type LifecycleDispatchPort = Pick<LifecycleRuntime, "dispatch">;

export type AgentTurnModelCapabilities = {
  execution: ModelExecutionPort;
  materializePreparedRequest?: ModelRequestMaterializationPort["materializePreparedRequest"];
  metadata: ModelMetadataPort;
  budget?: ModelBudgetPort;
  auxiliary?: AuxiliaryModelPort;
  /** @deprecated Use execution. */
  invoker: ModelExecutionPort;
  /** @deprecated Use budget. */
  tokenAccounting?: ModelBudgetPort;
  /** @deprecated Use metadata. */
  getModelMaxContextTokens?: ModelMetadataPort["getModelMaxContextTokens"];
  /** @deprecated Use metadata. */
  getModelMaxOutputTokens?: ModelMetadataPort["getModelMaxOutputTokens"];
  /** @deprecated Use metadata. */
  getModelTokenLimits?: ModelMetadataPort["getModelTokenLimits"];
  /** @deprecated Use metadata. */
  getModelProtocol?: ModelMetadataPort["getModelProtocol"];
  /** @deprecated Use metadata. */
  getModelSupportsPromptCache?: ModelMetadataPort["getModelSupportsPromptCache"];
};

export type ToolExecutionPort = ToolPort & {
  auditRecorder?: PilotDeckToolAuditRecorder;
  fileHistory?: PilotDeckToolFileHistorySink;
  fileUpdateNotifier?: PilotDeckFileUpdateNotifier;
};

/** Observes completed tool invocations without becoming part of execution. */
export type ToolResultObserver = Readonly<{
  onToolResults(input: {
    sessionId: string;
    turnId: string;
    results: readonly import("../../tool/index.js").PilotDeckToolResult[];
  }): void | Promise<void>;
}>;

export type { ToolAuthorizationPort } from "../modules/protocol.js";

export type PermissionPort = PermissionDecisionPort;

export type InteractionPort = Readonly<{
  elicitation?: PilotDeckElicitationChannel;
  elicitationAvailable?: boolean;
  userDialog?: PilotDeckUserDialogChannel;
}>;

export type PlanModePort = Readonly<{
  planFileManager?: PlanFileManager;
  planTodoManager?: PlanTodoPort;
}>;

export type SubagentPort = Readonly<{
  oneShot?: OneShotSubagentPort;
}>;

/** @deprecated Use the consumer-specific AgentTurnCapabilities ports. */
export type AgentTurnToolCapabilities = {
  port: ToolPort;
  /** @deprecated Use port.list(). */
  registry?: AgentRuntimeDependenciesCompatibilityToolRegistry;
  /** @deprecated Use port.execute(). */
  scheduler?: AgentRuntimeDependenciesCompatibilityToolScheduler;
  auditRecorder?: PilotDeckToolAuditRecorder;
  elicitation?: PilotDeckElicitationChannel;
  userDialog?: PilotDeckUserDialogChannel;
  fileHistory?: PilotDeckToolFileHistorySink;
  fileUpdateNotifier?: PilotDeckFileUpdateNotifier;
  planFileManager?: PlanFileManager;
  planTodoManager?: PlanTodoPort;
  goalManager?: GoalPort;
  permission?: PermissionDecisionPort;
  oneShotSubagentPort?: OneShotSubagentPort;
};

type AgentRuntimeDependenciesCompatibilityToolRegistry = {
  list(): readonly PilotDeckToolDefinition[];
};

type AgentRuntimeDependenciesCompatibilityToolScheduler = {
  executeAll(...args: never[]): Promise<unknown>;
};

export const NOOP_CONTEXT = Symbol("pilotdeck.agent-turn-noop-context");

export type InternalAgentTurnContextPort = AgentTurnContextPort & { readonly [NOOP_CONTEXT]?: true };

export type AgentTurnCapabilities = Readonly<{
  readonly [AGENT_TURN_CAPABILITIES]: true;
  readonly model: Readonly<AgentTurnModelCapabilities>;
  readonly toolExecution: Readonly<ToolExecutionPort>;
  readonly requestPolicy: RequestPolicyPort;
  readonly toolContext: ToolContextPort;
  readonly toolResultObserver?: ToolResultObserver;
  /** Policy port is composed around execution by the sidecar host. */
  readonly toolAuthorization?: ToolAuthorizationPort;
  readonly permission?: PermissionPort;
  readonly interaction: InteractionPort;
  readonly planMode: PlanModePort;
  readonly subagent: SubagentPort;
  readonly goal?: GoalPort;
  readonly contextPreparation: ContextPreparationPort;
  readonly contextRecovery?: ContextRecoveryPort;
  readonly contextToolResults?: ContextToolResultPort;
  readonly contextCapture?: ContextCapturePort;
  readonly contextCompaction?: ContextCompactionPort;
  readonly context: AgentTurnContextPort;
  /** @deprecated Use toolExecution, permission, interaction, planMode, subagent, and goal. */
  readonly tools: Readonly<AgentTurnToolCapabilities>;
  readonly hooks: Readonly<{ lifecycle?: LifecycleDispatchPort }>;
  readonly events: Readonly<{ emit?: AgentEventEmitter; drain?: () => AgentEvent[] }>;
  readonly clock: Readonly<{ now?: () => Date; uuid?: () => string }>;
}>;

export function isNoopAgentTurnContextPort(value: AgentTurnContextPort): boolean {
  return (value as InternalAgentTurnContextPort)[NOOP_CONTEXT] === true;
}

export function isAgentTurnCapabilities(value: unknown): value is AgentTurnCapabilities {
  return typeof value === "object"
    && value !== null
    && (value as Partial<AgentTurnCapabilities>)[AGENT_TURN_CAPABILITIES] === true;
}
