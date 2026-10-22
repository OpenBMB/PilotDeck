import { randomUUID } from "node:crypto";
import { validatePortAssembly } from "../../composition/portAssembly.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { prepareLiveA2ASend, appendA2ASendObservation, prepareLiveA2ACancel, appendA2ACancelObservation,
  prepareLiveA2AFollowup, appendA2AFollowupObservation,
  type A2AConfirmedFact, type A2AFactRef, type A2ACancelTargetSource, type A2AFollowupTargetSource } from "../../session/events/A2AObservation.js";
import type { AgentTranscriptWriter } from "../../session/transcript/TranscriptWriter.js";
import type { CommitReceipt } from "../../agent/runtime/context/CommitReceipt.js";
import { logCaughtError } from "../../composition/catchLogging.js";
import { isA2AFirstSendRequest, isA2AFollowupRequest, mapA2AMessage, mapA2ATaskArtifacts, type A2ATaskContent } from "./A2AContentMapper.js";
export { isA2AFirstSendRequest, isA2AFollowupRequest } from "./A2AContentMapper.js";

export type LocalIdentity = Readonly<{ projectKey: string; sessionId: string; turnId: string; operationId: string }>;
export type FrozenBinding = Readonly<{ bindingId: string; generation: number; projectKey: string; sessionId: string;
  endpoint: string; cardUrl: string; protocolVersion: "1.0"; protocolBinding: "JSONRPC" }>;
export type CallScope = Readonly<{ call: LocalIdentity; operations: readonly ("card" | "query" | "send" | "cancel" | "followup")[] }>;
export type Credentials = Readonly<{ kind: "anonymous" } | { kind: "headers"; headers: Readonly<Record<string, string>> }>;
export type TaskState = "TASK_STATE_SUBMITTED" | "TASK_STATE_WORKING" | "TASK_STATE_COMPLETED" | "TASK_STATE_FAILED"
  | "TASK_STATE_CANCELED" | "TASK_STATE_INPUT_REQUIRED" | "TASK_STATE_REJECTED" | "TASK_STATE_AUTH_REQUIRED";
export type TaskConfirmation = Readonly<{ remote: Readonly<{ taskId: string; contextId?: string }>;
  state: TaskState; source: "task_query"; observedAt: string }>;
export type RemoteTarget = Readonly<{ originSend: LocalIdentity; binding: FrozenBinding;
  remote: Readonly<{ taskId: string; contextId?: string }> }>;
export type CallInput = Readonly<{ call: LocalIdentity; operationDeadline: string; signal?: AbortSignal }>;
export type CallFailure = Readonly<{ reason: "scope_mismatch" | "binding_mismatch" | "task_unknown" | "unavailable"
  | "auth_required" | "deadline" | "aborted" | "transport" | "http" | "protocol" | "capacity";
  cause?: unknown; httpStatus?: number; rpcCode?: number }>;
export type LocalRelease = Readonly<{ kind: "released" } | { kind: "unknown"; cause: unknown }>;
export type CardSnapshot = Readonly<{ binding: FrozenBinding; card: Readonly<Record<string, unknown>> }>;
export type TaskSnapshot = Readonly<{ id: string; contextId?: string; state: TaskState;
  task: Readonly<Record<string, unknown>>; content: A2ATaskContent }>;
export type CardOutcome = Readonly<{ call: LocalIdentity; binding: FrozenBinding; localRelease: LocalRelease;
  result: { kind: "available"; snapshot: CardSnapshot } | { kind: "unavailable"; failure: CallFailure } }>;
export type QueryOutcome = Readonly<{ call: LocalIdentity; observation: Readonly<{ target: RemoteTarget;
  current: { kind: "known"; state: TaskState } | { kind: "unknown"; failure: CallFailure };
  lastConfirmation?: TaskConfirmation; taskContent?: A2ATaskContent }>;
  result: { kind: "terminal" | "nonterminal"; snapshot: TaskSnapshot } | { kind: "unknown"; failure: CallFailure };
  localRelease: LocalRelease }>;

export type FirstSendRequest = Readonly<{
  message: Readonly<{ messageId: string; role: "ROLE_USER"; parts: readonly Readonly<Record<string, unknown>>[] }>;
  configuration: Readonly<{ acceptedOutputModes: readonly string[]; historyLength: number; returnImmediately: true }>;
}>;
export type FirstSendObservation = Readonly<{
  originSend: LocalIdentity; binding: FrozenBinding; requestMessageId: string;
  taskContent?: A2ATaskContent;
  current: Readonly<{ kind: "task"; remote: Readonly<{ taskId: string; contextId?: string }>;
    state: TaskState; source: "send_response"; observedAt: string }>
    | Readonly<{ kind: "message"; remote: Readonly<{ messageId: string; contextId: string }>;
      source: "send_response"; observedAt: string }>
    | Readonly<{ kind: "unknown"; failure: CallFailure }>;
}>;
export type FirstSendOutcome = Readonly<{
  call: LocalIdentity; dispatch: "not_sent" | "attempted"; observation: FirstSendObservation;
  result: Readonly<{ kind: "terminal" | "nonterminal"; snapshot: TaskSnapshot }>
    | Readonly<{ kind: "message"; snapshot: Readonly<{ messageId: string; contextId: string; message: Readonly<Record<string, unknown>> }> }>
    | Readonly<{ kind: "unknown"; failure: CallFailure }>;
  localRelease: LocalRelease;
  observationPersistence: Readonly<{ kind: "confirmed"; receipt: CommitReceipt; fact: A2AFactRef }>
    | Readonly<{ kind: "unknown"; reason: "append_unconfirmed" }>;
}>;
export type CancelTaskRequest = Readonly<{ id: string }>;
export type CancelTaskConfirmation = Readonly<{ remote: Readonly<{ taskId: string; contextId?: string }>;
  state: TaskState; source: "send_response" | "task_query" | "cancel_response"; observedAt: string }>;
