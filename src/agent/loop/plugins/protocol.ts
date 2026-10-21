import type { AgentLoopInput } from "../AgentLoopInput.js";
import type { PreparedModelInvocation } from "../../modules/protocol.js";
import type { LoopServices } from "./services.js";
import type { CanonicalMessage, CanonicalModelRequest, CanonicalToolCall } from "../../../model/index.js";
import type { PilotDeckToolResult } from "../../../tool/index.js";
import type { AgentEvent } from "../../protocol/events.js";
import type { AgentTurnResult } from "../../protocol/result.js";
import type { AgentStatusMessage } from "../AgentLoopInput.js";
import type { ModelResponseOutcome } from "../model/streamModelResponse.js";
import type { TurnTermination } from "../TurnStopOutcome.js";
import type { AgentControlBoundaryTranscriptEntry } from "../../../session/transcript/TranscriptEntry.js";

export const LOOP_PLUGIN_API_VERSION = 2;
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type LoopPluginConfig = { preset?: "minimal" | "legacy"; plugins?: Array<{ id: string; options?: JsonValue }> };
export type LoopPluginState = Record<string, { version: number; value: JsonValue }>;
/** One owner-confirmed snapshot, not a complete history of plugin state. */
export type LoopPluginStateHistory = {
  readonly version: 1;
  readonly sessionId: string;
  readonly anchor: { readonly entryId: string; readonly sequence: number };
  readonly state: LoopPluginState;
};
export type LoopStage = "beforeRequest" | "requestBuilt" | "requestRouted" | "beforeMessageCommit" | "afterMessageCommit" | "beforeTools" | "beforeToolCommit" | "afterToolCommit" | "beforeStop" | "instructionsLoaded" | "beforeModel" | "afterModel" | "afterInvocation" | "modelError" | "requestConsumed" | "beforeComplete";
export type DeepReadonly<T> = T extends (...args: never[]) => unknown ? T : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

/** 每次阶段的独立快照，不包含宿主回调或可变执行对象。 */
export type LoopSnapshot = {
  context?: import("../../runtime/context/ContextStore.js").ContextSnapshot;
  sessionId: string;
  turnId: string;
  messages: CanonicalMessage[];
  finalMessage?: CanonicalMessage;
  request?: CanonicalModelRequest;
  response?: ModelResponseOutcome["assembled"];
  calls?: CanonicalToolCall[];
  results?: PilotDeckToolResult[];
  structuredOutput?: unknown;
  input: Omit<AgentLoopInput, "host" | "execution">;
  prepared?: PreparedModelInvocation;
  modelOutcome?: ModelResponseOutcome;
  error?: { message: string; details?: import("../../../model/index.js").CanonicalModelError };
  accounting?: unknown;
  runId?: string;
  route?: { provider: string; model: string };
  routedMaxOutputTokens?: number;
};
export type LoopEffect =
  | { type: "finalMessage"; message?: CanonicalMessage }
  | { type: "structuredOutput"; value: unknown }
  | { type: "compactResult"; compact: Parameters<typeof import("../compaction/compactionSupport.js").persistCompactSnapshot>[1] }
  | { type: "appendContext"; messages: CanonicalMessage[] }
  | { type: "replaceContext"; messages: CanonicalMessage[]; sources?: readonly import("../../runtime/context/ContextStore.js").SourceMapping[] }
  | { type: "commitMessage"; message: CanonicalMessage }
  | { type: "compact"; boundary: AgentControlBoundaryTranscriptEntry["boundary"]; messages: CanonicalMessage[] }
  | { type: "request"; request: CanonicalModelRequest }
  | { type: "toolResults"; results: PilotDeckToolResult[] }
  | { type: "status"; status: AgentStatusMessage }
  | { type: "event"; event: Exclude<AgentEvent, { type: "turn_completed" | "turn_failed" }> };
export type LoopDecision =
  | { type: "proceed" }
  | { type: "retry"; reason: string; advance?: boolean; notify?: boolean }
  | { type: "stop"; reason: string; error?: boolean; termination?: TurnTermination; captureErrored?: boolean };
export type LoopAction = { effects?: LoopEffect[]; decision?: LoopDecision };
/** 请求修改、压缩与结果转换仅能出现在对应提交前的阶段。 */
type EffectFor<S extends LoopStage> = S extends "afterMessageCommit" ? Extract<LoopEffect, { type: "status" | "event" }>
  : S extends "beforeToolCommit" ? Extract<LoopEffect, { type: "status" | "event" | "toolResults" }>
  : Exclude<LoopEffect, { type: "request" | "toolResults" | "compact" | "appendContext" | "replaceContext" | "commitMessage" }>
  | (S extends "requestBuilt" | "requestRouted" | "beforeToolCommit" ? never : Extract<LoopEffect, { type: "appendContext" | "replaceContext" | "commitMessage" }>)
  | (S extends "requestBuilt" | "requestRouted" ? Extract<LoopEffect, { type: "request" }> : never)
  | (S extends "beforeToolCommit" ? Extract<LoopEffect, { type: "toolResults" }> : never)
  | (S extends "beforeRequest" | "requestRouted" ? Extract<LoopEffect, { type: "compact" }> : never);
export type StageAction<S extends LoopStage> = { effects?: EffectFor<S>[]; decision?: S extends "afterMessageCommit" | "beforeModel" | "afterModel" | "requestConsumed" ? { type: "proceed" } : LoopDecision };
export type LoopHandler<S extends LoopStage> = (snapshot: DeepReadonly<LoopSnapshot>) =>
  StageAction<S> | Promise<StageAction<S>> | AsyncGenerator<EffectFor<S>, StageAction<S>, unknown>;
export type LoopPluginInstance = {
  order?: Partial<Record<LoopStage, { before?: string[]; after?: string[] }>>;
  hooks?: { [S in LoopStage]?: LoopHandler<S> };
  observe?(event: DeepReadonly<AgentEvent>): void | Promise<void>;
  finish?(result: DeepReadonly<AgentTurnResult> | undefined): void | Promise<void>;
  snapshot?(): { version: number; value: JsonValue };
  dispose?(): void | Promise<void>;
};
export type LoopPlugin = {
  id: string;
  apiVersion: 2;
  /** Optional framework-managed schema; migrations are synchronous JSON data transforms. */
  state?: {
    readonly version: number;
    migrate?: (state: Readonly<{ version: number; value: JsonValue }>) => { version: number; value: JsonValue };
  };
  create(context: Readonly<{ options: JsonValue; signal?: AbortSignal; state?: Readonly<{ version: number; value: JsonValue }>; services: LoopServices }>): LoopPluginInstance | Promise<LoopPluginInstance>;
};

/** 内置策略也使用显式提交效果；兼容事件仍保持原有顺序。 */
export type PolicyEffect = AgentEvent | { type: "loop_status"; status: AgentStatusMessage } | { type: "loop_persist"; message: CanonicalMessage }
  | { type: "loop_compact"; compact: Parameters<typeof import("../compaction/compactionSupport.js").persistCompactSnapshot>[1] };
export type PolicyTermination = TurnTermination;
