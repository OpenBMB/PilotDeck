import { appendFile, mkdir, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { invocationLogPath, resolveInvocationStorageConfig, type InvocationStorageConfig, type InvocationLogRecord } from "../../../storage/invocationStorage.js";
import { RuntimeObservation, isRuntimeRecord, type RuntimeObservationSink, type RuntimeRecord } from "./RuntimeObservation.js";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../../../composition/moduleAssembly.js";

export type TraceContentMode = "correlation" | "snapshot";
export interface TraceScope { workspaceId: string; sessionId: string; turnId: string }
export interface TraceQuery {
  sessionId: string;
  turnId?: string;
  modelCall?: string;
  messageId?: string;
  workspaceId?: string;
}

/** Host assembly versions describe these local sources, not stored trace schemas. */
export function traceModuleAssemblyRecords(
  scope: { workspaceId?: string; sessionId: string; turnId?: string },
  selection: "observation" | "sink" | "query",
  storageEnabled: boolean,
): readonly ModuleAssemblyRecord[] {
  const scopeId = JSON.stringify([scope.workspaceId ?? "all-workspaces", scope.sessionId, scope.turnId ?? "all-turns"]);
  const roles = selection === "observation"
    ? [...(storageEnabled ? ["sink"] : []), "observation"]
    : selection === "query" ? [...(storageEnabled ? ["trace-source", "invocation-source"] : []), "query"] : ["sink"];
  return validateModuleAssembly(roles.map((role): ModuleAssemblyRecord => ({
    moduleId: `runtime-trace:${role}`, instanceId: role,
    contract: `host.runtime-trace.${role}`, contractVersion: "1",
    implementationId: role === "sink" ? "JsonlRuntimeTraceSink" : role === "observation" ? "RuntimeObservation"
      : role === "query" ? "queryRuntimeTrace" : role === "trace-source" ? "runtime-trace-jsonl" : "invocation-log-jsonl",
    scope: { kind: scope.turnId ? "turn" : "session", id: scopeId }, instancePolicy: "parallel",
    provides: [{ port: role, version: "1", methods: role === "sink" ? ["emit", "flush", "deliver"]
      : role === "observation" ? ["record", "flush", "deliver"] : role === "query" ? ["query"] : ["read"], capabilities: [] }],
    requires: role === "observation" && storageEnabled
      ? [{ providerId: "sink", port: "sink", version: "1", methods: ["emit", "flush"] }]
      : role === "query" && storageEnabled ? ["trace-source", "invocation-source"].map((source) => ({
          providerId: source, port: source, version: "1", methods: ["read"],
        })) : [],
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    owner: role === "sink" ? "JsonlRuntimeTraceSink" : role === "observation" ? "RuntimeObservation" : "queryRuntimeTrace",
    state: [{ entity: "runtime.trace", field: role === "sink" ? "writeTail" : role === "observation" ? "producerSequence" : "records",
      kind: role === "sink" || role === "observation" ? "ephemeral" : "projection",
      source: role === "invocation-source" ? "invocation log owner" : "RuntimeRecord producers",
      revision: "producerId/producerSequence", persistenceOwner: role === "invocation-source" ? "invocation log owner" : "JsonlRuntimeTraceSink" }],
    lifecycle: {
      activate: role === "sink" ? "Construct path only; first emit starts filesystem work." : "Local function or producer construction.",
      ready: "Selected source shape validated; storage availability is not promised.",
      stopAccepting: "Caller must stop its producers before final flush; no independent sink close API.",
      drain: role === "sink" || role === "observation" ? "Caller awaits flush of the admitted write tail." : "Await the single read-only query.",
      dispose: "No listener or independent service; caller releases the local object.",
      rollback: "No acquisition at declaration validation; IO failures follow original owner semantics.",
    },
    observation: {
      tracking: "incomplete", producer: "RuntimeObservation", entities: ["runtime.record"],
      queryScope: scopeId,
      gaps: storageEnabled ? "Collector loss, scope joins and producer watermarks retain existing limitations; observations are not receipts."
        : "Storage disabled; query unavailable and no persisted trace history.",
    },
  })));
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
    traceModuleAssemblyRecords(scope, "sink", true);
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
    }).catch((error) => {
      this.failed = true;
      reportTraceFailure("write", error);
    }).finally(() => { this.queued--; });
  }

  /** Await this local append only; this is not a durable settlement receipt. */
  async deliver(record: RuntimeRecord): Promise<void> {
    if (this.queued >= this.capacity) {
      const prior = this.dropped.get(record.producerId);
      this.dropped.set(record.producerId, { from: prior?.from ?? record.producerSequence, through: record.producerSequence });
      const error = Object.assign(new Error("Runtime trace collector capacity exceeded"), { code: "RUNTIME_TRACE_CAPACITY_EXCEEDED" });
      reportTraceFailure("deliver", error);
      throw error;
    }
    let stable: RuntimeRecord;
    try { stable = projectRecord(record, this.mode); }
    catch (error) {
      this.failed = true;
      reportTraceFailure("deliver", error);
      throw error;
    }
    this.queued++;
    const append = this.tail.then(async () => {
      await mkdir(join(this.path, ".."), { recursive: true });
      await appendFile(this.path, `${JSON.stringify({ type: "record", mode: this.mode, record: stable })}\n`, "utf8");
    });
    const delivery = append.finally(() => { this.queued--; });
    this.tail = delivery.catch((error) => {
      this.failed = true;
      reportTraceFailure("deliver", error);
    });
    await delivery;
  }

  async flush(): Promise<void> {
    const flush = this.tail.then(async () => {
      const snapshot = [...this.dropped];
      if (!snapshot.length && !this.failed) return;
      const gaps = snapshot.map(([producerId, range]) => ({ producerId, ...range, reason: "collector_overflow" }));
      const storageFailed = this.failed;
      // Detach only this write's losses; emit may add more while filesystem IO waits.
      this.dropped.clear();
      this.failed = false;
      try {
        await mkdir(join(this.path, ".."), { recursive: true });
        await appendFile(this.path, `${JSON.stringify({ type: "integrity", gaps, storageFailed })}\n`, "utf8");
      } catch (error) {
        for (const [producerId, range] of snapshot) {
          const pending = this.dropped.get(producerId);
          this.dropped.set(producerId, {
            from: Math.min(range.from, pending?.from ?? range.from),
            through: Math.max(range.through, pending?.through ?? range.through),
          });
        }
        throw error;
      }
    });
    this.tail = flush.catch(error => {
      this.failed = true;
      reportTraceFailure("flush", error);
    });
    await flush;
  }
}

