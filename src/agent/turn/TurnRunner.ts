import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { constructionScope, domainModuleAssembly } from "../runtime/DomainModuleAssembly.js";
import { AgentRuntimeError, agentError, normalizeAgentError } from "../protocol/errors.js";
import type { AgentEvent } from "../protocol/events.js";
import type { AgentInput, AgentModelOverride } from "../protocol/input.js";
import type { AgentRunMode } from "../protocol/input.js";
import type { AgentTurnResult } from "../protocol/result.js";
import type { AgentLoopInput, AgentLoopSavedSteer } from "../loop/AgentLoopInput.js";
import type { AgentLoopSeedState } from "../modules/checkpoint/ToolCheckpointState.js";
import type { AgentTranscriptWriter } from "../../session/transcript/TranscriptWriter.js";
import { TurnInputProcessor, snapshotInputMessages, type TurnInputProcessorResult } from "./TurnInputProcessor.js";
import type { CanonicalMessage, CanonicalUsage } from "../../model/index.js";
import type { LifecycleRuntime } from "../../lifecycle/index.js";
import type { PermissionMode, PermissionRuleSet } from "../../permission/index.js";
import type { AgentStatusMessageInput, AgentTranscriptWriterState } from "../../session/transcript/TranscriptWriter.js";
import type { SessionMetadataStore } from "../../session/metadata/SessionMetadataStore.js";
import type { SessionMetadataValue } from "../../session/transcript/TranscriptEntry.js";
import { classifyDurableMessageEntry } from "../../session/transcript/TranscriptEntry.js";
import type { SessionTitleGenerator } from "../../session/title/SessionTitleGenerator.js";
import type { SessionTitlePort } from "../../session/title/SessionTitlePort.js";
import type { PromptSuggestionGenerator } from "../../session/prompt/PromptSuggestionGenerator.js";
import { createVisibleErrorStatusDetail } from "../../status/agentStatus.js";
import { FileArtifactCollector, type FileArtifact } from "../../session/artifacts/index.js";
import { TurnSteerDelivery, type TurnSteerPort } from "./TurnSteerDelivery.js";
import { AgentSessionEventRecorder } from "../session/AgentSessionEventRecorder.js";
import { isAgentLoopResultUnknownError } from "../modules/transport/operationLedger.js";
import { LifecycleUnitEvents, type LifecycleUnitDescriptor, type LifecycleUnitEventHandler } from "../lifecycle/lifecycleUnits.js";
import { HostTurnUnitRuntime, type HostTurnStage, type HostTurnUnit } from "./HostTurnUnitRuntime.js";
import { RuntimeObservation, observeGenerator } from "../runtime/observation/RuntimeObservation.js";
import { commitTranscript } from "../runtime/context/CommitReceipt.js";
import { createTurnObservation } from "../runtime/observation/TraceStore.js";
import { snapshotCandidate } from "../../session/metadata/snapshotCandidate.js";
import { commitLoopPluginStateHistory } from "../../session/plugins/LoopPluginStateHistory.js";
import { isModelCleanupFailure } from "../../model/streaming/cleanupErrorSource.js";

export type { HostTurnStage } from "./HostTurnUnitRuntime.js";

export type TurnRunnerOptions = {
  sessionId: string;
  turnId: string;
  messages: CanonicalMessage[];
  messageEntries?: readonly ({ entryId: string; position: number } | null)[];
  savedSteer?: readonly AgentLoopSavedSteer[];
  input: AgentInput;
  /** Host-owned execution identity forwarded unchanged to the loop provider. */
  execution?: Pick<import("../modules/protocol.js").AgentExecutionContext, "runId" | "operationId" | "idempotencyKey" | "operationDeadline">;
  workspaceId?: string;
  storageConfigVersion?: string;
  invocationLogSink?: import("../../storage/invocationStorage.js").ModelInvocationLogSink;
  observation?: RuntimeObservation;
  /** Host-only parameters for the installed sidecar extensions. */
  extensions?: Readonly<Record<string, unknown>>;
  maxTurns?: number;
  runMode?: AgentRunMode;
  permissionMode?: PermissionMode;
  allowedReadFiles?: string[];
  /** The user's actual permission preference before plan-mode override. */
  basePermissionMode?: PermissionMode;
  /** Allow model-visible plan mode tools for this turn. */
  allowPlanModeTools?: boolean;
  canPrompt?: boolean;
  canElicit?: boolean;
  permissionRules?: Partial<PermissionRuleSet>;
  abortSignal?: AbortSignal;
  /** Synthetic messages appended after user input; stored with metadata.synthetic flag. */
  syntheticMessages?: CanonicalMessage[];
  modelOverride?: AgentModelOverride;
  modelSelection?: NonNullable<SessionMetadataValue["modelSelection"]>;
  steer?: TurnSteerPort;
  /** @internal The queued-turn path committed turn_started before session hooks. */
  turnAlreadyStarted?: boolean;
  /** Host-only lifecycle binding; never forwarded to the Loop or sidecar. */
  hostLifecycle?: HostTurnLifecycle;
};

export interface HostTurnLifecycle {
  start(): Promise<void>;
  end(result: AgentTurnResult | undefined): Promise<void>;
  settle(result: TurnRunnerResult | undefined): void;
}

export type TurnRunnerResult = {
  result: AgentTurnResult;
  messages: CanonicalMessage[];
  pluginStateCandidate?: import("../loop/plugins/protocol.js").LoopPluginState;
};

export type TurnRunnerRuntimeContext = {
  cwd: string;
  transcriptPath: string;
  /** Disable Agent-generated file artifact collection for non-project chats. */
  collectFileArtifacts?: boolean;
};

export type TurnRunnerRuntimeReloadSnapshot = {
  runtimeContext: TurnRunnerRuntimeContext;
  transcriptWriterState?: AgentTranscriptWriterState;
  metadata?: SessionMetadataValue;
};

export interface AgentLoopRunner<E extends object = Record<string, unknown>> {
  run(input: AgentLoopInput<E>): AsyncGenerator<AgentEvent, TurnRunnerResult, unknown>;
  snapshotFileState(): AgentLoopSeedState;
  seedReadState?(filePath: string, mtimeMs: number): Promise<{ applied: boolean }>;
  dispose?(): Promise<void>;
}

