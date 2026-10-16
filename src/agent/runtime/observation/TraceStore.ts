import { appendFile, mkdir, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { invocationLogPath, resolveInvocationStorageConfig, type InvocationStorageConfig, type InvocationLogRecord } from "../../../storage/invocationStorage.js";
import { RuntimeObservation, isRuntimeRecord, type RuntimeObservationSink, type RuntimeRecord } from "./RuntimeObservation.js";

export type TraceContentMode = "correlation" | "snapshot";
export interface TraceScope { workspaceId: string; sessionId: string; turnId: string }
export interface TraceQuery {
  sessionId: string;
  turnId?: string;
  modelCall?: string;
  messageId?: string;
  workspaceId?: string;
}

function part(value: string): string {
  if (!value || value === "." || value === ".." || value.includes("\0")) throw new Error("Invalid trace scope");
  return encodeURIComponent(value);
}

/** Host-owned, bounded observational storage. Business receipts remain in transcript entries. */
export class JsonlRuntimeTraceSink implements RuntimeObservationSink {
  private tail = Promise.resolve();
  private queued = 0;
  private failed = false;
  private readonly dropped = new Map<string, { from: number; through: number }>();
  readonly path: string;

  constructor(config: InvocationStorageConfig, scope: TraceScope, readonly mode: TraceContentMode = "correlation",
    private readonly capacity = 512) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new Error("Collector capacity must be positive");
    this.path = join(config.root, "workspaces", part(scope.workspaceId), "sessions", part(scope.sessionId), "runtime", `${part(scope.turnId)}.jsonl`);
  }

  emit(record: RuntimeRecord): void {
    if (this.queued >= this.capacity) {
      const prior = this.dropped.get(record.producerId);
      this.dropped.set(record.producerId, { from: prior?.from ?? record.producerSequence, through: record.producerSequence });
      return;
    }
    const stable = projectRecord(record, this.mode);
    this.queued++;
    this.tail = this.tail.then(async () => {
      await mkdir(join(this.path, ".."), { recursive: true });
      await appendFile(this.path, `${JSON.stringify({ type: "record", mode: this.mode, record: stable })}\n`, "utf8");
    }).catch(() => { this.failed = true; }).finally(() => { this.queued--; });
  }

  async flush(): Promise<void> {
    await this.tail;
    const gaps = [...this.dropped].map(([producerId, range]) => ({ producerId, ...range, reason: "collector_overflow" }));
    if (gaps.length || this.failed) {
      await mkdir(join(this.path, ".."), { recursive: true });
      await appendFile(this.path, `${JSON.stringify({ type: "integrity", gaps, storageFailed: this.failed })}\n`, "utf8");
      this.dropped.clear();
    }
  }
}

function projectRecord(record: RuntimeRecord, mode: TraceContentMode): RuntimeRecord {
  const copy = structuredClone(record);
  if (mode === "snapshot") return copy;
  const data = { ...copy.data };
  if (data.snapshot) {
    const snapshot = data.snapshot as { contextId: string; revision: number; messages: Array<{ messageId: string; version: number }> };
    data.snapshot = { contextId: snapshot.contextId, revision: snapshot.revision,
      messages: snapshot.messages.map(({ messageId, version }) => ({ messageId, version })) };
  }
  if (copy.kind === "mutation" && data.operation) {
    const operation = data.operation as { type: string; messages?: unknown[]; sources?: unknown; commitReceiptId?: string };
    data.operation = { type: operation.type, messageCount: operation.messages?.length,
      sources: operation.sources, commitReceiptId: operation.commitReceiptId };
  }
  if (copy.kind === "request") { delete data.request; delete data.messages; }
  const receipt = data.receipt as { entries?: unknown[] } | undefined;
  if (receipt && copy.name === "committed_projection_failed") delete data.operation;
  return { ...copy, data };
}

