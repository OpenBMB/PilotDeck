import type { AgentLoopRunner } from "../turn/TurnRunner.js";
import type { AgentRuntimeConfig } from "./AgentRuntimeConfig.js";
import type { AgentLoopSeedState } from "../modules/checkpoint/ToolCheckpointState.js";
import type { SidecarTransportContext } from "../modules/transport/sidecarHostModulePorts.js";
import type { SidecarModuleComposition } from "../modules/transport/sidecarHostModulePorts.js";

/**
 * 宿主创建 sidecar runner 的装配边界；测试可注入模拟 runner。
 * Session、scope、路由、子代理 inbox 和持久化仍由宿主拥有。
 */
export type AgentLoopRuntimeFactoryInput = {
  config: AgentRuntimeConfig;
  /** Host storage for internal sessions; never sent over the sidecar wire. */
  sessionStorage?: import("../../session/storage/ProjectSessionStorage.js").AgentProjectSessionStorage;
  contextRuntime?: import("../../context/ContextRuntime.js").AgentContextRuntime;
  internalSessionPorts?: {
    model: import("../modules/protocol.js").ModelInvokerPort;
    tools: import("../modules/protocol.js").ToolPort;
  };
  /** 显式宿主模块；禁止从 AgentTurnCapabilities aggregate 推导。 */
  sidecarModules: SidecarModuleComposition;
  auditRecorder?: import("../../tool/index.js").PilotDeckToolAuditRecorder;
  seedState?: AgentLoopSeedState;
  /** Owner-validated historical plugin state; never inferred from a terminal cache. */
  pluginState?: import("../loop/plugins/protocol.js").LoopPluginState;
  /** Optional sidecar-only transport/session context, separate from capabilities. */
  sidecarTransportContext?: SidecarTransportContext;
};

export type AgentLoopRuntimeFactory<E extends object = Record<string, unknown>> = (
  input: AgentLoopRuntimeFactoryInput,
) => AgentLoopRunner<E>;
