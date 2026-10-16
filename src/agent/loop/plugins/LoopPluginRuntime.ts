import type { CanonicalMessage } from "../../../model/index.js";
import type { AgentEvent } from "../../protocol/events.js";
import { agentError } from "../../protocol/errors.js";
import type { AgentLoopInput, AgentStatusMessage } from "../AgentLoopInput.js";
import type { RecoveryOutcome } from "../recovery/types.js";
import type { TurnStopOutcome } from "../TurnStopOutcome.js";
import { persistCompactSnapshot, isFatalCompactionError } from "../compaction/compactionSupport.js";
import { assertJson } from "./config.js";
import { proceed, type PolicyFrame } from "./internal.js";
import type { LoopAction, LoopPlugin, LoopPluginInstance, LoopSnapshot, LoopEffect, LoopPluginState, LoopStage } from "./protocol.js";
import type { LoopServices } from "./services.js";
import { orderPlugins } from "./ordering.js";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { validateToolProjection, validateCompletedToolProjection } from "../../runtime/context/ContextStore.js";
import { commitLoopSteer } from "../../runtime/context/loopContext.js";
import { appendLoopContext, replaceLoopContext, persistLoopMessage, readLoopContext, commitContextCompaction } from "../../runtime/context/loopContext.js";
import { RuntimeObservation, observeGenerator } from "../../runtime/observation/RuntimeObservation.js";
import { LifecycleUnitEvents, type InternalLifecycleUnit, type LifecycleUnitDescriptor, type LifecycleUnitEvent, type LifecycleUnitEventHandler } from "./lifecycleUnits.js";

interface ResolvedUnit {
  descriptor: LifecycleUnitDescriptor;
  entry?: { id: string; plugin?: LoopPluginInstance };
  internal?: InternalLifecycleUnit;
}

export class LoopPluginRuntime {
  private readonly entries: Array<{ id: string; plugin?: LoopPluginInstance }> = [];
  private signal?: AbortSignal;
  private disposed = false;
  private finished = false;
  private retries = 0;
  private teardownDeadline?: number;
  private readonly units = new Map<LoopStage, ResolvedUnit[]>();
  private readonly unitEvents = new LifecycleUnitEvents();
  private runId = "";
  constructor(private readonly dependencies: {
    now(): Date;
    emitStatus(status: AgentStatusMessage): Promise<AgentEvent>;
    services: LoopServices;
    options: ReadonlyArray<{ id: string; options?: import("./protocol.js").JsonValue }>;
    sync?(frame: PolicyFrame): void;
    internalUnits?: readonly InternalLifecycleUnit[];
  }, private readonly definitions: readonly LoopPlugin[], private readonly restored: LoopPluginState = {},
    private readonly iteration?: { read(): number; advance(): void }) {}

