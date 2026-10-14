import type { PilotDeckToolRuntimeContext } from "../../tool/index.js";
import type { AgentLoopInput } from "./AgentLoopInput.js";

/** 外层按批次绑定工具服务；循环不认识计划、交互或子代理的装配方式。 */
export interface ToolContextPort {
  build(input: AgentLoopInput): PilotDeckToolRuntimeContext;
}
