import type { AgentContextPrepareInput, AgentPreparedContext } from "../../context/ContextRuntime.js";
import type { AgentLoopPolicy } from "./AgentLoopInput.js";

/** 产品策略只贡献请求内容，不持有循环、压缩或模型状态。 */
export interface RequestPolicyPort {
  prepare(input: AgentContextPrepareInput, policy?: AgentLoopPolicy): Promise<AgentContextPrepareInput>;
  /** 在上下文准备后修改内容；改变消息时须清除旧缓存断点，最终组装会重建缓存计划。 */
  finalize(prepared: AgentPreparedContext, policy: Pick<AgentContextPrepareInput, "permissionMode">): AgentPreparedContext;
}
