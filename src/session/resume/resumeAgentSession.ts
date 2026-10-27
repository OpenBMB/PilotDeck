import { logCaughtError } from "../diagnostics/catchLog.js";
import { createAgentSessionStateFromReplay, type AgentSession } from "../../agent/session/AgentSession.js";
import {
  createAgentSessionWithStorageAsync,
  type CreateAgentSessionOptions,
} from "../../agent/session/createAgentSession.js";
import type { AgentHandle } from "../../agent/scope/AgentHandle.js";
import type { AgentRuntimeDependencies } from "../../agent/runtime/AgentRuntimeDependencies.js";
import type { SessionMetadataValue } from "../transcript/TranscriptEntry.js";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";
import { SessionMetadataStore } from "../metadata/SessionMetadataStore.js";
import {
  createAgentProjectSessionStorage,
  readAgentProjectSessionTranscript,
  type AgentProjectSessionStorage,
  type AgentProjectSessionStorageOptions,
  validateAgentProjectSessionLoadResult,
  validateAgentProjectSessionRecovery,
  type ProjectSessionLoadScope,
} from "../storage/ProjectSessionStorage.js";
import { replayTranscriptEntries } from "../transcript/TranscriptReplay.js";
import { validateSessionDomainLog } from "../events/SessionDomainValidation.js";

/**
 * Optional hook fired once the per-session `storage` has been created. Lets
 * the caller (e.g. `createLocalGateway`) attach per-session runtime pieces
 * that depend on session-scoped paths or the JSONL transcript writer
 * (ToolResultBudget, FileHistoryStore, sidechain hooks, etc.).
 *
 * The returned object is shallow-merged into `options.dependencies`, with
 * the sub-fields of `tools` and `context` handled specially:
 *   - `context` overrides the runtime entirely (caller passes the upgraded
 *     `DefaultContextRuntime` with the freshly-created `toolResultBudget`).
 *   - Explicit `ownedContext` follows the selected runtime; omission retains
 *     the base dependency's ownership.
 *   - `fileHistory` / `subagentTranscript` are forwarded as-is.
 *   - `elicitation` and `ownedElicitation` travel together so the resumed
 *     session scope retains the same disposal owner as a newly created one.
 */
export type ResumeSessionDependencyExtension = (
  storage: AgentProjectSessionStorage,
  entries: readonly AgentTranscriptEntry[],
) => Partial<Pick<
  AgentRuntimeDependencies,
  "context" | "ownedContext" | "promptContributions" | "fileHistory" | "fileUpdateNotifier" | "subagentTranscript" | "elicitation" | "ownedElicitation" | "userDialog" | "eventEmitter" | "drainEvents" | "planFileManager" | "planTodoManager" | "goalManager" | "subagentComposition"
>> | Promise<Partial<Pick<
  AgentRuntimeDependencies,
  "context" | "ownedContext" | "promptContributions" | "fileHistory" | "fileUpdateNotifier" | "subagentTranscript" | "elicitation" | "ownedElicitation" | "userDialog" | "eventEmitter" | "drainEvents" | "planFileManager" | "planTodoManager" | "goalManager" | "subagentComposition"
>>>;

export type ResumeQueuedInputRecovery = (input: {
  storage: AgentProjectSessionStorage;
  entries: readonly AgentTranscriptEntry[];
  unresolved: readonly import("../storage/ProjectSessionStorage.js").ProjectSessionLoadUnresolved[];
}) => Promise<{ itemId: string; turnId: string } | undefined> | { itemId: string; turnId: string } | undefined;

/** Validate one owner-authorized queued admission against the restored log. */
export async function resolveQueuedInputRecovery(
  admission: { canContinue: boolean; unresolved: readonly import("../storage/ProjectSessionStorage.js").ProjectSessionLoadUnresolved[]; turnInbox?: ReadonlyMap<string, string> },
  entries: readonly AgentTranscriptEntry[],
  authorize: ResumeQueuedInputRecovery,
  storage: AgentProjectSessionStorage,
): Promise<{ itemId: string; turnId: string } | undefined> {
  if (admission.canContinue) return undefined;
  const queued = admission.unresolved.filter(item => item.kind === "queued_input");
  if (queued.length !== 1 || admission.unresolved.length !== 1) return undefined;
  const result = await authorize({ storage, entries, unresolved: admission.unresolved });
  if (!result) return undefined;
  let turnInbox = admission.turnInbox;
  if (!turnInbox) {
    try {
      turnInbox = validateSessionDomainLog(entries).turnInbox;
    } catch {
      return undefined;
    }
  }
  if (turnInbox.size !== 1) return undefined;
  const current = turnInbox.entries().next().value as [string, string] | undefined;
  return current && current[0] === queued[0]!.id
    && current[0] === result.itemId && current[1] === result.turnId ? result : undefined;
}

export type ResumeAgentSessionOptions = Omit<CreateAgentSessionOptions, "transcript" | "projectStorage" | "storage"> & {
  /** Gateway-resolved storage takes precedence over the historical layout. */
  storage?: AgentProjectSessionStorage;
  projectStorage?: Omit<AgentProjectSessionStorageOptions, "sessionId" | "now">;
  /** Explicit load must not silently create missing history or replay unresolved work. */
  requireExisting?: ProjectSessionLoadScope;
  /** @see `ResumeSessionDependencyExtension`. */
  extendDependencies?: ResumeSessionDependencyExtension;
  /**
   * Explicit owner authorization for one exact durable queued input. The
   * callback must validate any child/result reference before returning the
   * identities to admit; omission preserves the default recovery refusal.
   */
  recoverQueuedInput?: ResumeQueuedInputRecovery;
  /** @internal Allows lifecycle tests to inject a failing restore backend. */
  __storageFactory?: typeof createAgentProjectSessionStorage;
};