export function createStoredRuntimeObservation(config: InvocationStorageConfig | undefined, scope: TraceScope,
  identity: { runId?: string; operationId?: string }, mode: TraceContentMode = "correlation"): RuntimeObservation {
  return new RuntimeObservation({ ...identity, sessionId: scope.sessionId, turnId: scope.turnId },
    config ? new JsonlRuntimeTraceSink(config, scope, mode) : undefined);
}

export function createTurnObservation(options: { observation?: RuntimeObservation; workspaceId?: string;
  execution?: { runId?: string; operationId?: string } }, sessionId: string, turnId: string): RuntimeObservation {
  return options.observation ?? createStoredRuntimeObservation(options.workspaceId ? resolveInvocationStorageConfig() : undefined,
    { workspaceId: options.workspaceId ?? "unavailable", sessionId, turnId }, options.execution ?? {},
    process.env.PILOTDECK_RUNTIME_TRACE_MODE === "snapshot" ? "snapshot" : "correlation");
}

export async function queryRuntimeTrace(config: InvocationStorageConfig | undefined, query: TraceQuery) {
  const reasons: string[] = [];
  const records: RuntimeRecord[] = [];
  const modes = new Set<string>();
  if (!config) return { scope: query, completeness: "unavailable", reconstructable: false, reasons: ["storage_disabled"], records };
  const workspaces = query.workspaceId ? [part(query.workspaceId)] : await directories(join(config.root, "workspaces"));
  for (const workspace of workspaces) {
    const directory = join(config.root, "workspaces", workspace, "sessions", part(query.sessionId), "runtime");
    const files = query.turnId ? [`${part(query.turnId)}.jsonl`] : (await directories(directory)).filter(name => name.endsWith(".jsonl"));
    for (const file of files) {
      let contents: string;
      try { contents = await readFile(join(directory, file), "utf8"); }
      catch (error) { if (!missing(error)) reasons.push("storage_read_failed"); continue; }
      const fileRecords: RuntimeRecord[] = [];
      const fileReasons: string[] = [];
      const fileModes = new Set<string>();
      for (const line of contents.split("\n")) {
        if (!line) continue;
        try {
          const value = JSON.parse(line);
          if (value.type === "record" && isRuntimeRecord(value.record) && ["snapshot", "correlation"].includes(value.mode)) {
            fileRecords.push(value.record); fileModes.add(value.mode);
          }
          else if (value.type === "integrity" && (value.storageFailed || value.gaps?.length)) fileReasons.push("collector_loss");
          else if (value.type !== "integrity") fileReasons.push("unknown_trace_entry");
        } catch { fileReasons.push("invalid_trace_entry"); }
      }
      if ((query.modelCall || query.messageId) && !fileRecords.some(record => matchesTarget(record, query))) continue;
      records.push(...fileRecords); reasons.push(...fileReasons); fileModes.forEach(mode => modes.add(mode));
    }
  }
  const unique = new Map<string, RuntimeRecord>();
  const sequences = new Map<string, Map<number, string>>();
  for (const record of records) {
    const previous = unique.get(record.eventId);
    if (previous && JSON.stringify(previous) !== JSON.stringify(record)) reasons.push("event_identity_conflict");
    unique.set(record.eventId, record);
    let sequence = sequences.get(record.producerId);
    if (!sequence) { sequence = new Map(); sequences.set(record.producerId, sequence); }
    if (sequence.has(record.producerSequence) && sequence.get(record.producerSequence) !== record.eventId) reasons.push("producer_sequence_conflict");
    sequence.set(record.producerSequence, record.eventId);
    if (record.name === "observation.batch" && record.data.historyLost) reasons.push("producer_history_lost");
    if (record.name === "producer.ended" && Number(record.data.droppedRecords) > 0) reasons.push("sink_loss");
    if (record.name === "observation.unsupported") reasons.push("unsupported_producer");
  }
  const all = [...unique.values()];
  for (const record of all) if (record.name === "observation.batch" && Array.isArray(record.data.gaps)) {
    for (const gap of record.data.gaps as Array<{ producerId: string; from: number; through: number }>) {
      const sequence = sequences.get(gap.producerId);
      const retained = sequence ? [...sequence.keys()].filter(value => value >= gap.from && value <= gap.through).length : 0;
      if (retained !== gap.through - gap.from + 1) reasons.push("producer_overflow");
    }
  }
  for (const [producer, sequence] of sequences) {
    const ordered = [...sequence.keys()].sort((a, b) => a - b);
    if (ordered[0] !== 1 || ordered.some((value, index) => index > 0 && value !== ordered[index - 1] + 1)) reasons.push(`sequence_gap:${producer}`);
    const ended = all.some(record => record.producerId === producer && record.name === "producer.ended")
      || all.some(record => record.name === "observation.batch" && record.data.ended === true
        && Array.isArray(record.data.producers) && record.data.producers.includes(producer));
    if (!ended) reasons.push(`producer_end_missing:${producer}`);
  }
  const selected = all.filter(record => matchesTarget(record, query));
  if (!selected.length) reasons.push("query_target_missing");
  const contextIds = new Set(selected.flatMap(record => {
    const receipt = record.data.receipt as { contextId?: string } | undefined;
    const snapshot = record.data.snapshot as { contextId?: string } | undefined;
    return typeof record.data.contextId === "string" ? [record.data.contextId] : receipt?.contextId ? [receipt.contextId]
      : snapshot?.contextId ? [snapshot.contextId] : record.correlation.contextId ? [record.correlation.contextId] : [];
  }));
  const result = query.modelCall || query.messageId ? all.filter(record => selected.includes(record)
    || contextIds.has(String(record.data.contextId)) || contextIds.has(String((record.data.snapshot as { contextId?: string } | undefined)?.contextId))
    || contextIds.has(String((record.data.receipt as { contextId?: string } | undefined)?.contextId))
    || contextIds.has(String(record.correlation.contextId))) : all;
  const providerRefs = result.filter(record => record.name === "provider.attempt.started");
  const callIds = new Set(result.flatMap(record => {
    const id = record.correlation.logicalCallId ?? record.data.logicalCallId;
    return typeof id === "string" ? [id] : [];
  }));
  const providerLogs: InvocationLogRecord[] = [];
  for (const workspace of workspaces) {
    try {
      const contents = await readFile(invocationLogPath(config, decodeURIComponent(workspace), query.sessionId), "utf8");
      for (const line of contents.split("\n")) if (line) {
        const value = JSON.parse(line);
        if (value.sessionId === query.sessionId && (callIds.has(value.logicalCallId)
          || providerRefs.some(record => record.data.requestLogId === value.requestLogId))) providerLogs.push(value);
      }
    } catch (error) { if (!missing(error)) reasons.push("provider_log_read_failed"); }
  }
  const providerAvailable = providerRefs.length > 0 && providerRefs.every(record => providerLogs.some(log =>
    log.requestLogId === record.data.requestLogId && log.requestId === record.correlation.requestId
    && log.attempt === record.correlation.attempt && log.logicalCallId === record.data.logicalCallId && validJson(log.requestBody)));
  if (providerLogs.some(log => !providerRefs.some(record => record.data.requestLogId === log.requestLogId))) reasons.push("provider_attempt_unobserved");
  const canonicals = result.filter(record => record.name === "request.canonical");
  if (!canonicals.length || canonicals.some(record => !record.data.request)) reasons.push("canonical_snapshot_missing");
  for (const canonical of canonicals) {
    const callId = canonical.correlation.logicalCallId ?? canonical.data.logicalCallId;
    if (!providerRefs.some(record => (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId)) reasons.push("provider_attempt_missing");
  }
  for (const contextId of new Set(result.flatMap(record => {
    const receipt = record.data.receipt as { contextId?: string } | undefined;
    const snapshot = record.data.snapshot as { contextId?: string } | undefined;
    return [record.data.contextId, receipt?.contextId, snapshot?.contextId].filter((id): id is string => typeof id === "string");
  }))) {
    const initial = result.find(record => record.name === "context.initialized"
      && (record.data.snapshot as { contextId?: string })?.contextId === contextId);
    const snapshot = initial?.data.snapshot as { revision?: number; messages?: Array<{ value?: unknown }> } | undefined;
    if (!snapshot || snapshot.revision !== 0 || !snapshot.messages?.every(message => message.value)) reasons.push(`context_snapshot_missing:${contextId}`);
    const mutations = result.filter(record => record.name === "operation.applied"
      && (record.data.receipt as { contextId?: string })?.contextId === contextId)
      .sort((a, b) => Number((a.data.receipt as { afterRevision: number }).afterRevision) - Number((b.data.receipt as { afterRevision: number }).afterRevision));
    let revision = 0;
    for (const mutation of mutations) {
      const receipt = mutation.data.receipt as { beforeRevision: number; afterRevision: number };
      const operation = mutation.data.operation as { messages?: unknown[] } | undefined;
      const applied = mutation.data.snapshot as { contextId?: string; revision?: number; messages?: Array<{ value?: unknown }> } | undefined;
      if (receipt.beforeRevision !== revision || receipt.afterRevision !== revision + 1 || !Array.isArray(operation?.messages)
        || applied?.contextId !== contextId || applied.revision !== receipt.afterRevision || !applied.messages?.every(message => message.value)) reasons.push(`context_chain_broken:${contextId}`);
      revision = receipt.afterRevision;
    }
    if (canonicals.some(record => record.data.contextId === contextId && Number(record.data.revision) > revision)) reasons.push(`context_revision_missing:${contextId}`);
  }
  if (!modes.size || !all.length) reasons.push("trace_missing");
  if (!modes.has("snapshot") || modes.has("correlation")) reasons.push("snapshots_disabled");
  if (!providerAvailable) reasons.push("provider_log_reference_missing");
  const integrityReasons = reasons.filter(reason => !["snapshots_disabled", "provider_log_reference_missing", "canonical_snapshot_missing"].includes(reason)
    && !(reasons.includes("snapshots_disabled") && (reason.startsWith("context_snapshot_missing:")
      || reason.startsWith("context_chain_broken:") || reason.startsWith("context_revision_missing:"))));
  return { scope: query, completeness: selected.length ? integrityReasons.length ? "incomplete" : "complete" : "unavailable",
    reconstructable: selected.length > 0 && reasons.length === 0, reasons: [...new Set(reasons)],
    ordering: "causal-and-producer-sequence", providerLogs: modes.has("snapshot") && !modes.has("correlation") ? providerLogs
      : providerLogs.map(({ requestLogId, requestId, attempt, logicalCallId }) => ({ requestLogId, requestId, attempt, logicalCallId })),
    records: result.sort((a, b) => a.producerId.localeCompare(b.producerId) || a.producerSequence - b.producerSequence) };
}

function matchesTarget(record: RuntimeRecord, query: TraceQuery): boolean {
  return (!query.modelCall || record.correlation.logicalCallId === query.modelCall
    || record.correlation.modelInvocationId === query.modelCall || record.data.logicalCallId === query.modelCall)
    && (!query.messageId || containsMessage(record.data, query.messageId));
}

function validJson(value: unknown): boolean {
  if (typeof value !== "string" || !value) return false;
  try { JSON.parse(value); return true; } catch { return false; }
}

function containsMessage(value: unknown, id: string): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(item => containsMessage(item, id));
  const record = value as Record<string, unknown>;
  return record.messageId === id || Object.values(record).some(item => containsMessage(item, id));
}
async function directories(path: string): Promise<string[]> {
  try { return await readdir(path); } catch (error) { if (missing(error)) return []; throw error; }
}
function missing(error: unknown): boolean { return !!error && typeof error === "object" && "code" in error && error.code === "ENOENT"; }
