import type { CanonicalThinkingConfig, CanonicalToolChoice, MultimodalConstraints } from "../../model/index.js";
import type { PermissionContext, PermissionMode } from "../../permission/index.js";
import type { AgentRunMode } from "../protocol/input.js";

export type AgentRuntimeConfig = {
  provider: string;
  model: string;
  /** Multimodal constraints of the selected model (absent = text-only). */
  modelMultimodal?: MultimodalConstraints;
  cwd: string;
  /** Remote workspace tools retain their server-owned execution directory. */
  remoteWorkspace?: boolean;
  /** Durable JSONL transcript available for original-history lookup. */
  readonly transcriptPath?: string;
  projectKey?: string;
  systemPrompt?: string;
  maxOutputTokens?: number;
  thinking?: CanonicalThinkingConfig;
  toolChoice?: CanonicalToolChoice;
  /** Optional model/provider-specific aliases for emitted tool names. */
  toolAliases?: Record<string, string>;
  maxContextMessages?: number;
  stopOnStructuredOutput?: boolean;
  runMode?: AgentRunMode;
  permissionMode: PermissionMode;
  /** Subagents review against the original user request and parent model. */
  parentApproval?: import("../../permission/review/ApprovalPolicy.js").ApprovalContext;
  /** Who last set the current mode: "user" (UI/CLI) or "tool" (enter_plan_mode). */
  permissionModeOrigin?: "user" | "tool";
  /** Saved mode before entering plan mode, restored on exit. */
  permissionModeBeforePlan?: PermissionMode;
  permissionContext: PermissionContext;
  env?: NodeJS.ProcessEnv;
  pythonRuntime?: import('../../runtime/pythonRuntime.js').PythonRuntimeStatus;
  pythonLease?: {
    current(): import('../../runtime/pythonRuntime.js').PythonRuntimeSnapshot;
    ready: Promise<import('../../runtime/pythonRuntime.js').PythonRuntimeSnapshot>;
  };
  maxResultBytes?: number;
  writeSnapshotPolicy?: import("../../pilot/config/types.js").PilotToolsConfig["writeSnapshotPolicy"];
  metadata?: Record<string, unknown>;
  /** Marks the agent as a subagent. RouterRuntime uses this for sticky/scenario decisions. */
  isSubagent?: boolean;
  /**
   * Subagent fork depth — incremented on each level of `agent` tool fork.
   * Top-level agent runs at depth 0; `agent` tool refuses to spawn another
   * subagent once `subagentDepth >= maxSubagentDepth`. Default 0.
   */
  subagentDepth?: number;
  /**
   * Cap on `subagentDepth`. Defaults to 1 (one level of forking allowed,
   * but no nested forks). Increase only when intentional.
   */
  maxSubagentDepth?: number;
  /** Optional default model/caps for forked subagents. Omitted means inherit this agent's model. */
  subagentModel?: {
    provider: string;
    model: string;
    modelMultimodal?: MultimodalConstraints;
    maxContextTokens?: number;
    maxOutputTokens?: number;
  };
  /** Optional timeout budget for forked subagents spawned by the `agent` tool. */
  subagentTimeoutMs?: number;
  /** Enable automatic JSON self-correction retry on invalid_tool_arguments. Default false. */
  jsonSelfCorrect?: boolean;
  /**
   * The agent's default-model context window (tokens). Passed through so the
   * loop can compare it with the routed model's window and trigger a
   * post-routing compaction pass when the routed window is smaller.
   */
  maxContextTokens?: number;
};