export type ResumeAgentSessionResult = {
  session: AgentSession;
  handle: AgentHandle;
  transcriptPath: string;
  diagnostics: ReturnType<typeof replayTranscriptEntries>["diagnostics"];
  metadata: SessionMetadataValue;
};

export async function resumeAgentSession(options: ResumeAgentSessionOptions): Promise<ResumeAgentSessionResult> {
  const storage = options.storage ?? (options.__storageFactory ?? createAgentProjectSessionStorage)({
    ...requireProjectStorage(options.projectStorage),
    sessionId: options.sessionId,
    observation: options.entityObservation ?? options.handleObservation,
    now: options.dependencies.now,
  });
  let handle: AgentHandle | undefined;
  try {
    const readResult = await storage.restore();
    if (options.requireExisting && options.requireExisting.sessionId !== options.sessionId) {
      throw new Error("Session load identity must match the resumed session.");
    }
    const admission = options.requireExisting
      ? validateAgentProjectSessionLoadResult(readResult, storage.transcript, options.requireExisting)
      : validateAgentProjectSessionRecovery(readResult, storage.transcript, options.sessionId);
    let recoveredQueuedTurn: { itemId: string; turnId: string } | undefined;
    if (!admission.canContinue && options.recoverQueuedInput) {
      recoveredQueuedTurn = await resolveQueuedInputRecovery(admission, readResult.entries, options.recoverQueuedInput, storage);
    }
    if (!admission.canContinue && !recoveredQueuedTurn) {
      throw Object.assign(new Error("Session history contains unresolved execution; continuation requires explicit resolution."),
        { code: "session_execution_unresolved", unresolved: admission.unresolved });
    }

    const replay = replayTranscriptEntries(readResult.entries);

    const extension = await Promise.resolve(options.extendDependencies?.(storage, readResult.entries) ?? {});
    const dependencies: typeof options.dependencies = {
      ...options.dependencies,
      ...(extension.context ? { context: extension.context } : {}),
      ...(extension.ownedContext !== undefined ? { ownedContext: extension.ownedContext } : {}),
      ...(extension.promptContributions ? { promptContributions: extension.promptContributions } : {}),
      ...(extension.fileHistory ? { fileHistory: extension.fileHistory } : {}),
      ...(extension.fileUpdateNotifier ? { fileUpdateNotifier: extension.fileUpdateNotifier } : {}),
      ...(extension.subagentTranscript ? { subagentTranscript: extension.subagentTranscript } : {}),
      ...(extension.elicitation ? { elicitation: extension.elicitation } : {}),
      ...(extension.ownedElicitation !== undefined ? { ownedElicitation: extension.ownedElicitation } : {}),
      ...(extension.userDialog ? { userDialog: extension.userDialog } : {}),
      ...(extension.eventEmitter ? { eventEmitter: extension.eventEmitter } : {}),
      ...(extension.drainEvents ? { drainEvents: extension.drainEvents } : {}),
      ...(extension.planFileManager ? { planFileManager: extension.planFileManager } : {}),
      ...(extension.planTodoManager ? { planTodoManager: extension.planTodoManager } : {}),
      ...(extension.goalManager ? { goalManager: extension.goalManager } : {}),
      ...(extension.subagentComposition ? { subagentComposition: extension.subagentComposition } : {}),
    };

    const created = await createAgentSessionWithStorageAsync({
      ...options,
      dependencies,
      storage,
      transcript: storage.transcript,
      initialState: createAgentSessionStateFromReplay(options.sessionId, replay),
      replayEvents: replay.events,
      initialMetadata: replay.metadata,
      restoredEntries: readResult.entries,
    });
    handle = created.handle;
    if (recoveredQueuedTurn) handle.recoverQueuedTurn(recoveredQueuedTurn.itemId, recoveredQueuedTurn.turnId);

    // Restore metadata into a SessionMetadataStore so downstream code
    // (adapter / listing) sees the latest state without rescanning.
    const metadataStore = new SessionMetadataStore({
      transcript: storage.transcript,
      sessionId: options.sessionId,
      now: options.dependencies.now,
    });
    metadataStore.restoreFromReplay(replay.metadata);

    return {
      session: created.session,
      handle: created.handle,
      transcriptPath: storage.transcriptPath,
      diagnostics: [...readResult.diagnostics, ...replay.diagnostics],
      metadata: metadataStore.getSnapshot(),
    };
  } catch (error) {
    logCaughtError("src/session/resume/resumeAgentSession.ts:121 resumeAgentSession", error, { sessionId: options.sessionId });
    try {
      if (handle) {
        await handle.dispose("agent_resume_rollback");
      } else {
        await storage.dispose();
      }
    } catch (rollbackError) {
      logCaughtError("src/session/resume/resumeAgentSession.ts:128 resumeAgentSession", rollbackError, { sessionId: options.sessionId });
      throw new AggregateError(
        [error, rollbackError],
        `Failed to resume and roll back agent session ${options.sessionId}.`,
      );
    }
    throw error;
  }
}

function requireProjectStorage(
  storage: ResumeAgentSessionOptions["projectStorage"],
): Omit<AgentProjectSessionStorageOptions, "sessionId" | "now"> {
  if (!storage) {
    throw new Error("resumeAgentSession requires storage or projectStorage.");
  }
  return storage;
}
