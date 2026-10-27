import { appendFile, mkdir, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { invocationLogPath, resolveInvocationStorageConfig } from "../../../storage/invocationStorage.js";
import { RuntimeObservation, isRuntimeRecord } from "./RuntimeObservation.js";
import { validateModuleAssembly } from "../../../composition/moduleAssembly.js";
import { normalizeMessagesWithSources } from "../../loop/model/modelRequestAssembly.js";
import { buildModelRequest } from "../../../model/request/buildModelRequest.js";
import { sanitizeProviderBody } from "../../../model/request/sanitizeProviderBody.js";
import { DefaultContextRuntime } from "../../../context/DefaultContextRuntime.js";
import { readNativeContextPreparation } from "../../../context/ContextRuntime.js";
import { isEntityChange } from "./EntityTracking.js";
/** Read original retained runtime facts; no transcript-derived replacement IDs. */
export function createRuntimeTraceEntitySource(options) {
    const scope = Object.freeze({ ...options.scope });
    if (!scope.projectId.trim() || !scope.sessionId.trim() || !options.workspaceId.trim())
        throw new Error("Trace entity source requires a bound scope");
    const id = `runtime-trace:${JSON.stringify([options.workspaceId, scope])}`;
    return Object.freeze({ id, publicId: "runtime-trace", scope, entityTypes: Object.freeze(["*"]), async read(request) {
            if (!isDeepStrictEqual(request.scope, scope))
                throw new Error("Trace entity source scope mismatch");
            if (!Number.isSafeInteger(request.limit) || request.limit < 1 || request.limit > 1000)
                throw new Error("Invalid trace entity page limit");
            const trace = await queryRuntimeTrace(options.config, { workspaceId: options.workspaceId, sessionId: scope.sessionId });
            const reasons = new Set();
            const entities = trace.records.filter(record => {
                if (!("entityChange" in record.data))
                    return false;
                if (!isEntityChange(record.data.entityChange)) {
                    reasons.add("trace_entity_mapping_invalid");
                    return false;
                }
                if (record.correlation.projectId !== scope.projectId
                    || (scope.actorId !== undefined && record.correlation.actorId !== scope.actorId)) {
                    reasons.add("trace_entity_scope_mismatch");
                    return false;
                }
                if (["incomplete", "unavailable"].includes(String(record.data.completeness))) {
                    reasons.add("entity_source_incomplete");
                    if (Array.isArray(record.data.reasons))
                        for (const reason of record.data.reasons) {
                            if (typeof reason === "string")
                                reasons.add(reason);
                        }
                }
                return true;
            });
            for (const reason of trace.reasons) {
                // Request reconstruction is independent of retained entity-envelope
                // integrity; source gaps and conflicts still invalidate historical reads.
                if (/^(?:trace_|sequence_|producer_|event_|collector_|storage_|invalid_observation_batch|sink_loss|unsupported_producer|unknown_trace_entry|invalid_trace_entry)/.test(reason))
                    reasons.add(reason);
            }
            reasons.add("runtime_entity_producer_coverage_unavailable");
            if (!entities.length)
                reasons.add("runtime_entity_history_unavailable");
            const binding = JSON.stringify([id, request.entityType ?? null, request.entityId ?? null, request.operationId ?? null, request.limit]);
            const key = (record) => JSON.stringify([record.eventId, record.producerId, record.producerSequence]);
            const watermarks = (records) => {
                const groups = new Map();
                for (const record of records) {
                    const group = groups.get(record.producerId) ?? [];
                    group.push(record);
                    groups.set(record.producerId, group);
                }
                return [...groups].map(([producer, group]) => ({ producer, through: group.at(-1).producerSequence,
                    count: group.length, first: key(group[0]), last: key(group.at(-1)) }));
            };
            let cursor;
            if (request.cursor !== undefined) {
                cursor = JSON.parse(Buffer.from(request.cursor, "base64url").toString("utf8"));
                if (!cursor || cursor.version !== 2 || cursor.binding !== binding || typeof cursor.after !== "string"
                    || !Array.isArray(cursor.retained) || !cursor.retained.length
                    || !cursor.retained.every(value => value && typeof value.producer === "string"
                        && Number.isSafeInteger(value.through) && value.through >= 1 && Number.isSafeInteger(value.count)
                        && value.count >= 1 && typeof value.first === "string" && typeof value.last === "string")
                    || new Set(cursor.retained.map(value => value.producer)).size !== cursor.retained.length)
                    throw new Error("Invalid trace entity cursor");
            }
            // Freeze producer ranges, including producers that sort before the last
            // page. Appends cannot move the frozen selection or enlarge the cursor per event.
            const retained = cursor?.retained ?? watermarks(entities);
            const bounds = new Map(retained.map(value => [value.producer, value.through]));
            const frozen = entities.filter(record => record.producerSequence <= (bounds.get(record.producerId) ?? -1));
            if (!isDeepStrictEqual(watermarks(frozen), retained))
                return { schemaVersion: 1, durability: "durable",
                    completeness: "incomplete", reasons: [...reasons, "trace_entity_cursor_history_lost"], records: [] };
            const selected = frozen.filter(record => {
                const change = record.data.entityChange;
                return (!request.entityType || change.entity.type === request.entityType)
                    && (!request.entityId || change.entity.id === request.entityId)
                    && (!request.operationId || record.correlation.operationId === request.operationId);
            });
            const previous = cursor ? selected.findIndex(record => key(record) === cursor.after) : -1;
            if (cursor && previous < 0)
                throw new Error("Invalid trace entity cursor anchor");
            const after = previous + 1;
            const page = selected.slice(after, after + request.limit);
            return { schemaVersion: 1, durability: "durable",
                completeness: entities.length ? "incomplete" : "unavailable", reasons: [...reasons], records: page,
                ...(selected.length > after + page.length ? { nextCursor: Buffer.from(JSON.stringify({ version: 2, binding, retained,
                        after: key(page.at(-1)) })).toString("base64url") } : {}) };
        } });
}
/** Host assembly versions describe these local sources, not stored trace schemas. */
export function traceModuleAssemblyRecords(scope, selection, storageEnabled) {
    const scopeId = JSON.stringify([scope.workspaceId ?? "all-workspaces", scope.sessionId, scope.turnId ?? "all-turns"]);
    const roles = selection === "observation"
        ? [...(storageEnabled ? ["sink"] : []), "observation"]
        : selection === "query" ? [...(storageEnabled ? ["trace-source", "invocation-source"] : []), "query"] : ["sink"];
    return validateModuleAssembly(roles.map((role) => ({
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
function part(value) {
    if (!value || value === "." || value === ".." || value.includes("\0"))
        throw new Error("Invalid trace scope");
    return encodeURIComponent(value);
}
/** Host-owned, bounded observational storage. Business receipts remain in transcript entries. */
export class JsonlRuntimeTraceSink {
    mode;
    capacity;
    tail = Promise.resolve();
    queued = 0;
    failed = false;
    dropped = new Map();
    path;
    constructor(config, scope, mode = "correlation", capacity = 512) {
        this.mode = mode;
        this.capacity = capacity;
        traceModuleAssemblyRecords(scope, "sink", true);
        if (!Number.isSafeInteger(capacity) || capacity < 1)
            throw new Error("Collector capacity must be positive");
        this.path = join(config.root, "workspaces", part(scope.workspaceId), "sessions", part(scope.sessionId), "runtime", `${part(scope.turnId)}.jsonl`);
    }
    emit(record) {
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
    async deliver(record) {
        if (this.queued >= this.capacity) {
            const prior = this.dropped.get(record.producerId);
            this.dropped.set(record.producerId, { from: prior?.from ?? record.producerSequence, through: record.producerSequence });
            const error = Object.assign(new Error("Runtime trace collector capacity exceeded"), { code: "RUNTIME_TRACE_CAPACITY_EXCEEDED" });
            reportTraceFailure("deliver", error);
            throw error;
        }
        let stable;
        try {
            stable = projectRecord(record, this.mode);
        }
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
    async flush() {
        const flush = this.tail.then(async () => {
            const snapshot = [...this.dropped];
            if (!snapshot.length && !this.failed)
                return;
            const gaps = snapshot.map(([producerId, range]) => ({ producerId, ...range, reason: "collector_overflow" }));
            const storageFailed = this.failed;
            // Detach only this write's losses; emit may add more while filesystem IO waits.
            this.dropped.clear();
            this.failed = false;
            try {
                await mkdir(join(this.path, ".."), { recursive: true });
                await appendFile(this.path, `${JSON.stringify({ type: "integrity", gaps, storageFailed })}\n`, "utf8");
            }
            catch (error) {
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
function projectRecord(record, mode) {
    const copy = structuredClone(record);
    if (mode === "snapshot")
        return copy;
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
        const operation = data.operation;
        data.operation = { type: operation.type, messageCount: operation.messages?.length,
            sources: operation.sources, commitReceiptId: operation.commitReceiptId };
    }
    if (copy.kind === "request") {
        delete data.request;
        delete data.messages;
    }
    if (copy.name === "observation.batch")
        delete data.records;
    const receipt = data.receipt;
    if (receipt && copy.name === "committed_projection_failed")
        delete data.operation;
    return { ...copy, data };
}
export function createStoredRuntimeObservation(config, scope, identity, mode = "correlation", entitySink) {
    traceModuleAssemblyRecords(scope, "observation", Boolean(config));
    const trace = config ? new JsonlRuntimeTraceSink(config, scope, mode) : undefined;
    return new RuntimeObservation({ ...identity, workspaceId: scope.workspaceId, sessionId: scope.sessionId, turnId: scope.turnId }, entitySink ? fanoutObservationSinks(trace, entitySink) : trace);
}
function fanoutObservationSinks(trace, entities) {
    const sinks = trace ? [trace, entities] : [entities];
    return {
        emit(record) {
            const failures = [];
            for (const sink of sinks) {
                try {
                    sink.emit(structuredClone(record));
                }
                catch (error) {
                    failures.push(error);
                }
            }
            if (failures.length)
                throw new AggregateError(failures, "Runtime observation fanout failed");
        },
        ...(trace?.deliver ? { async deliver(record) {
                try {
                    await trace.deliver(structuredClone(record));
                }
                finally {
                    try {
                        entities.emit(structuredClone(record));
                    }
                    catch (error) {
                        reportTraceFailure("entity-delivery", error);
                    }
                }
            } } : {}),
        async flush() {
            const results = await Promise.allSettled(sinks.map(async (sink) => sink.flush?.()));
            const failures = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
            if (failures.length)
                throw new AggregateError(failures, "Runtime observation fanout flush failed");
        },
    };
}
export function createTurnObservation(options, sessionId, turnId) {
    return options.observation ?? createStoredRuntimeObservation(options.workspaceId ? resolveInvocationStorageConfig() : undefined, { workspaceId: options.workspaceId ?? "unavailable", sessionId, turnId }, options.execution ?? {}, process.env.PILOTDECK_RUNTIME_TRACE_MODE === "snapshot" ? "snapshot" : "correlation");
}
export async function queryRuntimeTrace(config, query) {
    traceModuleAssemblyRecords(query, "query", Boolean(config));
    const reasons = [];
    const records = [];
    const modes = new Set();
    if (!config)
        return { scope: query, completeness: "unavailable", reconstructable: false, reasons: ["storage_disabled"], records };
    if (!query.workspaceId?.trim()) {
        return { scope: query, completeness: "unavailable", reconstructable: false, reasons: ["workspace_required"], records };
    }
    const workspaces = [part(query.workspaceId)];
    for (const workspace of workspaces) {
        const directory = join(config.root, "workspaces", workspace, "sessions", part(query.sessionId), "runtime");
        const files = query.turnId ? [`${part(query.turnId)}.jsonl`] : (await directories(directory)).filter(name => name.endsWith(".jsonl"));
        for (const file of files) {
            let contents;
            try {
                contents = await readFile(join(directory, file), "utf8");
            }
            catch (error) {
                reportTraceFailure("read", error);
                if (!missing(error))
                    reasons.push("storage_read_failed");
                continue;
            }
            const fileRecords = [];
            const fileReasons = [];
            const fileModes = new Set();
            for (const line of contents.split("\n")) {
                if (!line)
                    continue;
                try {
                    const value = JSON.parse(line);
                    if (value.type === "record" && isRuntimeRecord(value.record) && ["snapshot", "correlation"].includes(value.mode)) {
                        if (value.record.correlation.workspaceId !== query.workspaceId
                            || value.record.correlation.sessionId !== query.sessionId
                            || `${encodeURIComponent(value.record.correlation.turnId ?? "")}.jsonl` !== file) {
                            fileReasons.push("trace_scope_mismatch");
                            continue;
                        }
                        fileRecords.push(value.record);
                        fileModes.add(value.mode);
                    }
                    else if (value.type === "integrity" && (value.storageFailed || value.gaps?.length)) {
                        fileReasons.push("collector_loss");
                        if (Array.isArray(value.gaps))
                            for (const gap of value.gaps) {
                                if (typeof gap?.producerId === "string")
                                    fileReasons.push(`collector_loss:${gap.producerId}`);
                            }
                    }
                    else if (value.type !== "integrity")
                        fileReasons.push("unknown_trace_entry");
                }
                catch (error) {
                    reportTraceFailure("parse", error);
                    fileReasons.push("invalid_trace_entry");
                }
            }
            if ((query.modelCall || query.messageId) && !fileRecords.some(record => matchesTarget(record, query)))
                continue;
            records.push(...fileRecords);
            reasons.push(...fileReasons);
            fileModes.forEach(mode => modes.add(mode));
        }
    }
    const unique = new Map();
    const sequences = new Map();
    for (const record of records) {
        const previous = unique.get(record.eventId);
        if (previous && JSON.stringify(previous) !== JSON.stringify(record))
            reasons.push("event_identity_conflict");
        unique.set(record.eventId, record);
        let sequence = sequences.get(record.producerId);
        if (!sequence) {
            sequence = new Map();
            sequences.set(record.producerId, sequence);
        }
        if (sequence.has(record.producerSequence) && sequence.get(record.producerSequence) !== record.eventId)
            reasons.push("producer_sequence_conflict");
        sequence.set(record.producerSequence, record.eventId);
        if (record.name === "observation.batch" && record.data.historyLost)
            reasons.push("producer_history_lost");
        if (record.name === "producer.ended" && Number(record.data.droppedRecords) > 0)
            reasons.push("sink_loss");
        if (record.name === "observation.unsupported")
            reasons.push("unsupported_producer");
    }
    const all = [...unique.values()];
    for (const record of all)
        if (record.name === "observation.batch") {
            if (!Array.isArray(record.data.gaps)) {
                reasons.push("invalid_observation_batch");
                continue;
            }
            for (const value of record.data.gaps) {
                const gap = object(value);
                if (typeof gap.producerId !== "string" || !gap.producerId || !Number.isSafeInteger(gap.from)
                    || !Number.isSafeInteger(gap.through) || Number(gap.from) < 1 || Number(gap.through) < Number(gap.from)) {
                    reasons.push("invalid_observation_batch");
                    continue;
                }
                const sequence = sequences.get(gap.producerId);
                const retained = sequence ? [...sequence.keys()].filter(value => value >= Number(gap.from) && value <= Number(gap.through)).length : 0;
                if (retained !== Number(gap.through) - Number(gap.from) + 1)
                    reasons.push("producer_overflow");
            }
        }
    for (const [producer, sequence] of sequences) {
        const ordered = [...sequence.keys()].sort((a, b) => a - b);
        if (ordered[0] !== 1 || ordered.some((value, index) => index > 0 && value !== ordered[index - 1] + 1))
            reasons.push(`sequence_gap:${producer}`);
        const ended = all.some(record => record.producerId === producer && record.name === "producer.ended"
            && record.producerSequence === ordered.at(-1))
            || all.some(record => record.name === "observation.batch" && record.data.ended === true
                && Array.isArray(record.data.producers) && record.data.producers.includes(producer));
        if (!ended)
            reasons.push(`producer_end_missing:${producer}`);
    }
    const selected = all.filter(record => matchesTarget(record, query));
    if (!selected.length)
        reasons.push("query_target_missing");
    const contextIds = new Set(selected.flatMap(record => {
        const receipt = record.data.receipt;
        const snapshot = record.data.snapshot;
        return typeof record.data.contextId === "string" ? [record.data.contextId] : receipt?.contextId ? [receipt.contextId]
            : snapshot?.contextId ? [snapshot.contextId] : record.correlation.contextId ? [record.correlation.contextId] : [];
    }));
    let result = query.modelCall || query.messageId ? all.filter(record => selected.includes(record)
        || contextIds.has(String(record.data.contextId)) || contextIds.has(String(record.data.snapshot?.contextId))
        || contextIds.has(String(record.data.receipt?.contextId))
        || contextIds.has(String(record.correlation.contextId))) : all;
    const callIds = new Set(result.flatMap(record => {
        const id = record.correlation.logicalCallId ?? record.data.logicalCallId;
        return typeof id === "string" ? [id] : [];
    }));
    if (query.modelCall || query.messageId)
        result = all.filter(record => result.includes(record)
            || callIds.has(String(record.correlation.logicalCallId ?? record.data.logicalCallId)));
    const providerRefs = result.filter(record => record.name === "provider.attempt.started");
    const providerLogs = [];
    for (const workspace of workspaces) {
        try {
            const contents = await readFile(invocationLogPath(config, decodeURIComponent(workspace), query.sessionId), "utf8");
            for (const line of contents.split("\n"))
                if (line) {
                    const value = JSON.parse(line);
                    if (value.workspaceId === query.workspaceId && value.sessionId === query.sessionId
                        && (!query.turnId || value.turnId === query.turnId) && (callIds.has(value.logicalCallId)
                        || providerRefs.some(record => record.data.requestLogId === value.requestLogId)))
                        providerLogs.push(value);
                }
        }
        catch (error) {
            reportTraceFailure("provider-log-read", error);
            if (!missing(error))
                reasons.push("provider_log_read_failed");
        }
    }
    const matchesAttempt = (record, log) => validAttemptIdentity(record) && log.workspaceId === record.correlation.workspaceId
        && log.requestLogId === record.data.requestLogId && log.requestId === record.correlation.requestId
        && log.attempt === record.correlation.attempt
        && log.logicalCallId === (record.correlation.logicalCallId ?? record.data.logicalCallId)
        && (record.data.provider === undefined || log.provider === record.data.provider)
        && (record.data.model === undefined || log.model === record.data.model)
        && log.sessionId === record.correlation.sessionId && log.turnId === record.correlation.turnId;
    for (const ref of providerRefs) {
        if (!validAttemptIdentity(ref))
            reasons.push("provider_attempt_identity_invalid");
        const audits = providerLogs.filter(log => matchesAttempt(ref, log));
        if (audits.some(log => !isDeepStrictEqual(log, audits[0])))
            reasons.push("provider_attempt_audit_conflict");
        if (providerRefs.filter(other => other.data.requestLogId === ref.data.requestLogId
            && other.correlation.requestId === ref.correlation.requestId
            && other.correlation.attempt === ref.correlation.attempt).length > 1)
            reasons.push("provider_attempt_duplicate");
    }
    const providerAvailable = providerRefs.length > 0 && providerRefs.every(record => providerLogs.some(log => matchesAttempt(record, log) && validJson(log.requestBody)
        && log.requestBytes === Buffer.byteLength(log.requestBody, "utf8")));
    if (providerLogs.some(log => !providerRefs.some(record => matchesAttempt(record, log))))
        reasons.push("provider_attempt_unobserved");
    if (providerLogs.some(log => !validJson(log.requestBody)
        || log.requestBytes !== Buffer.byteLength(log.requestBody, "utf8")))
        reasons.push("provider_body_invalid");
    const canonicals = result.filter(record => record.name === "request.canonical");
    if (!canonicals.length || canonicals.some(record => !Array.isArray(object(record.data.request).messages)))
        reasons.push("canonical_snapshot_missing");
    for (const canonical of canonicals) {
        if (typeof canonical.data.contextId !== "string" || !canonical.data.contextId
            || !Number.isSafeInteger(canonical.data.revision) || Number(canonical.data.revision) < 0)
            reasons.push("canonical_context_missing");
        const callId = canonical.correlation.logicalCallId ?? canonical.data.logicalCallId;
        if (typeof callId !== "string" || !callId
            || canonicals.filter(record => (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId).length !== 1) {
            reasons.push("canonical_identity_conflict");
        }
        if (canonical.correlation.contextId !== canonical.data.contextId
            || canonical.correlation.contextRevision !== canonical.data.revision
            || (canonical.data.logicalCallId !== undefined && canonical.data.logicalCallId !== callId))
            reasons.push("canonical_identity_conflict");
        if (!providerRefs.some(record => (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId))
            reasons.push("provider_attempt_missing");
        const mapping = object(canonical.data.sourceMapping);
        if (mapping.status !== "complete")
            reasons.push("canonical_source_mapping_unavailable");
        if (Array.isArray(mapping.reasons))
            reasons.push(...mapping.reasons.filter((reason) => typeof reason === "string"));
        const transformations = result.filter(record => record.name === "request.transformed"
            && (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId
            && !["provider-encoding", "provider-media"].includes(String(record.data.transformation)));
        const contextTransformation = transformations.find(record => record.data.transformation === "context-preparation");
        const nativeContextValid = contextTransformation?.data.nativePreparation !== undefined
            && isDeepStrictEqual(object(contextTransformation.data.nativePreparation).request, contextTransformation.data.request)
            && await validateNativeContext(object(contextTransformation.data.nativePreparation));
        const requiredStages = ["normalize-assistant", "context-preparation", "request-policy-and-media", "model-preparation"];
        for (const stage of [...requiredStages, "request-built-plugins", "request-routed-plugins"]) {
            const count = transformations.filter(record => record.data.transformation === stage).length;
            if (!count && requiredStages.includes(stage))
                reasons.push(`request_transform_missing:${stage}`);
            if (count > 1)
                reasons.push(`request_transform_duplicate:${stage}`);
        }
        if (Array.isArray(mapping.reasons) && mapping.reasons.includes("plugin_output_mapping_unavailable")) {
            for (const stage of ["request-built-plugins", "request-routed-plugins"]) {
                if (!transformations.some(record => record.data.transformation === stage))
                    reasons.push(`request_transform_missing:${stage}`);
            }
        }
        // Producer sequence establishes stage order; wall-clock time cannot establish causality.
        const ordered = transformations.filter(record => record.producerId === canonical.producerId)
            .sort((a, b) => a.producerSequence - b.producerSequence);
        const stageOrder = ["normalize-assistant", "prepare-input", "request-policy-prepare", "context-preparation",
            "request-policy-finalize", "request-policy-and-media", "request-built-plugins", "model-preparation",
            "request-routed-plugins", "output-cap-adjustment"];
        let previousStage = -1;
        for (const transformation of transformations) {
            const stage = String(transformation.data.transformation);
            if (!stageOrder.includes(stage))
                reasons.push(`request_transform_unknown:${stage}`);
            if ((transformation.data.contextId ?? transformation.correlation.contextId) !== canonical.data.contextId
                || (transformation.data.revision ?? transformation.correlation.contextRevision) !== canonical.data.revision
                || transformation.correlation.contextId !== canonical.data.contextId
                || transformation.correlation.contextRevision !== canonical.data.revision
                || (transformation.data.logicalCallId !== undefined && transformation.data.logicalCallId !== callId))
                reasons.push(`request_transform_context_mismatch:${stage}`);
            if (transformation.data.mapping !== "complete" && !(stage === "context-preparation" && nativeContextValid))
                reasons.push(`request_transform_mapping_unavailable:${stage}`);
            if (Array.isArray(transformation.data.reasons))
                reasons.push(...transformation.data.reasons
                    .filter((reason) => typeof reason === "string"
                    && !(stage === "context-preparation" && nativeContextValid && reason === "context_preparation_native_evidence_requires_query_validation")));
            const request = object(transformation.data.request);
            if (request.input === undefined || request.output === undefined)
                reasons.push(`request_transform_snapshot_missing:${stage}`);
            if (transformation.producerId !== canonical.producerId || transformation.producerSequence >= canonical.producerSequence) {
                reasons.push(`request_transform_order_unavailable:${stage}`);
            }
        }
        for (const [index, transformation] of ordered.entries()) {
            const stageIndex = stageOrder.indexOf(String(transformation.data.transformation));
            if (stageIndex >= 0) {
                if (stageIndex <= previousStage)
                    reasons.push("request_transform_order_invalid");
                previousStage = stageIndex;
            }
            if (index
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
                }))
                reasons.push("request_transform_sources_invalid:normalize-assistant");
        }
        if (ordered.length && !isDeepStrictEqual(object(ordered.at(-1).data.request).output, canonical.data.request)) {
            reasons.push("request_transform_canonical_mismatch");
        }
        const contextStage = transformations.find(record => record.data.transformation === "context-preparation");
        if (contextStage) {
            const prior = ordered[ordered.indexOf(contextStage) - 1];
            const nativeContexts = result.filter(record => record.name === "context.prepared"
                && record.producerId === contextStage.producerId
                && record.producerSequence < contextStage.producerSequence
                && (!prior || record.producerSequence > prior.producerSequence));
            for (const native of nativeContexts) {
                if (native.data.inputBoundary !== "context-prepare-input" || native.data.outputBoundary !== "model-context"
                    || !isDeepStrictEqual(native.data.request, contextStage.data.request))
                    reasons.push("native_context_boundary_mismatch");
                if (native.data.mapping !== "complete")
                    reasons.push("native_context_attribution_unavailable");
                if (Array.isArray(native.data.reasons))
                    reasons.push(...native.data.reasons.filter((reason) => typeof reason === "string"));
            }
            // An adjacent snapshot is useful evidence, but only the builder can bind
            // the original returned object's companion to this exact logical call.
            const companion = object(contextStage.data.nativePreparation);
            if (contextStage.data.nativePreparation !== undefined) {
                if (!isDeepStrictEqual(companion.request, contextStage.data.request)
                    || companion.inputBoundary !== "context-prepare-input" || companion.outputBoundary !== "model-context"
                    || !["DefaultContextRuntime.prepareForModel/v1", "createDurableContextRuntime.prepareForModel/v1"].includes(String(companion.producer))) {
                    reasons.push("native_context_companion_invalid");
                }
                if (companion.mapping !== "complete")
                    reasons.push("native_context_attribution_unavailable");
                if (Array.isArray(companion.reasons))
                    reasons.push(...companion.reasons.filter((reason) => typeof reason === "string"));
                // Full native Context rule replay is separate from checking that the
                // companion is bound to the original result and exact stage boundary.
                if (!nativeContextValid)
                    reasons.push("native_context_rule_unverified");
            }
            else if (nativeContexts.length)
                reasons.push("native_context_companion_unbound");
        }
        for (const ref of providerRefs.filter(record => (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId)) {
            const encoded = result.filter(record => record.name === "request.transformed" && record.data.transformation === "provider-encoding"
                && record.data.requestLogId === ref.data.requestLogId && record.correlation.requestId === ref.correlation.requestId
                && record.correlation.attempt === ref.correlation.attempt
                && (record.correlation.logicalCallId ?? record.data.logicalCallId) === callId);
            if (encoded.length !== 1)
                reasons.push("provider_encoding_snapshot_missing");
            const encoding = encoded[0];
            if (encoding && (!validAttemptIdentity(encoding)
                || encoding.correlation.contextId !== canonical.data.contextId
                || encoding.correlation.contextRevision !== canonical.data.revision))
                reasons.push("provider_encoding_identity_invalid");
            if (!encoding)
                continue;
            const nativeEncodingValid = encoding.data.nativeEncoding !== undefined && validateNativeEncoding(encoding.data);
            const nativeInputPaths = object(encoding.data.nativeEncoding).inputPaths;
            if (Array.isArray(nativeInputPaths) && !isDeepStrictEqual(nativeInputPaths, Object.keys(object(object(encoding.data.request).input)).map(key => `/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`))) {
                reasons.push("provider_encoding_native_references_unavailable");
            }
            if (encoding.data.mapping !== "complete" && !nativeEncodingValid)
                reasons.push("provider_encoding_mapping_unavailable");
            if (encoding.data.nativeEncoding !== undefined && !nativeEncodingValid)
                reasons.push("provider_encoding_attribution_unverified");
            if (Array.isArray(encoding.data.reasons))
                reasons.push(...encoding.data.reasons.filter((reason) => typeof reason === "string"
                    && !(nativeEncodingValid && reason === "provider_encoding_native_evidence_requires_query_validation")));
            const encodedRequest = object(encoding.data.request);
            if (!isDeepStrictEqual(encodedRequest.input, canonical.data.request))
                reasons.push("provider_encoding_canonical_mismatch");
            const log = providerLogs.find(log => matchesAttempt(ref, log));
            if (!log || !validJson(log.requestBody) || !isDeepStrictEqual(encodedRequest.output, JSON.parse(log.requestBody))) {
                reasons.push("provider_encoding_audit_mismatch");
            }
            if (encoding.data.outputBoundary !== "http-request-body")
                reasons.push("provider_wire_unavailable");
            for (const media of result.filter(record => record.data.transformation === "provider-media"
                && record.data.requestLogId === ref.data.requestLogId && record.correlation.requestId === ref.correlation.requestId
                && record.correlation.attempt === ref.correlation.attempt)) {
                if (Array.isArray(media.data.reasons))
                    reasons.push(...media.data.reasons.filter((reason) => typeof reason === "string"));
            }
        }
    }
    for (const contextId of new Set(result.flatMap(record => {
        const receipt = record.data.receipt;
        const snapshot = record.data.snapshot;
        return [record.data.contextId, receipt?.contextId, snapshot?.contextId].filter((id) => typeof id === "string");
    }))) {
        const initials = result.filter(record => record.name === "context.initialized"
            && record.data.snapshot?.contextId === contextId);
        const initial = initials[0];
        if (initials.some(record => !isDeepStrictEqual(record.data.snapshot, initial.data.snapshot)))
            reasons.push(`context_initial_conflict:${contextId}`);
        const snapshot = initial?.data.snapshot;
        if (!snapshot || snapshot.revision !== 0 || !hasMessageValues(snapshot.messages))
            reasons.push(`context_snapshot_missing:${contextId}`);
        const mutations = result.filter(record => record.name === "operation.applied"
            && record.data.receipt?.contextId === contextId)
            .sort((a, b) => Number(a.data.receipt.afterRevision) - Number(b.data.receipt.afterRevision));
        let revision = 0;
        let previousMessages = snapshot?.messages;
        const snapshots = new Map([[0, previousMessages]]);
        for (const mutation of mutations) {
            const receipt = mutation.data.receipt;
            const operation = mutation.data.operation;
            const applied = mutation.data.snapshot;
            if (receipt.beforeRevision !== revision || receipt.afterRevision !== revision + 1 || !Array.isArray(operation?.messages)
                || applied?.contextId !== contextId || applied.revision !== receipt.afterRevision || !hasMessageValues(applied.messages))
                reasons.push(`context_chain_broken:${contextId}`);
            if (!matchesOperation(previousMessages, object(mutation.data.operation), applied?.messages))
                reasons.push(`context_chain_broken:${contextId}`);
            revision = receipt.afterRevision;
            previousMessages = applied?.messages;
            snapshots.set(revision, previousMessages);
        }
        if (canonicals.some(record => record.data.contextId === contextId && Number(record.data.revision) > revision))
            reasons.push(`context_revision_missing:${contextId}`);
        for (const canonical of canonicals.filter(record => record.data.contextId === contextId)) {
            const messages = snapshots.get(Number(canonical.data.revision));
            const contextSources = canonical.data.contextSources ?? canonical.data.sources;
            if (!Array.isArray(messages) || (contextSources !== undefined
                && !isDeepStrictEqual(contextSources, messages.map(message => {
                    const ref = object(message);
                    return { messageId: ref.messageId, version: ref.version };
                }))))
                reasons.push(`canonical_context_mismatch:${contextId}`);
            const normalize = result.find(record => record.name === "request.transformed" && record.data.transformation === "normalize-assistant"
                && (record.correlation.logicalCallId ?? record.data.logicalCallId) === (canonical.correlation.logicalCallId ?? canonical.data.logicalCallId));
            if (normalize?.data.mapping === "complete" && hasMessageValues(messages)) {
                const original = messages;
                const normalized = normalizeMessagesWithSources(original.map(message => message.value));
                const expectedSources = normalized.sources.map((indices, outputIndex) => ({ outputIndex,
                    sources: indices.map(index => ({ messageId: original[index].messageId, version: original[index].version })) }));
                if (!isDeepStrictEqual(object(normalize.data.request).input, original.map(message => message.value))
                    || !isDeepStrictEqual(object(normalize.data.request).output, normalized.messages)
                    || !isDeepStrictEqual(normalize.data.sources, expectedSources))
                    reasons.push("request_transform_sources_invalid:normalize-assistant");
            }
        }
    }
    if (!modes.size || !all.length)
        reasons.push("trace_missing");
    if (!modes.has("snapshot") || modes.has("correlation"))
        reasons.push("snapshots_disabled");
    if (!providerAvailable)
        reasons.push("provider_log_reference_missing");
    const integrityReasons = reasons.filter(reason => !["snapshots_disabled", "provider_log_reference_missing", "canonical_snapshot_missing"].includes(reason)
        && !(reasons.includes("snapshots_disabled") && (reason.startsWith("context_snapshot_missing:")
            || reason.startsWith("context_chain_broken:") || reason.startsWith("context_revision_missing:"))));
    return { scope: query, completeness: selected.length ? integrityReasons.length ? "incomplete" : "complete" : "unavailable",
        reconstructable: selected.length > 0 && reasons.length === 0, reasons: [...new Set(reasons)],
        ordering: "causal-and-producer-sequence", providerLogs: modes.has("snapshot") && !modes.has("correlation") ? providerLogs
            : providerLogs.map(({ requestLogId, requestId, attempt, logicalCallId }) => ({ requestLogId, requestId, attempt, logicalCallId })),
        records: result.sort((a, b) => a.producerId.localeCompare(b.producerId) || a.producerSequence - b.producerSequence) };
}
function matchesTarget(record, query) {
    return (!query.modelCall || record.correlation.logicalCallId === query.modelCall
        || record.correlation.modelInvocationId === query.modelCall || record.data.logicalCallId === query.modelCall)
        && (!query.messageId || containsMessage(record.data, query.messageId));
}
function validAttemptIdentity(record) {
    return [record.data.requestLogId, record.correlation.requestId,
        record.correlation.logicalCallId ?? record.data.logicalCallId].every(value => typeof value === "string" && value.length > 0)
        && Number.isSafeInteger(record.correlation.attempt) && Number(record.correlation.attempt) >= 1;
}
async function validateNativeContext(evidence, depth = 0) {
    if (depth > 1 || evidence.mapping !== "complete" || !Array.isArray(evidence.reasons) || evidence.reasons.length
        || evidence.inputBoundary !== "context-prepare-input" || evidence.outputBoundary !== "model-context"
        || !isDeepStrictEqual(evidence.localExecutionControlsExcluded, ["abortSignal"]))
        return false;
    const request = object(evidence.request);
    const input = object(request.input);
    const snapshots = object(evidence.snapshots);
    const durable = evidence.producer === "createDurableContextRuntime.prepareForModel/v1";
    const rule = durable ? "durable-context-admission-step-and-materialization/v1" : "DefaultContextRuntime.prepareForModel/v1";
    if (evidence.producer !== (durable ? "createDurableContextRuntime.prepareForModel/v1" : rule)
        || !isDeepStrictEqual(evidence.edges, [{ outputPath: "", relation: "transform", rule,
                sources: [{ kind: "input", path: "" }, { kind: "producer", path: "/snapshots" }] }]))
        return false;
    if (durable) {
        const delegate = object(snapshots.delegate);
        if (!await validateNativeContext(delegate, depth + 1))
            return false;
        const delegatedRequest = object(delegate.request);
        const delegatedOutput = object(delegatedRequest.output);
        if (!isDeepStrictEqual(delegatedRequest.input, jsonSnapshot({ ...input, stepId: snapshots.admissionStep })))
            return false;
        return isDeepStrictEqual(request.output, jsonSnapshot({ ...delegatedOutput, materialization: {
                ...object(delegatedOutput.materialization), stepId: object(delegatedOutput.materialization).stepId ?? snapshots.admissionStep,
            } }));
    }
    const config = object(snapshots.promptConfig);
    const cacheOutput = object(object(snapshots.cache).output);
    // A cold replay cannot invent prior date/cache state or opaque upstreams.
    if (config.platform !== process.platform || config.node !== process.version
        || !Number.isFinite(config.promptTimestamp) || !isDeepStrictEqual(snapshots.dateUpdates, [])
        || snapshots.contributions !== null || snapshots.memory !== undefined
        || (cacheOutput.generation !== undefined && cacheOutput.generation !== 1)
        || !["system_prompt", "user_message"].includes(String(config.runtimeContextSurface)))
        return false;
    const runtime = new DefaultContextRuntime({
        now: () => new Date(Number(config.promptTimestamp)),
        runtimeContextSurface: config.runtimeContextSurface,
        includeExtensionsWithCustomSystemPrompt: config.includeExtensionsWithCustomSystemPrompt === true,
        ...(snapshots.instructions !== undefined ? { instructionDiscovery: {
                discover: async () => structuredClone(snapshots.instructions),
            } } : {}),
    });
    try {
        const replayed = await runtime.prepareForModel({ ...input, previewOnly: true });
        const replayEvidence = readNativeContextPreparation(replayed);
        return replayEvidence?.mapping === "complete"
            && isDeepStrictEqual(jsonSnapshot(replayed), request.output)
            && isDeepStrictEqual(jsonSnapshot(replayEvidence.snapshots), snapshots);
    }
    catch (error) {
        reportTraceFailure("native-context-validate", error);
        return false;
    }
    finally {
        runtime.dispose();
    }
}
function jsonSnapshot(value) {
    return JSON.parse(JSON.stringify(value));
}
function validateNativeEncoding(data) {
    try {
        const evidence = object(data.nativeEncoding);
        const config = object(evidence.configSnapshot);
        const request = object(data.request);
        const input = object(request.input);
        const output = object(request.output);
        if (evidence.producer !== "streamModel.beginInvocation/v1" || evidence.status !== "complete"
            || evidence.rule !== "buildModelRequest+extraBody+sanitizeProviderBody+JSON.stringify/v1"
            || !["openai", "anthropic", "openai-responses"].includes(String(config.protocol))
            || config.protocol !== data.protocol || config.providerId !== input.provider || data.provider !== input.provider
            || data.model !== input.model || typeof config.url !== "string"
            || data.inputBoundary !== "canonical-request" || data.outputBoundary !== "http-request-body"
            || evidence.boundary !== data.outputBoundary)
            return false;
        const provider = { id: config.providerId, protocol: config.protocol, url: config.url,
            apiKey: "", headers: {}, speedMapping: config.speedMapping, extraBody: config.extraBody,
            models: { [String(input.model)]: config.model } };
        const built = buildModelRequest(input, { providers: { [provider.id]: provider } });
        const expected = JSON.parse(JSON.stringify(sanitizeProviderBody({ ...built, ...provider.extraBody })));
        if (!isDeepStrictEqual(expected, output))
            return false;
        const pointer = (key) => key.replace(/~/g, "~0").replace(/\//g, "~1");
        const fields = {
            model: ["model"], messages: ["messages", "systemPrompt", "cachePlan", "cacheBreakpoints"],
            input: ["messages"], system: ["systemPrompt", "cachePlan", "cacheBreakpoints"], instructions: ["systemPrompt"],
            tools: ["tools", "outputSchema", "cachePlan"], tool_choice: ["toolChoice", "outputSchema"],
            max_tokens: ["maxOutputTokens"], max_output_tokens: ["maxOutputTokens"], stream: ["stream"], metadata: ["metadata"],
            response_format: ["outputSchema"], text: ["outputSchema"], service_tier: ["speed"], speed: ["speed"],
            reasoning: ["thinking"], reasoning_effort: ["thinking"], thinking: ["thinking"], reasoning_split: ["thinking"],
            output_config: ["thinking"], store: [],
        };
        const overridden = (key) => Object.prototype.hasOwnProperty.call(provider.extraBody ?? {}, key);
        // Unknown native output fields need a reviewed attribution rule, even if
        // replay happens to reproduce their value.
        if (Object.keys(output).some(key => !overridden(key) && !Object.prototype.hasOwnProperty.call(fields, key)))
            return false;
        const edges = Object.keys(output).map(key => ({ outputPath: `/${pointer(key)}`, relation: "transform",
            rule: overridden(key) ? "provider.extraBody-top-level-override+sanitize/v1" : `${provider.protocol}-native-request-encoder/v1`,
            sources: overridden(key) ? [{ kind: "config", path: `/extraBody/${pointer(key)}` }]
                : [...fields[key].filter(name => Object.prototype.hasOwnProperty.call(input, name)).map(name => ({ kind: "input", path: `/${pointer(name)}` })),
                    { kind: "config", path: "" }],
        }));
        const extra = provider.extraBody ?? {};
        const removed = [
            ...(Object.prototype.hasOwnProperty.call(extra, "temperature") ? ["/extraBody/temperature"] : []),
            ...(Object.prototype.hasOwnProperty.call(object(extra.generationConfig), "temperature") ? ["/extraBody/generationConfig/temperature"] : []),
        ];
        return isDeepStrictEqual(evidence.edges, edges)
            && isDeepStrictEqual(evidence.removedConfigPaths, removed)
            && isDeepStrictEqual(evidence.inputPaths, Object.keys(input).map(key => `/${pointer(key)}`))
            && isDeepStrictEqual(evidence.omittedInputPaths, Object.keys(input).filter(key => !Object.keys(output)
                .some(outputKey => !overridden(outputKey) && (fields[outputKey] ?? []).includes(key))).map(key => `/${pointer(key)}`));
    }
    catch (error) {
        reportTraceFailure("native-encoding-validate", error);
        return false;
    }
}
function hasMessageValues(value) {
    if (!Array.isArray(value))
        return false;
    const ids = new Set();
    return value.every(item => {
        const message = object(item);
        const canonical = object(message.value);
        if (typeof message.messageId !== "string" || !message.messageId || ids.has(message.messageId)
            || !Number.isSafeInteger(message.version) || Number(message.version) < 1
            || !["user", "assistant", "system", "tool"].includes(String(canonical.role)) || !Array.isArray(canonical.content))
            return false;
        ids.add(message.messageId);
        return true;
    });
}
function object(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function matchesOperation(before, operation, after) {
    if (!Array.isArray(before) || !Array.isArray(after) || !Array.isArray(operation.messages))
        return false;
    const values = after.map(message => object(message).value);
    if (operation.type === "append")
        return isDeepStrictEqual(after.slice(0, before.length), before)
            && isDeepStrictEqual(values.slice(before.length), operation.messages);
    return ["replace", "compact"].includes(String(operation.type)) && isDeepStrictEqual(values, operation.messages);
}
function validJson(value) {
    if (typeof value !== "string" || !value)
        return false;
    try {
        JSON.parse(value);
        return true;
    }
    catch (error) {
        reportTraceFailure("json-validate", error);
        return false;
    }
}
function containsMessage(value, id) {
    if (!value || typeof value !== "object")
        return false;
    if (Array.isArray(value))
        return value.some(item => containsMessage(item, id));
    const record = value;
    return record.messageId === id || Object.values(record).some(item => containsMessage(item, id));
}
async function directories(path) {
    try {
        return await readdir(path);
    }
    catch (error) {
        reportTraceFailure("directory-read", error);
        if (missing(error))
            return [];
        throw error;
    }
}
function missing(error) { return !!error && typeof error === "object" && "code" in error && error.code === "ENOENT"; }
function reportTraceFailure(operation, error) {
    try {
        process.stderr.write(`[runtime-trace:${operation}] ${error instanceof Error ? error.message : String(error)}\n`);
    }
    catch { /* stderr is unavailable; never recurse through trace logging. */ }
}
