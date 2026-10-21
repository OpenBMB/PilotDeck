import type { LoopPluginState, LoopPluginStateHistory } from "../../agent/loop/plugins/protocol.js";
import { parseLoopPluginState } from "../../agent/loop/plugins/config.js";
import { commitTranscript, type CommitReceipt } from "../../agent/runtime/context/CommitReceipt.js";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";
import type { AgentTranscriptWriter } from "../transcript/TranscriptWriter.js";
import type { SessionPersistenceReadResult } from "../persistence/SessionPersistence.js";
import { logCaughtError } from "../diagnostics/catchLog.js";
import { isDeepStrictEqual } from "node:util";

type Anchor = { readonly entryId: string; readonly sequence: number };
export type PluginStateHistoryRead =
  | { status: "restored"; snapshot: LoopPluginStateHistory; entryId: string; sequence: number }
  | { status: "unavailable"; reason: string };

function confirmedAnchor(entries: readonly AgentTranscriptEntry[], sessionId: string, anchor: Anchor): AgentTranscriptEntry | undefined {
  return entries.find(entry => entry.sessionId === sessionId && entry.entryId === anchor.entryId
    && entry.sequence === anchor.sequence && entry.type === "turn_result" && entry.result.type === "success"
    && entry.runtimeCommit?.owner === "transcript" && !!entry.runtimeCommit.receiptId
    && isDeepStrictEqual(entry.runtimeCommit.input, entry.result));
}

/** Candidate submission never authorizes or repeats the preceding turn. */
export async function commitLoopPluginStateHistory(input: {
  writer: AgentTranscriptWriter;
  readHistory: () => Promise<SessionPersistenceReadResult>;
  sessionId: string;
  turnId: string;
  anchor: Anchor;
  state: LoopPluginState;
  operationId: string;
}): Promise<CommitReceipt> {
  const snapshot: LoopPluginStateHistory = { version: 1, sessionId: input.sessionId,
    anchor: { ...input.anchor }, state: parseLoopPluginState(structuredClone(input.state)) };
  const history = await input.readHistory();
  if (history.diagnostics.some(item => item.severity === "error")) throw new Error("Plugin snapshot history is incomplete");
  const anchor = confirmedAnchor(history.entries, input.sessionId, snapshot.anchor);
  if (!anchor || anchor.turnId !== input.turnId) throw new Error("Plugin snapshot requires the original confirmed successful turn anchor");
  const event = { type: "session_metadata" as const, metadata: { loopPluginStateHistory: snapshot } };
  return commitTranscript(input.writer, input.operationId, snapshot,
    () => input.writer.recordSessionEvent(input.sessionId, input.turnId, event), {
      sessionId: input.sessionId, turnId: input.turnId, expectedEntries: [event],
    });
}

/** Both the snapshot append and its original anchor must exist at the selected cut. */
export function readLoopPluginStateHistory(entries: readonly AgentTranscriptEntry[], sessionId: string, cut: Anchor): PluginStateHistoryRead {
  const position = entries.find(entry => entry.sessionId === sessionId && entry.entryId === cut.entryId && entry.sequence === cut.sequence);
  if (!position) return { status: "unavailable", reason: "plugin_state_cut_missing" };
  const candidates = entries.filter(entry => entry.sessionId === sessionId && entry.sequence <= cut.sequence
    && entry.type === "session_metadata" && entry.metadata.loopPluginStateHistory !== undefined)
    .sort((left, right) => right.sequence - left.sequence);
  for (const entry of candidates) {
    if (entry.type !== "session_metadata") continue;
    const snapshot = entry.metadata.loopPluginStateHistory;
    if (!snapshot || snapshot.version !== 1 || snapshot.sessionId !== sessionId || !entry.entryId
      || entry.runtimeCommit?.owner !== "transcript" || !entry.runtimeCommit.receiptId
      || !isDeepStrictEqual(entry.runtimeCommit.input, snapshot) || snapshot.state === undefined
      || !snapshot.anchor || snapshot.anchor.sequence >= entry.sequence || snapshot.anchor.sequence > cut.sequence
      || !confirmedAnchor(entries, sessionId, snapshot.anchor)) {
      return { status: "unavailable", reason: "plugin_state_anchor_mismatch" };
    }
    try {
      const state = parseLoopPluginState(structuredClone(snapshot.state));
      return { status: "restored", snapshot: { ...structuredClone(snapshot), state }, entryId: entry.entryId, sequence: entry.sequence };
    } catch (error) {
      logCaughtError("session.plugins.readLoopPluginStateHistory", error, { sessionId, entryId: entry.entryId });
      return { status: "unavailable", reason: "plugin_state_invalid" };
    }
  }
  return { status: "unavailable", reason: "plugin_state_history_unavailable" };
}

/** Retarget only verified source identities; preserve receipt and historical positions. */
export function retargetLoopPluginStateHistoryEntry(entry: AgentTranscriptEntry, sourceSessionId: string,
  targetSessionId: string): AgentTranscriptEntry {
  if (entry.type === "turn_result" && entry.result.sessionId === sourceSessionId
    && entry.runtimeCommit && isDeepStrictEqual(entry.runtimeCommit.input, entry.result)) {
    return { ...entry, runtimeCommit: { ...entry.runtimeCommit, input: { ...entry.result, sessionId: targetSessionId } } };
  }
  if (entry.type !== "session_metadata") return entry;
  const snapshot = entry.metadata.loopPluginStateHistory;
  if (!snapshot || snapshot.sessionId !== sourceSessionId) return entry;
  const retargeted = { ...snapshot, sessionId: targetSessionId };
  return { ...entry, metadata: { ...entry.metadata, loopPluginStateHistory: retargeted },
    ...(entry.runtimeCommit && isDeepStrictEqual(entry.runtimeCommit.input, snapshot)
      ? { runtimeCommit: { ...entry.runtimeCommit, input: retargeted } } : {}),
  };
}
