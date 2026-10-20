import type { CanonicalMessage } from "../../model/index.js";
import type { AgentControlBoundaryTranscriptEntry } from "../../session/transcript/TranscriptEntry.js";
import type { ModelInvocationLogSink } from "../../storage/invocationStorage.js";
import type { AgentSteerMessage } from "../protocol/steer.js";
import type { AgentRunMode, AgentModelOverride } from "../protocol/input.js";
import type { AgentExecutionContext } from "../modules/protocol.js";
import type { PermissionMode, PermissionRuleSet } from "../../permission/index.js";
import type { CommitReceipt } from "../runtime/context/CommitReceipt.js";

export type AgentStatusMessage = {
  event: string;
  kind: "status" | "error";
  text: string;
  detail?: Record<string, unknown>;
};

export type AgentLoopSavedSteer = Readonly<{
  sessionId: string;
  sourceTurnId: string;
  itemId: string;
  message: CanonicalMessage;
  receipt: CommitReceipt;
}>;

export type AgentLoopTurnInput = {
  sessionId: string;
  turnId: string;
  messages: CanonicalMessage[];
  messageEntries?: readonly ({ entryId: string; position: number } | null)[];
  /** Host-restored saved items already present in the initial messages; never replayed. */
  savedSteer?: readonly AgentLoopSavedSteer[];
};

export type AgentLoopPolicy = {
  maxTurns?: number;
  runMode?: AgentRunMode;
  permissionMode?: PermissionMode;
  basePermissionMode?: PermissionMode;
  permissionRules?: Partial<PermissionRuleSet>;
  allowedReadFiles?: string[];
  allowPlanModeTools?: boolean;
  canPrompt?: boolean;
  canElicit?: boolean;
  modelOverride?: AgentModelOverride;
};

export type AgentLoopExecution = {
  identity?: Pick<AgentExecutionContext, "runId" | "operationId" | "idempotencyKey" | "operationDeadline">;
  workspaceId?: string;
  storageConfigVersion?: string;
  abortSignal?: AbortSignal;
};

export type AgentLoopHost = {
  /** Host-only observer; never exposed to plugin services or serialized as a capability. */
  observation?: import("../runtime/observation/RuntimeObservation.js").RuntimeObservation;
  persistence?: {
    commitMessage?: (message: CanonicalMessage, operationId: string) => Promise<import("../runtime/context/CommitReceipt.js").CommitReceipt>;
    commitCompaction?: (input: { boundary: AgentControlBoundaryTranscriptEntry["boundary"]; messages: CanonicalMessage[] }, operationId: string) => Promise<import("../runtime/context/CommitReceipt.js").CommitReceipt>;
    onDurableMessage?: (message: CanonicalMessage) => void | Promise<void>;
    onCompactPersisted?: (input: {
      boundary: AgentControlBoundaryTranscriptEntry["boundary"];
      messages: CanonicalMessage[];
    }) => void | Promise<void>;
  };
  status?: {
    onAgentStatusMessage?: (status: AgentStatusMessage) => void | Promise<void>;
  };
  steer?: {
    commitSteerMessage?: (itemId: string, message: CanonicalMessage) => Promise<{
      message: CanonicalMessage; receipt: import("../runtime/context/CommitReceipt.js").CommitReceipt;
    }>;
    drainSteerMessages?: () => AgentSteerMessage[] | Promise<AgentSteerMessage[]>;
    drainOrCloseSteerMailbox?: () =>
      | { messages: AgentSteerMessage[]; closed: boolean }
      | Promise<{ messages: AgentSteerMessage[]; closed: boolean }>;
    /** 宿主显式领取并保存消息；sidecar 通过 persist_steer 等待保存完成。 */
    persistSteerMessage?: (itemId: string, message: CanonicalMessage) => CanonicalMessage | void | Promise<CanonicalMessage | void>;
    onSteerApplied?: (itemId: string, message: CanonicalMessage) => void;
  };
  invocationLogSink?: ModelInvocationLogSink;
};

export type AgentLoopInput<E extends object = {}> = {
  turn: AgentLoopTurnInput;
  policy?: AgentLoopPolicy;
  execution?: AgentLoopExecution;
  host?: AgentLoopHost;
  readonly extensions?: Readonly<Partial<E>>;
};

/** Host-only inputs are narrowed by the installed extension parsers. */
export type AgentLoopRuntimeInput = AgentLoopInput<Record<string, unknown>>;
