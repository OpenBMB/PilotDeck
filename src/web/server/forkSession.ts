/**
 * Fork a web session transcript at a prior turn entry.
 *
 * User-message forks create a new session before that user turn and return
 * the forked text for composer prefill. Assistant-message forks preserve
 * history through the selected assistant entry and continue from there.
 */

import { logCaughtError } from "../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { selectBeforeTurnFileCheckpoint } from "../../session/filesystem/ForkFileCheckpoint.js";
import { cp, mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";
import { platform } from "node:process";
import type { CanonicalContentBlock, CanonicalMessage } from "../../model/index.js";
import { parseAgentRunMode } from "../../agent/protocol/input.js";
import { readCompactSnapshot } from "../../session/transcript/CompactSnapshot.js";
import {
  createProjectSessionForkPort,
  readAgentProjectSessionPersistence,
  sanitizeSessionIdForPath,
  type AgentProjectSessionStorage,
  type ProjectSessionForkPort,
  type ProjectSessionForkResult,
  type ProjectSessionStorageProvider,
} from "../../session/index.js";
import type {
  AgentAcceptedInputTranscriptEntry,
  AgentSessionMetadataTranscriptEntry,
  AgentTranscriptEntry,
} from "../../session/transcript/TranscriptEntry.js";
import type { WebAgentRunMode, WebGatewayMode, WebForkSessionInput, WebForkSessionResult } from "../client/protocol.js";
import type { SessionExecutionForkCapabilities } from "../../sandbox/SessionExecutionProvider.js";
import { retargetLoopPluginStateHistoryEntry } from "../../session/plugins/LoopPluginStateHistory.js";

export type ForkWebSessionOptions = {
  restoreForkFiles?: (input: { projectRoot: string; sourceSessionKey: string; targetSessionKey: string;
    messageId: string; entries: readonly AgentTranscriptEntry[] }) => Promise<NonNullable<ProjectSessionForkResult["recovery"]>["files"]>;
  retargetExecutionEntry?: (entry: AgentTranscriptEntry, sourceKey: string, targetKey: string) => AgentTranscriptEntry;
  executionStorageFork?: (sourceSessionKey: string, targetSessionKey: string) => Promise<{
    commit(): Promise<void>;
    rollback(): Promise<void>;
    capabilities?: SessionExecutionForkCapabilities;
  }>;
  projectRoot: string;
  pilotHome: string;
  /** Application-selected durable backend used for source reads and fork writes. */
  storageProvider?: ProjectSessionStorageProvider;
  /** Explicit application/test override for the selected durable fork transaction. */
  sessionForkPort?: ProjectSessionForkPort;
  /** @deprecated Use storageProvider plus sessionForkPort. */
  storageForSession?: (sessionId: string) => AgentProjectSessionStorage;
  now?: () => Date;
};

function newWebSessionKey(): string {
  const sep = platform === "win32" ? "-" : ":";
  return `web${sep}s_${randomUUID()}`;
}

function extractAcceptedInputText(entry: AgentAcceptedInputTranscriptEntry): string {
  const chunks: string[] = [];
  for (const message of entry.messages) {
    for (const block of message.content as CanonicalContentBlock[]) {
      if (block.type === "text" && block.text.trim()) {
        chunks.push(block.text.trim());
      }
    }
  }
  return chunks.join("\n\n").trim();
}

function hasUnsupportedPrefillContent(entry: AgentAcceptedInputTranscriptEntry): boolean {
  return entry.messages.some((message) =>
    (message.content as CanonicalContentBlock[]).some((block) => block.type !== "text"),
  );
}

function getForkMode(entry: AgentAcceptedInputTranscriptEntry): WebGatewayMode | undefined {
  return entry.metadata?.permissionMode === "plan" ? "plan" : undefined;
}

function getForkRunMode(entry: AgentAcceptedInputTranscriptEntry): WebAgentRunMode | undefined {
  return parseAgentRunMode(entry.metadata?.runMode);
}

function buildForkTitle(
  prefillText: string,
  carriedMessageCount: number,
  inheritedTitle: string | undefined,
): string {
  const normalized = prefillText.replace(/\s+/g, " ").trim();
  if (normalized) {
    const max = 48;
    const snippet = normalized.length > max ? `${normalized.slice(0, max).trimEnd()}…` : normalized;
    // A leading branch glyph keeps forks scannable even when titles collide.
    return `⑂ ${snippet}`;
  }
  if (inheritedTitle) {
    return `⑂ ${inheritedTitle}`;
  }
  return carriedMessageCount > 0 ? "⑂ Forked session" : "⑂ New branch";
}

type ForkPoint = {
  target: AgentTranscriptEntry;
  acceptedInput: AgentAcceptedInputTranscriptEntry;
  preserveTarget: boolean;
};

function findForkPoint(
  entries: AgentTranscriptEntry[],
  fromEntryId: string,
  preserveAcceptedInput = false,
): ForkPoint {
  const target = entries.find((entry) => entry.entryId === fromEntryId);
  if (!target) {
    throw new ForkSessionError("fork_entry_not_found", `Transcript entry not found: ${fromEntryId}`);
  }

  if (target.type === "accepted_input" && !preserveAcceptedInput) {
    return {
      target,
      acceptedInput: target,
      preserveTarget: false,
    };
  }

  const accepted = entries.find(
    (entry): entry is AgentAcceptedInputTranscriptEntry =>
      entry.type === "accepted_input" && entry.turnId === target.turnId,
  );
  if (!accepted) {
    throw new ForkSessionError(
      "fork_turn_not_found",
      `No accepted_input found for turn ${target.turnId}`,
    );
  }
  return {
    target,
    acceptedInput: accepted,
    preserveTarget: true,
  };
}

function lastSessionMetadata(entries: AgentTranscriptEntry[]): Record<string, unknown> | undefined {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry.type === "session_metadata") {
      return entry.metadata as Record<string, unknown>;
    }
  }
  return undefined;
}