export type TurnRunnerDependencies = {
  metadataStore?: SessionMetadataStore;
  /** Preferred DSH-style provider seam for title generation. */
  sessionTitleProvider?: SessionTitlePort;
  /** @deprecated Use sessionTitleProvider. */
  sessionTitleGenerator?: SessionTitleGenerator;
  /** Optional Gateway-owned generator for SDK promptSuggestions. */
  promptSuggestionGenerator?: PromptSuggestionGenerator;
  autoGenerateSessionTitle?: boolean;
  eventRecorder?: AgentSessionEventRecorder;
};

type PendingSessionTitle = {
  controller: AbortController;
  cleanup: () => void;
  completed: boolean;
  title: string | null;
  messageSequences: readonly number[];
  /** Settles after the provider call and its metadata continuation finish. */
  promise: Promise<void>;
};

interface TurnInputState {
  accepted?: TurnInputProcessorResult;
  allAcceptedMessages: CanonicalMessage[];
  messages: CanonicalMessage[];
  acceptedInputSequence?: number;
  acceptedEntryId?: string;
  hooks?: Awaited<ReturnType<LifecycleRuntime["dispatch"]>>;
  prompt: string;
}

const SESSION_LISTING_PROMPT_MAX_CHARS = 1_200;

export class TurnRunner {
  readonly moduleAssembly;
  private disposed = false;
  private disposePromise?: Promise<void>;
  private pendingSessionTitle: PendingSessionTitle | undefined;
  private sessionTitleDisposalReason?: DOMException;
  private readonly sessionTitleErrors: unknown[] = [];
  private readonly unitEvents = new LifecycleUnitEvents<HostTurnStage>();
  private lastUnits: LifecycleUnitDescriptor<HostTurnStage>[] = [];
  readonly sessionEventRecorder: AgentSessionEventRecorder;

  constructor(
    private readonly loop: AgentLoopRunner,
    private readonly transcript: AgentTranscriptWriter,
    private readonly inputProcessor = new TurnInputProcessor(),
    private readonly now: () => Date = () => new Date(),
    private readonly lifecycle?: LifecycleRuntime,
    private readonly runtimeContext: TurnRunnerRuntimeContext = {
      cwd: process.cwd(),
      transcriptPath: "",
    },
    private readonly turnDependencies: TurnRunnerDependencies = {},
  ) {
    this.moduleAssembly = domainModuleAssembly({ moduleId: "AgentLoopRunnerHost", implementation: this, scope: constructionScope(), methods: ["run", "dispose"],
      dependencies: [{ port: "AgentLoopRunner", value: loop, methods: ["run"] }, { port: "AgentTranscriptWriter", value: transcript, methods: ["recordTurnResult", "recordDurableMessage"] }],
      state: [{ entity: "turn", field: "result", kind: "projection", source: "host turn settlement and transcript", revision: "turn identity", persistenceOwner: "original transcript writer" }], entities: [],
      lifecycle: { activate: "constructor", ready: "borrowed loop/transcript validated", stopAccepting: "disposed guard", drain: "host execution owner and shared disposal", dispose: "original runner disposal", rollback: "no writer ownership transfer" } });
    this.sessionEventRecorder = turnDependencies.eventRecorder ?? new AgentSessionEventRecorder(transcript);
  }

  /**
   * Appends a Gateway-owned status through this turn runner's existing
   * transcript writer. A live session must never be restored into a second
   * writer just to record a status event.
   */
  async recordAgentStatusMessage(
    sessionId: string,
    turnId: string,
    status: AgentStatusMessageInput,
  ): Promise<boolean> {
    if (!this.transcript.recordAgentStatusMessage) return false;
    await this.transcript.recordAgentStatusMessage(sessionId, turnId, status);
    return true;
  }

  describeUnits(): LifecycleUnitDescriptor<HostTurnStage>[] {
    return structuredClone(this.lastUnits);
  }

  subscribeUnitEvents(handler: LifecycleUnitEventHandler<HostTurnStage>): () => void {
    return this.unitEvents.subscribe(handler);
  }

  async *run(options: TurnRunnerOptions): AsyncGenerator<AgentEvent, TurnRunnerResult, unknown> {
    options = {
      ...options,
      input: snapshotCandidate(options.input),
      syntheticMessages: snapshotInputMessages(options.syntheticMessages ?? []),
      ...(options.modelSelection ? { modelSelection: snapshotCandidate(options.modelSelection) } : {}),
    };
    const observation = createTurnObservation(options, options.sessionId, options.turnId);
    const releaseObservation = observation.retainProducer();
    try { return yield* observeGenerator(observation, this.runObserved({ ...options, observation })); }
    finally { releaseObservation(); }
  }

