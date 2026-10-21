import type { PermissionContext } from "../../../permission/index.js";
import type { PilotDeckPlanTodoStateHandle, } from "../../../tool/protocol/types.js";
import type { PilotDeckToolRuntimeContext } from "../../../tool/index.js";
import type { AgentLoopInput } from "../../loop/AgentLoopInput.js";
import type { AgentRuntimeConfig } from "../../runtime/AgentRuntimeConfig.js";
import { buildTurnEnvironment } from "../../turn/TurnEnvironment.js";
import type { AgentExecutionContext, ModuleCallRequest } from "../protocol.js";
import type { HostToolCheckpoint } from "../checkpoint/hostToolCheckpoint.js";
import type { GoalPort } from "../../../goal/protocol/types.js";
import { copyHookExecutionIdentity } from "../../../extension/hooks/protocol/input.js";
import type {
  PermissionRequestContextServicesPort,
  ContextRequestIdentityServicesPort,
  SidecarToolContextPorts,
  SidecarToolRuntimeServicesPort,
} from "./sidecarHostModulePorts.js";

export type { SidecarToolContextPorts } from "./sidecarHostModulePorts.js";

/** Keep raw auxiliary/goal/subagent services private until a turn is bound. */
export function createSidecarToolRuntimeServices(
  ports: SidecarToolContextPorts,
): SidecarToolRuntimeServicesPort {
  return Object.freeze({
    bindTurn: (binding) => createSidecarToolContextBuilder({ ...binding, ports }),
  });
}

/** Permission receives a restricted context builder, never capability execution. */
export function createSidecarPermissionRequestContextServices(
  ports: SidecarToolContextPorts,
): PermissionRequestContextServicesPort {
  return Object.freeze({
    bindTurn: (binding) => {
      const context = createSidecarToolContextBuilder({ ...binding, ports, includeAuxiliaryModel: false });
      return Object.freeze({
        toolRuntimeContext: (value: unknown) => context.toolRuntimeContext(value),
      });
    },
  });
}

/** Context callbacks only need host-owned identity canonicalization. */
export function createSidecarContextRequestIdentityServices(
  ports: SidecarToolContextPorts,
): ContextRequestIdentityServicesPort {
  return Object.freeze({
    bindTurn: (binding) => {
      const context = createSidecarToolContextBuilder({ ...binding, ports, includeAuxiliaryModel: false });
      return Object.freeze({ contextIdentity: context.contextIdentity });
    },
  });
}

