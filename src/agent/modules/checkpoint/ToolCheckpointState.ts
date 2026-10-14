import type { PilotDeckReadFileStateMap, PilotDeckWriteSnapshotMap } from "../../../tool/index.js";

/** 宿主保存的工具文件状态；执行时使用独立副本，跨轮由 runner 保存快照。 */
export type AgentLoopSeedState = {
  readFileState?: PilotDeckReadFileStateMap;
  writeSnapshots?: PilotDeckWriteSnapshotMap;
  allowedReadFiles?: string[];
};
