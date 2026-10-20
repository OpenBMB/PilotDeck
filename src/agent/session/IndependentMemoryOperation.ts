import { randomUUID } from "node:crypto";
import type { IndependentMemoryScope, WithIndependentMemoryOperation } from "../../context/memory/MemoryResolver.js";
import type { ModelInvocationSettlementPort } from "../../model/protocol/accounting.js";
import type { AgentProjectSessionStorage } from "../../session/storage/ProjectSessionStorage.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { sameModelInvocationAccounting } from "../../session/events/ModelInvocationSettlement.js";
import type { ModelInvokerPort } from "../modules/protocol.js";
import { createAuxiliaryAccountingConsumer } from "../modules/llm/auxiliaryInvocationAccounting.js";
import { commitTranscript } from "../runtime/context/CommitReceipt.js";
import { RuntimeObservation, type RuntimeObservationSink } from "../runtime/observation/RuntimeObservation.js";
import { AgentSessionEventRecorder } from "./AgentSessionEventRecorder.js";
import { createSessionMemoryModelBinding, createSessionMemoryModelCall } from "./SessionMemoryModelBinding.js";
import type { AgentTurnResult } from "../protocol/result.js";

export type IndependentMemoryOperationStorage = Pick<AgentProjectSessionStorage, "transcript" | "restore" | "dispose">;
export type IndependentMemoryObservationSink = RuntimeObservationSink & Required<Pick<RuntimeObservationSink, "deliver" | "flush">>;
export type IndependentMemoryOperationContext = Readonly<{
  projectRoot: string;
  reason: string;
  execution: IndependentMemoryScope["execution"];
}>;

/** Factories must capture one leased project generation; this function never resolves a project. */
export type IndependentMemoryOperationOptions = {
  projectRoot: string;
  createStorage(input: IndependentMemoryOperationContext): IndependentMemoryOperationStorage | Promise<IndependentMemoryOperationStorage>;
  createObservationSink(input: IndependentMemoryOperationContext): IndependentMemoryObservationSink | Promise<IndependentMemoryObservationSink>;
  createModelPort(input: IndependentMemoryOperationContext & {
    settlementPort: ModelInvocationSettlementPort;
    consumeAccounting: NonNullable<ModelInvokerPort["consumeAccounting"]>;
  }): ModelInvokerPort | Promise<ModelInvokerPort>;
  uuid?: () => string;
  now?: () => Date;
};