export type CancelTaskFailure = Omit<CallFailure, "reason"> & Readonly<{ reason: CallFailure["reason"] | "not_cancelable" }>;
export type CancelTaskObservation = Readonly<{ target: RemoteTarget;
  current: Readonly<{ kind: "known"; state: TaskState }> | Readonly<{ kind: "unknown"; failure: CancelTaskFailure }>;
  lastConfirmation?: CancelTaskConfirmation; taskContent?: A2ATaskContent }>;
export type CancelTaskOutcome = Readonly<{ call: LocalIdentity; dispatch: "not_sent" | "attempted";
  result: Readonly<{ kind: "canceled" | "terminal" | "nonterminal"; snapshot: TaskSnapshot }>
    | Readonly<{ kind: "unknown"; failure: CancelTaskFailure }>;
  observation: CancelTaskObservation; localRelease: LocalRelease;
  observationPersistence: FirstSendOutcome["observationPersistence"] }>;
export type FollowupRequest = Readonly<{
  message: Readonly<{ messageId: string; role: "ROLE_USER"; taskId: string; contextId?: string;
    parts: readonly Readonly<Record<string, unknown>>[] }>;
  configuration: FirstSendRequest["configuration"];
}>;
export type FollowupConfirmation = Readonly<{ remote: Readonly<{ taskId: string; contextId?: string }>;
  state: TaskState; source: "send_response" | "task_query"; observedAt: string }>;
export type FollowupObservation = Readonly<{ target: RemoteTarget; requestMessageId: string;
  current: Readonly<{ kind: "task"; remote: Readonly<{ taskId: string; contextId?: string }>;
    state: TaskState; source: "send_response"; observedAt: string }>
    | Readonly<{ kind: "message"; remote: Readonly<{ messageId: string; taskId: string; contextId: string }>;
      source: "send_response"; observedAt: string }>
    | Readonly<{ kind: "unknown"; failure: CallFailure }>;
  lastConfirmation?: FollowupConfirmation; taskContent?: A2ATaskContent }>;
export type FollowupOutcome = Readonly<{ call: LocalIdentity; dispatch: "not_sent" | "attempted";
  result: Readonly<{ kind: "terminal" | "nonterminal"; snapshot: TaskSnapshot }>
    | Readonly<{ kind: "message"; snapshot: Readonly<{ messageId: string; taskId: string; contextId: string;
      message: Readonly<Record<string, unknown>> }> }>
    | Readonly<{ kind: "unknown"; failure: CallFailure }>;
  observation: FollowupObservation; localRelease: LocalRelease;
  observationPersistence: FirstSendOutcome["observationPersistence"] }>;

const identityKeys = ["projectKey", "sessionId", "turnId", "operationId"] as const;
const bindingKeys = ["bindingId", "generation", "projectKey", "sessionId", "endpoint", "cardUrl", "protocolVersion", "protocolBinding"] as const;
const states: readonly string[] = ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_COMPLETED", "TASK_STATE_FAILED",
  "TASK_STATE_CANCELED", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_REJECTED", "TASK_STATE_AUTH_REQUIRED"];
