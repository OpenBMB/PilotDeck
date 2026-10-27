import { randomUUID } from "node:crypto";
import { validatePublicModelAdmission } from "../../session/transcript/TranscriptEntry.js";
import { sameModelInvocationAccounting } from "../../session/events/ModelInvocationSettlement.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { commitTranscript } from "../runtime/context/CommitReceipt.js";
import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
import { modelInvocationIdentityFromContext } from "../modules/llm/accountingModelInvokerPort.js";
import { AgentSessionEventRecorder } from "./AgentSessionEventRecorder.js";
/** The caller holds one captured generation lease until this entire operation finishes. */
export function createPublicModelOperation(options) {
    const uuid = options.uuid ?? randomUUID;
    const now = options.now ?? (() => new Date());
    return async (input, run) => {
        if (input.projectRoot !== options.projectRoot)
            throw unavailable("Public model operation belongs to another project generation.");
        const principal = { pilotDeckUserId: input.principal.pilotDeckUserId, tenantId: input.principal.tenantId,
            actorUserId: input.principal.actorUserId, ...(input.principal.agentId !== undefined ? { agentId: input.principal.agentId } : {}) };
        const metadata = { publicModelAdmission: { version: 1, projectKey: options.projectKey,
                profileId: input.profileId, requestId: input.requestId, operation: input.operation, principal } };
        validatePublicModelAdmission(metadata.publicModelAdmission);
        const admission = Object.freeze({ projectRoot: options.projectRoot, profileId: input.profileId,
            requestId: input.requestId, operation: input.operation, principal: Object.freeze(principal), signal: input.signal });
        input.signal?.throwIfAborted();
        const sessionId = uuid(), rootId = uuid(), invocationId = uuid();
        if (![sessionId, rootId, invocationId].every(value => typeof value === "string" && value.trim())
            || new Set([sessionId, rootId, invocationId]).size !== 3)
            throw unavailable("Public model operation requires independent host identities.");
        const controller = new AbortController();
        const execution = Object.freeze({ sessionId, turnId: rootId, runId: rootId, operationId: rootId, invocationId,
            abortSignal: AbortSignal.any([controller.signal, admission.signal].filter((signal) => !!signal)) });
        const context = Object.freeze({ admission, execution });
        const identity = modelInvocationIdentityFromContext(execution);
        const failures = [];
        const remember = (error, phase) => {
            const expected = ["prepare", "stream", "run", "cancel"].includes(phase)
                && execution.abortSignal.aborted && Object.is(error, execution.abortSignal.reason);
            logCaughtError(`PublicModelOperation.${phase}`, error, execution, { expected });
            if (!failures.includes(error))
                failures.push(error);
        };
        const pending = new Set();
        const track = (phase, work) => {
            const promise = (async () => {
                try {
                    return await work();
                }
                catch (error) {
                    remember(error, phase);
                    throw error;
                }
            })();
            pending.add(promise);
            void promise.then(() => pending.delete(promise), () => pending.delete(promise));
            return promise;
        };
        let storage;
        let sink;
        let observation;
        let recorder;
        let releaseProducer;
        let started = false, accepting = false, closed = false, streamClosed = false, streamFailed = false;
        const observeEvent = (event) => {
            if (event.type !== "error")
                return;
            streamFailed = true;
            logCaughtError("PublicModelOperation.streamEvent", event.error, execution);
        };
        let result;
        const streams = new Set();
        const used = new Set();
        const preparedValues = new Set();
        const settlements = new Map();
        let consumption;
        let delegate;
        let port;
        const startedAt = now().toISOString();
        const assertIdentity = (value) => {
            const actual = modelInvocationIdentityFromContext(value);
            if (Object.keys(identity).some(key => actual[key] !== identity[key])) {
                throw unavailable("Public model invocation belongs to another admitted operation.");
            }
            if (closed)
                throw unavailable("Public model operation is closed.");
        };
        const canonicalContext = (value) => {
            assertIdentity(value);
            return { ...value, ...execution, abortSignal: AbortSignal.any([execution.abortSignal, value.abortSignal]
                    .filter((signal) => !!signal)) };
        };
        const checkPrepared = (value) => {
            if (!preparedValues.has(value))
                throw unavailable("Public model preparation belongs to another operation.");
        };
        try {
            storage = await options.createStorage(context);
            if (typeof storage?.restore !== "function" || typeof storage.dispose !== "function"
                || typeof storage.transcript?.recordSessionMetadata !== "function"
                || typeof storage.transcript.queryCommitEntries !== "function"
                || typeof storage.transcript.queryInvocationAccounting !== "function") {
                throw unavailable("Public model operation requires native storage, metadata and original queries.");
            }
            const restored = await storage.restore();
            if (restored.entries.length || restored.diagnostics.some(item => item.severity === "error")) {
                throw unavailable("Public model admission requires a new empty native session.");
            }
            recorder = new AgentSessionEventRecorder(storage.transcript, { restoredEntries: restored.entries });
            const owner = recorder;
            const settlementPort = {
                record: async (value, accounting) => { assertIdentity(value); await owner.recordModelInvocationSettlement(value, accounting); },
                query: async (value) => { assertIdentity(value); return owner.queryModelInvocationSettlement(value); },
            };
            sink = await options.createObservationSink(context);
            if (typeof sink?.emit !== "function" || typeof sink.deliver !== "function" || typeof sink.flush !== "function") {
                throw unavailable("Public model operation requires a strict local consumer and flush.");
            }
            observation = new RuntimeObservation({ ...execution, requestId: admission.requestId }, sink);
            const ownedObservation = observation;
            const consumeAccounting = (accounting, value) => track("consumer", async () => {
                assertIdentity(value);
                const confirmed = await settlementPort.query(identity);
                if (confirmed.state !== "settled" || !sameModelInvocationAccounting(confirmed.accounting, accounting)) {
                    throw unavailable("Public model accounting is not confirmed by its original owner.");
                }
                consumption ??= ownedObservation.deliver("request", "model.public.completed", {
                    delivery: "process_local", durability: "unconfirmed", accounting: structuredClone(accounting),
                }, { ...ownedObservation.correlation, modelInvocationId: invocationId, logicalCallId: invocationId });
                await consumption;
            });
            await observation.run(async () => {
                releaseProducer = ownedObservation.retainProducer();
                execution.abortSignal.throwIfAborted();
                await commitTranscript(storage.transcript, `${rootId}:public-metadata`, metadata, () => storage.transcript.recordSessionMetadata(sessionId, rootId, metadata), {
                    sessionId, turnId: rootId, expectedEntries: [{ type: "session_metadata", metadata }],
                });
                execution.abortSignal.throwIfAborted();
                await commitTranscript(storage.transcript, `${rootId}:public-start`, identity, () => owner.startTurn(sessionId, rootId), { sessionId, turnId: rootId, expectedEntries: [{ type: "turn_started" }] });
                started = true;
                execution.abortSignal.throwIfAborted();
                delegate = await options.createModelPort({ ...context, settlementPort, consumeAccounting });
                if (typeof delegate?.prepare !== "function" || typeof delegate.stream !== "function"
                    || typeof delegate.settleInvocation !== "function" || typeof delegate.queryInvocationAccounting !== "function") {
                    throw unavailable("Public model operation requires plain prepare/stream/settlement/query capabilities.");
                }
                port = Object.freeze({
                    ...(delegate.preparedUsageModes ? { preparedUsageModes: delegate.preparedUsageModes } : {}),
                    validateSelection: delegate.validateSelection?.bind(delegate),
                    prepare: input => track("prepare", async () => {
                        if (!accepting)
                            throw unavailable("Public model operation no longer accepts preparation.");
                        const original = canonicalContext(input.context);
                        original.abortSignal?.throwIfAborted();
                        const prepared = await delegate.prepare({ ...input, context: original });
                        preparedValues.add(prepared);
                        return prepared;
                    }),
                    stream: input => {
                        checkPrepared(input.prepared);
                        const original = canonicalContext(input.context);
                        let stream;
                        stream = (async function* () {
                            if (!accepting)
                                throw unavailable("Public model operation no longer accepts streams.");
                            if (admission.operation !== "model_stream" || used.size)
                                throw unavailable("Public model operation permits one original stream only.");
                            original.abortSignal?.throwIfAborted();
                            used.add(input.prepared);
                            const iterator = delegate.stream({ ...input, context: original })[Symbol.asyncIterator]();
                            streams.add(stream);
                            let complete = false, streamThrew = false;
                            try {
                                while (true) {
                                    original.abortSignal?.throwIfAborted();
                                    const next = await iterator.next();
                                    if (next.done) {
                                        complete = true;
                                        break;
                                    }
                                    observeEvent(next.value);
                                    original.abortSignal?.throwIfAborted();
                                    yield next.value;
                                }
                            }
                            catch (error) {
                                streamThrew = true;
                                remember(error, "stream");
                                throw error;
                            }
                            finally {
                                try {
                                    if (!complete) {
                                        if (!streamThrew)
                                            streamClosed = true;
                                        controller.abort("public_model_stream_closed");
                                        let next = iterator.return ? await iterator.return() : await iterator.next();
                                        while (!next.done) {
                                            observeEvent(next.value);
                                            next = await iterator.next();
                                        }
                                    }
                                }
                                catch (error) {
                                    remember(error, "streamDrain");
                                    throw error;
                                }
                                finally {
                                    streams.delete(stream);
                                }
                            }
                        })();
                        return stream;
                    },
                    settleInvocation: input => {
                        checkPrepared(input.prepared);
                        const original = canonicalContext(input.context);
                        let settled = settlements.get(input.prepared);
                        if (!settled) {
                            settled = track("settlement", async () => {
                                if (streams.size)
                                    throw unavailable("Public model stream must drain before settlement.");
                                return delegate.settleInvocation({ ...input, context: original });
                            });
                            settlements.set(input.prepared, settled);
                        }
                        return settled;
                    },
                    queryInvocationAccounting: value => track("query", async () => { assertIdentity(value); return settlementPort.query(identity); }),
                    consumeAccounting,
                });
                accepting = true;
                try {
                    result = await run(Object.freeze({ execution, modelPort: port }));
                }
                finally {
                    accepting = false;
                }
            });
        }
        catch (error) {
            remember(error, "run");
        }
        accepting = false;
        const finalize = async () => {
            if (streams.size || failures.length)
                controller.abort(failures[0] ?? "public_model_operation_closed");
            for (const iterator of streams) {
                try {
                    let next = iterator.return ? await iterator.return() : await iterator.next();
                    while (!next.done) {
                        observeEvent(next.value);
                        next = await iterator.next();
                    }
                }
                catch (error) {
                    remember(error, "drain");
                }
            }
            while (pending.size)
                await Promise.allSettled([...pending]);
            for (const prepared of preparedValues) {
                try {
                    const accounting = await port.settleInvocation({ prepared, context: execution });
                    if (!accounting)
                        throw unavailable("Public model invocation accounting is unavailable.");
                    await port.consumeAccounting(accounting, execution);
                }
                catch (error) {
                    remember(error, "finalAccounting");
                }
            }
            if (admission.signal?.aborted) {
                try {
                    admission.signal.throwIfAborted();
                }
                catch (error) {
                    remember(error, "cancel");
                }
            }
            if (streamClosed && !failures.length)
                remember(controller.signal.reason, "cancel");
            if (started && recorder) {
                try {
                    const type = failures.length || streamFailed ? admission.signal?.aborted || streamClosed ? "aborted" : "error" : "success";
                    const terminal = { sessionId, turnId: rootId, type,
                        stopReason: type === "success" ? "completed" : type === "aborted" ? "aborted_streaming" : "model_error",
                        usage: {}, permissionDenials: [], turns: 0, startedAt, completedAt: now().toISOString() };
                    await recorder.completeTurn(terminal);
                }
                catch (error) {
                    remember(error, "terminal");
                }
            }
            try {
                releaseProducer?.();
            }
            catch (error) {
                remember(error, "producer");
            }
            try {
                await sink?.flush();
            }
            catch (error) {
                remember(error, "flush");
            }
            try {
                await storage?.dispose();
            }
            catch (error) {
                remember(error, "storageClose");
            }
            closed = true;
        };
        if (observation)
            await observation.run(finalize);
        else
            await finalize();
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1)
            throw new AggregateError(failures, "Public model operation failed.", { cause: failures[0] });
        return result;
    };
}
function unavailable(message) {
    return Object.assign(new Error(message), { code: "PUBLIC_MODEL_OPERATION_UNAVAILABLE" });
}
