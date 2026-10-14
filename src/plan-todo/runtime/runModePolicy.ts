import type { AgentRunMode } from "../../agent/protocol/input.js";

/** 运行模式策略由 plan-todo 维护；显式覆盖优先，否则沿用会话配置，首次默认 agent。 */
export function applyRunModeOverride(
  state: { runMode?: AgentRunMode },
  runMode?: AgentRunMode,
): void {
  if (runMode) {
    state.runMode = runMode;
  } else {
    state.runMode ??= "agent";
  }
}