function projectRecord(record: RuntimeRecord, mode: TraceContentMode): RuntimeRecord {
  const copy = structuredClone(record);
  if (mode === "snapshot") return copy;
  const data = { ...copy.data };
  if (data.snapshot) {
    const snapshot = object(data.snapshot);
    data.snapshot = { contextId: snapshot.contextId, revision: snapshot.revision,
      messages: Array.isArray(snapshot.messages) ? snapshot.messages.map(message => {
        const reference = object(message);
        return { messageId: reference.messageId, version: reference.version };
      }) : undefined };
  }
  if (copy.kind === "mutation" && data.operation) {
    const operation = data.operation as { type: string; messages?: unknown[]; sources?: unknown; commitReceiptId?: string };
    data.operation = { type: operation.type, messageCount: operation.messages?.length,
      sources: operation.sources, commitReceiptId: operation.commitReceiptId };
  }
  if (copy.kind === "request") { delete data.request; delete data.messages; }
  if (copy.name === "observation.batch") delete data.records;
  const receipt = data.receipt as { entries?: unknown[] } | undefined;
  if (receipt && copy.name === "committed_projection_failed") delete data.operation;
  return { ...copy, data };
}

export function createStoredRuntimeObservation(config: InvocationStorageConfig | undefined, scope: TraceScope,
  identity: { runId?: string; operationId?: string; projectId?: string; actorId?: string }, mode: TraceContentMode = "correlation",
  entitySink?: RuntimeObservationSink): RuntimeObservation {
  traceModuleAssemblyRecords(scope, "observation", Boolean(config));
  const trace = config ? new JsonlRuntimeTraceSink(config, scope, mode) : undefined;
  return new RuntimeObservation({ ...identity, workspaceId: scope.workspaceId, sessionId: scope.sessionId, turnId: scope.turnId },
    entitySink ? fanoutObservationSinks(trace, entitySink) : trace);
}

