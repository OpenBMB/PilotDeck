import type { CanonicalMessage } from "../../model/index.js";
import type { AgentTurnResult } from "../protocol/result.js";

/** 仅描述停止原因；身份、用量、费用与提交轮次由主循环交给 Finalizer。 */
export type TurnTermination = Pick<AgentTurnResult, "type" | "stopReason" | "errors" | "finalMessage"> & {
  includeStructuredOutput?: boolean;
  /** 保留旧分支构造结果的时点，避免状态回调耗时改变完成时间。 */
  completedAt: string;
};
/** 请求准备与恢复阶段共用的停止决定；最终结果与终态事件仍由 Finalizer 生成。 */
export type TurnStopOutcome = {
  type: "stop";
  messages: CanonicalMessage[];
  finalMessage?: CanonicalMessage;
  termination: TurnTermination;
  captureErrored: boolean;
  failure?: NonNullable<AgentTurnResult["errors"]>[number];
};