  private async *runObserved(options: TurnRunnerOptions): AsyncGenerator<AgentEvent, TurnRunnerResult, unknown> {
    let executionResult: TurnRunnerResult | undefined;
    let finalization: Promise<TurnRunnerResult | undefined> | undefined;
    let entered = false;
    let started = options.turnAlreadyStarted === true;
    let primaryError: unknown;
    let hostResult: TurnRunnerResult | undefined;
    let committed = false;
    const input: TurnInputState = { allAcceptedMessages: [], messages: options.messages, prompt: "" };
    const units = new HostTurnUnitRuntime({
      sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId ?? randomUUID(),
    }, this.unitEvents);
    const lifecycle = options.hostLifecycle;
    const definitions: HostTurnUnit[] = [];
    definitions.push({
      id: "host.turn.accept-input", owner: "TurnRunner", stage: "hostInput",
      before: ["host.turn.commit-input"],
      execute: () => {
        input.accepted = this.inputProcessor.accept(options.input);
        input.allAcceptedMessages = snapshotInputMessages([...input.accepted.messages, ...(options.syntheticMessages ?? [])]);
      },
    }, {
      id: "host.turn.commit-input", owner: "TurnRunner", stage: "hostInput",
      after: ["host.turn.accept-input"], before: ["host.turn.input-metadata"],
      execute: async () => {
        try {
          const receipt = await commitTranscript(this.transcript, `${options.turnId}:accepted-input`, input.allAcceptedMessages,
            () => this.transcript.recordAcceptedInput(options.sessionId, options.turnId,
              input.allAcceptedMessages, acceptedInputMetadata(options)), {
              sessionId: options.sessionId, turnId: options.turnId,
              expectedEntries: [{ type: "accepted_input", messages: input.allAcceptedMessages,
                ...(acceptedInputMetadata(options) ? { metadata: acceptedInputMetadata(options) } : {}) }],
            });
          input.acceptedEntryId = receipt.entries.find(entry => entry.recordKind === "accepted_input")?.entryId;
        } catch (error) {
          logCaughtError("src/agent/turn/TurnRunner.ts:231 TurnRunner.runObserved", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
          if (isUnknownExecutionResult(error)) throw error;
          throw new AgentRuntimeError("agent_transcript_error", "Failed to record accepted input.", error);
        }
        input.messages = [...options.messages, ...input.allAcceptedMessages];
        input.acceptedInputSequence = this.transcript.snapshotState?.().sequence;
      },
    }, {
      id: "host.turn.input-metadata", owner: "TurnRunner", stage: "hostInput",
      after: ["host.turn.commit-input"],
      execute: () => this.persistListingPromptMetadata(options, input.accepted!.messages),
    }, {
      id: "host.turn.input-hooks", owner: "TurnRunner", stage: "hostInputHooks",
      execute: async () => {
        input.prompt = inputToPromptText(options.input);
        input.hooks = await this.lifecycle?.dispatch({
          event: "UserPromptSubmit",
          ...(options.execution?.runId?.trim() && options.execution.operationId?.trim() ? {
            execution: {
              sessionId: options.sessionId,
              turnId: options.turnId,
              runId: options.execution.runId,
              operationId: options.execution.operationId,
              ...(options.execution.idempotencyKey !== undefined ? { idempotencyKey: options.execution.idempotencyKey } : {}),
            },
          } : {}),
          baseInput: { sessionId: options.sessionId, transcriptPath: this.runtimeContext.transcriptPath, cwd: this.runtimeContext.cwd },
          payload: { prompt: input.prompt }, matchQuery: "UserPromptSubmit", signal: options.abortSignal,
        });
      },
    });
    if (lifecycle) definitions.push({
      id: "host.turn.start-hooks", owner: "AgentSession", stage: "hostStart",
      execute: () => lifecycle.start(),
    }, {
      id: "host.turn.end-hooks", owner: "AgentSession", stage: "hostFinalize",
      before: ["host.turn.commit-result"], enabled: () => entered,
      execute: () => lifecycle.end(hostResult?.result),
      onFailure: error => {
        logCaughtError("TurnRunner SessionEnd failure", error, {
          sessionId: options.sessionId,
          turnId: options.turnId,
          runId: options.execution?.runId,
          operationId: options.execution?.operationId,
        });
        const normalized = normalizeAgentError(error);
        if (hostResult) {
          const preserveExecution = primaryError !== undefined || hostResult.result.type === "error" || hostResult.result.type === "aborted";
          const diagnostic = agentError(normalized.code, normalized.message, {
            phase: "SessionEnd", executionResult: hostResult.result, endError: normalized.details,
          });
          hostResult = {
            ...hostResult,
            result: {
              ...hostResult.result,
              ...(preserveExecution ? {} : { type: "error" as const, stopReason: "model_error" as const }),
              completedAt: this.now().toISOString(),
              errors: [...(hostResult.result.errors ?? []), diagnostic],
            },
          };
        }
      },
    });
    definitions.push({
      id: "host.turn.commit-result", owner: "TurnRunner", stage: "hostFinalize",
      after: ["host.turn.end-hooks"], enabled: () => !!hostResult && started,
      execute: async () => {
        await this.sessionEventRecorder.completeTurn(hostResult!.result);
        committed = true;
        if (hostResult!.result.type === "success" && hostResult!.pluginStateCandidate !== undefined) {
          try {
            const entries = await this.transcript.queryCommitEntries?.(`${options.turnId}:result`);
            const anchor = entries?.find(entry => entry.type === "turn_result" && entry.sessionId === options.sessionId
              && entry.turnId === options.turnId);
            if (!anchor?.entryId) throw new Error("Plugin snapshot confirmed turn anchor unavailable");
            await commitLoopPluginStateHistory({ writer: this.transcript, sessionId: options.sessionId,
              turnId: options.turnId, anchor: { entryId: anchor.entryId, sequence: anchor.sequence },
              state: hostResult!.pluginStateCandidate, operationId: `${options.turnId}:plugin-state`,
              readHistory: async () => ({ entries: [...entries!], diagnostics: [] }),
            });
          } catch (error) {
            logCaughtError("TurnRunner.plugin-state-save", error, { sessionId: options.sessionId, turnId: options.turnId });
            RuntimeObservation.current()?.record("diagnostic", "plugin_state_save_failed", { completeness: "incomplete" });
          }
        }
      },
    }, {
      id: "host.turn.metadata-tail", owner: "TurnRunner", stage: "hostSettle",
      before: ["host.turn.settle-session"], execute: () => this.finalizeSessionMetadata(options),
    });
    if (lifecycle) definitions.push({
      id: "host.turn.settle-session", owner: "AgentSession", stage: "hostSettle",
      after: ["host.turn.metadata-tail"], execute: () => lifecycle.settle(committed ? hostResult : undefined),
    });
    units.initialize(definitions);
    this.lastUnits = units.describeUnits();
    const finalize = (): Promise<TurnRunnerResult | undefined> => finalization ??= (async () => {
      hostResult = executionResult;
      try {
        await units.dispatch("hostFinalize");
      } finally {
        await units.dispatch("hostSettle");
      }
      return hostResult;
    })();
    try {
      try {
        if (!started) {
          await this.sessionEventRecorder.startTurn(options.sessionId, options.turnId);
          started = true;
        }
        entered = true;
        await units.dispatch("hostStart");
        if (options.hostLifecycle) yield { type: "setup_completed", sessionId: options.sessionId };
        const execution = this.runExecution(options, units, input, result => { executionResult = result; });
        try {
          while (true) {
            const next = await execution.next();
            if (next.done) {
              executionResult = next.value;
              break;
            }
            if (next.value.type === "turn_completed") {
              executionResult = { result: next.value.result, messages: executionResult?.messages ?? input.messages };
              continue;
            }
            yield next.value;
          }
        } finally {
          let closing = await execution.return(undefined as never);
          while (!closing.done) closing = await execution.next();
        }
      } catch (error) {
        logCaughtError("src/agent/turn/TurnRunner.ts:334 TurnRunner.runObserved", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
        primaryError = error;
        if (!started || isUnknownExecutionResult(error)) {
          executionResult = undefined;
          throw error;
        }
        const normalized = normalizeAgentError(error);
        executionResult = { result: this.createErrorResult(options, normalized), messages: input.messages };
        yield this.toAgentStatusEvent(options, await this.recordTurnFailureStatus(options, normalized));
        yield { type: "turn_failed", sessionId: options.sessionId, turnId: options.turnId, error: normalized };
      }
      const finalized = (await finalize())!;
      if (finalized.result.type === "error" && executionResult?.result.type !== "error" && finalized.result.errors?.[0]) {
        const error = finalized.result.errors[0];
        yield this.toAgentStatusEvent(options, await this.recordTurnFailureStatus(options, error));
        yield { type: "turn_failed", sessionId: options.sessionId, turnId: options.turnId, error };
      }
      yield { type: "turn_completed", sessionId: options.sessionId, turnId: options.turnId, result: finalized.result };
      return finalized;
    } finally {
      // Never retry a rejected result write or yield during generator shutdown.
      if (!finalization) await finalize();
    }
  }

  private async *runExecution(options: TurnRunnerOptions, units: HostTurnUnitRuntime, input: TurnInputState,
    onResult: (result: TurnRunnerResult) => void): AsyncGenerator<AgentEvent, TurnRunnerResult, unknown> {
    yield { type: "turn_started", sessionId: options.sessionId, turnId: options.turnId };
    const loopAbortController = new AbortController();
    const unlinkLoopAbort = linkAbortSignal(options.abortSignal, loopAbortController);
    let artifactCollector: FileArtifactCollector | undefined;
    let steerDelivery: TurnSteerDelivery | undefined;
    let knownResult: AgentTurnResult | undefined;
    let executionFailure: unknown;
    let sessionTitle: PendingSessionTitle | undefined;
    const remember = (result: TurnRunnerResult): void => {
      knownResult = result.result;
      onResult(result);
    };
    let steerClosure: Promise<AgentEvent[]> | undefined;
    const closeSteer = (): Promise<AgentEvent[]> => steerClosure ??= steerDelivery?.close() ?? Promise.resolve([]);
    let artifactsFinished = false;
    const finishArtifacts = async (result: AgentTurnResult): Promise<FileArtifact[]> => {
      if (!artifactCollector || artifactsFinished) return [];
      artifactsFinished = true;
      const artifacts = await artifactCollector.finish(
        result.type === "success" ? "complete" : "incomplete",
      ).catch((caughtError: unknown) => { logCaughtError("src/agent/turn/TurnRunner.ts:379 TurnRunner.runExecution.finishArtifacts.artifacts", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }); return []; });
      if (artifacts.length > 0) {
        await Promise.resolve(
          this.transcript.recordFileArtifacts?.(
            options.sessionId,
            options.turnId,
            artifacts,
          ),
        ).catch((caughtError: unknown) => {
          logCaughtError("src/agent/turn/TurnRunner.ts:383 TurnRunner.runExecution.finishArtifacts", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });});
      }
      return artifacts;
    };
    try {
      await units.dispatch("hostInput");
      const { acceptedInputSequence, messages } = input;
      const accepted = input.accepted!;
      if (options.steer) {
        steerDelivery = new TurnSteerDelivery(
          options.sessionId, options.turnId, options.steer,
          (message, itemId) => commitTranscript(this.transcript, `${options.turnId}:steer:${itemId}`, message,
            () => this.transcript.recordDurableMessage(options.sessionId, options.turnId, message), {
              sessionId: options.sessionId, turnId: options.turnId,
              expectedEntries: [{ type: classifyDurableMessageEntry(message), message }],
            }),
          (message) => { messages.push(message); },
        );
      }

      yield { type: "input_accepted", sessionId: options.sessionId, turnId: options.turnId, messages: accepted.messages };

      // Acknowledge durable input before scanning the workspace. The baseline
      // still completes before hooks/model/tools can mutate any files.
      artifactCollector = this.runtimeContext.collectFileArtifacts === false
        ? undefined
        : await FileArtifactCollector.start({
            cwd: this.runtimeContext.cwd,
            allowedInputPaths: options.allowedReadFiles,
            now: this.now,
          }).catch((caughtError: unknown) => { logCaughtError("src/agent/turn/TurnRunner.ts:415 TurnRunner.runExecution", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }); return undefined; });

      await units.dispatch("hostInputHooks");
      const { prompt, hooks: userPromptHooks } = input;
      yield { type: "user_prompt_submitted", sessionId: options.sessionId, turnId: options.turnId, prompt };
      if (userPromptHooks?.effects.some((effect) => effect.type === "block")) {
        const error = agentError("agent_unsupported_feature", "UserPromptSubmit hook blocked model execution.");
        const result = this.createErrorResult(
          options,
          error,
        );
        remember({ result, messages });
        const artifacts = await finishArtifacts(result);
        if (artifacts.length > 0) {
          yield { type: "file_artifacts", sessionId: options.sessionId, turnId: options.turnId, artifacts };
        }
        const status = await this.recordTurnFailureStatus(options, error);
        yield this.toAgentStatusEvent(options, status);
        yield { type: "turn_failed", sessionId: options.sessionId, turnId: options.turnId, error };
        yield { type: "turn_completed", sessionId: options.sessionId, turnId: options.turnId, result };
        return { result, messages };
      }
      messages.push(...(userPromptHooks?.messages ?? []));

      sessionTitle = this.maybeGenerateSessionTitle(
        options,
        accepted.messages,
        acceptedInputSequence === undefined ? [] : [acceptedInputSequence],
      );

      if (!accepted.shouldCallModel) {
        const error = agentError("agent_unsupported_feature", "Input was accepted but model execution was not requested.");
        const result = this.createErrorResult(
          options,
          error,
        );
        remember({ result, messages });
        const artifacts = await finishArtifacts(result);
        if (artifacts.length > 0) {
          yield { type: "file_artifacts", sessionId: options.sessionId, turnId: options.turnId, artifacts };
        }
        const status = await this.recordTurnFailureStatus(options, error);
        yield this.toAgentStatusEvent(options, status);
        yield { type: "turn_failed", sessionId: options.sessionId, turnId: options.turnId, error };
        yield { type: "turn_completed", sessionId: options.sessionId, turnId: options.turnId, result };
        return { result, messages };
      }

      steerDelivery?.open();
      try {
        let hasRecordedVisibleFailureStatus = false;
        const generator = this.loop.run({
          extensions: options.extensions,
          turn: {
            sessionId: options.sessionId,
            turnId: options.turnId,
            messages,
            savedSteer: options.savedSteer,
            messageEntries: [...(options.messageEntries ?? options.messages.map(() => null)),
              ...input.allAcceptedMessages.map((_message, position) => input.acceptedEntryId ? { entryId: input.acceptedEntryId, position } : null),
              ...messages.slice(options.messages.length + input.allAcceptedMessages.length).map(() => null)],
          },
          policy: {
            maxTurns: options.maxTurns,
            runMode: options.runMode,
            permissionMode: options.permissionMode,
            allowedReadFiles: options.allowedReadFiles,
            basePermissionMode: options.basePermissionMode,
            allowPlanModeTools: options.allowPlanModeTools,
            canPrompt: options.canPrompt,
            canElicit: options.canElicit,
            permissionRules: options.permissionRules,
            modelOverride: options.modelOverride
          },
          execution: {
            identity: options.execution,
            workspaceId: options.workspaceId,
            storageConfigVersion: options.storageConfigVersion,
            abortSignal: loopAbortController.signal
          },
          host: {
            persistence: {
              commitMessage: (msg, operationId) => commitTranscript(this.transcript, operationId, msg,
                () => this.transcript.recordDurableMessage(options.sessionId, options.turnId, msg), {
                  sessionId: options.sessionId, turnId: options.turnId,
                  expectedEntries: [{ type: classifyDurableMessageEntry(msg), message: msg }],
                }),
              commitCompaction: async (compact, operationId) => {
                try {
                  const receipt = await commitTranscript(this.transcript, operationId, compact, async () => {
                    await this.persistCompaction(options, compact.boundary, compact.messages);
                  }, compactionDescriptor(options, compact.boundary, compact.messages));
                  await this.sessionEventRecorder.commitDeferredCompaction(options.sessionId, options.turnId);
                  return receipt;
                } catch (error) {
                  logCaughtError("src/agent/turn/TurnRunner.ts:512 TurnRunner.runExecution.generator", error, { operationId: operationId, sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId });
                  if (!isUnknownExecutionResult(error)) {
                    await this.sessionEventRecorder.failDeferredCompaction(options.sessionId, options.turnId, error).catch((caughtError: unknown) => {
                      logCaughtError("src/agent/turn/TurnRunner.ts:514 TurnRunner.runExecution.generator", caughtError, { operationId: operationId, sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId });});
                  }
                  loopAbortController.abort("compaction_persistence_failed");
                  throw error;
                }
              },
              onDurableMessage: async (msg) => {
                await this.transcript.recordDurableMessage(options.sessionId, options.turnId, msg);
              },
              onCompactPersisted: async ({ boundary, messages: compactMessages }) => {
                try {
                  await commitTranscript(this.transcript, randomUUID(), { boundary, messages: compactMessages },
                    () => this.persistCompaction(options, boundary, compactMessages),
                    compactionDescriptor(options, boundary, compactMessages));
                  await this.sessionEventRecorder.commitDeferredCompaction(options.sessionId, options.turnId);
                } catch (error) {
                  logCaughtError("src/agent/turn/TurnRunner.ts:529 TurnRunner.runExecution.generator", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
                  if (isUnknownExecutionResult(error)) {
                    loopAbortController.abort("compaction_persistence_unknown");
                    throw error;
                  }
                  // Close the durable bracket and abort before an unpersisted
                  // compacted context can reach the model.
                  await this.sessionEventRecorder
                    .failDeferredCompaction(options.sessionId, options.turnId, error)
                    .catch((caughtError: unknown) => {
                      logCaughtError("src/agent/turn/TurnRunner.ts:536 TurnRunner.runExecution.generator", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });});
                  loopAbortController.abort("compaction_persistence_failed");
                }
              },
            },
            status: {
              onAgentStatusMessage: async (status) => {
                if (isVisibleFailureStatus(status)) {
                  hasRecordedVisibleFailureStatus = true;
                }
                await this.transcript.recordAgentStatusMessage?.(options.sessionId, options.turnId, status);
              },
            },
            steer: steerDelivery?.host,
            invocationLogSink: options.invocationLogSink,
            observation: options.observation,
          },
        });
        let runResult: TurnRunnerResult | undefined;
        let turnCompletedEvent: Extract<AgentEvent, { type: "turn_completed" }> | undefined;
        let loopFailure: unknown;
        try {
          while (true) {
            const next = await generator.next();
            if (next.done) {
              runResult = next.value;
              remember(runResult);
              break;
            }
            const event = next.value;
            if (event.type === "tool_result") {
              artifactCollector?.observeToolResult(event.result);
            }
            if (event.type === "file_artifacts") {
              continue;
            }
            if (event.type === "turn_completed") {
              turnCompletedEvent = event;
              remember({ result: event.result, messages });
              continue;
            }
            if (event.type === "turn_failed" && !hasRecordedVisibleFailureStatus) {
              const status = await this.recordTurnFailureStatus(options, event.error);
              hasRecordedVisibleFailureStatus = true;
              yield this.toAgentStatusEvent(options, status);
            }
            yield event;
          }
        } catch (error) {
          logCaughtError("src/agent/turn/TurnRunner.ts:586 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
          loopFailure = error;
          throw error;
        } finally {
          try {
            let closing = await generator.return(undefined as never);
            while (!closing.done) closing = await generator.next();
          } catch (error) {
            logCaughtError("src/agent/turn/TurnRunner.ts:593 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
            if (loopFailure === undefined) throw error;

          }
        }

        const unappliedSteers = await closeSteer();
        const artifacts = await finishArtifacts(runResult.result);
        if (artifacts.length > 0) {
          yield { type: "file_artifacts", sessionId: options.sessionId, turnId: options.turnId, artifacts };
        }
        for (const event of unappliedSteers) yield event;
        const suggestion = await this.generatePromptSuggestion(options, prompt, runResult.result);
        if (suggestion) {
          yield { type: "prompt_suggestion", sessionId: options.sessionId, turnId: options.turnId, suggestion };
        }
        if (turnCompletedEvent) yield turnCompletedEvent;
        return runResult;
      } catch (error) {
        logCaughtError("src/agent/turn/TurnRunner.ts:611 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
        let cleanupDiagnostic: ReturnType<typeof agentError> | undefined;
        const unappliedSteers = await closeSteer().catch(cleanupError => {
          logCaughtError("src/agent/turn/TurnRunner.ts:613 TurnRunner.runExecution.unappliedSteers", cleanupError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
          cleanupDiagnostic = normalizeAgentError(cleanupError);

          return [];
        });
        if (isUnknownExecutionResult(error)) {
          throw error;
        }
        const normalized = normalizeAgentError(error);
        const result = this.createErrorResult(options, normalized);
        if (cleanupDiagnostic) result.errors = [...(result.errors ?? []), cleanupDiagnostic];
        remember({ result, messages });
        const artifacts = await finishArtifacts(result);
        if (artifacts.length > 0) {
          yield { type: "file_artifacts", sessionId: options.sessionId, turnId: options.turnId, artifacts };
        }
        const status = await this.recordTurnFailureStatus(options, normalized);
        yield this.toAgentStatusEvent(options, status);
        yield { type: "turn_failed", sessionId: options.sessionId, turnId: options.turnId, error: normalized };
        for (const event of unappliedSteers) yield event;
        yield { type: "turn_completed", sessionId: options.sessionId, turnId: options.turnId, result };
        return { result, messages };
      }
    } catch (error) {
      logCaughtError("src/agent/turn/TurnRunner.ts:636 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
      executionFailure = error;
      throw error;
    } finally {
      unlinkLoopAbort();
      try {
        await closeSteer().catch(error => {
          logCaughtError("src/agent/turn/TurnRunner.ts:642 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
          if (executionFailure !== undefined || knownResult?.type === "error" || knownResult?.type === "aborted") {

            return [];
          }
          throw error;
        });
        if (knownResult) await finishArtifacts(knownResult);
        sessionTitle?.cleanup();
      } finally {
        artifactCollector?.dispose();
      }
    }
  }

  private async persistCompaction(options: TurnRunnerOptions,
    boundary: import("../../session/transcript/TranscriptEntry.js").AgentControlBoundaryTranscriptEntry["boundary"], messages: CanonicalMessage[]): Promise<void> {
    if (boundary.kind !== "compact" || !("subtype" in boundary) || boundary.subtype !== "compact_boundary") throw new Error("Invalid compact boundary");
    if (this.transcript.recordCompactionReplacement) await this.transcript.recordCompactionReplacement(options.sessionId, options.turnId, boundary, messages);
    else if (this.transcript.recordControlBoundary) await this.transcript.recordControlBoundary(options.sessionId, options.turnId,
      { ...boundary, snapshot: { version: 1, messages: structuredClone(messages) } });
    else throw new Error("Transcript writer does not support atomic compaction replacement.");
  }

  snapshotForRuntimeReload(): TurnRunnerRuntimeReloadSnapshot {
    return {
      runtimeContext: { ...this.runtimeContext },
      transcriptWriterState: this.transcript.snapshotState?.(),
      metadata: this.turnDependencies.metadataStore?.getSnapshot(),
    };
  }

  snapshotFileState(): AgentLoopSeedState {
    return this.loop.snapshotFileState();
  }

  async seedReadState(filePath: string, mtimeMs: number): Promise<{ applied: boolean }> {
    if (!this.loop.seedReadState) {
      throw Object.assign(new Error("seedReadState is unavailable for this AgentLoop runner."), {
        code: "CAPABILITY_UNAVAILABLE",
      });
    }
    return this.loop.seedReadState(filePath, mtimeMs);
  }

  private createErrorResult(options: TurnRunnerOptions, error: ReturnType<typeof agentError>): AgentTurnResult {
    const timestamp = this.now().toISOString();
    return {
      type: "error",
      sessionId: options.sessionId,
      turnId: options.turnId,
      stopReason: error.code === "agent_aborted" ? "aborted_streaming" : "model_error",
      usage: emptyUsage(),
      permissionDenials: [],
      turns: 0,
      startedAt: timestamp,
      completedAt: timestamp,
      errors: [error],
    };
  }

  private async recordTurnFailureStatus(
    options: TurnRunnerOptions,
    error: ReturnType<typeof agentError>,
  ): Promise<AgentStatusMessageInput> {
    const status = this.createTurnFailureStatus(error);
    await Promise.resolve().then(() => this.transcript.recordAgentStatusMessage?.(options.sessionId, options.turnId, status)).catch((caughtError: unknown) => {
      logCaughtError("src/agent/turn/TurnRunner.ts:708 TurnRunner.recordTurnFailureStatus", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });});
    return status;
  }

  private createTurnFailureStatus(error: ReturnType<typeof agentError>): AgentStatusMessageInput {
    return {
      event: "turn_failed",
      kind: "error",
      text: error.message,
      detail: createVisibleErrorStatusDetail({
        message: error.message,
        code: error.code,
        userHint: error.userHint ?? "Retry the turn; if it repeats, check the gateway logs or adjust the request.",
        scope: "turn",
        source: "agent",
      }),
    };
  }

  private toAgentStatusEvent(options: TurnRunnerOptions, status: AgentStatusMessageInput): AgentEvent {
    return {
      type: "agent_status",
      sessionId: options.sessionId,
      turnId: options.turnId,
      event: status.event,
      kind: status.kind,
      text: status.text,
      detail: status.detail,
    };
  }

  /** Cancel and drain background work before the transcript is removed/replaced. */
  dispose(): Promise<void> {
    if (this.disposePromise) return this.disposePromise;
    this.disposed = true;
    const pending = this.pendingSessionTitle;
    const disposalReason = new DOMException("session_closed", "AbortError");
    this.sessionTitleDisposalReason = disposalReason;
    pending?.controller.abort(disposalReason);
    pending?.cleanup();
    this.disposePromise = (async () => {
      const errors: unknown[] = [];
      for (const dispose of [
        () => this.turnDependencies.metadataStore?.close(),
        async () => {
          if (!pending) return;
          await pending.promise;
          if (this.sessionTitleErrors.length) {
            throw new AggregateError([...this.sessionTitleErrors], "Session title calls failed");
          }
        },
        () => this.transcript.close?.(),
        () => this.loop.dispose?.(),
      ]) {
        try { await dispose(); }
        catch (error) {
          logCaughtError("src/agent/turn/TurnRunner.ts:761 TurnRunner.dispose", error, {  }); errors.push(error); }
      }
      if (errors.length) throw new AggregateError(errors, "Failed to dispose turn runner");
    })();
    return this.disposePromise;
  }

  private maybeGenerateSessionTitle(
    options: TurnRunnerOptions,
    acceptedMessages: CanonicalMessage[],
    messageSequences: readonly number[] = [],
  ): PendingSessionTitle | undefined {
    if (this.disposed || this.turnDependencies.autoGenerateSessionTitle !== true) {
      return undefined;
    }
    const metadataStore = this.turnDependencies.metadataStore;
    const titleProvider = this.turnDependencies.sessionTitleProvider;
    const generateTitle = titleProvider
      ? titleProvider.generate.bind(titleProvider)
      : this.turnDependencies.sessionTitleGenerator;
    if (!metadataStore || !generateTitle) {
      return undefined;
    }
    const snapshot = metadataStore.getSnapshot();
    if (snapshot.title || snapshot.aiTitle) {
      return undefined;
    }
    if (this.pendingSessionTitle && !this.pendingSessionTitle.completed) {
      return this.pendingSessionTitle;
    }
    // Provenance identifies the newly committed accepted input, but title
    // generation needs the full human task context when a prior attempt
    // returned no title. Keep those concerns separate.
    const text = allHumanText([...options.messages, ...acceptedMessages]);
    if (!text) {
      return undefined;
    }

    const controller = new AbortController();
    const cleanup = linkAbortSignal(options.abortSignal, controller);
    const selectedModel = options.modelOverride
      ?? (options.modelSelection?.mode === "model" ? options.modelSelection : undefined);
    const pending: PendingSessionTitle = {
      controller,
      cleanup,
      completed: false,
      title: null,
      messageSequences: [...messageSequences],
      promise: Promise.resolve().then(() => generateTitle({
        text,
        sessionId: options.sessionId,
        turnId: options.turnId,
        messageSequences: [...messageSequences],
        signal: controller.signal,
        execution: options.execution,
        model: selectedModel ? { provider: selectedModel.provider, model: selectedModel.model } : undefined,
      }))
        .then(async (title) => {
          if (this.disposed || controller.signal.aborted) return;
          pending.title = title;
          if (title) {
            const snap = metadataStore.getSnapshot();
            if (!snap.title && !snap.aiTitle) {
              await metadataStore.saveAiTitle(title, options.turnId, {
                titleProviderId: this.turnDependencies.sessionTitleProvider?.providerId,
                titleModel: this.turnDependencies.sessionTitleProvider?.modelProvenance,
                titleMessageSequences: [...messageSequences],
              });
            }
          }
        })
        .catch((error: unknown) => {
          // Native fetch cancellation can replace the lifecycle reason with a
          // provider-created AbortError. Admit that shape only when the parent
          // signal was cancelled by session retirement/close ownership.
          const providerAbort = isAbortError(error)
            && (controller.signal.reason === this.sessionTitleDisposalReason
              || isSessionLifecycleCancellationReason(controller.signal.reason));
          const expectedCancellation = controller.signal.aborted
            && (Object.is(error, controller.signal.reason) || providerAbort)
            && !(error instanceof AggregateError) && !isModelCleanupFailure(error);
          logCaughtError("src/agent/turn/TurnRunner.ts:809 TurnRunner.maybeGenerateSessionTitle.pending", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }, { expected: expectedCancellation });
          if (!expectedCancellation) this.sessionTitleErrors.push(error);
        })
        .finally(() => {
          pending.completed = true;
          cleanup();
        }),
    };
    this.pendingSessionTitle = pending;
    return pending;
  }

  private async flushReadySessionTitle(
    options: TurnRunnerOptions,
    pending: PendingSessionTitle | undefined,
  ): Promise<void> {
    if (!pending) {
      return;
    }
    if (!pending.completed) {
      // The title generation has its own timeout (SESSION_TITLE_TIMEOUT_MS).
      // Wait for it to settle instead of discarding immediately.
      await pending.promise;
    }
    if (!pending.title) {
      return;
    }
    const metadataStore = this.turnDependencies.metadataStore;
    if (!metadataStore) {
      return;
    }
    const latest = metadataStore.getSnapshot();
    if (latest.title || latest.aiTitle) {
      return;
    }
    await metadataStore.saveAiTitle(pending.title, options.turnId, {
      titleProviderId: this.turnDependencies.sessionTitleProvider?.providerId,
      titleModel: this.turnDependencies.sessionTitleProvider?.modelProvenance,
      titleMessageSequences: [...pending.messageSequences],
    });
  }

  private async finalizeSessionMetadata(
    options: TurnRunnerOptions,
    pending?: PendingSessionTitle,
  ): Promise<void> {
    // Title completion saves its own metadata. It must not hold the session
    // slot after the reply finishes; later turns can continue while it runs.
    pending?.cleanup();
    await this.turnDependencies.metadataStore?.reappendTail(options.turnId).catch((caughtError: unknown) => {
      logCaughtError("src/agent/turn/TurnRunner.ts:880 TurnRunner.finalizeSessionMetadata", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });});
  }

  private async generatePromptSuggestion(
    options: TurnRunnerOptions,
    userPrompt: string,
    result: AgentTurnResult,
  ): Promise<string | null> {
    const generate = this.turnDependencies.promptSuggestionGenerator;
    if (!generate || result.type !== "success" || options.abortSignal?.aborted) return null;
    const assistantResponse = result.finalMessage?.content
      .filter((block) => block.type === "text")
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("\n")
      .trim();
    if (!assistantResponse) return null;
    try {
      return await generate({
        userPrompt,
        assistantResponse,
        sessionId: options.sessionId,
        turnId: options.turnId,
        signal: options.abortSignal ?? new AbortController().signal,
        execution: options.execution,
        model: options.modelOverride
          ?? (options.modelSelection?.mode === "model" ? options.modelSelection : undefined),
      });
    } catch (error) {
      logCaughtError("src/agent/turn/TurnRunner.ts:904 TurnRunner.generatePromptSuggestion", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });
      return null;
    }
  }

  private async persistListingPromptMetadata(
    options: TurnRunnerOptions,
    acceptedMessages: CanonicalMessage[],
  ): Promise<void> {
    const metadataStore = this.turnDependencies.metadataStore;
    if (!metadataStore) return;

    const snapshot = metadataStore.getSnapshot();
    const prompt = allHumanText(acceptedMessages);
    if (!prompt && !options.modelSelection) return;

    const boundedPrompt = prompt?.slice(0, SESSION_LISTING_PROMPT_MAX_CHARS);
    await metadataStore.record(options.turnId, {
      ...(boundedPrompt ? {
        ...(snapshot.firstPrompt ? {} : { firstPrompt: boundedPrompt }),
        lastPrompt: boundedPrompt,
      } : {}),
      ...(options.modelSelection ? { modelSelection: { ...options.modelSelection } } : {}),
      updatedAt: this.now().toISOString(),
    }).catch((caughtError: unknown) => {
      logCaughtError("src/agent/turn/TurnRunner.ts:923 TurnRunner.persistListingPromptMetadata", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId });});
  }
}

