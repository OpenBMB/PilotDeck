import { seedAgentReadState } from "../../../tool/builtin/filesystem/seedReadState.js";
import { parseAgentLoopSeedStateProjection, serializeAgentLoopSeedStateProjection, } from "./seedStateProjection.js";
/**
 * Host-owned mutable file state for one sidecar turn.
 *
 * 文件工具共享本次执行的可变状态；构造和快照均复制，跨轮与子代理互不共享 Map。
 * wire seed 仅为兼容投影，sidecar 内核不持有第二份文件状态。
 */
export class HostToolCheckpoint {
    readFileState;
    writeSnapshots;
    allowedReadFiles = new Set();
    constructor(seedState, allowedReadFiles) {
        const seed = cloneSeedState(seedState);
        this.readFileState = seed?.readFileState ?? new Map();
        this.writeSnapshots = seed?.writeSnapshots ?? new Map();
        for (const filePath of seed?.allowedReadFiles ?? [])
            this.allowedReadFiles.add(filePath);
        for (const filePath of allowedReadFiles ?? [])
            this.allowedReadFiles.add(filePath);
    }
    toolContextState() {
        return {
            readFileState: this.readFileState,
            writeSnapshots: this.writeSnapshots,
            allowedReadFiles: [...this.allowedReadFiles],
        };
    }
    snapshot() {
        return cloneSeedState({
            readFileState: this.readFileState,
            writeSnapshots: this.writeSnapshots,
            allowedReadFiles: [...this.allowedReadFiles],
        }) ?? {};
    }
    allowReadFiles(filePaths) {
        for (const filePath of filePaths ?? [])
            this.allowedReadFiles.add(filePath);
    }
    seedReadState(config, filePath, mtimeMs) {
        return seedAgentReadState(config, {
            readFileState: this.readFileState,
            writeSnapshots: this.writeSnapshots,
            allowedReadFiles: this.allowedReadFiles,
        }, filePath, mtimeMs);
    }
}
function cloneSeedState(seedState) {
    return seedState
        ? parseAgentLoopSeedStateProjection(serializeAgentLoopSeedStateProjection(seedState))
        : undefined;
}