const terminal = new Set(["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"]);
function record(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === "object" && !Array.isArray(value); }
function exact(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return record(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
function nonempty(value: unknown): value is string { return typeof value === "string" && Boolean(value.trim()); }
function identity(value: unknown): value is LocalIdentity { return record(value) && identityKeys.every(key => nonempty(value[key])); }
function freeze<T>(value: T): T {
  if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
function copy<T>(value: T): T { return freeze(structuredClone(value)); }
function taskContent(task: Record<string, unknown>): A2ATaskContent {
  const mapped = mapA2ATaskArtifacts(task);
  if (!mapped.ok) throw new Error("A2A task content lacks a validated task identity");
  return mapped.value;
}
function url(value: string): string {
  const parsed = new URL(value);
  if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.hash
    || parsed.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)) throw new Error("Unsupported A2A host URL");
  return parsed.href;
}
class Failure extends Error {
  constructor(readonly detail: CallFailure) { super(`A2A ${detail.reason}`); }
}
type IOResult = { value?: unknown; failure?: CallFailure; localRelease: LocalRelease; attempted?: boolean };
type Pending = { controller: AbortController; task: Promise<IOResult> };

/** Host-only, one-shot A2A 1.0 ProtoJSON primitives. The host owns target provenance. */
export class A2AClientAdapter {
  private readonly binding: FrozenBinding;
  private readonly scope: CallScope;
  private readonly headers: Readonly<Record<string, string>>;
  private readonly fetchImpl: typeof fetch;
  private readonly pending = new Set<Pending>();
  private closed = false;
  private disposal?: Promise<void>;

  constructor(options: { binding: FrozenBinding; scope: CallScope; credentials: Credentials; fetchImpl?: typeof fetch }) {
    const b = options.binding;
    if (!identity(options.scope.call) || !nonempty(b.bindingId) || !nonempty(b.projectKey) || !nonempty(b.sessionId)
      || !Number.isSafeInteger(b.generation) || b.generation < 0 || b.protocolVersion !== "1.0" || b.protocolBinding !== "JSONRPC"
      || b.projectKey !== options.scope.call.projectKey || b.sessionId !== options.scope.call.sessionId
      || !Array.isArray(options.scope.operations) || !options.scope.operations.length
      || options.scope.operations.some(action => !["card", "query", "send", "cancel", "followup"].includes(action))) throw new Error("Invalid A2A host binding/scope");
    const endpoint = url(b.endpoint); const cardUrl = url(b.cardUrl);
    if (new URL(endpoint).origin !== new URL(cardUrl).origin) throw new Error("A2A card must use the bound origin");
    this.binding = copy({ ...b, endpoint, cardUrl }); this.scope = copy(options.scope);
    if (options.credentials.kind !== "anonymous" && options.credentials.kind !== "headers") throw new Error("Missing A2A host credentials profile");
    const headers = options.credentials.kind === "headers" ? options.credentials.headers : {};
    if (!record(headers) || Object.values(headers).some(value => typeof value !== "string")) throw new Error("Invalid host credential headers");
    // Protocol headers cannot be overridden by credential/header casing variants.
    const checked = new Headers(headers);
    for (const name of ["content-type", "accept", "a2a-version", "host"]) checked.delete(name);
    this.headers = Object.freeze(Object.fromEntries(checked)); this.fetchImpl = options.fetchImpl ?? fetch;
    validatePortAssembly({ contract: "A2AClientAdapter", version: "1", implementationId: "A2AClientAdapter",
      owner: "A2AClientAdapter", scope: { kind: "session", id: b.sessionId }, port: this,
      methods: ["readCard", "query", "prepareFirstSend", "prepareCancelTask", "prepareFollowup", "dispose"], entities: ["a2a.operation"],
      gaps: "A2A 1.0 JSONRPC subset; task facts are original session transcript, remote response is observation only.",
      lifecycle: { activate: "Validate frozen host binding and credentials before request.", ready: "Each call checks allowed action and remaining deadline.",
        stopAccepting: "dispose seals new requests.", drain: "Await original pending HTTP requests and body cleanup.", dispose: "Abort pending local requests and await completion.", rollback: "No replay after uncertain dispatch; admitted native facts remain original owner." } });
  }

  private admission(input: CallInput, action: "card" | "query" | "send" | "cancel" | "followup"): CallFailure | undefined {
    if (!identity(input.call) || identityKeys.some(key => input.call[key] !== this.scope.call[key]) || !this.scope.operations.includes(action)) return { reason: "scope_mismatch" };
    if (this.closed) return { reason: "unavailable" };
    if (input.signal?.aborted) return { reason: "aborted" };
    const deadline = Date.parse(input.operationDeadline);
    if (!/^\d{4}-\d\d-\d\dT/.test(input.operationDeadline) || !Number.isFinite(deadline) || deadline <= Date.now()) return { reason: "deadline" };
    if (this.pending.size >= 8) return { reason: "capacity" };
    return undefined;
  }

  async prepareFirstSend(input: CallInput & { writer: AgentTranscriptWriter; request: FirstSendRequest }): Promise<Readonly<{
    admission: A2AConfirmedFact; execute: () => Promise<FirstSendOutcome>;
  }>> {
    // Capture all host inputs before the persistence await; execute accepts no replacements.
    const captured = { call: copy(input.call), operationDeadline: input.operationDeadline, signal: input.signal };
    if (!isA2AFirstSendRequest(input.request)) throw new Error("Unsupported first A2A send request");
    const request = copy(input.request); const writer = input.writer;
    if (!isA2AFirstSendRequest(request)) throw new Error("Unsupported first A2A send request");
    const denied = this.admission(captured, "send");
    if (denied) throw new Failure(denied);
    const prepared = await prepareLiveA2ASend(writer, { call: captured.call, originSend: captured.call, binding: this.binding, request }, admission => {
      let execution: Promise<FirstSendOutcome> | undefined;
      return () => {
        execution ??= Promise.resolve().then(async () => {
          const send = await this.sendOnce(captured, request);
          let observationPersistence: FirstSendOutcome["observationPersistence"];
          try {
            const saved = await appendA2ASendObservation(writer, { admission: admission.fact, call: captured.call, observation: send.observation });
            observationPersistence = { kind: "confirmed", receipt: saved.receipt, fact: saved.fact };
          } catch (cause) {
            logCaughtError("a2a.send.observation_unconfirmed", cause, "warn", captured.call);
            observationPersistence = { kind: "unknown", reason: "append_unconfirmed" };
          }
          return copy({ ...send, observationPersistence });
        });
        return execution;
      };
    });
    return Object.freeze({ admission: prepared.admission, execute: prepared.live });
  }

  async prepareCancelTask(input: CallInput & { writer: AgentTranscriptWriter; target: RemoteTarget;
    targetSource: A2ACancelTargetSource; previousConfirmation?: CancelTaskConfirmation }): Promise<Readonly<{
      admission: A2AConfirmedFact; execute: () => Promise<CancelTaskOutcome>;
    }>> {
    const captured = { call: copy(input.call), operationDeadline: input.operationDeadline, signal: input.signal };
    const target = copy(input.target); const targetSource = copy(input.targetSource); const writer = input.writer;
    const previousConfirmation = input.previousConfirmation === undefined ? undefined : copy(input.previousConfirmation);
    const denied = this.admission(captured, "cancel"); if (denied) throw new Failure(denied);
    if (!record(target?.binding) || bindingKeys.some(key => target.binding[key] !== this.binding[key])
      || !identity(target.originSend) || target.originSend.projectKey !== captured.call.projectKey
      || target.originSend.sessionId !== captured.call.sessionId || !nonempty(target.remote?.taskId)
      || target.remote.contextId !== undefined && !nonempty(target.remote.contextId)) throw new Failure({ reason: "binding_mismatch" });
    const prepared = await prepareLiveA2ACancel(writer, { call: captured.call, target, targetSource,
      request: { id: target.remote.taskId }, ...(previousConfirmation === undefined ? {} : { previousConfirmation }) }, admission => {
      let execution: Promise<CancelTaskOutcome> | undefined;
      return () => {
        execution ??= Promise.resolve().then(async () => {
          const cancel = await this.cancelOnce(captured, target, previousConfirmation);
          let observationPersistence: CancelTaskOutcome["observationPersistence"];
          try {
            const saved = await appendA2ACancelObservation(writer, { admission: admission.fact, call: captured.call, observation: cancel.observation });
            observationPersistence = { kind: "confirmed", receipt: saved.receipt, fact: saved.fact };
          } catch (cause) {
            logCaughtError("a2a.cancel.observation_unconfirmed", cause, "warn", captured.call);
            observationPersistence = { kind: "unknown", reason: "append_unconfirmed" };
          }
          return copy({ ...cancel, observationPersistence });
        });
        return execution;
      };
    });
    return Object.freeze({ admission: prepared.admission, execute: prepared.live });
  }

  async prepareFollowup(input: CallInput & { writer: AgentTranscriptWriter; target: RemoteTarget;
    targetSource: A2AFollowupTargetSource; request: FollowupRequest; previousConfirmation?: FollowupConfirmation }): Promise<Readonly<{
      admission: A2AConfirmedFact; execute: () => Promise<FollowupOutcome>;
    }>> {
    const captured = { call: copy(input.call), operationDeadline: input.operationDeadline, signal: input.signal };
    const target = copy(input.target); const targetSource = copy(input.targetSource); const request = copy(input.request);
    const writer = input.writer; const previousConfirmation = input.previousConfirmation === undefined ? undefined : copy(input.previousConfirmation);
    const denied = this.admission(captured, "followup"); if (denied) throw new Failure(denied);
    if (!record(target?.binding) || bindingKeys.some(key => target.binding[key] !== this.binding[key])
      || !identity(target.originSend) || target.originSend.projectKey !== captured.call.projectKey
      || target.originSend.sessionId !== captured.call.sessionId || !nonempty(target.remote?.taskId)
      || target.remote.contextId !== undefined && !nonempty(target.remote.contextId)) throw new Failure({ reason: "binding_mismatch" });
    if (!isA2AFollowupRequest(request, target) || previousConfirmation && terminal.has(previousConfirmation.state)) throw new Error("Unsupported A2A followup request");
    const prepared = await prepareLiveA2AFollowup(writer, { call: captured.call, target, targetSource, request,
      ...(previousConfirmation === undefined ? {} : { previousConfirmation }) }, admission => {
      let execution: Promise<FollowupOutcome> | undefined;
      return () => {
        execution ??= Promise.resolve().then(async () => {
          const followup = await this.followupOnce(captured, target, request, previousConfirmation);
          let observationPersistence: FollowupOutcome["observationPersistence"];
          try {
            const saved = await appendA2AFollowupObservation(writer, { admission: admission.fact, call: captured.call, observation: followup.observation });
            observationPersistence = { kind: "confirmed", receipt: saved.receipt, fact: saved.fact };
          } catch (cause) {
            logCaughtError("a2a.followup.observation_unconfirmed", cause, "warn", captured.call);
            observationPersistence = { kind: "unknown", reason: "append_unconfirmed" };
          }
          return copy({ ...followup, observationPersistence });
        });
        return execution;
      };
    });
    return Object.freeze({ admission: prepared.admission, execute: prepared.live });
  }

  private async followupOnce(input: CallInput, target: RemoteTarget, request: FollowupRequest,
    previous?: FollowupConfirmation): Promise<Omit<FollowupOutcome, "observationPersistence">> {
    const denied = this.admission(input, "followup"); const requestId = randomUUID();
    const io: IOResult = denied ? { failure: denied, localRelease: { kind: "released" } }
      : await this.request(input, this.binding.endpoint, { jsonrpc: "2.0", id: requestId, method: "SendMessage", params: request });
    let failure = io.failure; let result: FollowupOutcome["result"] | undefined;
    let current: FollowupObservation["current"] | undefined; let lastConfirmation = previous;
    const envelope = io.value;
    if (!failure) {
      if (!record(envelope) || envelope.jsonrpc !== "2.0" || envelope.id !== requestId
        || Number(Object.hasOwn(envelope, "result")) + Number(Object.hasOwn(envelope, "error")) !== 1) failure = { reason: "protocol" };
      else if (Object.hasOwn(envelope, "error")) {
        const rpc = envelope.error;
        failure = record(rpc) && Number.isInteger(rpc.code) && typeof rpc.message === "string"
          ? { reason: rpc.code === -32001 ? "task_unknown" : rpc.code === -32601 || rpc.code === -32004 ? "unavailable" : "protocol",
            rpcCode: rpc.code as number } : { reason: "protocol" };
      } else {
        const payload = envelope.result;
        if (exact(payload, ["task"]) && record(payload.task) && payload.task.id === target.remote.taskId && record(payload.task.status)
          && states.includes(payload.task.status.state as string) && (payload.task.contextId === undefined || nonempty(payload.task.contextId))
          && (target.remote.contextId === undefined || payload.task.contextId === target.remote.contextId)) {
          const state = payload.task.status.state as TaskState; const task = payload.task;
          const remote = { taskId: target.remote.taskId, ...(task.contextId === undefined ? {} : { contextId: task.contextId as string }) };
          const observedAt = new Date().toISOString();
          current = { kind: "task", remote, state, source: "send_response", observedAt };
          lastConfirmation = { remote, state, source: "send_response", observedAt };
          result = { kind: terminal.has(state) ? "terminal" : "nonterminal", snapshot: { id: remote.taskId,
            ...(remote.contextId === undefined ? {} : { contextId: remote.contextId }), state, task, content: taskContent(task) } };
        } else if (exact(payload, ["message"]) && record(payload.message) && payload.message.role === "ROLE_AGENT"
          && payload.message.taskId === target.remote.taskId && nonempty(payload.message.messageId) && nonempty(payload.message.contextId)
          && (target.remote.contextId === undefined || payload.message.contextId === target.remote.contextId) && mapA2AMessage(payload.message).ok) {
          const message = payload.message; const remote = { messageId: message.messageId as string,
            taskId: target.remote.taskId, contextId: message.contextId as string };
          current = { kind: "message", remote, source: "send_response", observedAt: new Date().toISOString() };
          result = { kind: "message", snapshot: { ...remote, message } };
        } else failure = { reason: "protocol" };
      }
    }
    return copy({ call: input.call, dispatch: io.attempted ? "attempted" : "not_sent", localRelease: io.localRelease,
      observation: { target, requestMessageId: request.message.messageId, current: current ?? { kind: "unknown", failure: failure! },
        ...(result && "snapshot" in result && "content" in result.snapshot ? { taskContent: result.snapshot.content } : {}),
        ...(lastConfirmation === undefined ? {} : { lastConfirmation }) }, result: result ?? { kind: "unknown", failure: failure! } });
  }

  private async cancelOnce(input: CallInput, target: RemoteTarget, previous?: CancelTaskConfirmation): Promise<Omit<CancelTaskOutcome, "observationPersistence">> {
    const denied = this.admission(input, "cancel");
    const requestId = randomUUID();
    const io: IOResult = denied ? { failure: denied, localRelease: { kind: "released" } }
      : await this.request(input, this.binding.endpoint, { jsonrpc: "2.0", id: requestId, method: "CancelTask", params: { id: target.remote.taskId } });
    let failure: CancelTaskFailure | undefined = io.failure;
    const envelope = io.value;
    let snapshot: TaskSnapshot | undefined;
    if (!failure) {
      if (!record(envelope) || envelope.jsonrpc !== "2.0" || envelope.id !== requestId
        || Number(Object.hasOwn(envelope, "result")) + Number(Object.hasOwn(envelope, "error")) !== 1) failure = { reason: "protocol" };
      else if (Object.hasOwn(envelope, "error")) {
        const rpc = envelope.error;
        failure = record(rpc) && Number.isInteger(rpc.code) && typeof rpc.message === "string"
          ? { reason: rpc.code === -32001 ? "task_unknown" : rpc.code === -32002 ? "not_cancelable"
            : rpc.code === -32601 || rpc.code === -32004 ? "unavailable" : "protocol", rpcCode: rpc.code as number } : { reason: "protocol" };
      } else {
        const value = envelope.result;
        if (!record(value) || value.id !== target.remote.taskId || !record(value.status) || !states.includes(value.status.state as string)
          || value.contextId !== undefined && !nonempty(value.contextId)
          || target.remote.contextId !== undefined && value.contextId !== target.remote.contextId) failure = { reason: "protocol" };
        else snapshot = { id: value.id as string, ...(value.contextId === undefined ? {} : { contextId: value.contextId as string }),
          state: value.status.state as TaskState, task: value, content: taskContent(value) };
      }
    }
    const lastConfirmation: CancelTaskConfirmation | undefined = snapshot ? {
      remote: { taskId: snapshot.id, ...(snapshot.contextId === undefined ? {} : { contextId: snapshot.contextId }) },
      state: snapshot.state, source: "cancel_response", observedAt: new Date().toISOString(),
    } : previous;
    return copy({ call: input.call, dispatch: io.attempted ? "attempted" : "not_sent", localRelease: io.localRelease,
      observation: { target, current: snapshot ? { kind: "known", state: snapshot.state } : { kind: "unknown", failure: failure! },
        ...(snapshot ? { taskContent: snapshot.content } : {}),
        ...(lastConfirmation === undefined ? {} : { lastConfirmation }) },
      result: snapshot ? { kind: snapshot.state === "TASK_STATE_CANCELED" ? "canceled" : terminal.has(snapshot.state) ? "terminal" : "nonterminal", snapshot }
        : { kind: "unknown", failure: failure! } });
  }

  private async sendOnce(input: CallInput, request: FirstSendRequest): Promise<Omit<FirstSendOutcome, "observationPersistence">> {
    let failure = this.admission(input, "send");
    const requestId = randomUUID();
    const io: IOResult = failure ? { failure, localRelease: { kind: "released" } }
      : await this.request(input, this.binding.endpoint, { jsonrpc: "2.0", id: requestId, method: "SendMessage", params: request });
    failure = io.failure;
    let result: FirstSendOutcome["result"] | undefined;
    let current: FirstSendObservation["current"] | undefined;
    const envelope = io.value;
    if (!failure) {
      if (!record(envelope) || envelope.jsonrpc !== "2.0" || envelope.id !== requestId
        || Number(Object.hasOwn(envelope, "result")) + Number(Object.hasOwn(envelope, "error")) !== 1) failure = { reason: "protocol" };
      else if (Object.hasOwn(envelope, "error")) {
        const rpc = envelope.error;
        failure = record(rpc) && Number.isInteger(rpc.code) && typeof rpc.message === "string"
          ? { reason: rpc.code === -32601 ? "unavailable" : "protocol", rpcCode: rpc.code as number } : { reason: "protocol" };
      } else {
        const payload = envelope.result;
        if (exact(payload, ["task"]) && record(payload.task) && nonempty(payload.task.id) && record(payload.task.status)
          && states.includes(payload.task.status.state as string) && (payload.task.contextId === undefined || nonempty(payload.task.contextId))) {
          const state = payload.task.status.state as TaskState; const task = payload.task;
          const remote = { taskId: task.id as string, ...(task.contextId === undefined ? {} : { contextId: task.contextId as string }) };
          current = { kind: "task", remote, state, source: "send_response", observedAt: new Date().toISOString() };
          result = { kind: terminal.has(state) ? "terminal" : "nonterminal", snapshot: { id: remote.taskId,
            ...(remote.contextId === undefined ? {} : { contextId: remote.contextId }), state, task, content: taskContent(task) } };
        } else if (exact(payload, ["message"]) && record(payload.message) && payload.message.role === "ROLE_AGENT"
          && !Object.hasOwn(payload.message, "taskId") && nonempty(payload.message.messageId) && nonempty(payload.message.contextId)
          && mapA2AMessage(payload.message).ok) {
          const message = payload.message; const remote = { messageId: message.messageId as string, contextId: message.contextId as string };
          current = { kind: "message", remote, source: "send_response", observedAt: new Date().toISOString() };
          result = { kind: "message", snapshot: { ...remote, message } };
        } else failure = { reason: "protocol" };
      }
    }
    return copy({ call: input.call, dispatch: io.attempted ? "attempted" : "not_sent", localRelease: io.localRelease,
      observation: { originSend: input.call, binding: this.binding, requestMessageId: request.message.messageId,
        ...(result && "snapshot" in result && "content" in result.snapshot ? { taskContent: result.snapshot.content } : {}),
        current: current ?? { kind: "unknown", failure: failure! } }, result: result ?? { kind: "unknown", failure: failure! } });
  }

  async readCard(input: CallInput): Promise<CardOutcome> {
    const call = copy(input.call); const denied = this.admission(input, "card");
    const io = denied ? { failure: denied, localRelease: { kind: "released" } as LocalRelease }
      : await this.request(input, this.binding.cardUrl);
    let failure = io.failure;
    if (!failure && !this.validCard(io.value)) failure = { reason: "unavailable" };
    return copy({ call, binding: this.binding, localRelease: io.localRelease,
      result: failure ? { kind: "unavailable", failure } : { kind: "available", snapshot: { binding: this.binding, card: io.value as Record<string, unknown> } } });
  }

  private validCard(value: unknown): value is Record<string, unknown> {
    if (!record(value) || !["name", "description", "version"].every(key => typeof value[key] === "string")
      || !record(value.capabilities) || !Array.isArray(value.skills) || !Array.isArray(value.supportedInterfaces)
      || ![value.defaultInputModes, value.defaultOutputModes].every(items => Array.isArray(items) && items.every(item => typeof item === "string"))) return false;
    const extensions = value.capabilities.extensions;
    if (extensions !== undefined && (!Array.isArray(extensions) || extensions.some(item => !record(item) || item.required === true))) return false;
    return value.supportedInterfaces.some(item => record(item) && item.url === this.binding.endpoint
      && item.protocolBinding === "JSONRPC" && item.protocolVersion === "1.0" && (item.tenant === undefined || item.tenant === ""));
  }

  async query(input: CallInput & { target: RemoteTarget; previousConfirmation?: TaskConfirmation; historyLength?: number }): Promise<QueryOutcome> {
    const call = copy(input.call); const target = copy(input.target);
    let failure = this.admission(input, "query");
    if (input.historyLength !== undefined && (!Number.isSafeInteger(input.historyLength) || input.historyLength < 0)) failure ??= { reason: "protocol" };
    if (!failure && (!record(target?.binding) || bindingKeys.some(key => target.binding[key] !== this.binding[key])
      || !identity(target.originSend) || target.originSend.projectKey !== this.binding.projectKey
      || target.originSend.sessionId !== this.binding.sessionId)) failure = { reason: "binding_mismatch" };
    if (!failure && (!nonempty(target?.remote?.taskId) || target.remote.contextId !== undefined && !nonempty(target.remote.contextId))) failure = { reason: "task_unknown" };
    const previous = input.previousConfirmation;
    const validPrevious = previous && states.includes(previous.state) && previous.source === "task_query"
      && Number.isFinite(Date.parse(previous.observedAt)) && previous.remote.taskId === target?.remote?.taskId
      && previous.remote.contextId === target?.remote?.contextId ? copy(previous) : undefined;
    if (previous && !validPrevious) failure ??= { reason: "binding_mismatch" };
    const requestId = randomUUID();
    const io = failure ? { failure, localRelease: { kind: "released" } as LocalRelease }
      : await this.request(input, this.binding.endpoint, { jsonrpc: "2.0", id: requestId, method: "GetTask", params: { id: target.remote.taskId, historyLength: input.historyLength ?? 0 } });
    failure = io.failure;
    const envelope = io.value;
    let task: Record<string, unknown> | undefined; let state: TaskState | undefined;
    if (!failure) {
      if (!record(envelope) || envelope.jsonrpc !== "2.0" || envelope.id !== requestId
        || Number(Object.hasOwn(envelope, "result")) + Number(Object.hasOwn(envelope, "error")) !== 1) failure = { reason: "protocol" };
      else if (Object.hasOwn(envelope, "error")) {
        const rpc = envelope.error;
        failure = record(rpc) && Number.isInteger(rpc.code) && typeof rpc.message === "string"
          ? { reason: rpc.code === -32601 ? "unavailable" : "protocol", rpcCode: rpc.code as number } : { reason: "protocol" };
      } else {
        const value = envelope.result;
        if (!record(value) || value.id !== target.remote.taskId || !record(value.status) || !states.includes(value.status.state as string)
          || value.contextId !== undefined && !nonempty(value.contextId)
          || target.remote.contextId !== undefined && value.contextId !== target.remote.contextId) failure = { reason: "protocol" };
        else { task = value; state = value.status.state as TaskState; }
      }
    }
    const confirmation = state ? { remote: { taskId: task!.id as string, ...(task!.contextId === undefined ? {} : { contextId: task!.contextId as string }) },
      state, source: "task_query" as const, observedAt: new Date().toISOString() } : validPrevious;
    const snapshot = state ? { id: task!.id as string, ...(task!.contextId === undefined ? {} : { contextId: task!.contextId as string }),
      state, task: task!, content: taskContent(task!) } : undefined;
    return copy({ call, observation: { target, current: state ? { kind: "known", state } : { kind: "unknown", failure: failure! },
      ...(snapshot ? { taskContent: snapshot.content } : {}),
      ...(confirmation ? { lastConfirmation: confirmation } : {}) },
    result: snapshot ? { kind: terminal.has(state!) ? "terminal" : "nonterminal", snapshot } : { kind: "unknown", failure: failure! }, localRelease: io.localRelease });
  }

  private request(input: CallInput, endpoint: string, body?: Record<string, unknown>): Promise<IOResult> {
    const controller = new AbortController();
    const captured = { call: this.scope.call, operationDeadline: input.operationDeadline, signal: input.signal };
    let entry!: Pending;
    const observation = RuntimeObservation.current()?.child({ operationId: this.scope.call.operationId });
    const observe = (phase: "started" | "confirmed" | "result_unknown") => observation?.record("request", "a2a.operation", { entityChange: {
      entity: { type: "a2a.operation", id: this.scope.call.operationId, owner: "A2AClientAdapter", scope: "operation" }, action: String(body?.method ?? "card"), phase,
    } });
    observe("started");
    const task = Promise.resolve().then(() => this.perform(captured, endpoint, controller, body)).then(result => {
      observe(result.failure ? "result_unknown" : "confirmed"); return result;
    }, error => { observe("result_unknown"); throw error; }).finally(() => { this.pending.delete(entry); });
    entry = { controller, task }; this.pending.add(entry); return task;
  }

  private async perform(input: CallInput, endpoint: string, controller: AbortController, body?: Record<string, unknown>): Promise<IOResult> {
    let abortReason: "aborted" | "deadline" | undefined;
    const abort = () => { abortReason = "aborted"; controller.abort(); };
    input.signal?.addEventListener("abort", abort, { once: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      const remaining = Date.parse(input.operationDeadline) - Date.now();
      if (remaining <= 0) { abortReason = "deadline"; controller.abort(); }
      else timer = setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    };
    schedule(); if (input.signal?.aborted) abort();
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined; let consumed = false;
    let readFailure: unknown; let hasReadFailure = false;
    let result: IOResult = { localRelease: { kind: "released" } };
    try {
      if (controller.signal.aborted) throw new Failure({ reason: abortReason ?? "aborted" });
      result.attempted = true;
      const response = await this.fetchImpl(endpoint, { method: body ? "POST" : "GET", redirect: "manual", credentials: "omit",
        headers: { ...this.headers, "A2A-Version": "1.0", Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: controller.signal });
      reader = response.body?.getReader();
      if (response.status === 401 || response.status === 403) throw new Failure({ reason: "auth_required", httpStatus: response.status });
      if (!response.ok || response.redirected || response.url && response.url !== endpoint) throw new Failure({ reason: "http", httpStatus: response.status });
      if (!response.headers.get("content-type")?.toLowerCase().split(";")[0].trim().match(/^application\/(?:json|[^;]+\+json)$/)) throw new Failure({ reason: "protocol" });
      if (Number(response.headers.get("content-length")) > 1024 * 1024) throw new Failure({ reason: "capacity" });
      if (!reader) throw new Failure({ reason: "protocol" });
      const chunks: Uint8Array[] = []; let bytes = 0;
      for (;;) {
        let next: ReadableStreamReadResult<Uint8Array>;
        try { next = await reader.read(); }
        catch (cause) {
          logCaughtError("a2a.response.read", cause, controller.signal.aborted ? "debug" : "warn", input.call);
          hasReadFailure = true; readFailure = cause; throw cause;
        }
        if (controller.signal.aborted) throw new Failure({ reason: abortReason ?? "aborted" });
        if (next.done) { consumed = true; break; }
        bytes += next.value.byteLength; if (bytes > 1024 * 1024) throw new Failure({ reason: "capacity" }); chunks.push(next.value);
      }
      result.value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, bytes)));
      const nested = [{ value: result.value, depth: 0 }];
      while (nested.length) {
        const item = nested.pop()!;
        if (item.depth > 128) throw new Failure({ reason: "capacity" });
        if (item.value && typeof item.value === "object") {
          for (const value of Object.values(item.value)) nested.push({ value, depth: item.depth + 1 });
        }
      }
    } catch (cause) {
      logCaughtError("a2a.request", cause, controller.signal.aborted ? "debug" : "warn", input.call);
      // Never retain fetch exceptions or server text: either can contain host credential headers.
      result.failure = cause instanceof Failure ? cause.detail : { reason: controller.signal.aborted ? abortReason ?? "aborted" : cause instanceof SyntaxError || cause instanceof TypeError && consumed ? "protocol" : "transport" };
    } finally {
      try { if (reader && !consumed) { const cancelling = reader.cancel(); controller.abort(); await cancelling; } }
      catch (cause) {
        logCaughtError("a2a.response.cancel", cause, hasReadFailure && Object.is(cause, readFailure) ? "debug" : "warn", input.call);
        // An already errored stream rejects cancel with its original read error.
        if (!hasReadFailure || !Object.is(cause, readFailure)) result.localRelease = { kind: "unknown", cause: new Error("A2A response body release failed") };
      }
      finally {
        try { reader?.releaseLock(); }
        catch (cause) {
          logCaughtError("a2a.response.release", cause, "warn", input.call);
          result.localRelease = { kind: "unknown", cause: new Error("A2A response reader release failed") };
        }
        if (timer) clearTimeout(timer); input.signal?.removeEventListener("abort", abort);
      }
    }
    return result;
  }

  dispose(): Promise<void> {
    if (this.disposal) return this.disposal;
    this.closed = true;
    const pending = [...this.pending];
    this.disposal = Promise.resolve().then(async () => {
      const results = await Promise.allSettled(pending.map(entry => entry.task));
      for (const result of results) {
        if (result.status === "rejected") logCaughtError("a2a.dispose.task", result.reason, "warn", this.scope.call);
        else if (result.value.localRelease.kind === "unknown") {
          logCaughtError("a2a.dispose.release", result.value.localRelease.cause, "warn", this.scope.call);
        }
      }
      if (results.some(result => result.status === "rejected" || result.value.localRelease.kind === "unknown")) throw new Error("A2A local release is unknown");
    });
    for (const entry of pending) entry.controller.abort();
    return this.disposal;
  }
}