function isVisibleFailureStatus(status: AgentStatusMessageInput): boolean {
  return status.kind === "error" && status.event !== "turn_failed";
}

function acceptedInputMetadata(options: TurnRunnerOptions): Record<string, unknown> | undefined {
  const metadata: Record<string, unknown> = {};
  // Save alongside input so a crash before the metadata snapshot cannot lose the choice.
  if (options.modelSelection) metadata.modelSelection = { ...options.modelSelection };
  if (options.permissionMode) {
    metadata.permissionMode = options.permissionMode;
  }
  if (options.runMode) {
    metadata.runMode = options.runMode;
  }
  if (options.basePermissionMode) {
    metadata.basePermissionMode = options.basePermissionMode;
  }
  if (options.allowPlanModeTools !== undefined) {
    metadata.allowPlanModeTools = options.allowPlanModeTools;
  }
  return Object.keys(metadata).length > 0 ? metadata : undefined;
}

function compactionDescriptor(options: TurnRunnerOptions,
  boundary: import("../../session/transcript/TranscriptEntry.js").AgentControlBoundaryTranscriptEntry["boundary"],
  messages: CanonicalMessage[]): import("../runtime/context/CommitReceipt.js").TranscriptCommitDescriptor {
  if (boundary.kind !== "compact" || boundary.subtype !== "compact_boundary") throw new Error("Invalid compact boundary");
  return { sessionId: options.sessionId, turnId: options.turnId, expectedEntries: [{ type: "control_boundary",
    boundary: { ...boundary, snapshot: { version: 1, messages } } }] };
}