function countCarriedUserAssistantMessages(entries: AgentTranscriptEntry[]): number {
  let count = 0;
  for (const entry of entries) {
    switch (entry.type) {
      case "accepted_input":
        count += entry.messages.length;
        break;
      case "assistant_message":
      case "tool_result_message":
      case "durable_message":
        count += 1;
        break;
      default:
        break;
    }
  }
  return count;
}

function openStepAtFork(entries: AgentTranscriptEntry[], forkPoint: ForkPoint): number | undefined {
  if (!forkPoint.preserveTarget) return undefined;
  let openStep: number | undefined;
  for (const entry of entries) {
    if (entry.sequence > forkPoint.target.sequence) break;
    if (entry.turnId !== forkPoint.target.turnId) continue;
    if (entry.type === "step_started") openStep = entry.step;
    else if (entry.type === "step_completed" && entry.step === openStep) openStep = undefined;
  }
  return openStep;
}

function shouldPreserveSourceEntry(entry: AgentTranscriptEntry, forkPoint: ForkPoint, openStep: number | undefined): boolean {
  if (!forkPoint.preserveTarget) {
    return entry.sequence < forkPoint.acceptedInput.sequence;
  }
  if (entry.sequence <= forkPoint.target.sequence) {
    return true;
  }
  // Assistant-message forks preserve the selected response as conversation
  // context. Close only the carried step using its original completion before
  // retaining the turn result; later steps and messages are outside the fork.
  return (
    entry.turnId === forkPoint.target.turnId &&
    (entry.type === "turn_result" || entry.type === "file_artifacts"
      || (entry.type === "step_completed" && entry.step === openStep))
  );
}

function markMessageAsForkCarryover(
  message: CanonicalMessage,
  sourceSessionId: string,
  sourceTurnId: string,
): CanonicalMessage {
  return {
    ...message,
    metadata: {
      ...message.metadata,
      forkCarryover: {
        sourceSessionId,
        sourceTurnId,
      },
    },
  };
}

