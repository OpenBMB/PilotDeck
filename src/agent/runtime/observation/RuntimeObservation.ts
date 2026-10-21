import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { LifecycleUnitEvent } from "../../lifecycle/lifecycleUnits.js";
import type { EntityChange } from "./EntityTracking.js";

export interface RuntimeCorrelation {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly projectId?: string;
  readonly workspaceId?: string;
  readonly actorId?: string;
  readonly sessionId?: string;
  readonly turnId?: string;
  readonly runId?: string;
  readonly operationId?: string;
  readonly parentOperationId?: string;
  readonly requestId?: string;
  readonly requestDomain?: "module" | "provider";
  readonly attempt?: number;
  readonly unitId?: string;
  readonly unitInvocationId?: string;
  readonly modelInvocationId?: string;
  readonly logicalCallId?: string;
  readonly contextId?: string;
  readonly contextRevision?: number;
}

export interface RuntimeRecord {
  readonly schemaVersion: 1;
  readonly eventId: string;
  readonly producerId: string;
  readonly producerSequence: number;
  readonly timestamp: string;
  readonly kind: "lifecycle" | "mutation" | "commit" | "diagnostic" | "request";
  readonly name: string;
  readonly correlation: RuntimeCorrelation;
  readonly data: Readonly<Record<string, unknown>>;
}

export function isRuntimeRecord(value: unknown): value is RuntimeRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<RuntimeRecord>;
  const id = (item: unknown) => typeof item === "string" && item.length > 0;
  return record.schemaVersion === 1 && id(record.eventId) && id(record.producerId)
    && Number.isSafeInteger(record.producerSequence) && Number(record.producerSequence) > 0
    && typeof record.timestamp === "string" && Number.isFinite(Date.parse(record.timestamp))
    && id(record.name) && ["lifecycle", "mutation", "commit", "diagnostic", "request"].includes(String(record.kind))
    && !!record.data && typeof record.data === "object" && !Array.isArray(record.data)
    && !!record.correlation && id(record.correlation.traceId) && id(record.correlation.spanId);
}

export interface RuntimeObservationSink {
  emit(record: RuntimeRecord): void;
  /** Strict local acceptance used by auxiliary observation consumers. */
  deliver?(record: RuntimeRecord): void | Promise<void>;
  flush?(): Promise<void>;
}

export interface RuntimeLogger {
  log(level: "debug" | "info" | "warn" | "error", name: string, fields?: Readonly<Record<string, unknown>>): void;
}

export interface RuntimeSpan {
  readonly correlation: RuntimeCorrelation;
  end(outcome: "completed" | "failed" | "cancelled" | "unknown"): void;
}

const processProducerId = `runtime-${process.pid}-${randomUUID()}`;
const scopes = new AsyncLocalStorage<RuntimeObservation>();

/** Observations are copies; failure here never changes the owner's business result. */
export class RuntimeObservation {
  readonly correlation: RuntimeCorrelation;
  private readonly unitSpans = new Map<string, string>();
  private readonly seenUnitEvents = new Set<string>();