function emptyUsage(): CanonicalUsage {
  return {};
}

function inputToPromptText(input: AgentInput): string {
  if (input.type === "text") {
    return input.text;
  }
  return input.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

function isUnknownExecutionResult(error: unknown): boolean {
  return isAgentLoopResultUnknownError(error)
    || Boolean(error && typeof error === "object" && (error as { code?: unknown }).code === "RESULT_UNKNOWN");
}

function allHumanText(messages: CanonicalMessage[]): string | null {
  const parts: string[] = [];
  for (const message of messages) {
    if (message.role !== "user" || message.metadata?.synthetic) {
      continue;
    }
    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("\n")
      .trim();
    if (text) {
      parts.push(text);
    }
  }
  return parts.length > 0 ? parts.join("\n") : null;
}

function linkAbortSignal(
  source: AbortSignal | undefined,
  controller: AbortController,
): () => void {
  if (!source) {
    return () => {};
  }
  if (source.aborted) {
    controller.abort(source.reason);
    return () => {};
  }
  const onAbort = () => controller.abort(source.reason);
  source.addEventListener("abort", onAbort, { once: true });
  return () => source.removeEventListener("abort", onAbort);
}

function isAbortError(error: unknown): boolean {
  // A provider may wrap native cancellation in an Error with the abort name.
  // A DOMException must retain identity with the controller reason; matching
  // its shape would swallow unrelated provider failures.
  return error instanceof Error && !(error instanceof DOMException) && error.name === "AbortError";
}

function isSessionLifecycleCancellationReason(reason: unknown): boolean {
  if (typeof reason !== "string") return false;
  return reason === "session_closed"
    || reason === "session_shutdown"
    || reason === "session_idle"
    || reason === "session_dirty_recreate"
    || reason === "session_runtime_reload"
    || reason === "session_router_shutdown"
    || reason === "project_closed_during_creation"
    || reason === "agent_factory_provider_disposed"
    || reason.startsWith("agent_removed:")
    || reason.startsWith("agent_replaced:");
}