/** Builds host-owned tool callback context from narrow sidecar ports. */
export function createSidecarToolContextBuilder(options: {
  config: AgentRuntimeConfig;
  input: AgentLoopInput;
  ports: SidecarToolContextPorts;
  checkpoint: HostToolCheckpoint;
  includeAuxiliaryModel?: boolean;
}) {
  const permissionContext = (): PermissionContext => effectivePermissionContext(options.config, options.input);
  return {
    permissionContext,
    toolRuntimeContext(
      value: unknown,
      planTodo?: PilotDeckPlanTodoStateHandle,
      includeOneShotSubagent = false,
      execution?: AgentExecutionContext,
    ): PilotDeckToolRuntimeContext {
      const remote = asRecord(value);
      const { config, input, ports, checkpoint } = options;
      const model = options.includeAuxiliaryModel === false ? undefined : ports.model;
      const identity = input.execution?.identity;
      const trustedExecution = identity?.runId?.trim() && identity.operationId?.trim()
        && execution?.sessionId === input.turn.sessionId && execution.turnId === input.turn.turnId
        && execution.runId === identity.runId && execution.operationId === identity.operationId
        ? execution : undefined;
      const auxiliaryModel = model?.forExecution
        ? trustedExecution ? model.forExecution(trustedExecution) : {
            stream() { throw new Error("Host auxiliary model requires a trusted execution binding."); },
          }
        : model?.forTurn?.({ sessionId: input.turn.sessionId, turnId: input.turn.turnId, projectPath: config.cwd }) ?? model;
      const planDirectoryPath = ports.planMode?.planFileManager?.getPlanDirectoryPath();
      const fileState = checkpoint.toolContextState();
      return {
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        ...(identity?.operationDeadline === undefined ? {} : { operationDeadline: identity.operationDeadline }),
        ...(trustedExecution && identity?.runId && identity.operationId ? { execution: copyHookExecutionIdentity({
          sessionId: input.turn.sessionId,
          turnId: input.turn.turnId,
          runId: identity.runId,
          operationId: identity.operationId,
          ...(identity.idempotencyKey === undefined ? {} : { idempotencyKey: identity.idempotencyKey }),
        }, input.turn) } : {}),
        messageId: input.turn.turnId,
        cwd: config.cwd,
        ...(input.execution?.abortSignal ? { abortSignal: input.execution?.abortSignal } : {}),
        ...(config.subagentTimeoutMs ? { subagentTimeoutMs: config.subagentTimeoutMs } : {}),
        ...(typeof remote?.currentToolCallId === "string" ? { currentToolCallId: remote.currentToolCallId } : {}),
        ...(remote?.outputTruncated === undefined
          ? {}
          : typeof remote.outputTruncated === "boolean"
            ? { outputTruncated: remote.outputTruncated }
            : (() => { throw new Error("Sidecar tool context outputTruncated must be a boolean."); })()),
        ...(config.toolAliases ? { toolAliases: config.toolAliases } : {}),
        permissionMode: config.permissionMode,
        permissionContext: {
          ...permissionContext(),
          ...(planDirectoryPath ? { planDirectoryPath } : {}),
        },
        runMode: config.runMode ?? "agent",
        // This is host-owned availability, not a channel serialized over the
        // wire. ToolRuntime needs it to distinguish dedicated elicitation from
        // ordinary prompt-based interaction.
        canElicit: input.policy?.canElicit === true && ports.interaction?.elicitation !== undefined,
        ...(ports.toolExecution?.auditRecorder ? { auditRecorder: ports.toolExecution.auditRecorder } : {}),
        ...(ports.clock?.now ? { now: ports.clock.now } : {}),
        ...(config.includeToolProgress === true && ports.eventEmitter
          ? {
              progress: (event) => {
                ports.eventEmitter?.({
                  type: "tool_progress",
                  sessionId: input.turn.sessionId,
                  turnId: input.turn.turnId,
                  toolCallId: event.toolCallId,
                  toolName: event.toolName,
                  message: event.message,
                  ...(event.metadata ? { metadata: event.metadata } : {}),
                  createdAt: event.createdAt,
                });
              },
            }
          : {}),
        env: buildTurnEnvironment(config.env, config.cwd, input.turn.sessionId, input.turn.turnId),
        ...(config.maxResultBytes ? { maxResultBytes: config.maxResultBytes } : {}),
        ...(auxiliaryModel ? { model: auxiliaryModel } : {}),
        ...(ports.interaction?.elicitation ? { elicitation: ports.interaction.elicitation } : {}),
        ...(ports.interaction?.userDialog ? { userDialog: ports.interaction.userDialog } : {}),
        ...(ports.toolExecution?.fileHistory ? { fileHistory: ports.toolExecution.fileHistory } : {}),
        ...(config.subagentDepth !== undefined ? { subagentDepth: config.subagentDepth } : {}),
        ...(includeOneShotSubagent && ports.subagent?.oneShot
          ? {
              subagent: ports.subagent.oneShot.createForkApi({
                sessionId: input.turn.sessionId,
                turnId: input.turn.turnId,
                parentFileState: fileState,
                ...(identity?.operationDeadline === undefined ? {} : { operationDeadline: identity.operationDeadline }),
              }),
            }
          : {}),
        ...(config.modelMultimodal ? { modelMultimodal: config.modelMultimodal } : {}),
        ...(config.maxOutputTokens ? { maxOutputTokens: config.maxOutputTokens } : {}),
        readFileState: fileState.readFileState,
        allowedReadFiles: fileState.allowedReadFiles,
        writeSnapshots: fileState.writeSnapshots,
        ...(ports.toolExecution?.fileUpdateNotifier ? { fileUpdateNotifier: ports.toolExecution.fileUpdateNotifier } : {}),
        ...(planTodo ? { planTodo } : {}),
        ...(ports.goal ? { goal: ports.goal.forSession(input.turn.sessionId) } : {}),
        ...(planDirectoryPath
          ? {
              planDirectory: {
                path: planDirectoryPath,
                resolve: (filePath: string) => ports.planMode?.planFileManager?.resolvePlanFilePath(filePath, config.cwd),
                read: (filePath: string) => ports.planMode?.planFileManager?.readPlanFile(filePath, config.cwd),
              },
            }
          : {}),
      };
    },
    executionContext(call: ModuleCallRequest): AgentExecutionContext {
      const { input } = options;
      return {
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        runId: input.execution?.identity?.runId ?? call.runId,
        operationId: input.execution?.identity?.operationId ?? call.operationId,
        ...(input.execution?.identity?.idempotencyKey ? { idempotencyKey: input.execution.identity.idempotencyKey } : {}),
        ...(input.execution?.identity?.operationDeadline ? { operationDeadline: input.execution?.identity.operationDeadline } : {}),
        ...(input.execution?.abortSignal ? { abortSignal: input.execution?.abortSignal } : {}),
        ...(input.execution?.workspaceId ? { workspaceId: input.execution.workspaceId } : {}),
        ...(input.execution?.storageConfigVersion ? { storageConfigVersion: input.execution.storageConfigVersion } : {}),
        ...(input.host?.invocationLogSink ? { invocationLogSink: input.host.invocationLogSink } : {}),
        ...(input.host?.observation ? { runtimeCorrelation: input.host.observation.correlation } : {}),
      };
    },
    contextIdentity(source: Record<string, unknown> | undefined): Record<string, unknown> {
      const { config, input } = options;
      return {
        ...(source ?? {}),
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        cwd: config.cwd,
        permissionMode: config.permissionMode,
        runMode: config.runMode ?? "agent",
        ...(input.execution?.abortSignal ? { abortSignal: input.execution?.abortSignal } : {}),
      };
    },
  };
}

function effectivePermissionContext(config: AgentRuntimeConfig, input: AgentLoopInput): PermissionContext {
  return {
    ...config.permissionContext,
    cwd: config.cwd,
    mode: config.permissionMode,
    canPrompt: input.policy?.canPrompt ?? config.permissionContext.canPrompt,
    rules: config.permissionContext.rules,
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}