  async initialize(input: AgentLoopInput, runId?: string): Promise<void> {
    this.units.clear();
    this.runId = input.execution?.identity?.runId ?? runId ?? randomUUID();
    this.signal = input.execution?.abortSignal;
    const ids = [...this.definitions.map(definition => definition.id), ...(this.dependencies.internalUnits ?? []).map(unit => unit.id)];
    if (new Set(ids).size !== ids.length) throw new LoopPluginError("Duplicate lifecycle unit or plugin identity");
    for (const definition of this.definitions) {
      if (this.signal?.aborted) return;
      if (definition.apiVersion !== 2) throw new LoopPluginError(`AgentLoop plugin ${definition.id} requires apiVersion 2`);
      const entry: { id: string; plugin?: LoopPluginInstance } = { id: definition.id };
      this.entries.push(entry);
      try {
        const creation = Promise.resolve(definition.create(Object.freeze({
          options: freeze(structuredClone(this.dependencies.options.find(p => p.id === entry.id)?.options ?? {})),
          signal: this.signal, state: this.restored[entry.id] && freeze(structuredClone(this.restored[entry.id])), services: this.dependencies.services,
        })));
        creation.then(plugin => {
          if (!entry.plugin && (this.disposed || this.signal?.aborted)) void bounded(Promise.resolve().then(() => plugin.dispose?.()), undefined, 1000).catch(error => this.warn(entry.id, "late dispose", error));
        }, () => {});
        entry.plugin = await abortable(creation, this.signal);
        if (!entry.plugin || typeof entry.plugin !== "object") throw new Error("create must return a plugin instance");
      } catch (cause) { throw new LoopPluginError(`AgentLoop plugin ${entry.id} failed during create`, { cause }); }
    }
    const resolved = new Map<LoopStage, ResolvedUnit[]>();
    const stages = new Set<LoopStage>([
      ...this.entries.flatMap(e => [...Object.keys(e.plugin?.hooks ?? {}), ...Object.keys(e.plugin?.order ?? {})]) as LoopStage[],
      ...(this.dependencies.internalUnits ?? []).map(unit => unit.stage),
    ]);
    for (const stage of stages) {
      const internal = (this.dependencies.internalUnits ?? []).filter(unit => unit.stage === stage);
      const candidates: Array<{ id: string; plugin?: LoopPluginInstance }> = [...this.entries,
        ...internal.map(unit => ({ id: unit.id, plugin: { order: { [stage]: { before: [...unit.before], after: [...unit.after ?? []] } } } }))];
      let ordered: typeof candidates;
      try { ordered = orderPlugins(candidates, stage); } catch (cause) { throw new LoopPluginError(String(cause), { cause }); }
      const units: ResolvedUnit[] = [];
      for (const entry of ordered) {
        const unit = internal.find(candidate => candidate.id === entry.id);
        if (!unit && !entry.plugin?.hooks?.[stage]) continue;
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
    if (new Set(unitIds).size !== unitIds.length) throw new LoopPluginError("Duplicate resolved lifecycle unit identity");
    for (const [stage, units] of resolved) this.units.set(stage, units);
  }

  describeUnits(): LifecycleUnitDescriptor[] {
    return structuredClone([...this.units.values()].flatMap(units => units.map(unit => unit.descriptor)));
  }

  subscribeUnitEvents(handler: LifecycleUnitEventHandler): () => void { return this.unitEvents.subscribe(handler); }

  async *dispatch(stage: LoopStage, frame: PolicyFrame): AsyncGenerator<AgentEvent, RecoveryOutcome, unknown> {
    const units = this.units.get(stage) ?? [];
    let skipReason: "retry" | "stop" | "failed" | "cancelled" | undefined;
    try {
      for (const unit of units) {
        const invocation = { ...identity(frame), runId: this.runId, unitId: unit.descriptor.id, stage, invocationId: randomUUID() };
        if (skipReason || this.signal?.aborted) {
          this.unitEvents.emit({ ...invocation, type: "skipped", durationMs: 0, reason: skipReason ?? "cancelled" });
          continue;
        }
        const startedAt = performance.now();
        let ended = false;
        const end = (event: LifecycleUnitEvent) => { ended = true; this.unitEvents.emit(event); };
        this.unitEvents.emit({ ...invocation, type: "started" });
        try {
          const generator = unit.internal ? this.executeInternal(unit.internal, frame) : this.executePlugin(unit.entry!, stage, frame);
          const observation = RuntimeObservation.current()?.child({ unitId: invocation.unitId, unitInvocationId: invocation.invocationId });
          const outcome = yield* (observation ? observeGenerator(observation, generator) : generator);
          if (this.signal?.aborted) {
            end({ ...invocation, type: "cancelled", durationMs: performance.now() - startedAt });
            skipReason = "cancelled";
          } else {
            end({ ...invocation, type: "completed", durationMs: performance.now() - startedAt, decision: outcome.type });
            if (outcome.type !== "proceed") skipReason = outcome.type;
          }
          if (outcome.type !== "proceed") {
            for (const remaining of units.slice(units.indexOf(unit) + 1)) {
              this.unitEvents.emit({ ...invocation, unitId: remaining.descriptor.id, invocationId: randomUUID(), type: "skipped", durationMs: 0, reason: skipReason! });
            }
            return outcome;
          }
        } catch (error) {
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
        } finally {
          if (!ended) end({ ...invocation, type: "cancelled", durationMs: performance.now() - startedAt });
        }
      }
      return proceed(frame);
    } finally { this.dependencies.sync?.(frame); }
  }

  private async *executeInternal(unit: InternalLifecycleUnit, frame: PolicyFrame): AsyncGenerator<AgentEvent, RecoveryOutcome, unknown> {
    const steer = frame.input.host?.steer;
    const stream = unit.execute(freeze(snapshot(frame)), Object.freeze({ steer: steer?.commitSteerMessage
      ? { ...steer, commitSteerMessage: (itemId: string, message: CanonicalMessage) => commitLoopSteer(frame.input, itemId, message) }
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
          yield { type: "steer_applied", ...identity(frame), itemId: next.value.itemId, message: next.value.message };
        } else {
          yield* this.applyEffect(unit.stage, frame, structuredClone(next.value));
          this.dependencies.sync?.(frame);
        }
      }
    } finally { await stream.return({}); }
  }

  private async *executePlugin(entry: { id: string; plugin?: LoopPluginInstance }, stage: LoopStage, frame: PolicyFrame): AsyncGenerator<AgentEvent, RecoveryOutcome, unknown> {
    const hook = entry.plugin!.hooks![stage]!;
    let action: LoopAction;
    let stream: AsyncGenerator<LoopEffect, LoopAction, unknown> | undefined;
    try {
      const returned = await abortable(Promise.resolve(hook(freeze(snapshot(frame)))), this.signal);
      if (returned && Symbol.asyncIterator in returned) {
        stream = returned as AsyncGenerator<LoopEffect, LoopAction, unknown>;
        while (true) {
          const next = await abortable(stream.next(), this.signal);
          if (this.signal?.aborted) return proceed(frame);
          if (next.done) { action = next.value; stream = undefined; break; }
          yield* this.applyEffect(stage, frame, structuredClone(next.value));
          this.dependencies.sync?.(frame);
          if (this.signal?.aborted) return proceed(frame);
        }
      } else action = returned as LoopAction;
    } catch (cause) {
      if (isFatalCompactionError(cause) || cause instanceof LoopPersistenceError) throw cause;
      throw new LoopPluginError(`AgentLoop plugin ${entry.id} failed at ${stage}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    } finally {
      if (stream) void bounded(stream.return({}), undefined, 1000).catch(error => this.warn(entry.id, "generator cleanup", error));
    }
    if (this.signal?.aborted) return proceed(frame);
    if (!action || typeof action !== "object" || (action.effects !== undefined && !Array.isArray(action.effects))) throw new LoopPluginError(`Invalid action from ${entry.id} at ${stage}`);
    const decision = action.decision;
    if (decision && !["proceed", "retry", "stop"].includes(decision.type)) throw new LoopPluginError(`Invalid decision from ${entry.id}`);
    if (["afterMessageCommit", "beforeModel", "afterModel", "requestConsumed"].includes(stage) && decision && decision.type !== "proceed") throw new LoopPluginError(`Control decisions are not allowed at ${stage}`);
    for (const effect of action.effects ?? []) {
      yield* this.applyEffect(stage, frame, structuredClone(effect));
      this.dependencies.sync?.(frame);
      if (this.signal?.aborted) return proceed(frame);
    }
    if (decision?.type === "stop") {
      const stopped = this.stageStop(stage, frame, decision.reason, decision.error !== false);
      if (decision.termination) stopped.termination = { ...decision.termination, finalMessage: stopped.finalMessage };
      if (decision.captureErrored !== undefined) stopped.captureErrored = decision.captureErrored;
      if (!decision.termination) yield await this.dependencies.emitStatus({ event: "plugin_stop", kind: decision.error === false ? "status" : "error", text: decision.reason, detail: { plugin: entry.id, stage } });
      return stopped;
    }
    if (decision?.type === "retry") {
      const limit = frame.input.policy?.maxTurns;
      if (limit && Math.max(this.iteration?.read() ?? 1, this.retries + 1) >= limit) return this.stageStop(stage, frame, `AgentLoop plugin retry limit reached (${limit}).`);
      this.retries++;
      if (decision.advance !== false) this.iteration?.advance();
      if (decision.notify !== false) yield { type: "turn_continued", ...identity(frame), reason: "model_error" };
      return { type: "retry", messages: frame.messages, finalMessage: frame.finalMessage };
    }
    return proceed(frame);
  }
  private async *applyEffect(stage: LoopStage, frame: PolicyFrame, effect: LoopEffect): AsyncGenerator<AgentEvent, void, unknown> {
    if (stage === "afterMessageCommit" && !["status", "event"].includes(effect.type)) throw new LoopPluginError(`State effects are not allowed at ${stage}`);
    if (stage === "beforeToolCommit" && !["status", "event", "toolResults"].includes(effect.type)) throw new LoopPluginError(`Context effects are not allowed at ${stage}`);
    switch (effect.type) {
      case "appendContext":
        validateToolProjection([...frame.messages, ...effect.messages]);
        frame.messages = appendLoopContext(frame.input, frame.messages, effect.messages, this.activeActor()); break;
      case "replaceContext":
        validateToolProjection(effect.messages);
        if (!isDeepStrictEqual(frame.messages, effect.messages)) frame.messages = replaceLoopContext(frame.input, effect.messages, this.activeActor(), effect.sources);
        break;
      case "finalMessage": frame.finalMessage = effect.message; break;
      case "structuredOutput": frame.structuredOutput = effect.value; break;
      case "commitMessage":
        validateToolProjection([...frame.messages, effect.message]);
        try { await persistLoopMessage(frame.input, effect.message); }
        catch (cause) { throw new LoopPersistenceError(cause instanceof Error ? cause.message : String(cause), { cause }); }
        frame.messages = appendLoopContext(frame.input, frame.messages, [effect.message], this.activeActor());
        if (effect.message.role === "assistant") frame.finalMessage = effect.message;
        this.dependencies.sync?.(frame);
        if (effect.message.role === "assistant") yield { type: "assistant_message", ...identity(frame), message: effect.message };
        break;
      case "compactResult":
        if (!["beforeRequest", "requestRouted", "modelError"].includes(stage)) throw new LoopPluginError(`compactResult is not allowed at ${stage}`);
        assertPaired(effect.compact.messages);
        frame.messages = await commitContextCompaction(frame.input, effect.compact.messages,
          operationId => persistCompactSnapshot(frame.input, effect.compact, operationId), this.activeActor());
        this.dependencies.sync?.(frame); break;
      case "compact":
        if (!["beforeRequest", "requestRouted", "modelError"].includes(stage)) throw new LoopPluginError(`compact is not allowed at ${stage}`);
        assertPaired(effect.messages);
        try { frame.messages = await commitContextCompaction(frame.input, effect.messages, async operationId => {
          const payload = { boundary: effect.boundary, messages: effect.messages };
          if (frame.input.host?.persistence?.commitCompaction) return frame.input.host.persistence.commitCompaction(payload, operationId);
          await frame.input.host?.persistence?.onCompactPersisted?.(payload);
        }, this.activeActor()); }
        catch (cause) { throw new LoopPersistenceError(cause instanceof Error ? cause.message : String(cause), { cause }); }
        if (frame.request) frame.request = { ...frame.request, messages: structuredClone(effect.messages) };
        this.dependencies.sync?.(frame); break;
      case "request":
        if (!["requestBuilt", "requestRouted", "instructionsLoaded"].includes(stage)) throw new LoopPluginError(`request is not allowed at ${stage}`);
        if (stage === "requestRouted" && (effect.request.provider !== frame.request?.provider || effect.request.model !== frame.request?.model)) throw new LoopPluginError("requestRouted plugin cannot change the prepared route.");
        assertPaired(effect.request.messages); frame.request = effect.request; break;
      case "toolResults":
        if (stage !== "beforeToolCommit") throw new LoopPluginError(`toolResults is not allowed at ${stage}`);
        if (effect.results.length !== frame.results?.length || effect.results.some((r, i) => r.toolCallId !== frame.results![i]!.toolCallId)) throw new LoopPluginError("Plugin toolResults must preserve result identities and order.");
        if (effect.results.some((r, i) => JSON.stringify(r.metadata?.lifecycle) !== JSON.stringify(frame.results![i]!.metadata?.lifecycle))) throw new LoopPluginError("Plugin toolResults cannot change lifecycle decisions.");
        if (effect.results.some((r, i) => {
          const original = frame.results![i]!;
          return original.type === "error" && ["permission_denied", "permission_required", "permission_cancelled"].includes(original.error.code)
            && (r.type !== "error" || r.error.code !== original.error.code);
        })) throw new LoopPluginError("Plugin toolResults cannot override permission decisions.");
        frame.results = effect.results; break;
      case "status": yield await this.dependencies.emitStatus(effect.status); break;
      case "event":
        if (["turn_completed", "turn_failed", "assistant_message", "tool_result", "tool_results_projected"].includes(effect.event.type)) throw new LoopPluginError("Plugin cannot emit commit or terminal events.");
        yield { ...effect.event, ...identity(frame) } as AgentEvent; break;
      default: throw new LoopPluginError("Unknown AgentLoop plugin effect.");
    }
  }
  consumePrompts(messages: CanonicalMessage[]) { return messages; }

  private activeActor(): string { return RuntimeObservation.current()?.correlation.unitId ?? "M07.effects"; }
  private stageStop(stage: LoopStage, frame: PolicyFrame, reason: string, failed = true): TurnStopOutcome {
    return this.stop((stage === "beforeMessageCommit" || stage === "beforeTools") && frame.toolCalls?.length ? { ...frame, finalMessage: undefined } : frame, reason, failed);
  }
  stop(frame: PolicyFrame, reason: string, failed = true): TurnStopOutcome {
    const error = failed ? agentError("agent_model_error", reason) : undefined;
    return { type: "stop", messages: frame.messages, finalMessage: frame.finalMessage,
      termination: { type: failed ? "error" : "success", stopReason: failed ? "model_error" : "completed", finalMessage: frame.finalMessage, completedAt: this.dependencies.now().toISOString(), includeStructuredOutput: true, ...(error ? { errors: [error] } : {}) }, captureErrored: failed, failure: error };
  }
  async observe(event: AgentEvent): Promise<void> {
    const deadline = Date.now() + 1000;
    for (const entry of this.entries) {
      if (this.signal?.aborted) return;
      try { await bounded(Promise.resolve().then(() => entry.plugin?.observe?.(freeze(structuredClone(event)))), this.signal, Math.max(0, deadline - Date.now())); }
      catch (error) { if (!this.signal?.aborted) this.warn(entry.id, "observe", error); }
    }
  }
  async finish(result: import("../../protocol/result.js").AgentTurnResult | undefined): Promise<void> {
    if (this.finished) return; this.finished = true; this.teardownDeadline = Date.now() + 1000;
    for (const entry of [...this.entries].reverse()) try {
      await bounded(Promise.resolve().then(() => entry.plugin?.finish?.(result && freeze(structuredClone(result)))), undefined, Math.max(0, this.teardownDeadline - Date.now()));
    } catch (error) { this.warn(entry.id, "finish", error); }
  }
  snapshot(): LoopPluginState {
    const state: LoopPluginState = {};
    for (const entry of this.entries) {
      const value = entry.plugin?.snapshot?.();
      if (value) { assertJson(value.value); if (!Number.isInteger(value.version) || value.version < 1) throw new LoopPluginError(`Invalid state version for ${entry.id}`); state[entry.id] = structuredClone(value); }
    }
    return state;
  }
  async dispose(): Promise<void> {
    if (this.disposed) return; this.disposed = true; this.teardownDeadline ??= Date.now() + 1000;
    for (const entry of [...this.entries].reverse()) try {
      await bounded(Promise.resolve().then(() => entry.plugin?.dispose?.()), undefined, Math.max(0, this.teardownDeadline - Date.now()));
    } catch (error) { this.warn(entry.id, "dispose", error); }
  }
  private warn(id: string, phase: string, error: unknown) { console.warn(`[agent-loop:${id}:${phase}]`, error); }
}
function identity(frame: PolicyFrame) { return { sessionId: frame.input.turn.sessionId, turnId: frame.input.turn.turnId }; }
function snapshot(frame: PolicyFrame): LoopSnapshot {
  const { host: _host, execution: _execution, ...input } = frame.input;
  return structuredClone({ ...identity(frame), input, context: readLoopContext(frame.input)?.snapshot(), messages: frame.messages, finalMessage: frame.finalMessage, request: frame.request,
    response: frame.assembled, calls: frame.toolCalls, results: frame.results, structuredOutput: frame.structuredOutput,
    prepared: frame.prepared, modelOutcome: frame.modelOutcome, error: frame.error, accounting: frame.accounting, runId: frame.input.execution?.identity?.runId, route: frame.decision, routedMaxOutputTokens: frame.routedMaxOutputTokens });
}
function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) { Object.freeze(value); for (const child of Object.values(value)) freeze(child); }
  return value;
}
export class LoopPluginError extends Error {}
class LoopPersistenceError extends Error {}
function assertPaired(messages: readonly CanonicalMessage[]) {
  try { validateCompletedToolProjection(messages); }
  catch (cause) { throw new LoopPluginError(cause instanceof Error ? cause.message : String(cause)); }
}
async function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) { void promise.catch(() => {}); throw new LoopPluginError("AgentLoop plugin cancelled"); }
  let abort!: () => void;
  const cancelled = new Promise<never>((_, reject) => { abort = () => reject(new LoopPluginError("AgentLoop plugin cancelled")); signal.addEventListener("abort", abort, { once: true }); });
  try { return await Promise.race([promise, cancelled]); } finally { signal.removeEventListener("abort", abort); }
}
async function bounded<T>(promise: Promise<T>, signal: AbortSignal | undefined, milliseconds: number): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new LoopPluginError("Plugin lifecycle deadline exceeded")), milliseconds); });
  try { return await abortable(Promise.race([promise, timeout]), signal); } finally { clearTimeout(timer); }
}