function markTranscriptEntryAsForkCarryover(
  entry: AgentTranscriptEntry,
  sourceSessionId: string,
): AgentTranscriptEntry {
  if (entry.type === "accepted_input") {
    return {
      ...entry,
      messages: entry.messages.map((message) =>
        markMessageAsForkCarryover(message, sourceSessionId, entry.turnId),
      ),
    };
  }
  if (
    entry.type === "assistant_message" ||
    entry.type === "tool_result_message" ||
    entry.type === "durable_message"
  ) {
    return {
      ...entry,
      message: markMessageAsForkCarryover(entry.message, sourceSessionId, entry.turnId),
    };
  }
  if (
    entry.type === "control_boundary" &&
    entry.boundary.kind === "compact" &&
    entry.boundary.subtype === "compact_boundary"
  ) {
    const snapshot = readCompactSnapshot(entry);
    if (snapshot) {
      return {
        ...entry,
        boundary: {
          ...entry.boundary,
          snapshot: {
            version: 1,
            messages: snapshot.map((message) => markMessageAsForkCarryover(message, sourceSessionId, entry.turnId)),
          },
        },
      };
    }
  }
  return entry;
}

function retargetEntriesToSession(
  entries: AgentTranscriptEntry[],
  options: {
    sessionId: string;
    sourceStorage?: AgentProjectSessionStorage;
    targetStorage?: AgentProjectSessionStorage;
  },
): AgentTranscriptEntry[] {
  return entries.map((entry) => {
    const stateRetargeted = retargetLoopPluginStateHistoryEntry(entry, entry.sessionId, options.sessionId);
    const retargeted = options.sourceStorage && options.targetStorage
      ? retargetLegacyAuxiliaryPaths(stateRetargeted, options.sourceStorage, options.targetStorage)
      : stateRetargeted;
    if (retargeted.type === "accepted_input") {
      return markTranscriptEntryAsForkCarryover({ ...retargeted, sessionId: options.sessionId }, entry.sessionId);
    }
    if ((retargeted.type === "agent_loop_operation_terminal" || retargeted.type === "turn_result")
      && retargeted.result?.sessionId === entry.sessionId) {
      return { ...retargeted, sessionId: options.sessionId,
        result: { ...retargeted.result, sessionId: options.sessionId } };
    }
    if (
      retargeted.type === "assistant_message" ||
      retargeted.type === "tool_result_message" ||
      retargeted.type === "durable_message" ||
      (retargeted.type === "control_boundary" &&
        retargeted.boundary.kind === "compact" &&
        retargeted.boundary.subtype === "compact_boundary")
    ) {
      return markTranscriptEntryAsForkCarryover({ ...retargeted, sessionId: options.sessionId }, entry.sessionId);
    }
    return {
      ...retargeted,
      sessionId: options.sessionId,
    };
  });
}

function retargetLegacyAuxiliaryPaths(
  entry: AgentTranscriptEntry,
  sourceStorage: AgentProjectSessionStorage,
  targetStorage: AgentProjectSessionStorage,
): AgentTranscriptEntry {
  const sourceSessionDir = dirname(sourceStorage.subagentsDir);
  const targetSessionDir = dirname(targetStorage.subagentsDir);
  const retargetBlock = (block: CanonicalContentBlock): CanonicalContentBlock => {
    if (block.type !== "tool_result_reference" && block.type !== "media_reference") return block;
    const absolute = resolve(block.path);
    const relativePath = relative(sourceStorage.toolResultsDir, absolute);
    if (relativePath && !relativePath.startsWith("..") && !isAbsolute(relativePath)) {
      return { ...block, path: resolve(targetStorage.toolResultsDir, relativePath) };
    }
    const sessionRelative = relative(sourceSessionDir, absolute);
    return sessionRelative && !sessionRelative.startsWith("..") && !isAbsolute(sessionRelative)
      ? { ...block, path: resolve(targetSessionDir, sessionRelative) }
      : block;
  };
  if (entry.type === "accepted_input") {
    return { ...entry, messages: entry.messages.map((message) => ({ ...message, content: message.content.map(retargetBlock) })) };
  }
  if (entry.type === "assistant_message" || entry.type === "tool_result_message" || entry.type === "durable_message") {
    return { ...entry, message: { ...entry.message, content: entry.message.content.map(retargetBlock) } };
  }
  if (
    entry.type === "control_boundary" &&
    entry.boundary.kind === "compact" &&
    entry.boundary.subtype === "compact_boundary"
  ) {
    const snapshot = readCompactSnapshot(entry);
    if (snapshot) {
      return {
        ...entry,
        boundary: {
          ...entry.boundary,
          snapshot: {
            version: 1,
            messages: snapshot.map((message) => ({
              ...message,
              content: message.content.map(retargetBlock),
            })),
          },
        },
      };
    }
  }
  if (entry.type === "subagent_started") {
    const sourceSafeId = sanitizeSessionIdForPath(entry.sessionId);
    const targetSafeId = sanitizeSessionIdForPath(basename(targetStorage.transcriptPath).replace(/\.jsonl$/, ""));
    const parts = entry.transcriptRelativePath.split(/[\\/]/);
    return parts[0] === sourceSafeId
      ? { ...entry, transcriptRelativePath: [targetSafeId, ...parts.slice(1)].join("/") }
      : entry;
  }
  return entry;
}

