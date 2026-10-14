import type { AgentLoopSeedState } from "./ToolCheckpointState.js";
import { seedAgentReadState } from "../../../tool/builtin/filesystem/seedReadState.js";
import type { PilotDeckToolRuntimeContext } from "../../../tool/index.js";
import type {
  PilotDeckReadFileStateMap,
  PilotDeckWriteSnapshotMap,
} from "../../../tool/index.js";
import {
  parseAgentLoopSeedStateProjection,
  serializeAgentLoopSeedStateProjection,
} from "./seedStateProjection.js";

/**
 * Host-owned mutable file state for one sidecar turn.
 *
 * 文件工具共享本次执行的可变状态；构造和快照均复制，跨轮与子代理互不共享 Map。
 * wire seed 仅为兼容投影，sidecar 内核不持有第二份文件状态。
 */
export class HostToolCheckpoint {
  readonly readFileState: PilotDeckReadFileStateMap;
  readonly writeSnapshots: PilotDeckWriteSnapshotMap;
  private readonly allowedReadFiles = new Set<string>();

  constructor(seedState?: AgentLoopSeedState, allowedReadFiles?: Iterable<string>) {
    const seed = cloneSeedState(seedState);
    this.readFileState = seed?.readFileState ?? new Map();
    this.writeSnapshots = seed?.writeSnapshots ?? new Map();
    for (const filePath of seed?.allowedReadFiles ?? []) this.allowedReadFiles.add(filePath);
    for (const filePath of allowedReadFiles ?? []) this.allowedReadFiles.add(filePath);
  }

  toolContextState(): {
    readFileState: PilotDeckReadFileStateMap;
    writeSnapshots: PilotDeckWriteSnapshotMap;
    allowedReadFiles: string[];
  } {
    return {
      readFileState: this.readFileState,
      writeSnapshots: this.writeSnapshots,
      allowedReadFiles: [...this.allowedReadFiles],
    };
  }

  snapshot(): AgentLoopSeedState {
    return cloneSeedState({
      readFileState: this.readFileState,
      writeSnapshots: this.writeSnapshots,
      allowedReadFiles: [...this.allowedReadFiles],
    }) ?? {};
  }

  allowReadFiles(filePaths: Iterable<string> | undefined): void {
    for (const filePath of filePaths ?? []) this.allowedReadFiles.add(filePath);
  }

  seedReadState(
    config: Pick<PilotDeckToolRuntimeContext, "cwd" | "permissionMode" | "permissionContext">,
    filePath: string,
    mtimeMs: number,
  ): Promise<{ applied: boolean }> {
    return seedAgentReadState(config, {
      readFileState: this.readFileState,
      writeSnapshots: this.writeSnapshots,
      allowedReadFiles: this.allowedReadFiles,
    }, filePath, mtimeMs);
  }
}

function cloneSeedState(seedState: AgentLoopSeedState | undefined): AgentLoopSeedState | undefined {
  return seedState
    ? parseAgentLoopSeedStateProjection(serializeAgentLoopSeedStateProjection(seedState))
    : undefined;
}