function fanoutObservationSinks(trace: RuntimeObservationSink | undefined, entities: RuntimeObservationSink): RuntimeObservationSink {
  const sinks = trace ? [trace, entities] : [entities];
  return {
    emit(record) {
      const failures: unknown[] = [];
      for (const sink of sinks) {
        try { sink.emit(structuredClone(record)); } catch (error) { failures.push(error); }
      }
      if (failures.length) throw new AggregateError(failures, "Runtime observation fanout failed");
    },
    ...(trace?.deliver ? { async deliver(record: RuntimeRecord) {
      try { await trace.deliver!(structuredClone(record)); }
      finally {
        try { entities.emit(structuredClone(record)); }
        catch (error) { reportTraceFailure("entity-delivery", error); }
      }
    } } : {}),
    async flush() {
      const results = await Promise.allSettled(sinks.map(async sink => sink.flush?.()));
      const failures = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
      if (failures.length) throw new AggregateError(failures, "Runtime observation fanout flush failed");
    },
  };
}

export function createTurnObservation(options: { observation?: RuntimeObservation; workspaceId?: string;
  execution?: { runId?: string; operationId?: string; projectId?: string; actorId?: string } }, sessionId: string, turnId: string): RuntimeObservation {
  return options.observation ?? createStoredRuntimeObservation(options.workspaceId ? resolveInvocationStorageConfig() : undefined,
    { workspaceId: options.workspaceId ?? "unavailable", sessionId, turnId }, options.execution ?? {},
    process.env.PILOTDECK_RUNTIME_TRACE_MODE === "snapshot" ? "snapshot" : "correlation");
}

