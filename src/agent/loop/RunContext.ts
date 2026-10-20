/** 内核内部的单次运行状态；不进入公共输入或 sidecar 协议。 */
import type { CanonicalMessage, CanonicalUsage } from "../../model/index.js";
import type { AgentPermissionDenial } from "../protocol/result.js";
import type { LoopPluginRuntime } from "./plugins/LoopPluginRuntime.js";
import type { TurnFinalizer } from "./TurnFinalizer.js";

export type RunContext = {
  readonly state: {
    readonly messages: CanonicalMessage[];
    usage: CanonicalUsage;
    turnCount: number;
    finalMessage: CanonicalMessage | undefined;
    permissionDenials: AgentPermissionDenial[];
    structuredOutput: unknown;
  };
  readonly startedAt: string;
  readonly context: import("../runtime/context/ContextStore.js").ContextStore;
  readonly commits: import("./CommitLedger.js").CommitLedger;
  readonly executionRunId: string;
  readonly plugins: LoopPluginRuntime;
  readonly finalizer: TurnFinalizer;
  readonly preparation: import("./model/AgentLoopRequestPreparation.js").AgentLoopRequestPreparation;
};