export function createIndependentMemoryOperation(options: IndependentMemoryOperationOptions): WithIndependentMemoryOperation {
  const uuid = options.uuid ?? randomUUID;
  const now = options.now ?? (() => new Date());
  return async (input, run) => {
    if (input.projectRoot !== options.projectRoot) throw unavailable("Memory operation belongs to a different project generation.");
    input.signal?.throwIfAborted();
    const sessionId = uuid();
    const rootId = uuid();
    if (![sessionId, rootId].every(value => typeof value === "string" && value.trim())) {
      throw unavailable("Memory operation requires unique host session and execution identities.");
    }
    const execution = Object.freeze({ sessionId, turnId: rootId, runId: rootId, operationId: rootId, abortSignal: input.signal });
    const context: IndependentMemoryOperationContext = Object.freeze({ projectRoot: options.projectRoot, reason: input.reason, execution });
    const binding = createSessionMemoryModelBinding();
    const failures: unknown[] = [];
    const remember = (error: unknown, phase: string) => {
      logCaughtError(`IndependentMemoryOperation.${phase}`, error, execution);
      if (!failures.includes(error)) failures.push(error);
    };
    let storage: IndependentMemoryOperationStorage | undefined;
    let sink: IndependentMemoryObservationSink | undefined;
    let observation: RuntimeObservation | undefined;
    let releaseProducer: (() => void) | undefined;
    let recorder: AgentSessionEventRecorder | undefined;
    let started = false;
    let accepting = false;
    let result: unknown;
    const admittedCalls = new Set<Promise<string>>();
    const startedAt = now().toISOString();
    try {
      storage = await options.createStorage(context);
      if (typeof storage?.restore !== "function" || typeof storage.dispose !== "function"
        || typeof storage.transcript?.queryInvocationAccounting !== "function"
        || typeof storage.transcript.queryCommitEntries !== "function") {
        throw unavailable("Memory operation requires the original native storage writer and settlement query.");
      }
      const restored = await storage.restore();
      if (restored.entries.length || restored.diagnostics.some(diagnostic => diagnostic.severity === "error")) {
        throw unavailable("Independent memory admission requires a new session; existing work is never replayed.");
      }
      recorder = new AgentSessionEventRecorder(storage.transcript, { restoredEntries: restored.entries });
      const owner = recorder;
      const assertIdentity = (identity: { sessionId: string; turnId: string; runId: string; operationId: string }) => {
        if (identity.sessionId !== sessionId || identity.turnId !== rootId || identity.runId !== rootId || identity.operationId !== rootId) {
          throw unavailable("Memory invocation does not belong to its admitted operation.");
        }
      };
      const settlementPort: ModelInvocationSettlementPort = {
        record: async (identity, accounting) => { assertIdentity(identity); await owner.recordModelInvocationSettlement(identity, accounting); },
        query: async identity => { assertIdentity(identity); return owner.queryModelInvocationSettlement(identity); },
      };
      sink = await options.createObservationSink(context);
      if (typeof sink?.emit !== "function" || typeof sink.deliver !== "function" || typeof sink.flush !== "function") {
        throw unavailable("Memory operation requires a strict local observation sink.");
      }
      observation = new RuntimeObservation(execution, sink);
      const ownedObservation = observation;
      const deliverAccounting = createAuxiliaryAccountingConsumer(() => ownedObservation);
      const consumeAccounting: NonNullable<ModelInvokerPort["consumeAccounting"]> = async (accounting, callContext) => {
        const identity = { sessionId: callContext.sessionId!, turnId: callContext.turnId!, runId: callContext.runId!,
          operationId: callContext.operationId!, invocationId: callContext.invocationId! };
        const settled = await settlementPort.query(identity);
        if (settled.state !== "settled" || !sameModelInvocationAccounting(settled.accounting, accounting)) {
          throw unavailable("Memory accounting is not confirmed by its original settlement owner.");
        }
        await deliverAccounting(accounting, callContext);
      };
      const port = await options.createModelPort({ ...context, settlementPort, consumeAccounting });
      if (typeof port?.prepare !== "function" || typeof port.stream !== "function"
        || typeof port.settleInvocation !== "function" || typeof port.queryInvocationAccounting !== "function") {
        throw unavailable("Memory operation requires a plain model port with native settlement and query.");
      }
      binding.bind({ modelPort: port, consumeAccounting });
      const call = createSessionMemoryModelCall(binding);
      const scope: IndependentMemoryScope = Object.freeze({ execution, modelCall: modelInput => {
        const pending = (async () => {
          try {
            if (!accepting) throw unavailable("Memory operation no longer accepts model calls.");
            assertIdentity(modelInput.execution as typeof execution);
            input.signal?.throwIfAborted();
            const abortSignal = AbortSignal.any([input.signal, modelInput.execution.abortSignal]
              .filter((signal): signal is AbortSignal => signal !== undefined));
            return await call({ ...modelInput, execution: { ...modelInput.execution, ...execution, abortSignal } });
          } catch (error) { remember(error, "modelCall"); throw error; }
        })();
        admittedCalls.add(pending);
        void pending.then(() => admittedCalls.delete(pending), () => admittedCalls.delete(pending));
        return pending;
      } });
      await observation.run(async () => {
        releaseProducer = ownedObservation.retainProducer();
        input.signal?.throwIfAborted();
        await commitTranscript(storage!.transcript, `${rootId}:memory-start`, { sessionId, turnId: rootId },
          () => owner.startTurn(sessionId, rootId), {
            sessionId, turnId: rootId, expectedEntries: [{ type: "turn_started" }],
          });
        started = true;
        input.signal?.throwIfAborted();
        accepting = true;
        try { result = await run(scope); }
        finally { accepting = false; }
      });
    } catch (error) { remember(error, "run"); }
    accepting = false;
    const finalize = async () => {
      if (!failures.length && !input.signal?.aborted) await Promise.allSettled([...admittedCalls]);
      try { await binding.dispose(); }
      catch (error) { remember(error, "drain"); }
      await Promise.allSettled([...admittedCalls]);
      if (input.signal?.aborted) {
        try { input.signal.throwIfAborted(); }
        catch (error) { remember(error, "cancel"); }
      }
      if (started && recorder) {
        try {
          const type = failures.length ? input.signal?.aborted ? "aborted" : "error" : "success";
          const terminal: AgentTurnResult = {
            sessionId, turnId: rootId, type, stopReason: type === "success" ? "completed" : type === "aborted" ? "aborted_streaming" : "model_error",
            usage: {}, permissionDenials: [], turns: 0, startedAt, completedAt: now().toISOString(),
          };
          await recorder.completeTurn(terminal);
        }
        catch (error) { remember(error, "terminal"); }
      }
      try { releaseProducer?.(); }
      catch (error) { remember(error, "producer"); }
      // RuntimeObservation.flush is best effort; await the original sink directly to retain flush failures.
      try { await sink?.flush(); }
      catch (error) { remember(error, "observationFlush"); }
      try { await storage?.dispose(); }
      catch (error) { remember(error, "storageDispose"); }
    };
    if (observation) await observation.run(finalize);
    else await finalize();
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, "Independent memory operation failed.", { cause: failures[0] });
    return result as Awaited<ReturnType<typeof run>>;
  };
}
function unavailable(message: string): Error {
  return Object.assign(new Error(message), { code: "INDEPENDENT_MEMORY_UNAVAILABLE" });
}