export async function queryRuntimeTrace(config: InvocationStorageConfig | undefined, query: TraceQuery) {
  traceModuleAssemblyRecords(query, "query", Boolean(config));
  const reasons: string[] = [];
  const records: RuntimeRecord[] = [];
  const modes = new Set<string>();
  if (!config) return { scope: query, completeness: "unavailable", reconstructable: false, reasons: ["storage_disabled"], records };
  if (!query.workspaceId?.trim()) {
    return { scope: query, completeness: "unavailable", reconstructable: false, reasons: ["workspace_required"], records };
  }
  const workspaces = [part(query.workspaceId)];
  for (const workspace of workspaces) {
    const directory = join(config.root, "workspaces", workspace, "sessions", part(query.sessionId), "runtime");
    const files = query.turnId ? [`${part(query.turnId)}.jsonl`] : (await directories(directory)).filter(name => name.endsWith(".jsonl"));
    for (const file of files) {
      let contents: string;
      try { contents = await readFile(join(directory, file), "utf8"); }
      catch (error) { reportTraceFailure("read", error); if (!missing(error)) reasons.push("storage_read_failed"); continue; }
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
          else if (value.type === "integrity" && (value.storageFailed || value.gaps?.length)) {
            fileReasons.push("collector_loss");
            if (Array.isArray(value.gaps)) for (const gap of value.gaps) {
              if (typeof gap?.producerId === "string") fileReasons.push(`collector_loss:${gap.producerId}`);
            }
          }
          else if (value.type !== "integrity") fileReasons.push("unknown_trace_entry");
        } catch (error) { reportTraceFailure("parse", error); fileReasons.push("invalid_trace_entry"); }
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
  for (const record of all) if (record.name === "observation.batch") {
    if (!Array.isArray(record.data.gaps)) { reasons.push("invalid_observation_batch"); continue; }
    for (const value of record.data.gaps) {
      const gap = object(value);
      if (typeof gap.producerId !== "string" || !gap.producerId || !Number.isSafeInteger(gap.from)
        || !Number.isSafeInteger(gap.through) || Number(gap.from) < 1 || Number(gap.through) < Number(gap.from)) {
        reasons.push("invalid_observation_batch"); continue;
      }
      const sequence = sequences.get(gap.producerId);
      const retained = sequence ? [...sequence.keys()].filter(value => value >= Number(gap.from) && value <= Number(gap.through)).length : 0;
      if (retained !== Number(gap.through) - Number(gap.from) + 1) reasons.push("producer_overflow");
    }
  }
  for (const [producer, sequence] of sequences) {
    const ordered = [...sequence.keys()].sort((a, b) => a - b);
    if (ordered[0] !== 1 || ordered.some((value, index) => index > 0 && value !== ordered[index - 1] + 1)) reasons.push(`sequence_gap:${producer}`);
    const ended = all.some(record => record.producerId === producer && record.name === "producer.ended"
      && record.producerSequence === ordered.at(-1))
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
  let result = query.modelCall || query.messageId ? all.filter(record => selected.includes(record)
    || contextIds.has(String(record.data.contextId)) || contextIds.has(String((record.data.snapshot as { contextId?: string } | undefined)?.contextId))
    || contextIds.has(String((record.data.receipt as { contextId?: string } | undefined)?.contextId))
    || contextIds.has(String(record.correlation.contextId))) : all;
  const callIds = new Set(result.flatMap(record => {
    const id = record.correlation.logicalCallId ?? record.data.logicalCallId;
    return typeof id === "string" ? [id] : [];
  }));
  if (query.modelCall || query.messageId) result = all.filter(record => result.includes(record)
    || callIds.has(String(record.correlation.logicalCallId ?? record.data.logicalCallId)));
  const providerRefs = result.filter(record => record.name === "provider.attempt.started");
  const providerLogs: InvocationLogRecord[] = [];
  for (const workspace of workspaces) {
    try {
      const contents = await readFile(invocationLogPath(config, decodeURIComponent(workspace), query.sessionId), "utf8");
      for (const line of contents.split("\n")) if (line) {
        const value = JSON.parse(line);
        if (value.workspaceId === query.workspaceId && value.sessionId === query.sessionId
          && (!query.turnId || value.turnId === query.turnId) && (callIds.has(value.logicalCallId)
          || providerRefs.some(record => record.data.requestLogId === value.requestLogId))) providerLogs.push(value);
      }
    } catch (error) { reportTraceFailure("provider-log-read", error); if (!missing(error)) reasons.push("provider_log_read_failed"); }
  }
  const matchesAttempt = (record: RuntimeRecord, log: InvocationLogRecord) =>
    log.requestLogId === record.data.requestLogId && log.requestId === record.correlation.requestId
    && log.attempt === record.correlation.attempt
    && log.logicalCallId === (record.correlation.logicalCallId ?? record.data.logicalCallId)
    && (record.data.provider === undefined || log.provider === record.data.provider)
    && (record.data.model === undefined || log.model === record.data.model)
    && log.sessionId === record.correlation.sessionId && log.turnId === record.correlation.turnId;
  const providerAvailable = providerRefs.length > 0 && providerRefs.every(record => providerLogs.some(log =>
    matchesAttempt(record, log) && validJson(log.requestBody)
    && log.requestBytes === Buffer.byteLength(log.requestBody, "utf8")));
  if (providerLogs.some(log => !providerRefs.some(record => matchesAttempt(record, log)))) reasons.push("provider_attempt_unobserved");
  if (providerLogs.some(log => !validJson(log.requestBody)
    || log.requestBytes !== Buffer.byteLength(log.requestBody, "utf8"))) reasons.push("provider_body_invalid");
  const canonicals = result.filter(record => record.name === "request.canonical");
  if (!canonicals.length || canonicals.some(record => !Array.isArray(object(record.data.request).messages))) reasons.push("canonical_snapshot_missing");
  for (const canonical of canonicals) {
    if (typeof canonical.data.contextId !== "string" || !canonical.data.contextId
      || !Number.isSafeInteger(canonical.data.revision) || Number(canonical.data.revision) < 0) reasons.push("canonical_context_missing");
    const callId = canonical.correlation.logicalCallId ?? canonical.data.logicalCallId;
    if (!providerRefs.some(record => (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId)) reasons.push("provider_attempt_missing");
    const mapping = object(canonical.data.sourceMapping);
    if (mapping.status !== "complete") reasons.push("canonical_source_mapping_unavailable");
    if (Array.isArray(mapping.reasons)) reasons.push(...mapping.reasons.filter((reason): reason is string => typeof reason === "string"));
    const transformations = result.filter(record => record.name === "request.transformed"
      && (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId
      && !["provider-encoding", "provider-media"].includes(String(record.data.transformation)));
    const requiredStages = ["normalize-assistant", "context-preparation", "request-policy-and-media", "model-preparation"];
    for (const stage of requiredStages) if (!transformations.some(record => record.data.transformation === stage)) {
      reasons.push(`request_transform_missing:${stage}`);
    }
    if (Array.isArray(mapping.reasons) && mapping.reasons.includes("plugin_output_mapping_unavailable")) {
      for (const stage of ["request-built-plugins", "request-routed-plugins"]) {
        if (!transformations.some(record => record.data.transformation === stage)) reasons.push(`request_transform_missing:${stage}`);
      }
    }
    // Producer sequence establishes stage order; wall-clock time cannot establish causality.
    const ordered = transformations.filter(record => record.producerId === canonical.producerId)
      .sort((a, b) => a.producerSequence - b.producerSequence);
    let previousStage = -1;
    for (const transformation of transformations) {
      const stage = String(transformation.data.transformation);
      if ((transformation.data.contextId ?? transformation.correlation.contextId) !== canonical.data.contextId
        || (transformation.data.revision ?? transformation.correlation.contextRevision) !== canonical.data.revision) reasons.push(`request_transform_context_mismatch:${stage}`);
      if (transformation.data.mapping !== "complete") reasons.push(`request_transform_mapping_unavailable:${stage}`);
      if (Array.isArray(transformation.data.reasons)) reasons.push(...transformation.data.reasons
        .filter((reason): reason is string => typeof reason === "string"));
      const request = object(transformation.data.request);
      if (request.input === undefined || request.output === undefined) reasons.push(`request_transform_snapshot_missing:${stage}`);
      if (transformation.producerId !== canonical.producerId || transformation.producerSequence >= canonical.producerSequence) {
        reasons.push(`request_transform_order_unavailable:${stage}`);
      }
    }
    for (const [index, transformation] of ordered.entries()) {
      const stageIndex = requiredStages.indexOf(String(transformation.data.transformation));
      if (stageIndex >= 0) {
        if (stageIndex <= previousStage) reasons.push("request_transform_order_invalid");
        previousStage = stageIndex;
      }
      if (index && transformation.data.mapping === "complete" && ordered[index - 1].data.mapping === "complete"
        && !isDeepStrictEqual(object(ordered[index - 1].data.request).output, object(transformation.data.request).input)) {
        reasons.push("request_transform_chain_broken");
      }
    }
    const normalize = transformations.find(record => record.data.transformation === "normalize-assistant");
    if (normalize?.data.mapping === "complete") {
      const output = object(normalize.data.request).output;
      const sources = normalize.data.sources;
      if (!Array.isArray(output) || !Array.isArray(sources) || sources.length !== output.length
        || sources.some((value, index) => {
          const group = object(value);
          return group.outputIndex !== index || !Array.isArray(group.sources) || !group.sources.length;
        })) reasons.push("request_transform_sources_invalid:normalize-assistant");
    }
    if (ordered.length && !isDeepStrictEqual(object(ordered.at(-1)!.data.request).output, canonical.data.request)) {
      reasons.push("request_transform_canonical_mismatch");
    }
    for (const ref of providerRefs.filter(record => (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId)) {
      const encoded = result.filter(record => record.name === "request.transformed" && record.data.transformation === "provider-encoding"
        && record.data.requestLogId === ref.data.requestLogId && record.correlation.requestId === ref.correlation.requestId
        && record.correlation.attempt === ref.correlation.attempt
        && (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId);
      if (encoded.length !== 1) reasons.push("provider_encoding_snapshot_missing");
      const encoding = encoded[0];
      if (!encoding || encoding.data.mapping !== "complete") reasons.push("provider_encoding_mapping_unavailable");
      if (!encoding) continue;
      if (Array.isArray(encoding.data.reasons)) reasons.push(...encoding.data.reasons.filter((reason): reason is string => typeof reason === "string"));
      const encodedRequest = object(encoding.data.request);
      if (!isDeepStrictEqual(encodedRequest.input, canonical.data.request)) reasons.push("provider_encoding_canonical_mismatch");
      const log = providerLogs.find(log => matchesAttempt(ref, log));
      if (!log || !validJson(log.requestBody) || !isDeepStrictEqual(encodedRequest.output, JSON.parse(log.requestBody))) {
        reasons.push("provider_encoding_audit_mismatch");
      }
      if (encoding.data.outputBoundary !== "http-request-body") reasons.push("provider_wire_unavailable");
      for (const media of result.filter(record => record.data.transformation === "provider-media"
        && record.data.requestLogId === ref.data.requestLogId && record.correlation.requestId === ref.correlation.requestId
        && record.correlation.attempt === ref.correlation.attempt)) {
        if (Array.isArray(media.data.reasons)) reasons.push(...media.data.reasons.filter((reason): reason is string => typeof reason === "string"));
      }
    }
  }
  for (const contextId of new Set(result.flatMap(record => {
    const receipt = record.data.receipt as { contextId?: string } | undefined;
    const snapshot = record.data.snapshot as { contextId?: string } | undefined;
    return [record.data.contextId, receipt?.contextId, snapshot?.contextId].filter((id): id is string => typeof id === "string");
  }))) {
    const initials = result.filter(record => record.name === "context.initialized"
      && (record.data.snapshot as { contextId?: string })?.contextId === contextId);
    const initial = initials[0];
    if (initials.some(record => !isDeepStrictEqual(record.data.snapshot, initial.data.snapshot))) reasons.push(`context_initial_conflict:${contextId}`);
    const snapshot = initial?.data.snapshot as { revision?: number; messages?: Array<{ value?: unknown }> } | undefined;
    if (!snapshot || snapshot.revision !== 0 || !hasMessageValues(snapshot.messages)) reasons.push(`context_snapshot_missing:${contextId}`);
    const mutations = result.filter(record => record.name === "operation.applied"
      && (record.data.receipt as { contextId?: string })?.contextId === contextId)
      .sort((a, b) => Number((a.data.receipt as { afterRevision: number }).afterRevision) - Number((b.data.receipt as { afterRevision: number }).afterRevision));
    let revision = 0;
    let previousMessages: unknown = snapshot?.messages;
    const snapshots = new Map<number, unknown>([[0, previousMessages]]);
    for (const mutation of mutations) {
      const receipt = mutation.data.receipt as { beforeRevision: number; afterRevision: number };
      const operation = mutation.data.operation as { messages?: unknown[] } | undefined;
      const applied = mutation.data.snapshot as { contextId?: string; revision?: number; messages?: Array<{ value?: unknown }> } | undefined;
      if (receipt.beforeRevision !== revision || receipt.afterRevision !== revision + 1 || !Array.isArray(operation?.messages)
        || applied?.contextId !== contextId || applied.revision !== receipt.afterRevision || !hasMessageValues(applied.messages)) reasons.push(`context_chain_broken:${contextId}`);
      if (!matchesOperation(previousMessages, object(mutation.data.operation), applied?.messages)) reasons.push(`context_chain_broken:${contextId}`);
      revision = receipt.afterRevision;
      previousMessages = applied?.messages;
      snapshots.set(revision, previousMessages);
    }
    if (canonicals.some(record => record.data.contextId === contextId && Number(record.data.revision) > revision)) reasons.push(`context_revision_missing:${contextId}`);
    for (const canonical of canonicals.filter(record => record.data.contextId === contextId)) {
      const messages = snapshots.get(Number(canonical.data.revision));
      const contextSources = canonical.data.contextSources ?? canonical.data.sources;
      if (!Array.isArray(messages) || (contextSources !== undefined
        && !isDeepStrictEqual(contextSources, messages.map(message => {
          const ref = object(message);
          return { messageId: ref.messageId, version: ref.version };
        })))) reasons.push(`canonical_context_mismatch:${contextId}`);
    }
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

function hasMessageValues(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  return value.every(item => {
    const message = object(item);
    const canonical = object(message.value);
    if (typeof message.messageId !== "string" || !message.messageId || ids.has(message.messageId)
      || !Number.isSafeInteger(message.version) || Number(message.version) < 1
      || !["user", "assistant", "system", "tool"].includes(String(canonical.role)) || !Array.isArray(canonical.content)) return false;
    ids.add(message.messageId);
    return true;
  });
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function matchesOperation(before: unknown, operation: Record<string, unknown>, after: unknown): boolean {
  if (!Array.isArray(before) || !Array.isArray(after) || !Array.isArray(operation.messages)) return false;
  const values = after.map(message => object(message).value);
  if (operation.type === "append") return isDeepStrictEqual(after.slice(0, before.length), before)
    && isDeepStrictEqual(values.slice(before.length), operation.messages);
  return ["replace", "compact"].includes(String(operation.type)) && isDeepStrictEqual(values, operation.messages);
}

function validJson(value: unknown): boolean {
  if (typeof value !== "string" || !value) return false;
  try { JSON.parse(value); return true; } catch (error) { reportTraceFailure("json-validate", error); return false; }
}

function containsMessage(value: unknown, id: string): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(item => containsMessage(item, id));
  const record = value as Record<string, unknown>;
  return record.messageId === id || Object.values(record).some(item => containsMessage(item, id));
}
async function directories(path: string): Promise<string[]> {
  try { return await readdir(path); } catch (error) { reportTraceFailure("directory-read", error); if (missing(error)) return []; throw error; }
}
function missing(error: unknown): boolean { return !!error && typeof error === "object" && "code" in error && error.code === "ENOENT"; }
function reportTraceFailure(operation: string, error: unknown): void {
  try { process.stderr.write(`[runtime-trace:${operation}] ${error instanceof Error ? error.message : String(error)}\n`); }
  catch { /* stderr is unavailable; never recurse through trace logging. */ }
}
