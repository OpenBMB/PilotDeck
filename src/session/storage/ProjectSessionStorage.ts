import { logCaughtError } from "../diagnostics/catchLog.js";
import { resolve } from "node:path";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import type { ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";
import { sessionModuleAssembly } from "./SessionModuleAssembly.js";
import type { CanonicalMessage } from "../../model/index.js";
import { replayTranscriptEntries } from "../transcript/TranscriptReplay.js";
import { validateSessionEventLog } from "../events/SessionEventLogValidation.js";
import { validateSessionDomainLog } from "../events/SessionDomainValidation.js";
import { SessionAgentLoopOperationLedger } from "../../agent/modules/transport/sessionOperationLedger.js";
import { getPilotProjectChatDir } from "../../pilot/index.js";
import { SessionRuntime } from "../events/SessionRuntime.js";
import { attachSessionPersistence } from "../persistence/SessionPersistenceBinding.js";
import type { SessionPersistence, SessionPersistenceReadResult } from "../persistence/SessionPersistence.js";
import type { SessionCommittedEventSubscription } from "../events/SessionEventStore.js";
import { createDefaultSessionProjectionRegistry } from "../projection/BuiltinSessionProjections.js";
import { SessionProjectionDriver } from "../projection/SessionProjectionDriver.js";
import type { SessionProjectionRegistry } from "../projection/SessionProjectionRegistry.js";
import {
  checkpointMatchesLog,
  SessionProjectionCheckpointBinding,
  type SessionProjectionCheckpointStore,
} from "../projection/checkpoint/index.js";
import { JsonlTranscriptWriter } from "../transcript/JsonlTranscriptWriter.js";
import type {
  AgentSubagentCompletedTranscriptEntry,
  AgentSubagentStartedTranscriptEntry,
  AgentTranscriptEntry,
} from "../transcript/TranscriptEntry.js";
import {
  readTranscript as readTranscriptFile,
  type AgentTranscriptReadResult,
  type ReadTranscriptOptions,
} from "../transcript/TranscriptReader.js";
import type { AgentTranscriptWriter, AgentTranscriptWriterState } from "../transcript/TranscriptWriter.js";
import type { ModelInvocationIdentity, ModelInvocationSettlementQuery } from "../events/ModelInvocationSettlement.js";
import { findModelInvocationSettlements, sameModelInvocationAccounting, validateModelInvocationIdentity, validateModelInvocationSettlementEntry } from "../events/ModelInvocationSettlement.js";
import type { FileHistoryBackupStorage } from "../filesystem/types.js";
import type { ToolResultArtifactStorage } from "../artifacts/ToolResultArtifactStorage.js";
import {
  nodeProjectSessionStorageProvider,
  type ProjectSessionStorageKind,
  type ProjectSessionStorageProvider,
} from "./ProjectSessionStorageProvider.js";

export type AgentProjectSessionStorageOptions = {
  observation?: RuntimeObservation;
  projectRoot: string;
  pilotHome: string;
  sessionId: string;
  now?: () => Date;
  /** Application-selected backend provider; Node JSONL remains the native default. */
  storageProvider?: ProjectSessionStorageProvider;
};

export type SubagentProjectSessionStorageOptions = AgentProjectSessionStorageOptions & {
  parentSessionId: string;
  /**
   * Native artifact name for a child whose durable session identity is not a
   * filesystem-safe or backwards-compatible sidechain name.
   *
   * Providers always receive `sessionId`; this value only selects the native
   * transcript layout beneath the exact parent session.
   */
  sidechainId?: string;
};

export type ProjectSessionSidechainStorageInput = {
  /** Durable child identity passed to the selected storage provider. */
  sessionId: string;
  /** Native sidechain artifact identity retained for JSONL compatibility. */
  subagentId: string;
  now?: () => Date;
};

type AsyncTranscriptMethod<T> = T extends (...args: infer Args) => unknown
  ? (...args: Args) => Promise<void>
  : never;

/**
 * Native session transcript contract. JSONL is the default implementation,
 * while Gateway hosts may provide an equivalent durable writer backed by an
 * asynchronous database or object store.
 */
export type AgentProjectTranscriptWriter = Omit<AgentTranscriptWriter,
  | "recordAcceptedInput"
  | "recordDurableMessage"
  | "recordAgentStatusMessage"
  | "recordFileArtifacts"
  | "recordTurnResult"
  | "recordSessionMetadata"
  | "recordFileSnapshot"
  | "recordControlBoundary"
> & {
  recordAcceptedInput: AsyncTranscriptMethod<AgentTranscriptWriter["recordAcceptedInput"]>;
  recordDurableMessage: AsyncTranscriptMethod<AgentTranscriptWriter["recordDurableMessage"]>;
  recordAgentStatusMessage: AsyncTranscriptMethod<NonNullable<AgentTranscriptWriter["recordAgentStatusMessage"]>>;
  recordFileArtifacts: AsyncTranscriptMethod<NonNullable<AgentTranscriptWriter["recordFileArtifacts"]>>;
  recordTurnResult: AsyncTranscriptMethod<AgentTranscriptWriter["recordTurnResult"]>;
  recordSessionMetadata: AsyncTranscriptMethod<NonNullable<AgentTranscriptWriter["recordSessionMetadata"]>>;
  recordFileSnapshot: AsyncTranscriptMethod<NonNullable<AgentTranscriptWriter["recordFileSnapshot"]>>;
  recordControlBoundary: AsyncTranscriptMethod<NonNullable<AgentTranscriptWriter["recordControlBoundary"]>>;
  restoreState(maxSequence: number, lastEntryId: string | null): void;
  forSubagent(subagentId: string, now?: () => Date): AgentProjectSubagentTranscriptHandle;
  relativeSubagentPath(subagentId: string): string;
  recordSubagentStarted(
    sessionId: string,
    turnId: string,
    args: Omit<AgentSubagentStartedTranscriptEntry, "type" | "sessionId" | "turnId" | "sequence" | "createdAt" | "entryId" | "parentEntryId" | "promptPreview" | "promptTruncated"> & { prompt: string },
  ): Promise<void>;
  recordSubagentCompleted(
    sessionId: string,
    turnId: string,
    args: Omit<AgentSubagentCompletedTranscriptEntry, "type" | "sessionId" | "turnId" | "sequence" | "createdAt" | "entryId" | "parentEntryId" | "summaryPreview" | "summaryTruncated"> & { summary: string },
  ): Promise<void>;
  snapshotState(): AgentTranscriptWriterState;
};

export type AgentProjectSubagentTranscriptHandle = {
  subagentId: string;
  writer: AgentProjectTranscriptWriter;
  transcriptPath: string;
};

export type AgentProjectTranscriptReader = (
  options?: ReadTranscriptOptions,
) => Promise<AgentTranscriptReadResult>;

export type AgentProjectTranscriptPathReader = (
  transcriptPath: string,
  options?: ReadTranscriptOptions,
) => Promise<AgentTranscriptReadResult>;

export type AgentProjectTranscriptReplacement = Readonly<{
  transactionId: string;
  replacementTurnId: string;
  entries: readonly AgentTranscriptEntry[];
  owner?: Readonly<{ instanceId: string; pid: number }>;
}>;

/**
 * Copies the sidechain transcript payloads referenced by a parent transcript
 * during a session fork. The caller supplies the exact source primary entries
 * and an auxiliary-path transform so storage backends do not need to own the
 * Web fork policy.
 */
export type AgentProjectTranscriptSidechainFork = Readonly<{
  sourceStorage: AgentProjectSessionStorage;
  sourceTranscriptEntries: readonly AgentTranscriptEntry[];
  transformEntry: (entry: AgentTranscriptEntry) => AgentTranscriptEntry;
}>;

/** Copies the file-history backup blobs referenced by a parent transcript fork. */
export type AgentProjectFileHistoryFork = Readonly<{
  sourceStorage: AgentProjectSessionStorage;
  sourceTranscriptEntries: readonly AgentTranscriptEntry[];
}>;

/** Copies the oversized tool-result payloads referenced by a transcript fork. */
export type AgentProjectToolResultArtifactFork = Readonly<{
  sourceStorage: AgentProjectSessionStorage;
  sourceTranscriptEntries: readonly AgentTranscriptEntry[];
}>;

export type AgentProjectSessionStorage = {
  readonly moduleAssemblyRecords?: readonly ModuleAssemblyRecord[];
  chatDir: string;
  transcriptPath: string;
  projectionCheckpointPath: string;
  toolResultsDir: string;
  /** Optional host-owned payload store for oversized tool results and media. */
  toolResultArtifactStorage?: ToolResultArtifactStorage;
  /** Optional host-owned cleanup of every oversized tool-result payload for this session. */
  deleteToolResultArtifacts?: () => Promise<void>;
  /**
   * Per-session directory for file-history backups (C4 / F5). Backups land
   * at `<fileHistoryDir>/<sha16(filePath)>@v<version>` and survive process
   * restarts. The `FileHistoryStore` lazily creates the dir on first
   * `trackEdit`.
   */
  fileHistoryDir: string;
  /** Optional host-owned backup blobs used by the native FileHistoryStore. */
  fileHistoryBackupStorage?: FileHistoryBackupStorage;
  /** Optional host-owned cleanup of every backup blob for this session. */
  deleteFileHistoryBackups?: () => Promise<void>;
  /**
   * Per-session directory for subagent sidechain transcripts (C3 §6.3).
   * Each forked subagent gets its own `<subagentId>.jsonl` here.
   */
  subagentsDir: string;
  subagentTranscriptPath(subagentId: string): string;
  persistence: SessionPersistence;
  persistenceBinding: SessionCommittedEventSubscription;
  events: SessionRuntime;
  projectionRegistry: SessionProjectionRegistry;
  projections: SessionProjectionDriver;
  projectionCheckpointStore: SessionProjectionCheckpointStore;
  projectionCheckpointBinding: SessionProjectionCheckpointBinding;
  transcript: JsonlTranscriptWriter;
  /** @deprecated Use persistence.load(). */
  readTranscript?: AgentProjectTranscriptReader;
  /** @deprecated Use a provider-created sidechain persistence backend. */
  readTranscriptAtPath?: AgentProjectTranscriptPathReader;
  /** @deprecated Compatibility capability for external transcript stores. */
  transcriptExists?: () => Promise<boolean>;
  /** @deprecated Compatibility capability for external transcript stores. */
  deleteTranscript?: () => Promise<void>;
  /** @deprecated Compatibility capability for deleting a primary transcript and sidechains. */
  deleteSessionTranscripts?: () => Promise<void>;
  /** @deprecated Compatibility capability for atomic transcript replacement. */
  replaceTranscript?: (entries: readonly AgentTranscriptEntry[]) => Promise<void>;
  /** @deprecated Compatibility capability for transactional replacement. */
  prepareTranscriptReplacement?: (replacement: AgentProjectTranscriptReplacement) => Promise<void>;
  /** @deprecated Compatibility capability for transactional replacement. */
  finalizeTranscriptReplacement?: (input: { transactionId: string; action: "commit" | "rollback" }) => Promise<void>;
  /** @deprecated Compatibility capability for replacement recovery. */
  recoverTranscriptReplacements?: () => Promise<void>;
  /** @deprecated Compatibility capability for sidechain fork copies. */
  copyTranscriptSidechains?: (input: AgentProjectTranscriptSidechainFork) => Promise<void>;
  /** @deprecated Compatibility capability for file-history fork copies. */
  copyFileHistoryBackups?: (input: AgentProjectFileHistoryFork) => Promise<void>;
  /** @deprecated Compatibility capability for tool-result fork copies. */
  copyToolResultArtifacts?: (input: AgentProjectToolResultArtifactFork) => Promise<void>;
  /** @deprecated True when transcript bytes are not available at transcriptPath. */
  externalTranscriptStore?: boolean;
  /**
   * Creates an independently sequenced one-shot child storage from this
   * storage's selected backend. The parent remains the composition owner;
   * callers own disposal of the returned child storage.
   */
  createSidechainStorage(input: ProjectSessionSidechainStorageInput): AgentProjectSessionStorage;
  restore(): Promise<SessionPersistenceReadResult>;
  flush(): Promise<void>;
  dispose(): Promise<void>;
};

/**
 * Sanitize a sessionId for safe use as a single filename component.
 *
 * sessionKeys for non-Web channels (TUI/CLI) embed the absolute project path,
 * e.g. `tui:project=/Users/foo/work/repo:default`. Without sanitization the
 * raw `/` characters make `path.resolve()` treat the sessionId as multiple
 * path segments, burying the transcript under
 * `chats/tui:project=/Users/foo/work/repo:default.jsonl` (a deep dir tree)
 * instead of a flat file. `listProjectSessions` then can't find these
 * sessions in its flat `chats/` scan.
 *
 * We replace **only** path-separator characters (`/` and `\`) so existing
 * keys like `web:s_<uuid>` (which legitimately use `:`) keep their
 * on-disk filenames unchanged and stay backward compatible.
 */
export function sanitizeSessionIdForPath(sessionId: string): string {
  // On Windows, `:` is reserved (drive letters / ADS) and cannot appear in
  // filenames.  Strip it alongside path separators so that TUI-style session
  // keys like `tui:project=/Users/foo:default` produce a single flat file.
  const illegal = process.platform === "win32" ? /[\\/:<>"|?*]+/g : /[\\/]+/g;
  return sessionId.replace(illegal, "-").replace(/^-+|-+$/g, "") || "session";
}

export type ReadAgentProjectSessionTranscriptOptions = ReadTranscriptOptions & {
  /** Omission preserves legacy recovery-before-read compatibility. */
  replacementRecovery?: "none" | "legacy";
};

/** Reads through the configured backend, with optional legacy replacement recovery. */
export async function readAgentProjectSessionTranscript(
  storage: AgentProjectSessionStorage,
  options: ReadAgentProjectSessionTranscriptOptions = {},
): Promise<AgentTranscriptReadResult> {
  const { replacementRecovery = "legacy", ...readOptions } = options;
  if (replacementRecovery === "legacy") await storage.recoverTranscriptReplacements?.();
  return storage.readTranscript?.(readOptions) ?? readTranscriptFile(storage.transcriptPath, readOptions);
}

export function createAgentProjectSessionStorage(
  options: AgentProjectSessionStorageOptions,
): AgentProjectSessionStorage {
  return createProjectSessionStorage(options, agentSessionStoragePaths(options), "agent");
}

/**
 * Read the selected durable backend without constructing a second session
 * runtime. Read-only consumers such as Web history must use this instead of
 * assuming that the storage provider has a JSONL artifact on disk.
 */
export async function readAgentProjectSessionPersistence(
  options: AgentProjectSessionStorageOptions,
): Promise<SessionPersistenceReadResult> {
  const result = await selectProjectSessionStorageBackends(
    options,
    agentSessionStoragePaths(options),
    "agent",
  ).persistence.load();
  validateSessionHistory(result, options.sessionId);
  return result;
}

export type ProjectSessionLoadUnresolved = Readonly<{
  kind: "turn" | "operation" | "queued_input";
  id: string;
  state: "incomplete" | "result_unknown";
}>;
export type ProjectSessionLoadResult = Readonly<{
  messages: CanonicalMessage[];
  canContinue: boolean;
  unresolved: readonly ProjectSessionLoadUnresolved[];
}>;
export type ProjectSessionLoadScope = Readonly<{
  sessionId: string;
  projectRoot: string;
  workspaceCwd: string;
}>;

/** Acquire the original writer and record scope only for a genuinely new history. */
export async function initializeAgentProjectSessionScope(
  storage: Pick<AgentProjectSessionStorage, "restore" | "transcript">,
  scope: ProjectSessionLoadScope,
): Promise<boolean> {
  const original = await storage.restore();
  if (original.entries.length !== 0 || !original.diagnostics.every(item => item.code === "transcript_missing")) return false;
  await storage.transcript.recordSessionMetadata(scope.sessionId, "host-session-scope", {
    sessionScope: { version: 1, projectRoot: resolve(scope.projectRoot), workspaceCwd: resolve(scope.workspaceCwd) },
  });
  return true;
}

/** Pure admission check. It never acquires a writer, repairs history, or starts runtime resources. */
export async function validateAgentProjectSessionLoad(
  storage: Pick<AgentProjectSessionStorage, "persistence" | "transcript">,
  expected: ProjectSessionLoadScope,
): Promise<ProjectSessionLoadResult> {
  return validateAgentProjectSessionLoadResult(await storage.persistence.load(), storage.transcript, expected);
}

/** Reused after writer acquisition so the actual restored log receives the same admission check. */
export function validateAgentProjectSessionLoadResult(
  result: SessionPersistenceReadResult,
  transcript: AgentTranscriptWriter,
  expected: ProjectSessionLoadScope,
): ProjectSessionLoadResult {
  const recovery = validateAgentProjectSessionRecovery(result, transcript, expected.sessionId);
  if (result.entries.length === 0 || result.diagnostics.some(item => item.code === "transcript_missing")) {
    throw Object.assign(new Error("Cannot load a session without existing durable history."), { code: "session_not_found" });
  }
  const scopes = result.entries.flatMap(entry => entry.type === "session_metadata" && entry.metadata.sessionScope !== undefined
    ? [entry.metadata.sessionScope] : []);
  if (scopes.length === 0 || scopes.some(scope => !scope || scope.version !== 1
    || typeof scope.projectRoot !== "string" || typeof scope.workspaceCwd !== "string"
    || scope.projectRoot !== resolve(expected.projectRoot) || scope.workspaceCwd !== resolve(expected.workspaceCwd))) {
    throw Object.assign(new Error("Session load requires matching original project and workspace scope."), { code: "session_scope_mismatch" });
  }
  return recovery;
}

/** Classify original session work without requiring newer host scope metadata. */
export function validateAgentProjectSessionRecovery(
  result: SessionPersistenceReadResult,
  transcript: AgentTranscriptWriter,
  sessionId: string,
): ProjectSessionLoadResult {
  validateSessionHistory(result, sessionId);
  // The existing ledger validates identity and terminal transitions; this view only classifies unresolved work.
  new SessionAgentLoopOperationLedger({ sessionId, transcript, restoredEntries: result.entries });
  const domain = validateSessionDomainLog(result.entries);
  const unresolved: ProjectSessionLoadUnresolved[] = [];
  for (const [id, turn] of domain.turns) {
    if (!turn.closed) unresolved.push({ kind: "turn", id, state: "incomplete" });
  }
  for (const [id] of domain.turnInbox) unresolved.push({ kind: "queued_input", id, state: "incomplete" });
  const completedTurns = new Set(result.entries.filter(entry => entry.type === "turn_result").map(entry => entry.turnId));
  for (const entry of result.entries) {
    if (entry.type === "accepted_input" && !completedTurns.has(entry.turnId) && !domain.turns.has(entry.turnId)
      && !unresolved.some(item => item.kind === "turn" && item.id === entry.turnId)) {
      unresolved.push({ kind: "turn", id: entry.turnId, state: "incomplete" });
    }
  }
  const operations = new Map<string, "incomplete" | "result_unknown" | "terminal">();
  for (const entry of result.entries) {
    if (entry.type === "agent_loop_operation_started") operations.set(entry.operationId, "incomplete");
    if (entry.type === "agent_loop_operation_terminal") {
      operations.set(entry.operationId, entry.outcome === "result_unknown" ? "result_unknown" : "terminal");
    }
  }
  for (const [id, state] of operations) {
    if (state !== "terminal") unresolved.push({ kind: "operation", id, state });
  }
  const replay = replayTranscriptEntries(result.entries);
  return { messages: replay.messages, canContinue: unresolved.length === 0, unresolved };
}

/** Durable child storage owned by one exact parent session. */
export function createSubagentProjectSessionStorage(
  options: SubagentProjectSessionStorageOptions,
): AgentProjectSessionStorage {
  return createProjectSessionStorage(
    options,
    subagentSessionStoragePaths(options),
    "subagent",
    options.parentSessionId,
  );
}

/** Read a continuable child backend without constructing session resources. */
export async function readSubagentProjectSessionPersistence(
  options: SubagentProjectSessionStorageOptions,
): Promise<SessionPersistenceReadResult> {
  const result = await selectProjectSessionStorageBackends(
    options,
    subagentSessionStoragePaths(options),
    "subagent",
    options.parentSessionId,
  ).persistence.load();
  validateSessionHistory(result, options.sessionId);
  return result;
}

type ProjectSessionStoragePaths = {
  chatDir: string;
  transcriptPath: string;
  toolResultsDir: string;
  fileHistoryDir: string;
  subagentsDir: string;
};

function createProjectSessionStorage(
  options: AgentProjectSessionStorageOptions,
  paths: ProjectSessionStoragePaths,
  kind: ProjectSessionStorageKind,
  parentSessionId?: string,
): AgentProjectSessionStorage {
  const { chatDir, transcriptPath, toolResultsDir, fileHistoryDir, subagentsDir } = paths;
  const {
    projectionCheckpointPath,
    persistence: backendPersistence,
    projectionCheckpointStore,
  } = selectProjectSessionStorageBackends(options, paths, kind, parentSessionId);
  const observe = (type: string, id: string, action: string,
    phase: "started" | "confirmed" | "failed" | "result_unknown", reason?: string) => {
    const current = RuntimeObservation.current();
    const sink = current && options.observation ? options.observation.remote(current.correlation) : options.observation ?? current;
    sink?.child({ sessionId: options.sessionId }).record("lifecycle", `${type}.${action}`, { entityChange: {
      entity: { type, id, owner: "ProjectSessionStorage", scope: "session" }, action, phase, ...(reason ? { reason } : {}),
    } });
  };
  const lifecycle = { activate: "Select backend once before original bindings.", ready: "Restore validates original history before runtime publication.",
    stopAccepting: "Session Handle cutoff precedes storage close.", drain: "Close transcript and flush admitted persistence/checkpoint work.",
    dispose: "Release original subscriptions and selected backend; aggregate failures.", rollback: "Same original disposer; no fallback backend." };
  const moduleAssemblyRecords = Object.freeze([
    sessionModuleAssembly({ moduleId: "session.persistence", scope: { kind: "session", id: options.sessionId },
      implementationId: options.storageProvider && options.storageProvider !== nodeProjectSessionStorageProvider ? "injected-persistence-port" : "JsonlSessionPersistence",
      owner: "ProjectSessionStorage", port: backendPersistence, requiredMethods: ["load", "append", "flush"],
      optionalMethods: ["acquireWriter", "close", "upgradeFormat"], lifecycle, entities: ["session.storage", "session.storage.writer"],
      state: [{ entity: "session.transcript", field: "durable-bytes", kind: "authority", source: "selected persistence",
        revision: "original entryId/sequence", persistenceOwner: "selected backend" }] }),
    sessionModuleAssembly({ moduleId: "session.projection-checkpoint", scope: { kind: "session", id: options.sessionId },
      implementationId: options.storageProvider && options.storageProvider !== nodeProjectSessionStorageProvider ? "injected-checkpoint-port" : "JsonFileSessionProjectionCheckpointStore",
      owner: "ProjectSessionStorage", port: projectionCheckpointStore, requiredMethods: ["load", "save"], lifecycle,
      entities: ["session.projection.cache", "session.projection.definition"], state: [{ entity: "session.projection.cache", field: "rows",
        kind: "cache", source: "original transcript projection", revision: "definition version/source anchor", persistenceOwner: "selected checkpoint store" }] }),
  ]);
  let initialized = false;
  let restoring = false;
  let disposed = false;
  const persistence: SessionPersistence = {
    load: () => backendPersistence.load(),
    flush: () => backendPersistence.flush(),
    ...(backendPersistence.acquireWriter ? { acquireWriter: () => backendPersistence.acquireWriter!() } : {}),
    ...(backendPersistence.close ? { close: async () => {
      try { await backendPersistence.close!(); observe("session.storage.writer", options.sessionId, "released", "confirmed"); }
      catch (error) { observe("session.storage.writer", options.sessionId, "release", "failed", "writer_release_failed"); throw error; }
    } } : {}),
    ...(backendPersistence.upgradeFormat ? { upgradeFormat: async () => {
      observe("session.storage.format", options.sessionId, "upgrade", "started");
      try { const result = await backendPersistence.upgradeFormat!(); observe("session.storage.format", options.sessionId, result.status, "confirmed"); return result; }
      catch (error) { observe("session.storage.format", options.sessionId, "upgrade", "result_unknown", "upgrade_unconfirmed"); throw error; }
    } } : {}),
    append: async entry => {
      if (disposed) throw new Error("Project session storage is disposed");
      if (entry.sessionId !== options.sessionId) throw new Error("Session transcript identity conflict");
      await backendPersistence.acquireWriter?.();
      if (!initialized) {
        validateSessionHistory(await backendPersistence.load(), options.sessionId);
        initialized = true;
      }
      try { await backendPersistence.append(entry); }
      catch (error) { observe("session.storage", options.sessionId, "append", "result_unknown", "append_unconfirmed"); throw error; }
    },
  };
  const subagentTranscriptPath = (subagentId: string): string =>
    resolve(subagentsDir, `${sanitizeSessionIdForPath(subagentId)}.jsonl`);
  const events = new SessionRuntime({
    now: options.now,
  });
  const appendEvent = events.append.bind(events);
  const appendRecorded = events.appendRecorded.bind(events);
  events.append = (...args) => restoring || disposed
    ? Promise.reject(new Error("Project session storage is restoring or disposed")) : appendEvent(...args);
  events.appendRecorded = (...args) => restoring || disposed
    ? Promise.reject(new Error("Project session storage is restoring or disposed")) : appendRecorded(...args);
  const persistenceBinding = attachSessionPersistence(events, persistence);
  const projectionRegistry = createDefaultSessionProjectionRegistry();
  const projections = new SessionProjectionDriver({ runtime: events, registry: projectionRegistry });
  const projectionCheckpointBinding = new SessionProjectionCheckpointBinding({
    sessionId: options.sessionId,
    runtime: events,
    projections,
    store: {
      load: sessionId => projectionCheckpointStore.load(sessionId),
      save: async envelope => {
        try { await projectionCheckpointStore.save(envelope); observe("session.projection.cache", options.sessionId, "saved", "confirmed"); }
        catch (error) { observe("session.projection.cache", options.sessionId, "save", "failed", "checkpoint_cache_save_failed"); throw error; }
      },
    },
  });
  let disposePromise: Promise<void> | undefined;

  const restore = async (): Promise<SessionPersistenceReadResult> => {
    if (disposed) throw new Error("Project session storage is disposed");
    if (restoring) throw new Error("Project session storage is already restoring");
    restoring = true;
    observe("session.storage", options.sessionId, "restore", "started");
    try {
      await events.flush();
      await persistence.acquireWriter?.();
      if (persistence.acquireWriter) observe("session.storage.writer", options.sessionId, "acquired", "confirmed");
      const readResult = await persistence.load();
      validateSessionHistory(readResult, options.sessionId);
      // Validate every consumer before publishing either runtime or projection.
      new SessionAgentLoopOperationLedger({ sessionId: options.sessionId, transcript, restoredEntries: readResult.entries });
      const checkpoint = await projectionCheckpointStore.load(options.sessionId);
      await events.flush();
      if (disposed) throw new Error("Project session storage is disposed");
      projections.hydrate(
        readResult.entries,
        checkpoint && checkpointMatchesLog(checkpoint, readResult.entries)
          ? checkpoint.projections
          : {},
      );
      events.restore(readResult.entries);
      initialized = true;
      observe("session.storage", options.sessionId, "restore", "confirmed");
      for (const definition of projectionRegistry.list()) {
        observe("session.projection.definition", definition.name, "registered", "confirmed");
      }
      observe("session.projection.cache", options.sessionId, checkpoint && checkpointMatchesLog(checkpoint, readResult.entries) ? "hydrated" : "rebuilt", "confirmed");
      return readResult;
    } catch (error) {
      observe("session.storage", options.sessionId, "restore", "failed", "restore_failed");
      throw error;
    } finally { restoring = false; }
  };
  const flush = async (): Promise<void> => {
    await events.flush();
    await projectionCheckpointBinding.flush();
  };
  const dispose = (): Promise<void> => {
    disposePromise ??= (async () => {
      const errors: unknown[] = [];
      try {
        await transcript.close();
        disposed = true;
        if (initialized) await flush();
      } catch (error) {
        logCaughtError("src/session/storage/ProjectSessionStorage.ts:405 createProjectSessionStorage.dispose", error, { sessionId: options.sessionId });
        errors.push(error);
      } finally {
        disposed = true;
        for (const cleanup of [
          () => projectionCheckpointBinding.dispose(), () => projections.dispose(),
          () => persistenceBinding.dispose(), () => persistence.close?.(),
        ]) {
          try { await cleanup(); } catch (error) {
            logCaughtError("src/session/storage/ProjectSessionStorage.ts:413 createProjectSessionStorage.dispose", error, { sessionId: options.sessionId }); errors.push(error); }
        }
      }
      observe("session.storage", options.sessionId, "dispose", errors.length ? "failed" : "confirmed", errors.length ? "cleanup_failed" : undefined);
      if (errors.length) throw new AggregateError(errors, "Failed to dispose project session storage");
    })();
    return disposePromise;
  };
  const transcript = new JsonlTranscriptWriter({
    path: transcriptPath, now: options.now, subagentTranscriptPath, eventStore: events,
  });
  const runtimeRecord = sessionModuleAssembly({ moduleId: "session.storage-runtime", scope: { kind: "session", id: options.sessionId },
    implementationId: "ProjectSessionStorage", owner: "ProjectSessionStorage", port: { restore, flush, dispose },
    requiredMethods: ["restore", "flush", "dispose"], dependencies: moduleAssemblyRecords,
    requires: moduleAssemblyRecords.map(record => ({ providerId: record.instanceId, port: record.provides[0].port,
      version: record.provides[0].version, methods: record.provides[0].methods })), lifecycle,
    state: [{ entity: "session.runtime", field: "event-sequence", kind: "authority", source: "original SessionRuntime", revision: "entryId/sequence",
      persistenceOwner: "session.persistence" }], entities: ["session.storage", "session.projection.cache", "session.projection.definition"],
  });
  transcript.queryCommitEntries = async operationId => {
    await events.flush();
    const result = await persistence.load();
    validateSessionHistory(result, options.sessionId);
    return result.entries.filter(entry => entry.runtimeCommit?.operationId === operationId);
  };
  transcript.queryInvocationAccounting = async (identity: ModelInvocationIdentity): Promise<ModelInvocationSettlementQuery> => {
    validateModelInvocationIdentity(identity);
    await events.flush();
    const result = await persistence.load();
    validateSessionHistory(result, options.sessionId);
    const matches = findModelInvocationSettlements(result.entries, identity);
    for (const match of matches) validateModelInvocationSettlementEntry(match);
    const first = matches[0];
    if (!first) return { state: "unknown" };
    if (matches.some(match => !sameModelInvocationAccounting(match.accounting, first.accounting))) {
      throw new Error("Conflicting model invocation settlement facts.");
    }
    return { state: "settled", accounting: structuredClone(first.accounting) };
  };
  return {
    moduleAssemblyRecords: Object.freeze([...moduleAssemblyRecords, runtimeRecord]),
    chatDir,
    transcriptPath,
    projectionCheckpointPath,
    toolResultsDir,
    fileHistoryDir,
    subagentsDir,
    subagentTranscriptPath,
    persistence,
    persistenceBinding,
    events,
    projectionRegistry,
    projections,
    projectionCheckpointStore,
    projectionCheckpointBinding,
    transcript,
    readTranscript: async (readOptions) => {
      const result = await readTranscriptFile(transcriptPath, readOptions);
      validateSessionHistory(result, options.sessionId);
      return result;
    },
    readTranscriptAtPath: (path, readOptions) => readTranscriptFile(path, readOptions),
    createSidechainStorage: (input) => createSubagentProjectSessionStorage({
      ...options,
      sessionId: input.sessionId,
      parentSessionId: options.sessionId,
      sidechainId: input.subagentId,
      now: input.now ?? options.now,
    }),
    restore,
    flush,
    dispose,
  };
}

function validateSessionHistory(result: SessionPersistenceReadResult, sessionId: string): void {
  if (result.diagnostics.some(item => item.severity === "error")) throw new Error("Session transcript has error diagnostics; recovery refused");
  if (result.entries.some(entry => entry.sessionId !== sessionId)) throw new Error("Session transcript identity conflict");
  validateSessionEventLog(result.entries);
  validateSessionDomainLog(result.entries);
}

function agentSessionStoragePaths(
  options: AgentProjectSessionStorageOptions,
): ProjectSessionStoragePaths {
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  const safeId = sanitizeSessionIdForPath(options.sessionId);
  return {
    chatDir,
    transcriptPath: resolve(chatDir, `${safeId}.jsonl`),
    // Keep large tool-result bodies inside the workspace so the agent can read
    // them back with read_file when the inline preview is insufficient. The
    // project-local .pilotdeck directory is gitignored and already within the
    // workspace path boundary enforced by read_file.
    toolResultsDir: resolve(options.projectRoot, ".pilotdeck", "tool-results", safeId),
    fileHistoryDir: resolve(chatDir, safeId, "file-history"),
    subagentsDir: resolve(chatDir, safeId, "subagents"),
  };
}

function subagentSessionStoragePaths(
  options: SubagentProjectSessionStorageOptions,
): ProjectSessionStoragePaths {
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  const safeParentId = sanitizeSessionIdForPath(options.parentSessionId);
  const safeChildId = sanitizeSessionIdForPath(options.sidechainId ?? options.sessionId);
  const parentSubagentsDir = resolve(chatDir, safeParentId, "subagents");
  return {
    chatDir,
    transcriptPath: resolve(parentSubagentsDir, `${safeChildId}.jsonl`),
    toolResultsDir: resolve(
      options.projectRoot,
      ".pilotdeck",
      "tool-results",
      safeParentId,
      "subagents",
      safeChildId,
    ),
    fileHistoryDir: resolve(parentSubagentsDir, safeChildId, "file-history"),
    subagentsDir: resolve(parentSubagentsDir, safeChildId, "subagents"),
  };
}

function selectProjectSessionStorageBackends(
  options: AgentProjectSessionStorageOptions,
  paths: ProjectSessionStoragePaths,
  kind: ProjectSessionStorageKind,
  parentSessionId?: string,
): ProjectSessionStorageBackendsSelection {
  const projectionCheckpointPath = `${paths.transcriptPath}.projections.json`;
  const provider = options.storageProvider ?? nodeProjectSessionStorageProvider;
  if (typeof provider.create !== "function") throw new TypeError("Session persistence provider requires create.");
  const { persistence, projectionCheckpointStore } = provider.create({
    kind,
    sessionId: options.sessionId,
    ...(parentSessionId ? { parentSessionId } : {}),
    transcriptPath: paths.transcriptPath,
    projectionCheckpointPath,
  });
  return { projectionCheckpointPath, persistence, projectionCheckpointStore };
}

type ProjectSessionStorageBackendsSelection = {
  projectionCheckpointPath: string;
  persistence: SessionPersistence;
  projectionCheckpointStore: SessionProjectionCheckpointStore;
};