export class ForkSessionError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ForkSessionError";
  }
}

export async function forkWebSession(
  input: WebForkSessionInput,
  options: ForkWebSessionOptions,
): Promise<WebForkSessionResult> {
  const effectiveProjectRoot = input.projectKey ?? options.projectRoot;
  const sourceStorage = options.storageForSession?.(input.sessionKey);
  const operationPort = options.sessionForkPort ?? createProjectSessionForkPort({ storageProvider: options.storageProvider });
  const operationScope = input.operationId ? { projectRoot: effectiveProjectRoot, pilotHome: options.pilotHome,
    sourceSessionId: input.sessionKey, operationId: input.operationId } : undefined;
  const operationPayload = { fromEntryId: input.fromEntryId, resumeAt: input.resumeAt === true, restoreFiles: input.restoreFiles === true,
    ...(input.resumeDropsTurn ? { resumeDropsTurn: input.resumeDropsTurn } : {}), ...(input.title ? { title: input.title } : {}) };
  let targetStorage: AgentProjectSessionStorage | undefined;
  let forkFailure: { error: unknown } | undefined;
  try {
  if (operationScope) {
    if (!operationPort.prepareOperation || !operationPort.completeOperation || !operationPort.queryOperation) {
      throw new ForkSessionError("fork_operation_unavailable", "The selected fork provider cannot confirm fork operations.");
    }
    const previous = await operationPort.queryOperation(operationScope);
    if (previous.status !== "not_found") {
      if (!isDeepStrictEqual(previous.payload, operationPayload)) throw new ForkSessionError("fork_operation_conflict", "Fork operation payload conflicts with its original request.");
      if (previous.status === "completed" && typeof previous.result?.newSessionKey === "string") return previous.result as WebForkSessionResult;
      throw new ForkSessionError("fork_result_unknown", "The original fork operation is not confirmed; query it without creating another branch.");
    }
  }
  const { entries } = sourceStorage
    ? await sourceStorage.restore()
    : await readAgentProjectSessionPersistence({
        projectRoot: effectiveProjectRoot,
        pilotHome: options.pilotHome,
        sessionId: input.sessionKey,
        ...(options.storageProvider ? { storageProvider: options.storageProvider } : {}),
      });
  if (entries.length === 0) {
    throw new ForkSessionError("fork_empty_transcript", "Cannot fork an empty session transcript.");
  }

  const forkPoint = findForkPoint(entries, input.fromEntryId, input.resumeAt === true);
  validateResumeDropsTurn(entries, forkPoint, input.resumeDropsTurn);
  const forkAcceptedInput = forkPoint.acceptedInput;
  if (!forkPoint.preserveTarget && hasUnsupportedPrefillContent(forkAcceptedInput)) {
    throw new ForkSessionError(
      "fork_unsupported_content",
      "Forking messages with attachments or non-text input is not supported yet.",
    );
  }
  const forkMode = getForkMode(forkAcceptedInput);
  const forkRunMode = getForkRunMode(forkAcceptedInput);
  const openStep = openStepAtFork(entries, forkPoint);
  const sourceCut = forkPoint.preserveTarget ? forkPoint.target
    : entries.filter(entry => entry.sequence < forkPoint.acceptedInput.sequence)
      .reduce<AgentTranscriptEntry | undefined>((latest, entry) => !latest || entry.sequence > latest.sequence ? entry : latest, undefined);
  const operationReceiptIds = new Set(entries.flatMap(entry =>
    entry.type === "session_metadata" && entry.metadata.forkOperation && entry.runtimeCommit
      ? [entry.runtimeCommit.receiptId] : []));
  const removedOperationEntries = new Map<string, AgentTranscriptEntry>();
  const preservedSourceEntries = entries.filter((entry) => shouldPreserveSourceEntry(entry, forkPoint, openStep))
    .flatMap((entry): AgentTranscriptEntry[] => {
      let projected = entry;
      if (entry.type === "session_metadata" && entry.metadata.forkOperation) {
        const { forkOperation: _operation, ...metadata } = entry.metadata;
        if (Object.keys(metadata).length === 0) {
          if (entry.entryId) removedOperationEntries.set(entry.entryId, entry);
          return [];
        }
        const { runtimeCommit: _commit, ...businessEntry } = entry;
        projected = { ...businessEntry, metadata };
      }
      // An operation receipt cannot certify a rewritten event or another target's history.
      if (projected.runtimeCommit && operationReceiptIds.has(projected.runtimeCommit.receiptId)) {
        const { runtimeCommit: _commit, ...withoutOperationReceipt } = projected;
        projected = withoutOperationReceipt;
      }
      return [projected];
    });
  for (let index = 0; index < preservedSourceEntries.length; index++) {
    const entry = preservedSourceEntries[index]!;
    let parentEntryId = entry.parentEntryId;
    while (parentEntryId && removedOperationEntries.has(parentEntryId)) {
      parentEntryId = removedOperationEntries.get(parentEntryId)!.parentEntryId;
    }
    if (parentEntryId !== entry.parentEntryId) preservedSourceEntries[index] = { ...entry, parentEntryId };
  }
  const forkInputText = extractAcceptedInputText(forkAcceptedInput);
  const prefillText = forkPoint.preserveTarget ? "" : forkInputText;
  const carriedMessageCount = countCarriedUserAssistantMessages(preservedSourceEntries);

  const newSessionKey = newWebSessionKey();
  targetStorage = options.storageForSession?.(newSessionKey);
  const preserved = retargetEntriesToSession(preservedSourceEntries, {
    sessionId: newSessionKey,
    sourceStorage,
    targetStorage,
  }).map((entry) => options.retargetExecutionEntry?.(entry, input.sessionKey, newSessionKey) ?? entry);
  const lastPreserved = preserved[preserved.length - 1];
  const lastEntryId = lastPreserved?.entryId ?? null;
  const maxSequence = preserved.reduce((max, entry) => Math.max(max, entry.sequence), 0);

  const parentMetadata = lastSessionMetadata(entries);
  const inheritedTitle =
    (typeof parentMetadata?.title === "string" && parentMetadata.title) ||
    (typeof parentMetadata?.aiTitle === "string" && parentMetadata.aiTitle) ||
    undefined;

  // Title the fork by the message it branches from so siblings are
  // distinguishable in the lineage tree (the branch icon + "forked from"
  // subtitle already convey that it is a fork).
  const forkTitle = buildForkTitle(forkInputText || prefillText, carriedMessageCount, inheritedTitle);

  const now = options.now ?? (() => new Date());
  const metadataEntry: AgentSessionMetadataTranscriptEntry = {
    type: "session_metadata",
    sessionId: newSessionKey,
    turnId: `fork-${randomUUID()}`,
    sequence: maxSequence + 1,
    createdAt: now().toISOString(),
    entryId: randomUUID(),
    parentEntryId: lastEntryId,
    metadata: {
      parentSessionId: input.sessionKey,
      forkedFromTurnId: forkAcceptedInput.turnId,
      title: input.title ?? forkTitle,
      firstPrompt: forkInputText || prefillText || undefined,
      updatedAt: now().toISOString(),
    },
  };

  const sessionForkPort = options.sessionForkPort ?? (sourceStorage && targetStorage
    ? createLegacyStorageForkPort(sourceStorage, targetStorage, preservedSourceEntries)
    : createProjectSessionForkPort({
        ...(options.storageProvider ? { storageProvider: options.storageProvider } : {}),
      }));
  const publicPlan = { newSessionKey, prefillText, carriedMessageCount,
    ...(forkRunMode ? { runMode: forkRunMode } : {}), ...(forkMode ? { mode: forkMode } : {}) };
  if (operationScope) {
    const prepared = await operationPort.prepareOperation!({ ...operationScope, payload: operationPayload,
      plan: { targetSessionId: newSessionKey, result: publicPlan,
        ...(sourceCut?.entryId ? { sourcePosition: { entryId: sourceCut.entryId, sequence: sourceCut.sequence } } : {}) }, sourceStorage });
    if (!prepared.created) {
      if (prepared.status === "completed" && typeof prepared.result?.newSessionKey === "string") return prepared.result as WebForkSessionResult;
      throw new ForkSessionError("fork_result_unknown", "The original fork operation is not confirmed; query it without repeating fork.");
    }
  }
  const executionFork = await options.executionStorageFork?.(input.sessionKey, newSessionKey);
  let forkResult: void | ProjectSessionForkResult;
  try {
    forkResult = await sessionForkPort.fork({
      projectRoot: effectiveProjectRoot,
      pilotHome: options.pilotHome,
      sourceSessionId: input.sessionKey,
      targetSessionId: newSessionKey,
      ...(sourceCut?.entryId ? { sourcePosition: { entryId: sourceCut.entryId, sequence: sourceCut.sequence } } : {}),
      entries: [...preserved, metadataEntry],
      ...(options.retargetExecutionEntry ? { transformAuxiliaryEntry: (entry: AgentTranscriptEntry) => options.retargetExecutionEntry!(entry, input.sessionKey, newSessionKey) } : {}),
    });
    await executionFork?.commit();
  } catch (error) {
    logCaughtError("web/server/forkSession.forkWebSession:434", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
    try {
      await executionFork?.rollback();
    } catch (rollbackError) {
      logCaughtError("web/server/forkSession.forkWebSession:437", rollbackError, () => rollbackError instanceof Error && (rollbackError.name === "AbortError" || rollbackError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
      throw new AggregateError([error, rollbackError], "Failed to fork and roll back execution storage.", { cause: error });
    }
    throw error;
  }

  const recovery: NonNullable<ProjectSessionForkResult["recovery"]> = forkResult?.recovery ?? {
    history: { status: "unavailable", reason: "fork_recovery_unavailable" },
    plugins: { status: "unavailable", reason: "fork_recovery_unavailable" },
    files: { status: "unavailable", reason: "fork_recovery_unavailable" },
    world: { status: "unavailable", reason: "fork_recovery_unavailable" },
  };
  const result: WebForkSessionResult = {
    newSessionKey,
    prefillText,
    carriedMessageCount,
    auxiliary: forkResult?.auxiliary ?? unavailableAuxiliary("fork_result_unavailable"),
    recovery: executionFork ? { ...recovery,
      files: executionFork.capabilities?.storage === "current"
        ? { status: "current", reason: "current_storage_copy_not_historical" }
        : { status: "unavailable", reason: "execution_fork_capabilities_unknown" },
      world: { status: "unavailable", reason: executionFork.capabilities?.executionState === false
        ? "execution_state_not_restorable" : "execution_fork_capabilities_unknown" },
    } : recovery,
    ...(forkRunMode ? { runMode: forkRunMode } : {}),
    ...(forkMode ? { mode: forkMode } : {}),
  };
  if (input.restoreFiles) {
    const selected = forkPoint.target.type === "accepted_input" && !input.resumeAt
      ? selectBeforeTurnFileCheckpoint(entries, { entryId: forkAcceptedInput.entryId!, sequence: forkAcceptedInput.sequence, turnId: forkAcceptedInput.turnId })
      : { status: "unavailable" as const, reason: "checkpoint_position_unavailable" };
    let files: NonNullable<ProjectSessionForkResult["recovery"]>["files"];
    if (selected.status === "unavailable") files = { status: "unavailable", reason: selected.reason };
    else if (!options.restoreForkFiles) files = { status: "unavailable", reason: "independent_target_files_unavailable", checkpoint: selected.checkpoint };
    else {
      const sourceRecord = entries.find(entry => entry.type === "file_snapshot_recorded" && entry.messageId === selected.snapshot.messageId)!;
      const record = { ...sourceRecord, ...selected.snapshot, type: "file_snapshot_recorded" as const,
        sessionId: newSessionKey, snapshotTimestamp: selected.snapshot.timestamp } as AgentTranscriptEntry;
      const retargeted = options.retargetExecutionEntry?.(record, input.sessionKey, newSessionKey) ?? record;
      files = { ...await options.restoreForkFiles({ projectRoot: effectiveProjectRoot, sourceSessionKey: input.sessionKey,
        targetSessionKey: newSessionKey, messageId: forkAcceptedInput.turnId, entries: [retargeted] }), checkpoint: selected.checkpoint };
    }
    result.recovery = { ...result.recovery!, files };
  }
  if (operationScope) await operationPort.completeOperation!({ ...operationScope, result, sourceStorage });
  return result;
  } catch (error) {
    logCaughtError("web/server/forkSession.forkWebSession:450", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
    forkFailure = { error };
    throw error;
  } finally {
    const storages = new Set([sourceStorage, targetStorage]);
    const results = await Promise.allSettled([...storages].map(storage => Promise.resolve().then(() => storage?.dispose()))).then((results) => {
      for (const result of results) if (result.status === "rejected") logCaughtError("web.fork.disposeStorage", result.reason);
      return results;
    });
    const failures = results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map(result => result.reason);
    if (failures.length) throw new AggregateError(forkFailure ? [forkFailure.error, ...failures] : failures,
      "Failed to dispose fork session storage.", forkFailure ? { cause: forkFailure.error } : undefined);
  }
}

function createLegacyStorageForkPort(
  sourceStorage: AgentProjectSessionStorage,
  targetStorage: AgentProjectSessionStorage,
  sourceEntries: readonly AgentTranscriptEntry[],
): ProjectSessionForkPort {
  return {
    async fork(input) {
      await targetStorage.copyTranscriptSidechains?.({
        sourceStorage,
        sourceTranscriptEntries: sourceEntries,
        transformEntry: (entry) => {
          const retargeted = retargetLegacyAuxiliaryPaths(entry, sourceStorage, targetStorage);
          return input.transformAuxiliaryEntry?.(retargeted) ?? retargeted;
        },
      });
      await targetStorage.copyFileHistoryBackups?.({ sourceStorage, sourceTranscriptEntries: sourceEntries });
      await targetStorage.copyToolResultArtifacts?.({ sourceStorage, sourceTranscriptEntries: sourceEntries });
      if (targetStorage.replaceTranscript) {
        await targetStorage.replaceTranscript(input.entries);
      } else if (targetStorage.externalTranscriptStore) {
        throw new ForkSessionError("fork_unsupported_storage", "The configured session storage does not support atomic fork creation.");
      } else {
        await forkNativeStorage(sourceStorage, targetStorage, input.entries);
      }
      return {
        auxiliary: {
          completeness: "incomplete",
          scopes: [
            ["tool-results", targetStorage.copyToolResultArtifacts],
            ["file-history", targetStorage.copyFileHistoryBackups],
            ["subagents", targetStorage.copyTranscriptSidechains],
          ].map(([scope, method]) => ({
            scope: scope as ProjectSessionForkResult["auxiliary"]["scopes"][number]["scope"],
            status: "unavailable" as const,
            reason: method ? "legacy_copy_result_unavailable" : "legacy_copy_method_unavailable",
          })),
        },
      };
    },
  };
}

function unavailableAuxiliary(reason: string): ProjectSessionForkResult["auxiliary"] {
  return {
    completeness: "incomplete",
    scopes: (["tool-results", "file-history", "subagents"] as const)
      .map(scope => ({ scope, status: "unavailable", reason })),
  };
}

async function forkNativeStorage(
  sourceStorage: AgentProjectSessionStorage,
  targetStorage: AgentProjectSessionStorage,
  entries: readonly AgentTranscriptEntry[],
): Promise<void> {
  const targetSessionDir = dirname(targetStorage.subagentsDir);
  const temporaryPath = `${targetStorage.transcriptPath}.${randomUUID()}.fork.tmp`;
  const exists = async (path: string) => stat(path).then(() => true).catch((error: NodeJS.ErrnoException) => {
    logCaughtError("web/server/forkSession.forkNativeStorage.exists:498", error, () => (error as { code?: string } | null)?.code === "ENOENT" || (error as { code?: string } | null)?.code === "ESRCH" ? "debug" : "warn", {});
    if (error.code === "ENOENT") return false;
    throw error;
  });
  if (await exists(targetStorage.transcriptPath) || await exists(targetSessionDir)) {
    throw new ForkSessionError("fork_target_exists", "Fork target session already exists.");
  }
  let createdTargetDir = false;
  try {
    await mkdir(targetStorage.chatDir, { recursive: true, mode: 0o700 });
    await mkdir(targetSessionDir, { recursive: false, mode: 0o700 });
    createdTargetDir = true;
    for (const [source, target] of [
      [sourceStorage.toolResultsDir, targetStorage.toolResultsDir],
      [sourceStorage.fileHistoryDir, targetStorage.fileHistoryDir],
      [sourceStorage.subagentsDir, targetStorage.subagentsDir],
    ] as const) {
      if (await exists(source)) await cp(source, target, { recursive: true, force: true });
    }
    await writeFile(
      temporaryPath,
      entries.map((entry) => `${JSON.stringify(entry)}\n`).join(""),
      { encoding: "utf8", mode: 0o600, flag: "wx" },
    );
    await rename(temporaryPath, targetStorage.transcriptPath);
  } catch (error) {
    logCaughtError("web/server/forkSession.forkNativeStorage:523", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
    await rm(temporaryPath, { force: true }).catch((caughtError: unknown) => { logCaughtError("web/server/forkSession.forkNativeStorage:524", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
    if (createdTargetDir) await rm(targetSessionDir, { recursive: true, force: true }).catch((caughtError: unknown) => { logCaughtError("web/server/forkSession.forkNativeStorage:525", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
    throw error;
  }
}

/**
 * Validate Claude's optional resume-drops-turn guard before writing the fork.
 * The guard is deliberately fail-closed: every chain entry after the kept
 * fork point must belong to the one accepted-input turn named by the caller.
 * This prevents silently discarding a queued user message or another
 * side-effecting append that the caller may not have observed.
 */
function validateResumeDropsTurn(
  entries: AgentTranscriptEntry[],
  forkPoint: ForkPoint,
  resumeDropsTurn: string | undefined,
): void {
  if (resumeDropsTurn === undefined) return;
  const prefix = "Resume rejected by --resume-drops-turn: ";
  const droppedPrompt = entries.find((entry) => entry.entryId === resumeDropsTurn);
  if (!droppedPrompt || droppedPrompt.type !== "accepted_input") {
    throw new ForkSessionError(
      "resume_drops_turn_invalid",
      `${prefix}the supplied UUID is not an accepted-input entry.`,
    );
  }
  if (droppedPrompt.sequence <= forkPoint.target.sequence) {
    throw new ForkSessionError(
      "resume_drops_turn_invalid",
      `${prefix}the dropped turn must occur after the resume point.`,
    );
  }
  const discarded = entries.filter((entry) => entry.sequence > forkPoint.target.sequence);
  if (discarded.length === 0 || discarded.some((entry) => entry.turnId !== droppedPrompt.turnId)) {
    throw new ForkSessionError(
      "resume_drops_turn_mismatch",
      `${prefix}entries after the resume point are not attributable solely to the requested turn.`,
    );
  }
}
