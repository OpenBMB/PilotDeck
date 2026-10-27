import { assertPilotDeckToolResults } from "../../../tool/protocol/result.js";
import { agentError } from "../../protocol/errors.js";
import { persistCompactSnapshot, isFatalCompactionError } from "../compaction/compactionSupport.js";
import { assertJson } from "./config.js";
import { proceed } from "./internal.js";
import { orderPlugins } from "./ordering.js";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { validateToolProjection, validateCompletedToolProjection } from "../../runtime/context/ContextStore.js";
import { commitLoopSteer } from "../../runtime/context/loopContext.js";
import { appendLoopContext, replaceLoopContext, persistLoopMessage, readLoopContext, commitContextCompaction } from "../../runtime/context/loopContext.js";
import { RuntimeObservation, observeGenerator } from "../../runtime/observation/RuntimeObservation.js";
import { LifecycleUnitEvents } from "./lifecycleUnits.js";
import { isAgentLoopResultUnknownError } from "../../modules/transport/operationLedger.js";
import { bindPolicyCapabilities, isPolicyHandler } from "./builtin/policyPlugin.js";
import { logLoopCatch } from "../catchLogging.js";
import { bindHostLifecycleCall } from "./builtin/hostLifecycleBinding.js";
export class LoopPluginRuntime {
    dependencies;
    definitions;
    restored;
    iteration;
    entries = [];
    signal;
    initializationStarted = false;
    initialized = false;
    dispatching = false;
    disposed = false;
    finished = false;
    retries = 0;
    teardownDeadline;
    units = new Map();
    unitEvents = new LifecycleUnitEvents();
    runId = "";
    boundInput;
    boundTurn;
    constructor(dependencies, definitions, restored = {}, iteration) {
        this.dependencies = dependencies;
        this.definitions = definitions;
        this.restored = restored;
        this.iteration = iteration;
        this.restored = structuredClone(restored);
    }
    async initialize(input, runId) {
        if (this.disposed || this.finished)
            throw new LoopPluginError("AgentLoop plugin runtime is closed");
        if (this.initializationStarted)
            throw new LoopPluginError("AgentLoop plugin runtime can only initialize once");
        this.initializationStarted = true;
        this.boundInput = input;
        this.boundTurn = { ...identity({ input, messages: [] }), execution: input.execution };
        this.units.clear();
        this.runId = input.execution?.identity?.runId ?? runId ?? randomUUID();
        this.signal = input.execution?.abortSignal;
        const ids = [...this.definitions.map(definition => definition.id), ...(this.dependencies.internalUnits ?? []).map(unit => unit.id)];
        if (new Set(ids).size !== ids.length)
            throw new LoopPluginError("Duplicate lifecycle unit or plugin identity");
        for (const definition of this.definitions) {
            if (this.disposed || this.finished)
                throw new LoopPluginError("AgentLoop plugin runtime is closed");
            if (this.signal?.aborted)
                return;
            if (definition.apiVersion !== 2)
                throw new LoopPluginError(`AgentLoop plugin ${definition.id} requires apiVersion 2`);
            const entry = { id: definition.id };
            this.entries.push(entry);
            try {
                entry.state = preparePluginState(definition, this.restored[entry.id]);
                let released = false;
                const releaseLateInstance = (plugin) => {
                    if (released)
                        return;
                    released = true;
                    void bounded(Promise.resolve().then(() => plugin?.dispose?.()), undefined, 1000).catch(error => {
                        logLoopCatch("agent-loop:plugin-late-dispose", error, "warn", { pluginId: entry.id });
                    });
                };
                const creation = Promise.resolve(definition.create(Object.freeze({
                    options: freeze(structuredClone(this.dependencies.options.find(p => p.id === entry.id)?.options ?? {})),
                    signal: this.signal, state: entry.state && freeze(structuredClone(entry.state)), services: this.dependencies.services,
                }))).then(plugin => {
                    if (this.disposed || this.finished || this.signal?.aborted) {
                        releaseLateInstance(plugin);
                        throw new LoopPluginError("AgentLoop plugin runtime closed during create");
                    }
                    return plugin;
                });
                const plugin = await abortable(creation, this.signal);
                if (this.disposed || this.finished || this.signal?.aborted) {
                    releaseLateInstance(plugin);
                    throw new LoopPluginError("AgentLoop plugin runtime closed during create");
                }
                if (!plugin || typeof plugin !== "object")
                    throw new Error("create must return a plugin instance");
                entry.plugin = plugin;
            }
            catch (cause) {
                logLoopCatch("agent-loop:plugin-create", cause, "error", { pluginId: entry.id });
                throw new LoopPluginError(`AgentLoop plugin ${entry.id} failed during create`, { cause });
            }
        }
        const resolved = new Map();
        const stages = new Set([
            ...this.entries.flatMap(e => [...Object.keys(e.plugin?.hooks ?? {}), ...Object.keys(e.plugin?.order ?? {})]),
            ...(this.dependencies.internalUnits ?? []).map(unit => unit.stage),
        ]);
        for (const stage of stages) {
            const internal = (this.dependencies.internalUnits ?? []).filter(unit => unit.stage === stage);
            const candidates = [...this.entries,
                ...internal.map(unit => ({ id: unit.id, plugin: { order: { [stage]: { before: [...unit.before], after: [...unit.after ?? []] } } } }))];
            let ordered;
            try {
                ordered = orderPlugins(candidates, stage);
            }
            catch (cause) {
                logLoopCatch("agent-loop:plugin-order", cause, "error", { stage });
                throw new LoopPluginError(String(cause), { cause });
            }
            const units = [];
            for (const entry of ordered) {
                const unit = internal.find(candidate => candidate.id === entry.id);
                if (!unit && !entry.plugin?.hooks?.[stage])
                    continue;
                const order = entry.plugin?.order?.[stage];
                units.push({
                    descriptor: { id: unit?.id ?? `${entry.id}.${stage}`, scope: "iteration", stage, execution: "awaited",
                        owner: unit?.owner ?? entry.id, before: [...order?.before ?? []], after: [...order?.after ?? []], order: units.length + 1 },
                    ...(unit ? { internal: unit } : { entry }),
                });
            }
            resolved.set(stage, units);
        }
        const unitIds = [...resolved.values()].flatMap(units => units.map(unit => unit.descriptor.id));
        if (new Set(unitIds).size !== unitIds.length)
            throw new LoopPluginError("Duplicate resolved lifecycle unit identity");
        for (const [stage, units] of resolved)
            this.units.set(stage, units);
        this.initialized = true;
    }
    describeUnits() {
        return structuredClone([...this.units.values()].flatMap(units => units.map(unit => unit.descriptor)));
    }
    subscribeUnitEvents(handler) { return this.unitEvents.subscribe(handler); }
    async *dispatch(stage, frame) {
        if (this.disposed || this.finished)
            throw new LoopPluginError("AgentLoop plugin runtime is closed");
        if (!this.initialized)
            throw new LoopPluginError("AgentLoop plugin runtime is not initialized");
        if (frame.input !== this.boundInput || frame.input.turn.sessionId !== this.boundTurn?.sessionId
            || frame.input.turn.turnId !== this.boundTurn.turnId || frame.input.execution !== this.boundTurn.execution) {
            throw new LoopPluginError("AgentLoop plugin runtime cannot reuse a different turn binding");
        }
        if (this.dispatching)
            throw new LoopPluginError("AgentLoop plugin runtime cannot dispatch concurrently");
        this.dispatching = true;
        const units = this.units.get(stage) ?? [];
        let skipReason;
        try {
            for (const unit of units) {
                const invocation = { ...identity(frame), runId: this.runId, unitId: unit.descriptor.id, stage, invocationId: randomUUID() };
                if (skipReason || this.signal?.aborted || this.disposed || this.finished) {
                    this.unitEvents.emit({ ...invocation, type: "skipped", durationMs: 0, reason: skipReason ?? "cancelled" });
                    continue;
                }
                const startedAt = performance.now();
                let ended = false;
                const end = (event) => { ended = true; this.unitEvents.emit(event); };
                this.unitEvents.emit({ ...invocation, type: "started" });
                try {
                    const generator = unit.internal ? this.executeInternal(unit.internal, frame) : this.executePlugin(unit.entry, stage, frame);
                    const observation = RuntimeObservation.current()?.child({ unitId: invocation.unitId, unitInvocationId: invocation.invocationId });
                    const outcome = yield* (observation ? observeGenerator(observation, generator) : generator);
                    if (this.signal?.aborted) {
                        end({ ...invocation, type: "cancelled", durationMs: performance.now() - startedAt });
                        skipReason = "cancelled";
                    }
                    else {
                        end({ ...invocation, type: "completed", durationMs: performance.now() - startedAt, decision: outcome.type });
                        if (outcome.type !== "proceed")
                            skipReason = outcome.type;
                    }
                    if (outcome.type !== "proceed") {
                        for (const remaining of units.slice(units.indexOf(unit) + 1)) {
                            this.unitEvents.emit({ ...invocation, unitId: remaining.descriptor.id, invocationId: randomUUID(), type: "skipped", durationMs: 0, reason: skipReason });
                        }
                        return outcome;
                    }
                }
                catch (error) {
                    logLoopCatch("agent-loop:plugin-dispatch", error, "error", { ...identity(frame), stage, unitId: unit.descriptor.id });
                    end(this.signal?.aborted && !unit.internal
                        ? { ...invocation, type: "cancelled", durationMs: performance.now() - startedAt }
                        : { ...invocation, type: "failed", durationMs: performance.now() - startedAt, error: error instanceof Error ? error.message : String(error) });
                    for (const remaining of units.slice(units.indexOf(unit) + 1)) {
                        this.unitEvents.emit({ ...invocation, unitId: remaining.descriptor.id, invocationId: randomUUID(), type: "skipped", durationMs: 0, reason: this.signal?.aborted ? "cancelled" : "failed" });
                    }
                    if (unit.internal?.policy.failure !== "propagate" && error instanceof LoopPluginError) {
                        return this.signal?.aborted ? proceed(frame) : this.stageStop(stage, frame, error.message);
                    }
                    throw error;
                }
                finally {
                    if (!ended)
                        end({ ...invocation, type: "cancelled", durationMs: performance.now() - startedAt });
                }
            }
            return proceed(frame);
        }
        finally {
            this.dispatching = false;
            this.dependencies.sync?.(frame);
        }
    }
    async *executeInternal(unit, frame) {
        const steer = frame.input.host?.steer;
        const stream = unit.execute(freeze(snapshot(frame)), Object.freeze({ steer: steer?.commitSteerMessage
                ? { ...steer, commitSteerMessage: (itemId, message) => commitLoopSteer(frame.input, itemId, message) }
                : steer }));
        try {
            while (true) {
                // A durable commit must settle and be projected even if cancellation arrives during I/O.
                const next = await stream.next();
                if (next.done) {
                    if (next.value.decision?.type === "retry" && unit.policy.retry === "internal") {
                        this.iteration?.advance();
                        yield { type: "turn_continued", ...identity(frame), reason: next.value.decision.reason };
                        return { type: "retry", messages: frame.messages, finalMessage: frame.finalMessage };
                    }
                    return proceed(frame);
                }
                if (next.value.type === "committedSteer") {
                    frame.messages = appendLoopContext(frame.input, frame.messages, [next.value.message], unit.id);
                    this.dependencies.sync?.(frame);
                    frame.input.host?.steer?.onSteerApplied?.(next.value.itemId, next.value.message);
                    yield { type: "steer_applied", ...identity(frame), itemId: next.value.itemId, message: next.value.message };
                }
                else {
                    yield* this.applyEffect(unit.stage, frame, structuredClone(next.value));
                    this.dependencies.sync?.(frame);
                }
            }
        }
        finally {
            let next = await stream.return({});
            while (!next.done)
                next = await stream.next();
        }
    }
    async *executePlugin(entry, stage, frame) {
        const hook = entry.plugin.hooks[stage];
        let action;
        let stream;
        let releaseHostCall;
        let expectedRevision;
        try {
            const view = freeze(snapshot(frame));
            expectedRevision = view.context?.revision;
            if (isPolicyHandler(hook))
                bindPolicyCapabilities(view, frame);
            releaseHostCall = bindHostLifecycleCall(hook, stage, view, frame.input, this);
            const returned = await abortable(Promise.resolve(hook(view)), this.signal);
            if (returned && Symbol.asyncIterator in returned) {
                stream = returned;
                let feedback;
                while (true) {
                    const next = await abortable(stream.next(feedback), this.signal);
                    if (this.signal?.aborted || this.disposed || this.finished)
                        return proceed(frame);
                    if (next.done) {
                        action = next.value;
                        stream = undefined;
                        break;
                    }
                    if (!isPolicyHandler(hook))
                        this.validateStageEffect(stage, next.value);
                    const beforeRevision = readLoopContext(frame.input)?.snapshot().revision;
                    yield* this.applyEffect(stage, frame, structuredClone(next.value), expectedRevision);
                    this.dependencies.sync?.(frame);
                    feedback = freeze(snapshot(frame));
                    if (["appendContext", "replaceContext", "commitMessage", "compact", "compactResult"].includes(next.value.type)
                        && beforeRevision === expectedRevision && feedback.context?.revision !== beforeRevision)
                        expectedRevision = feedback.context?.revision;
                    if (this.signal?.aborted || this.disposed || this.finished)
                        return proceed(frame);
                }
            }
            else
                action = returned;
        }
        catch (cause) {
            logLoopCatch("agent-loop:plugin-execute", cause, "error", { ...identity(frame), stage, pluginId: entry.id });
            if (isAgentLoopResultUnknownError(cause) || isFatalCompactionError(cause) || cause instanceof LoopPersistenceError)
                throw cause;
            throw new LoopPluginError(`AgentLoop plugin ${entry.id} failed at ${stage}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
        }
        finally {
            releaseHostCall?.();
            if (stream) {
                const pending = stream;
                const cleanup = (async () => {
                    let next = await pending.return({});
                    while (!next.done)
                        next = await pending.next();
                })();
                if (isPolicyHandler(hook))
                    await cleanup;
                else
                    await bounded(cleanup, undefined, 1000).catch(error => {
                        logLoopCatch("agent-loop:plugin-generator-cleanup", error, "warn", { pluginId: entry.id, stage });
                        RuntimeObservation.current()?.record("diagnostic", "plugin.cleanup-incomplete", { pluginId: entry.id,
                            error: error instanceof Error ? error.message : String(error), drained: false });
                    });
            }
        }
        if (this.signal?.aborted || this.disposed || this.finished)
            return proceed(frame);
        if (!action || typeof action !== "object" || (action.effects !== undefined && !Array.isArray(action.effects)))
            throw new LoopPluginError(`Invalid action from ${entry.id} at ${stage}`);
        const decision = action.decision;
        if (decision && !["proceed", "retry", "stop"].includes(decision.type))
            throw new LoopPluginError(`Invalid decision from ${entry.id}`);
        if (["afterMessageCommit", "beforeModel", "afterModel", "requestConsumed"].includes(stage) && decision && decision.type !== "proceed")
            throw new LoopPluginError(`Control decisions are not allowed at ${stage}`);
        if (!isPolicyHandler(hook))
            for (const effect of action.effects ?? [])
                this.validateStageEffect(stage, effect);
        for (const effect of action.effects ?? []) {
            const beforeRevision = readLoopContext(frame.input)?.snapshot().revision;
            yield* this.applyEffect(stage, frame, structuredClone(effect), expectedRevision);
            this.dependencies.sync?.(frame);
            const afterRevision = readLoopContext(frame.input)?.snapshot().revision;
            if (["appendContext", "replaceContext", "commitMessage", "compact", "compactResult"].includes(effect.type)
                && beforeRevision === expectedRevision && afterRevision !== beforeRevision)
                expectedRevision = afterRevision;
            if (this.signal?.aborted || this.disposed || this.finished)
                return proceed(frame);
        }
        if (decision?.type === "stop") {
            const stopped = this.stageStop(stage, frame, decision.reason, decision.error !== false);
            if (decision.termination)
                stopped.termination = { ...decision.termination, finalMessage: stopped.finalMessage };
            if (decision.captureErrored !== undefined)
                stopped.captureErrored = decision.captureErrored;
            if (!decision.termination)
                yield await this.dependencies.emitStatus({ event: "plugin_stop", kind: decision.error === false ? "status" : "error", text: decision.reason, detail: { plugin: entry.id, stage } });
            return stopped;
        }
        if (decision?.type === "retry") {
            const limit = frame.input.policy?.maxTurns;
            if (limit && Math.max(this.iteration?.read() ?? 1, this.retries + 1) >= limit)
                return this.stageStop(stage, frame, `AgentLoop plugin retry limit reached (${limit}).`);
            this.retries++;
            if (decision.advance !== false)
                this.iteration?.advance();
            if (decision.notify !== false)
                yield { type: "turn_continued", ...identity(frame), reason: "model_error" };
            return { type: "retry", messages: frame.messages, finalMessage: frame.finalMessage };
        }
        return proceed(frame);
    }
    validateStageEffect(stage, effect) {
        if (!effect || typeof effect !== "object")
            throw new LoopPluginError(`Invalid effect at ${stage}`);
        const allowed = stage === "afterMessageCommit" ? ["status", "event"]
            : stage === "beforeToolCommit" ? ["status", "event", "toolResults"]
                : ["finalMessage", "structuredOutput", "compactResult", "status", "event",
                    ...(!["requestBuilt", "requestRouted"].includes(stage) ? ["appendContext", "replaceContext", "commitMessage"] : []),
                    ...(["requestBuilt", "requestRouted"].includes(stage) ? ["request"] : []),
                    ...(["beforeRequest", "requestRouted"].includes(stage) ? ["compact"] : [])];
        if (!allowed.includes(effect.type))
            throw new LoopPluginError(`${effect.type} is not allowed at ${stage}`);
    }
    async *applyEffect(stage, frame, effect, expectedRevision) {
        if (stage === "afterMessageCommit" && !["status", "event"].includes(effect.type))
            throw new LoopPluginError(`State effects are not allowed at ${stage}`);
        if (stage === "beforeToolCommit" && !["status", "event", "toolResults"].includes(effect.type))
            throw new LoopPluginError(`Context effects are not allowed at ${stage}`);
        if ((effect.type === "compact" || effect.type === "compactResult") && expectedRevision !== undefined
            && readLoopContext(frame.input)?.snapshot().revision !== expectedRevision) {
            throw new LoopPluginError("Compaction candidate Context revision is stale");
        }
        switch (effect.type) {
            case "appendContext":
                validateToolProjection([...frame.messages, ...effect.messages]);
                frame.messages = appendLoopContext(frame.input, frame.messages, effect.messages, this.activeActor());
                break;
            case "replaceContext":
                validateToolProjection(effect.messages);
                if (!isDeepStrictEqual(frame.messages, effect.messages))
                    frame.messages = replaceLoopContext(frame.input, effect.messages, this.activeActor(), effect.sources);
                break;
            case "finalMessage":
                frame.finalMessage = effect.message;
                break;
            case "structuredOutput":
                frame.structuredOutput = effect.value;
                break;
            case "commitMessage":
                validateToolProjection([...frame.messages, effect.message]);
                try {
                    await persistLoopMessage(frame.input, effect.message);
                }
                catch (cause) {
                    logLoopCatch("agent-loop:plugin-commit-message", cause, "error", { ...identity(frame), stage });
                    if (isAgentLoopResultUnknownError(cause))
                        throw cause;
                    throw new LoopPersistenceError(cause instanceof Error ? cause.message : String(cause), { cause });
                }
                frame.messages = appendLoopContext(frame.input, frame.messages, [effect.message], this.activeActor());
                const saved = frame.messages[frame.messages.length - 1];
                if (saved.role === "assistant")
                    frame.finalMessage = saved;
                this.dependencies.sync?.(frame);
                if (saved.role === "assistant")
                    yield { type: "assistant_message", ...identity(frame), message: saved };
                break;
            case "compactResult":
                if (!["beforeRequest", "requestRouted", "modelError"].includes(stage))
                    throw new LoopPluginError(`compactResult is not allowed at ${stage}`);
                assertPaired(effect.compact.messages);
                frame.messages = await commitContextCompaction(frame.input, effect.compact.messages, (operationId, messages) => persistCompactSnapshot(frame.input, { ...effect.compact, messages }, operationId), this.activeActor());
                this.dependencies.sync?.(frame);
                break;
            case "compact":
                if (!["beforeRequest", "requestRouted", "modelError"].includes(stage))
                    throw new LoopPluginError(`compact is not allowed at ${stage}`);
                assertPaired(effect.messages);
                try {
                    frame.messages = await commitContextCompaction(frame.input, effect.messages, async (operationId, messages) => {
                        const payload = { boundary: structuredClone(effect.boundary), messages };
                        if (frame.input.host?.persistence?.commitCompaction)
                            return frame.input.host.persistence.commitCompaction(payload, operationId);
                        await frame.input.host?.persistence?.onCompactPersisted?.(payload);
                    }, this.activeActor());
                }
                catch (cause) {
                    logLoopCatch("agent-loop:plugin-commit-compaction", cause, "error", { ...identity(frame), stage });
                    if (isAgentLoopResultUnknownError(cause))
                        throw cause;
                    throw new LoopPersistenceError(cause instanceof Error ? cause.message : String(cause), { cause });
                }
                if (frame.request)
                    frame.request = { ...frame.request, messages: structuredClone(frame.messages) };
                this.dependencies.sync?.(frame);
                break;
            case "request":
                if (!["requestBuilt", "requestRouted", "instructionsLoaded"].includes(stage))
                    throw new LoopPluginError(`request is not allowed at ${stage}`);
                if (stage === "requestRouted" && (effect.request.provider !== frame.request?.provider || effect.request.model !== frame.request?.model))
                    throw new LoopPluginError("requestRouted plugin cannot change the prepared route.");
                assertPaired(effect.request.messages);
                frame.request = effect.request;
                break;
            case "toolResults":
                if (stage !== "beforeToolCommit")
                    throw new LoopPluginError(`toolResults is not allowed at ${stage}`);
                try {
                    assertPilotDeckToolResults(effect.results, (frame.results ?? []).map(result => ({ id: result.toolCallId })));
                }
                catch (cause) {
                    throw new LoopPluginError("Invalid plugin toolResults payload; results must preserve result identities and order.", { cause });
                }
                if (effect.results.length !== frame.results?.length || effect.results.some((r, i) => r.toolCallId !== frame.results[i].toolCallId))
                    throw new LoopPluginError("Plugin toolResults must preserve result identities and order.");
                if (effect.results.some((r, i) => JSON.stringify(r.metadata?.lifecycle) !== JSON.stringify(frame.results[i].metadata?.lifecycle)))
                    throw new LoopPluginError("Plugin toolResults cannot change lifecycle decisions.");
                if (effect.results.some((r, i) => {
                    const original = frame.results[i];
                    return original.type === "error" && ["permission_denied", "permission_required", "permission_cancelled"].includes(original.error.code)
                        && (r.type !== "error" || r.error.code !== original.error.code);
                }))
                    throw new LoopPluginError("Plugin toolResults cannot override permission decisions.");
                frame.results = effect.results;
                break;
            case "status":
                yield await this.dependencies.emitStatus(effect.status);
                break;
            case "event":
                if (["turn_completed", "turn_failed", "assistant_message", "tool_result", "tool_results_projected"].includes(effect.event.type))
                    throw new LoopPluginError("Plugin cannot emit commit or terminal events.");
                yield { ...effect.event, ...identity(frame) };
                break;
            default: throw new LoopPluginError("Unknown AgentLoop plugin effect.");
        }
    }
    consumePrompts(messages) { return messages; }
    activeActor() { return RuntimeObservation.current()?.correlation.unitId ?? "M07.effects"; }
    stageStop(stage, frame, reason, failed = true) {
        return this.stop((stage === "beforeMessageCommit" || stage === "beforeTools") && frame.toolCalls?.length ? { ...frame, finalMessage: undefined } : frame, reason, failed);
    }
    stop(frame, reason, failed = true) {
        const error = failed ? agentError("agent_model_error", reason) : undefined;
        return { type: "stop", messages: frame.messages, finalMessage: frame.finalMessage,
            termination: { type: failed ? "error" : "success", stopReason: failed ? "model_error" : "completed", finalMessage: frame.finalMessage, completedAt: this.dependencies.now().toISOString(), includeStructuredOutput: true, ...(error ? { errors: [error] } : {}) }, captureErrored: failed, failure: error };
    }
    async observe(event) {
        const deadline = Date.now() + 1000;
        for (const entry of this.entries) {
            if (this.signal?.aborted)
                return;
            try {
                await bounded(Promise.resolve().then(() => entry.plugin?.observe?.(freeze(structuredClone(event)))), this.signal, Math.max(0, deadline - Date.now()));
            }
            catch (error) {
                logLoopCatch("agent-loop:plugin-observe", error, this.signal?.aborted ? "debug" : "warn", { pluginId: entry.id });
            }
        }
    }
    async finish(result) {
        if (this.finished)
            return;
        this.finished = true;
        this.teardownDeadline = Date.now() + 1000;
        for (const entry of [...this.entries].reverse())
            try {
                await bounded(Promise.resolve().then(() => entry.plugin?.finish?.(result && freeze(structuredClone(result)))), undefined, Math.max(0, this.teardownDeadline - Date.now()));
            }
            catch (error) {
                logLoopCatch("agent-loop:plugin-finish", error, "warn", { pluginId: entry.id });
            }
    }
    snapshot() {
        if (!this.initialized || this.signal?.aborted)
            return structuredClone(this.restored);
        const state = structuredClone(this.restored);
        for (const entry of this.entries) {
            const value = entry.plugin?.snapshot?.();
            const candidate = value ?? entry.state;
            if (candidate) {
                validatePluginState(candidate, entry.id);
                const version = this.definitions.find(definition => definition.id === entry.id)?.state?.version;
                if (version !== undefined && candidate.version !== version)
                    throw new LoopPluginError(`Invalid state version for ${entry.id}`);
                state[entry.id] = structuredClone(candidate);
            }
        }
        return state;
    }
    async dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.teardownDeadline ??= Date.now() + 1000;
        for (const entry of [...this.entries].reverse())
            try {
                await bounded(Promise.resolve().then(() => entry.plugin?.dispose?.()), undefined, Math.max(0, this.teardownDeadline - Date.now()));
            }
            catch (error) {
                logLoopCatch("agent-loop:plugin-dispose", error, "warn", { pluginId: entry.id });
            }
    }
}
function preparePluginState(definition, restored) {
    const schema = definition.state;
    if (schema && (!Number.isSafeInteger(schema.version) || schema.version < 1))
        throw new LoopPluginError(`Invalid state version for ${definition.id}`);
    if (restored === undefined)
        return undefined;
    validatePluginState(restored, definition.id);
    const state = structuredClone(restored);
    if (!schema || state.version === schema.version)
        return state;
    if (state.version !== schema.version - 1 || !schema.migrate) {
        throw new LoopPluginError(`Unsupported state version for ${definition.id}: ${state.version}`);
    }
    const migrated = schema.migrate(freeze(state));
    validatePluginState(migrated, definition.id);
    if (migrated.version !== schema.version)
        throw new LoopPluginError(`Migration returned an invalid state version for ${definition.id}`);
    return structuredClone(migrated);
}
function validatePluginState(state, id) {
    assertJson(state);
    if (!state || Array.isArray(state) || !Number.isSafeInteger(state.version) || state.version < 1 || !("value" in state)) {
        throw new LoopPluginError(`Invalid state version for ${id}`);
    }
}
function identity(frame) { return { sessionId: frame.input.turn.sessionId, turnId: frame.input.turn.turnId }; }
function snapshot(frame) {
    const { host: _host, execution: _execution, ...input } = frame.input;
    return structuredClone({ ...identity(frame), input, context: readLoopContext(frame.input)?.snapshot(), messages: frame.messages, finalMessage: frame.finalMessage, request: frame.request,
        response: frame.assembled, calls: frame.toolCalls, results: frame.results, structuredOutput: frame.structuredOutput,
        prepared: frame.prepared, modelOutcome: frame.modelOutcome, error: frame.error, accounting: frame.accounting, runId: frame.input.execution?.identity?.runId, route: frame.decision, routedMaxOutputTokens: frame.routedMaxOutputTokens });
}
function freeze(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const child of Object.values(value))
            freeze(child);
    }
    return value;
}
export class LoopPluginError extends Error {
}
class LoopPersistenceError extends Error {
}
function assertPaired(messages) {
    try {
        validateCompletedToolProjection(messages);
    }
    catch (cause) {
        logLoopCatch("agent-loop:plugin-pair-validation", cause, "error");
        throw new LoopPluginError(cause instanceof Error ? cause.message : String(cause));
    }
}
async function abortable(promise, signal) {
    if (!signal)
        return promise;
    if (signal.aborted) {
        void promise.catch((error) => logLoopCatch("agent-loop:plugin-cancelled-promise", error, "debug"));
        throw new LoopPluginError("AgentLoop plugin cancelled");
    }
    let abort;
    const cancelled = new Promise((_, reject) => { abort = () => reject(new LoopPluginError("AgentLoop plugin cancelled")); signal.addEventListener("abort", abort, { once: true }); });
    try {
        return await Promise.race([promise, cancelled]);
    }
    finally {
        signal.removeEventListener("abort", abort);
    }
}
async function bounded(promise, signal, milliseconds) {
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new LoopPluginError("Plugin lifecycle deadline exceeded")), milliseconds); });
    try {
        return await abortable(Promise.race([promise, timeout]), signal);
    }
    finally {
        clearTimeout(timer);
    }
}
