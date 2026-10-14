/** 每批构造工具上下文；绑定当前 turn 服务，读取实时权限与配置。 */
import type { ToolContextPort } from "../loop/ToolContextPort.js";
import type { GoalPort } from "../../goal/protocol/types.js";
import type { PilotDeckToolRuntimeContext } from "../../tool/index.js";
import type { AgentEventEmitter } from "../protocol/events.js";
import type { AgentRuntimeConfig } from "../runtime/AgentRuntimeConfig.js";
import { buildTurnEnvironment } from "../turn/TurnEnvironment.js";
import type { AgentLoopInput } from "../loop/AgentLoopInput.js";
import type { AuxiliaryModelPort, InteractionPort, PlanModePort, SubagentPort } from "../loop/AgentTurnCapabilities.js";

export type ToolContextServices = Pick<PilotDeckToolRuntimeContext, "auditRecorder" | "fileHistory" | "fileUpdateNotifier"> & {
  planMode?: PlanModePort;
  interaction?: InteractionPort;
  subagent?: SubagentPort;
  auxiliary?: AuxiliaryModelPort;
  goal?: GoalPort;
  events?: { emit?: AgentEventEmitter };
};

export class ToolContextBuilder implements ToolContextPort {
  constructor(
    private readonly config: AgentRuntimeConfig,
    private readonly services: ToolContextServices,
    private readonly now: () => Date,
  ) {}

  /** 组装本地工具权限、环境和服务句柄；远程调用仍由 transport 投影和宿主补齐。 */
  build(input: AgentLoopInput): PilotDeckToolRuntimeContext {
    const planDirectoryPath = this.services.planMode?.planFileManager?.getPlanDirectoryPath();
    const planTodo = this.services.planMode?.planTodoManager?.forSession(input.turn.sessionId);
    const canPrompt = input.policy?.canPrompt ?? this.config.permissionContext.canPrompt;
    const permissionContext = {
      ...this.config.permissionContext,
      cwd: this.config.cwd,
      canPrompt,
      ...(planDirectoryPath ? { planDirectoryPath } : {}),
    };
    const auxiliaryModel = this.services.auxiliary?.forTurn?.({
      sessionId: input.turn.sessionId,
      turnId: input.turn.turnId,
      projectPath: this.config.cwd,
    }) ?? this.services.auxiliary;
    return {
      sessionId: input.turn.sessionId,
      turnId: input.turn.turnId,
      // 文件历史按提交分组，同一提交内的编辑和写入可作为一批回退。
      messageId: input.turn.turnId,
      cwd: this.config.cwd,
      abortSignal: input.execution?.abortSignal,
      subagentTimeoutMs: this.config.subagentTimeoutMs,
      toolAliases: this.config.toolAliases,
      runMode: this.config.runMode ?? "agent",
      permissionMode: this.config.permissionMode,
      permissionContext,
      canElicit: input.policy?.canElicit === true && this.services.interaction?.elicitationAvailable === true,
      auditRecorder: this.services.auditRecorder,
      now: this.now,
      env: buildTurnEnvironment(
        this.config.env,
        this.config.cwd,
        input.turn.sessionId,
        input.turn.turnId,
      ),
      maxResultBytes: this.config.maxResultBytes,
      ...(this.config.includeToolProgress === true && this.services.events?.emit
        ? {
          progress: (event: import("../../tool/index.js").PilotDeckToolProgressEvent) => {
            this.services.events?.emit?.({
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
      // 需要辅助模型调用的工具使用已绑定本次提交身份的能力；路由和重试由能力实现负责。
      ...(auxiliaryModel ? { model: auxiliaryModel } : {}),
      elicitation: this.services.interaction?.elicitation,
      userDialog: this.services.interaction?.userDialog,
      fileHistory: this.services.fileHistory,
      subagentDepth: this.config.subagentDepth ?? 0,
      ...(this.services.subagent?.oneShot ? {
        subagent: this.services.subagent?.oneShot.createForkApi({
          sessionId: input.turn.sessionId,
          turnId: input.turn.turnId,
          workspaceId: input.execution?.workspaceId,
          storageConfigVersion: input.execution?.storageConfigVersion,
          invocationLogSink: input.host?.invocationLogSink,
        }),
      } : {}),
      modelMultimodal: this.config.modelMultimodal,
      maxOutputTokens: this.config.maxOutputTokens,
      fileUpdateNotifier: this.services.fileUpdateNotifier,
      ...(planTodo ? { planTodo } : {}),
      ...(this.services.goal ? { goal: this.services.goal.forSession(input.turn.sessionId) } : {}),
      ...(planDirectoryPath
        ? {
          planDirectory: {
            path: planDirectoryPath,
            resolve: (filePath: string) =>
              this.services.planMode?.planFileManager?.resolvePlanFilePath(filePath, this.config.cwd),
            read: (filePath: string) =>
              this.services.planMode?.planFileManager?.readPlanFile(filePath, this.config.cwd),
          },
        }
        : {}),
    };
  }

}