  retainProducer(): () => void {
    if (this.producer.owners++ === 0) this.record("lifecycle", "producer.started");
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (--this.producer.owners === 0) {
        this.record("lifecycle", "producer.ended", { droppedRecords: this.droppedRecords });
        void this.flush();
      }
    };
  }

  constructor(correlation: Partial<RuntimeCorrelation> = {}, private readonly sink?: RuntimeObservationSink,
    private readonly producer = { id: `${processProducerId}-${randomUUID()}`, sequence: 0, lostRecords: 0, owners: 0 }) {
    this.correlation = Object.freeze({ ...correlation, traceId: correlation.traceId ?? randomUUID(), spanId: correlation.spanId ?? randomUUID() });
  }

  static current(): RuntimeObservation | undefined { return scopes.getStore(); }

  get droppedRecords(): number { return this.producer.lostRecords; }

  /** Capability only; this does not probe delivery or establish durability. */
  hasDeliveryConsumer(): boolean { return typeof this.sink?.deliver === "function"; }

  run<T>(callback: () => T): T { return scopes.run(this, callback); }

  child(fields: Partial<Omit<RuntimeCorrelation, "traceId" | "spanId" | "parentSpanId">> = {}): RuntimeObservation {
    return new RuntimeObservation({ ...this.correlation, ...fields, ...this.trustedScope(),
      spanId: randomUUID(), parentSpanId: this.correlation.spanId }, this.sink, this.producer);
  }

  remote(correlation: RuntimeCorrelation, fields: Partial<RuntimeCorrelation> = {}): RuntimeObservation {
    return new RuntimeObservation({ ...correlation, ...fields, ...this.trustedScope(),
      parentSpanId: correlation.spanId, spanId: randomUUID() }, this.sink, this.producer);
  }

  private trustedScope(): Pick<RuntimeCorrelation, "projectId" | "workspaceId" | "actorId"> {
    return { projectId: this.correlation.projectId, workspaceId: this.correlation.workspaceId, actorId: this.correlation.actorId };
  }

  record(kind: RuntimeRecord["kind"], name: string, data: Readonly<Record<string, unknown>> = {}, correlation = this.correlation): void {
    try {
      this.sink?.emit(this.createRecord(kind, name, data, correlation));
    } catch (error) { this.producer.lostRecords++; reportObservationFailure("record", error); }
  }

  /**
   * Deliver one observation through a sink's strict local acceptance path.
   * This intentionally does not call `record`, which remains best effort.
   */
  async deliver(kind: RuntimeRecord["kind"], name: string,
    data: Readonly<Record<string, unknown>>, correlation = this.correlation): Promise<void> {
    const deliver = this.sink?.deliver;
    if (typeof deliver !== "function") {
      throw Object.assign(new Error("Runtime observation requires a local delivery consumer."), {
        code: "AUXILIARY_ACCOUNTING_CONSUMER_UNAVAILABLE",
      });
    }
    await deliver.call(this.sink, this.createRecord(kind, name, data, correlation));
  }

  accept(record: RuntimeRecord): void {
    try { this.sink?.emit(structuredClone(record)); }
    catch (error) { this.producer.lostRecords++; reportObservationFailure("accept", error); }
  }

  logger(): RuntimeLogger {
    return { log: (level, name, fields = {}) => this.record("diagnostic", name, { level, fields }) };
  }

  span(name: string, fields: Partial<RuntimeCorrelation> = {}): RuntimeSpan {
    const child = this.child(fields);
    const started = performance.now();
    child.record("lifecycle", `${name}.started`);
    let ended = false;
    return {
      correlation: child.correlation,
      end: outcome => {
        if (ended) return;
        ended = true;
        child.record("lifecycle", `${name}.${outcome}`, { durationMs: performance.now() - started });
      },
    };
  }

  lifecycle(event: LifecycleUnitEvent): void {
    const key = `${event.invocationId}:${event.type}`;
    if (this.seenUnitEvents.has(key)) return;
    this.seenUnitEvents.add(key);
    const spanId = this.unitSpans.get(event.invocationId) ?? randomUUID();
    if (event.type === "started") this.unitSpans.set(event.invocationId, spanId);
    else this.unitSpans.delete(event.invocationId);
    const entityChange: EntityChange = {
      entity: { type: "host.unit.invocation", id: event.invocationId, owner: "host", scope: "session" },
      related: [{ type: "host.unit", id: event.unitId, owner: "host", scope: "session" }],
      action: event.type,
      phase: event.type === "started" ? "started" : event.type === "completed" ? "confirmed" : "failed",
      ...(event.type === "cancelled" || event.type === "failed" ? { reason: event.type }
        : event.type === "skipped" ? { reason: event.reason } : {}),
    };
    this.record("lifecycle", `unit.${event.type}`, { ...event, entityChange }, {
      ...this.correlation, sessionId: event.sessionId, turnId: event.turnId, runId: event.runId,
      parentSpanId: this.correlation.spanId, spanId, unitId: event.unitId, unitInvocationId: event.invocationId,
    });
  }

  async flush(): Promise<void> {
    try { await this.sink?.flush?.(); }
    catch (error) { this.producer.lostRecords++; reportObservationFailure("flush", error); }
  }

  private createRecord(kind: RuntimeRecord["kind"], name: string,
    data: Readonly<Record<string, unknown>>, correlation: RuntimeCorrelation): RuntimeRecord {
    return Object.freeze({
      schemaVersion: 1, eventId: randomUUID(), producerId: this.producer.id,
      producerSequence: ++this.producer.sequence, timestamp: new Date().toISOString(), kind, name,
      correlation: Object.freeze({ ...correlation }), data: structuredClone(data),
    });
  }
}

function reportObservationFailure(operation: string, error: unknown): void {
  try { process.stderr.write(`[runtime-observation:${operation}] level=warn diagnostic failed thrownType=${typeof error}\n`); }
  catch { /* stderr is unavailable; never recurse through the logger. */ }
}

/** Bind each generator step, including return/throw cleanup, to the owning scope. */
export async function* observeGenerator<T, R>(observation: RuntimeObservation,
  generator: AsyncGenerator<T, R, unknown>): AsyncGenerator<T, R, unknown> {
  let done = false;
  try {
    while (true) {
      const next = await observation.run(() => generator.next());
      if (next.done) { done = true; return next.value; }
      yield next.value;
    }
  } finally {
    if (!done) {
      let next = await observation.run(() => generator.return(undefined as never));
      // A finally block can yield before its remaining cleanup has drained.
      while (!next.done) next = await observation.run(() => generator.next());
    }
  }
}
