import { isDeepStrictEqual } from "node:util";
import { logCaughtError } from "../../composition/catchLogging.js";
import type { A2ATaskContent } from "../../adapters/a2a/A2AContentMapper.js";
import type { LocalIdentity, FrozenBinding, RemoteTarget, QueryOutcome, FirstSendRequest, FirstSendOutcome,
  CancelTaskRequest, CancelTaskConfirmation, CancelTaskOutcome,
  FollowupRequest, FollowupConfirmation, FollowupOutcome } from "../../adapters/a2a/A2AClientAdapter.js";
import { commitTranscript, confirmTranscriptCommitEntries, CommitResultUnknownError,
  type CommitReceipt, type TranscriptCommitDescriptor } from "../../agent/runtime/context/CommitReceipt.js";
import type { AgentTranscriptWriter } from "../transcript/TranscriptWriter.js";
import type { AgentTranscriptEntry, AgentA2ACallAdmittedTranscriptEntry, AgentA2ACallObservedTranscriptEntry } from "../transcript/TranscriptEntry.js";
import type { SessionEventDraft } from "./SessionEventStore.js";

export type A2AFactRef = Readonly<{
  call: LocalIdentity; operationId: string; receiptId: string; entryId: string; sequence: number;
}>;
export type A2AQueryAdmission = Readonly<{
  call: LocalIdentity; target: RemoteTarget;
  request: Readonly<{ method: "GetTask"; params: Readonly<{ id: string; historyLength: 0 }> }>;
}>;
export type A2AObservationInput = Readonly<{
  admission: A2AFactRef; call: LocalIdentity; observation: QueryOutcome["observation"];
}>;
export type A2AConfirmedFact = Readonly<{ receipt: CommitReceipt; fact: A2AFactRef }>;
export type A2ASendAdmission = Readonly<{
  call: LocalIdentity; originSend: LocalIdentity; binding: FrozenBinding; request: FirstSendRequest;
}>;
export type A2ASendObservationInput = Readonly<{
  admission: A2AFactRef; call: LocalIdentity; observation: FirstSendOutcome["observation"];
}>;
export type A2ASendFacts = Readonly<{
  /** Persisted admission and observation only; never a reconstructible live send capability. */
  provenance: "local_send_observation";
  admitted: A2ASendAdmission; observation: FirstSendOutcome["observation"];
}>;
export type A2ACancelTargetSource = Readonly<{
  kind: "send" | "query"; admission: A2AFactRef; observation: A2AFactRef;
}>;
export type A2ACancelAdmission = Readonly<{
  call: LocalIdentity; target: RemoteTarget; targetSource: A2ACancelTargetSource;
  request: CancelTaskRequest; previousConfirmation?: CancelTaskConfirmation;
}>;
export type A2ACancelObservationInput = Readonly<{
  admission: A2AFactRef; call: LocalIdentity; observation: CancelTaskOutcome["observation"];
}>;
export type A2ACancelFacts = Readonly<{
  /** Local saved facts only, never remote cancellation or a live capability. */
  provenance: "local_cancel_observation";
  admitted: A2ACancelAdmission; observation: CancelTaskOutcome["observation"];
}>;
export type A2AFollowupTargetSource = Readonly<{
  kind: "send" | "query"; admission: A2AFactRef; observation: A2AFactRef;
}>;
export type A2AFollowupAdmission = Readonly<{
  call: LocalIdentity; target: RemoteTarget; targetSource: A2AFollowupTargetSource;
  request: FollowupRequest; previousConfirmation?: FollowupConfirmation;
}>;
export type A2AFollowupObservationInput = Readonly<{
  admission: A2AFactRef; call: LocalIdentity; observation: FollowupOutcome["observation"];
}>;
export type A2AFollowupFacts = Readonly<{
  provenance: "local_followup_observation";
  admitted: A2AFollowupAdmission; observation: FollowupOutcome["observation"];
}>;
export type A2ATerminalConsumer = Readonly<{
  kind: "one-shot-subagent"; sessionId: string; turnId: string;
  subagentId: string; subagentSessionId: string; definitionId: string;
}>;
export type A2AObservationSource = Readonly<{
  action: "send" | "query" | "cancel" | "followup"; admission: A2AFactRef; observation: A2AFactRef;
}>;
export type A2AObservationFacts = Readonly<{ action: "send"; facts: A2ASendFacts }>
  | Readonly<{ action: "query"; facts: A2AQueryFacts }>
  | Readonly<{ action: "cancel"; facts: A2ACancelFacts }>
  | Readonly<{ action: "followup"; facts: A2AFollowupFacts }>;
export type A2ASavedTaskContentView =
  | Readonly<{ kind: "snapshot"; source: A2AObservationSource; content: A2ATaskContent }>
  | Readonly<{ kind: "unavailable"; reason: "not_recorded" | "observation_unconfirmed" | "invalid_source" }>;
export type A2ATerminalConsumptionFact = Readonly<{
  consumer: A2ATerminalConsumer; target: RemoteTarget;
  source: A2AObservationSource; confirmation: CancelTaskConfirmation;
}>;
export type A2ATerminalConsumption = Readonly<{
  kind: "consumed" | "already_consumed"; receipt: CommitReceipt; fact: A2AFactRef;
  target: RemoteTarget; confirmation: CancelTaskConfirmation;
}> | Readonly<{ kind: "unknown"; reason: "terminal_conflict" | "append_unconfirmed" }>;
type A2AFactInput = A2AQueryAdmission | A2AObservationInput | A2ASendAdmission | A2ASendObservationInput
  | A2ACancelAdmission | A2ACancelObservationInput | A2AFollowupAdmission | A2AFollowupObservationInput;
export type A2AQueryFacts = Readonly<{
  /** A saved host-provided query target, never evidence of a local send or send authorization. */
  provenance: "host_query_fact";
  call: LocalIdentity; target: RemoteTarget; observation: QueryOutcome["observation"];
}>;

const identityKeys = ["projectKey", "sessionId", "turnId", "operationId"];
const bindingKeys = ["bindingId", "generation", "projectKey", "sessionId", "endpoint", "cardUrl", "protocolVersion", "protocolBinding"];
const taskStates = ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_COMPLETED", "TASK_STATE_FAILED",
  "TASK_STATE_CANCELED", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_REJECTED", "TASK_STATE_AUTH_REQUIRED"];
const reasons = ["scope_mismatch", "binding_mismatch", "task_unknown", "unavailable", "auth_required", "deadline", "aborted",
  "transport", "http", "protocol", "capacity"];
function requireFact(condition: unknown): asserts condition {
  if (!condition) throw new Error("Invalid or conflicting A2A query fact");
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function shape(value: unknown, required: readonly string[], optional: readonly string[] = []): asserts value is Record<string, unknown> {
  requireFact(record(value) && required.every(key => Object.hasOwn(value, key))
    && Object.keys(value).every(key => required.includes(key) || optional.includes(key)));
}
function text(value: unknown): asserts value is string { requireFact(typeof value === "string" && value.trim().length > 0); }
function identity(value: unknown): asserts value is LocalIdentity {
  shape(value, identityKeys); for (const key of identityKeys) text(value[key]);
}
function hostUrl(value: unknown): void {
  text(value); const parsed = new URL(value);
  requireFact(["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password && !parsed.hash
    && (parsed.protocol !== "http:" || ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)) && parsed.href === value);
}
function binding(value: unknown): asserts value is FrozenBinding {
  shape(value, bindingKeys);
  for (const key of ["bindingId", "projectKey", "sessionId"]) text(value[key]);
  requireFact(Number.isSafeInteger(value.generation) && (value.generation as number) >= 0
    && value.protocolVersion === "1.0" && value.protocolBinding === "JSONRPC");
  hostUrl(value.endpoint); hostUrl(value.cardUrl);
  requireFact(new URL(value.endpoint as string).origin === new URL(value.cardUrl as string).origin);
}
function remote(value: unknown): asserts value is RemoteTarget["remote"] {
  shape(value, ["taskId"], ["contextId"]); text(value.taskId);
  if (Object.hasOwn(value, "contextId")) text(value.contextId);
}
function target(value: unknown): asserts value is RemoteTarget {
  shape(value, ["originSend", "binding", "remote"]); identity(value.originSend); binding(value.binding); remote(value.remote);
  requireFact(value.originSend.projectKey === value.binding.projectKey && value.originSend.sessionId === value.binding.sessionId);
}
function sameScope(call: LocalIdentity, value: FrozenBinding): void {
  requireFact(call.projectKey === value.projectKey && call.sessionId === value.sessionId);
}
function admission(value: unknown): asserts value is A2AQueryAdmission {
  shape(value, ["call", "target", "request"]); identity(value.call); target(value.target); sameScope(value.call, value.target.binding);
  shape(value.request, ["method", "params"]); shape(value.request.params, ["id", "historyLength"]);
  requireFact(value.request.method === "GetTask" && value.request.params.historyLength === 0 && value.request.params.id === value.target.remote.taskId);
}
function ref(value: unknown): asserts value is A2AFactRef {
  shape(value, ["call", "operationId", "receiptId", "entryId", "sequence"]); identity(value.call);
  for (const key of ["operationId", "receiptId", "entryId"]) text(value[key]);
  requireFact(Number.isSafeInteger(value.sequence) && (value.sequence as number) > 0);
}
function observationInput(value: unknown): asserts value is A2AObservationInput {
  shape(value, ["admission", "call", "observation"]); ref(value.admission); identity(value.call);
  requireFact(isDeepStrictEqual(value.admission.call, value.call));
  const observation = value.observation;
  shape(observation, ["target", "current"], ["lastConfirmation", "taskContent"]); target(observation.target); sameScope(value.call, observation.target.binding);
  requireFact(record(observation.current));
  if (observation.current.kind === "known") {
    shape(observation.current, ["kind", "state"]); requireFact(taskStates.includes(observation.current.state as string));
    requireFact(Object.hasOwn(observation, "lastConfirmation"));
  } else {
    shape(observation.current, ["kind", "failure"]); requireFact(observation.current.kind === "unknown");
    const failure = observation.current.failure;
    shape(failure, ["reason"], ["cause", "httpStatus", "rpcCode"]); requireFact(reasons.includes(failure.reason as string));
    if (Object.hasOwn(failure, "httpStatus")) requireFact(Number.isInteger(failure.httpStatus) && (failure.httpStatus as number) >= 100 && (failure.httpStatus as number) <= 599);
    if (Object.hasOwn(failure, "rpcCode")) requireFact(Number.isInteger(failure.rpcCode));
  }
  if (Object.hasOwn(observation, "lastConfirmation")) {
    const previous = observation.lastConfirmation;
    shape(previous, ["remote", "state", "source", "observedAt"]); remote(previous.remote);
    requireFact(taskStates.includes(previous.state as string) && previous.source === "task_query");
    text(previous.observedAt); requireFact(Number.isFinite(Date.parse(previous.observedAt)));
    requireFact(previous.remote.taskId === observation.target.remote.taskId);
    if (observation.current.kind === "known") {
      requireFact(previous.state === observation.current.state
        && (observation.target.remote.contextId === undefined || previous.remote.contextId === observation.target.remote.contextId));
    } else requireFact(previous.remote.contextId === observation.target.remote.contextId);
  }
  observationTaskContent(observation, observation.current.kind === "known" && record(observation.lastConfirmation)
    ? observation.lastConfirmation.remote : undefined);
}

function contentMetadata(value: Record<string, unknown>): void {
  if (Object.hasOwn(value, "metadata")) requireFact(record(value.metadata));
  if (Object.hasOwn(value, "extensions")) requireFact(Array.isArray(value.extensions)
    && value.extensions.every(item => typeof item === "string"));
}
function observationTaskContent(observation: Record<string, unknown>, currentRemote: unknown): void {
  if (!Object.hasOwn(observation, "taskContent")) return;
  remote(currentRemote);
  const value = observation.taskContent;
  requireFact(record(value));
  shape(value, value.kind === "supported" ? ["kind", "taskId", "artifacts", "usage"] : ["kind", "taskId", "issue"], ["contextId"]);
  requireFact(value.taskId === currentRemote.taskId && value.contextId === currentRemote.contextId);
  text(value.taskId); if (Object.hasOwn(value, "contextId")) text(value.contextId);
  if (value.kind === "unsupported") {
    shape(value.issue, ["path", "reason"]); text(value.issue.path); text(value.issue.reason); return;
  }
  requireFact(value.kind === "supported"); shape(value.usage, ["availability"]);
  requireFact(value.usage.availability === "unavailable" && Array.isArray(value.artifacts));
  const ids = new Set<string>();
  for (const [index, artifact] of value.artifacts.entries()) {
    shape(artifact, ["index", "artifactId", "canonical", "parts"], ["name", "description", "metadata", "extensions"]);
    text(artifact.artifactId); requireFact(artifact.index === index && !ids.has(artifact.artifactId)); ids.add(artifact.artifactId);
    for (const key of ["name", "description"]) if (Object.hasOwn(artifact, key)) requireFact(typeof artifact[key] === "string");
    contentMetadata(artifact);
    shape(artifact.canonical, ["role", "content"]);
    requireFact(artifact.canonical.role === "assistant" && Array.isArray(artifact.canonical.content)
      && Array.isArray(artifact.parts) && artifact.parts.length > 0 && artifact.parts.length === artifact.canonical.content.length);
    for (const [partIndex, part] of artifact.parts.entries()) {
      shape(part, ["index", "content"], ["filename", "mediaType", "metadata", "extensions"]);
      requireFact(part.index === partIndex && (part.content === "text" || part.content === "url"));
      for (const key of ["filename", "mediaType"]) if (Object.hasOwn(part, key)) requireFact(typeof part[key] === "string");
      contentMetadata(part);
      const block = artifact.canonical.content[partIndex]; shape(block, ["type", "text"]);
      requireFact(block.type === "text" && typeof block.text === "string");
    }
  }
}
function freeze<Value>(value: Value): Value {
  if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
function snapshot<Value>(value: Value): Value {
  const cloned = structuredClone(value); const json: Value = JSON.parse(JSON.stringify(cloned));
  requireFact(isDeepStrictEqual(cloned, json));
  return freeze(json);
}
function operation(call: LocalIdentity, kind: "admitted" | "observed"): string {
  return JSON.stringify(["a2a", call.projectKey, call.sessionId, call.turnId, call.operationId, kind]);
}
function admittedDraft(query: A2AQueryAdmission): SessionEventDraft {
  return { type: "a2a_call_admitted", schemaVersion: 1, action: "query", query };
}
function observedDraft(query: A2AObservationInput): SessionEventDraft {
  return { type: "a2a_call_observed", schemaVersion: 1, action: "query", query };
}
function descriptor(call: LocalIdentity, draft: SessionEventDraft): TranscriptCommitDescriptor {
  return { sessionId: call.sessionId, turnId: call.turnId, expectedEntries: [draft] };
}
function confirmed(call: LocalIdentity, receipt: CommitReceipt): A2AConfirmedFact {
  requireFact(receipt.confirmation === "entries" && receipt.entries.length === 1);
  const entry = receipt.entries[0];
  return freeze({ receipt, fact: { call, operationId: receipt.operationId, receiptId: receipt.receiptId, entryId: entry.entryId, sequence: entry.sequence } });
}
function confirm(entries: readonly AgentTranscriptEntry[], call: LocalIdentity, kind: "admitted" | "observed",
  input: A2AFactInput, draft: SessionEventDraft): A2AConfirmedFact {
  const id = operation(call, kind);
  return confirmed(call, confirmTranscriptCommitEntries(id, input, descriptor(call, draft), entries));
}
async function saved(writer: AgentTranscriptWriter, id: string): Promise<readonly AgentTranscriptEntry[]> {
  if (!writer.queryCommitEntries) throw new Error("A2A query facts require original commit read capability");
  return writer.queryCommitEntries(id);
}
async function persist(writer: AgentTranscriptWriter, call: LocalIdentity, kind: "admitted" | "observed",
  input: A2AFactInput, draft: SessionEventDraft): Promise<A2AConfirmedFact> {
  const id = operation(call, kind); const prior = await saved(writer, id);
  if (prior.length) return confirm(prior, call, kind, input, draft);
  const receipt = await commitTranscript(writer, id, input, async () => {
    await writer.recordSessionEvent(call.sessionId, call.turnId, draft);
  }, descriptor(call, draft));
  try {
    const checked = confirm(await saved(writer, id), call, kind, input, draft);
    requireFact(checked.receipt.receiptId === receipt.receiptId); return checked;
  } catch (cause) {
    logCaughtError("a2a.fact.confirmation_unconfirmed", cause, "warn", () => ({
      sessionId: call.sessionId, turnId: call.turnId, operationId: call.operationId,
    }));
    throw new CommitResultUnknownError({ ...receipt, confirmation: "unknown" }, cause);
  }
}
function entryAt(entries: readonly AgentTranscriptEntry[], value: A2AFactRef, kind: "admitted" | "observed"):
  Extract<AgentA2ACallAdmittedTranscriptEntry | AgentA2ACallObservedTranscriptEntry, { action: "query" }> {
  ref(value); requireFact(value.operationId === operation(value.call, kind));
  const found = entries.filter(entry => entry.runtimeCommit?.operationId === value.operationId);
  requireFact(found.length === 1 && entries.filter(entry => entry.entryId === value.entryId).length === 1);
  const entry = found[0];
  requireFact(entry.type === "a2a_call_admitted" || entry.type === "a2a_call_observed");
  requireFact(entry.type === `a2a_call_${kind}` && entry.schemaVersion === 1 && entry.action === "query");
  if (entry.type === "a2a_call_admitted") admission(entry.query); else if (entry.type === "a2a_call_observed") observationInput(entry.query);
  else throw new Error("Invalid A2A query event");
  requireFact(isDeepStrictEqual(entry.query.call, value.call));
  const draft = entry.type === "a2a_call_admitted" ? admittedDraft(entry.query) : observedDraft(entry.query);
  const checked = confirm(found, value.call, kind, entry.query, draft);
  requireFact(isDeepStrictEqual(checked.fact, value));
  return entry;
}

export async function admitA2ACall(writer: AgentTranscriptWriter, input: A2AQueryAdmission): Promise<A2AConfirmedFact> {
  const query = snapshot(input); admission(query);
  return persist(writer, query.call, "admitted", query, admittedDraft(query));
}

export async function appendA2AObservation(writer: AgentTranscriptWriter, input: A2AObservationInput): Promise<A2AConfirmedFact> {
  const query = snapshot(input); observationInput(query);
  const original = entryAt(await saved(writer, query.admission.operationId), query.admission, "admitted");
  requireFact(original.type === "a2a_call_admitted" && isDeepStrictEqual(original.query.target, query.observation.target));
  return persist(writer, query.call, "observed", query, observedDraft(query));
}

/** Pure read of validated original entries. This never authorizes or replays a send. */
export function readA2ATarget(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; admission: A2AFactRef; observation: A2AFactRef;
}>): A2AQueryFacts {
  const request = snapshot(input); binding(request.binding);
  const admitted = entryAt(entries, request.admission, "admitted");
  const observed = entryAt(entries, request.observation, "observed");
  requireFact(admitted.type === "a2a_call_admitted" && observed.type === "a2a_call_observed"
    && isDeepStrictEqual(admitted.query.call, observed.query.call)
    && isDeepStrictEqual(observed.query.admission, request.admission)
    && isDeepStrictEqual(admitted.query.target, observed.query.observation.target)
    && isDeepStrictEqual(admitted.query.target.binding, request.binding));
  return snapshot({ provenance: "host_query_fact", call: admitted.query.call, target: admitted.query.target,
    observation: observed.query.observation });
}

function sendAdmission(value: unknown): asserts value is A2ASendAdmission {
  shape(value, ["call", "originSend", "binding", "request"]);
  identity(value.call); identity(value.originSend); binding(value.binding); sameScope(value.call, value.binding);
  requireFact(isDeepStrictEqual(value.call, value.originSend));
  shape(value.request, ["message", "configuration"]);
  const message = value.request.message; const configuration = value.request.configuration;
  shape(message, ["messageId", "role", "parts"]); text(message.messageId);
  requireFact(message.role === "ROLE_USER" && Array.isArray(message.parts) && message.parts.length > 0);
  for (const part of message.parts) { shape(part, ["text"]); requireFact(typeof part.text === "string"); }
  shape(configuration, ["acceptedOutputModes", "historyLength", "returnImmediately"]);
  requireFact(isDeepStrictEqual(configuration.acceptedOutputModes, ["text/plain"])
    && configuration.historyLength === 0 && configuration.returnImmediately === true
    && Buffer.byteLength(JSON.stringify(value.request), "utf8") <= 1024 * 1024);
}
function sendObservation(value: unknown): asserts value is A2ASendObservationInput {
  shape(value, ["admission", "call", "observation"]); ref(value.admission); identity(value.call);
  requireFact(isDeepStrictEqual(value.admission.call, value.call));
  const observation = value.observation;
  shape(observation, ["originSend", "binding", "requestMessageId", "current"], ["taskContent"]);
  identity(observation.originSend); binding(observation.binding); sameScope(value.call, observation.binding);
  requireFact(isDeepStrictEqual(value.call, observation.originSend)); text(observation.requestMessageId);
  const current = observation.current; requireFact(record(current));
  if (current.kind === "unknown") {
    shape(current, ["kind", "failure"]); const failure = current.failure;
    shape(failure, ["reason"], ["cause", "httpStatus", "rpcCode"]); requireFact(reasons.includes(failure.reason as string));
    if (Object.hasOwn(failure, "httpStatus")) requireFact(Number.isInteger(failure.httpStatus) && (failure.httpStatus as number) >= 100 && (failure.httpStatus as number) <= 599);
    if (Object.hasOwn(failure, "rpcCode")) requireFact(Number.isInteger(failure.rpcCode));
  } else {
    requireFact(current.kind === "task" || current.kind === "message");
    shape(current, current.kind === "task" ? ["kind", "remote", "state", "source", "observedAt"] : ["kind", "remote", "source", "observedAt"]);
    requireFact(current.source === "send_response"); text(current.observedAt);
    requireFact(Number.isFinite(Date.parse(current.observedAt)));
    if (current.kind === "task") { remote(current.remote); requireFact(taskStates.includes(current.state as string)); }
    else { shape(current.remote, ["messageId", "contextId"]); text(current.remote.messageId); text(current.remote.contextId); }
  }
  observationTaskContent(observation, current.kind === "task" ? current.remote : undefined);
}
function sendAdmittedDraft(send: A2ASendAdmission): SessionEventDraft {
  return { type: "a2a_call_admitted", schemaVersion: 1, action: "send", send };
}
function sendObservedDraft(send: A2ASendObservationInput): SessionEventDraft {
  return { type: "a2a_call_observed", schemaVersion: 1, action: "send", send };
}
function sendEntryAt(entries: readonly AgentTranscriptEntry[], value: A2AFactRef, kind: "admitted" | "observed"):
  Extract<AgentA2ACallAdmittedTranscriptEntry | AgentA2ACallObservedTranscriptEntry, { action: "send" }> {
  ref(value); requireFact(value.operationId === operation(value.call, kind));
  const found = entries.filter(entry => entry.runtimeCommit?.operationId === value.operationId);
  requireFact(found.length === 1 && entries.filter(entry => entry.entryId === value.entryId).length === 1);
  const entry = found[0];
  requireFact(entry.type === "a2a_call_admitted" || entry.type === "a2a_call_observed");
  requireFact(entry.type === `a2a_call_${kind}` && entry.schemaVersion === 1 && entry.action === "send");
  if (entry.type === "a2a_call_admitted") sendAdmission(entry.send); else sendObservation(entry.send);
  requireFact(isDeepStrictEqual(entry.send.call, value.call));
  const draft = entry.type === "a2a_call_admitted" ? sendAdmittedDraft(entry.send) : sendObservedDraft(entry.send);
  requireFact(isDeepStrictEqual(confirm(found, value.call, kind, entry.send, draft).fact, value));
  return entry;
}

/** Only this invocation's successful original save can mint one live object. Receipts cannot. */
export async function prepareLiveA2ASend<Live>(writer: AgentTranscriptWriter, input: A2ASendAdmission,
  createLive: (admission: A2AConfirmedFact) => Live): Promise<Readonly<{ admission: A2AConfirmedFact; live: Live }>> {
  const send = snapshot(input); sendAdmission(send);
  return prepareFresh(writer, send, sendAdmittedDraft(send), createLive);
}

async function prepareFresh<Live>(writer: AgentTranscriptWriter, input: A2ASendAdmission | A2ACancelAdmission | A2AFollowupAdmission,
  draft: SessionEventDraft, createLive: (admission: A2AConfirmedFact) => Live): Promise<Readonly<{ admission: A2AConfirmedFact; live: Live }>> {
  if (!writer.queryCommitEntries) throw new Error("A2A live facts require original commit read capability");
  const id = operation(input.call, "admitted");
  let fresh = false;
  const receipt = await commitTranscript(writer, id, input, async recovery => {
    requireFact(recovery.nextEntryIndex === 0 && recovery.confirmedEntries.length === 0);
    await writer.recordSessionEvent(input.call.sessionId, input.call.turnId, draft);
    fresh = true;
  }, descriptor(input.call, draft));
  let admission: A2AConfirmedFact;
  try {
    admission = confirm(await saved(writer, id), input.call, "admitted", input, draft);
    requireFact(admission.receipt.receiptId === receipt.receiptId);
  } catch (cause) {
    logCaughtError("a2a.live.confirmation_unconfirmed", cause, "warn", () => ({
      sessionId: input.call.sessionId, turnId: input.call.turnId, operationId: input.call.operationId,
    }));
    throw new CommitResultUnknownError({ ...receipt, confirmation: "unknown" }, cause);
  }
  if (!fresh) throw new Error("A2A admission is not fresh; live capability cannot be reconstructed");
  return Object.freeze({ admission, live: createLive(admission) });
}

export async function appendA2ASendObservation(writer: AgentTranscriptWriter, input: A2ASendObservationInput): Promise<A2AConfirmedFact> {
  const send = snapshot(input); sendObservation(send);
  const original = sendEntryAt(await saved(writer, send.admission.operationId), send.admission, "admitted");
  requireFact(original.type === "a2a_call_admitted"
    && isDeepStrictEqual(original.send.originSend, send.observation.originSend)
    && isDeepStrictEqual(original.send.binding, send.observation.binding)
    && original.send.request.message.messageId === send.observation.requestMessageId);
  return persist(writer, send.call, "observed", send, sendObservedDraft(send));
}

/** Cold facts have no live constructor, callback or send permission. */
export function readA2ASendFacts(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; admission: A2AFactRef; observation: A2AFactRef;
}>): A2ASendFacts {
  const request = snapshot(input); binding(request.binding);
  const admitted = sendEntryAt(entries, request.admission, "admitted");
  const observed = sendEntryAt(entries, request.observation, "observed");
  requireFact(admitted.type === "a2a_call_admitted" && observed.type === "a2a_call_observed"
    && isDeepStrictEqual(admitted.send.call, observed.send.call)
    && isDeepStrictEqual(observed.send.admission, request.admission)
    && isDeepStrictEqual(admitted.send.binding, request.binding)
    && isDeepStrictEqual(admitted.send.binding, observed.send.observation.binding)
    && isDeepStrictEqual(admitted.send.originSend, observed.send.observation.originSend)
    && admitted.send.request.message.messageId === observed.send.observation.requestMessageId);
  return snapshot({ provenance: "local_send_observation", admitted: admitted.send, observation: observed.send.observation });
}

function cancelConfirmation(value: unknown): asserts value is CancelTaskConfirmation {
  shape(value, ["remote", "state", "source", "observedAt"]); remote(value.remote);
  requireFact(taskStates.includes(value.state as string)
    && ["send_response", "task_query", "cancel_response"].includes(value.source as string));
  text(value.observedAt); requireFact(Number.isFinite(Date.parse(value.observedAt)));
}
function cancelAdmission(value: unknown): asserts value is A2ACancelAdmission {
  shape(value, ["call", "target", "targetSource", "request"], ["previousConfirmation"]);
  identity(value.call); target(value.target); sameScope(value.call, value.target.binding);
  shape(value.targetSource, ["kind", "admission", "observation"]);
  requireFact(value.targetSource.kind === "send" || value.targetSource.kind === "query");
  ref(value.targetSource.admission); ref(value.targetSource.observation);
  shape(value.request, ["id"]); requireFact(value.request.id === value.target.remote.taskId);
  if (Object.hasOwn(value, "previousConfirmation")) {
    cancelConfirmation(value.previousConfirmation);
    requireFact(isDeepStrictEqual(value.previousConfirmation.remote, value.target.remote));
  }
}
function cancelObservation(value: unknown): asserts value is A2ACancelObservationInput {
  shape(value, ["admission", "call", "observation"]); ref(value.admission); identity(value.call);
  requireFact(isDeepStrictEqual(value.admission.call, value.call));
  const observation = value.observation;
  shape(observation, ["target", "current"], ["lastConfirmation", "taskContent"]);
  target(observation.target); sameScope(value.call, observation.target.binding);
  const current = observation.current; requireFact(record(current));
  if (current.kind === "known") {
    shape(current, ["kind", "state"]); requireFact(taskStates.includes(current.state as string));
    requireFact(Object.hasOwn(observation, "lastConfirmation"));
  } else {
    shape(current, ["kind", "failure"]); requireFact(current.kind === "unknown");
    const failure = current.failure; shape(failure, ["reason"], ["cause", "httpStatus", "rpcCode"]);
    requireFact([...reasons, "not_cancelable"].includes(failure.reason as string));
    if (Object.hasOwn(failure, "httpStatus")) requireFact(Number.isInteger(failure.httpStatus) && (failure.httpStatus as number) >= 100 && (failure.httpStatus as number) <= 599);
    if (Object.hasOwn(failure, "rpcCode")) requireFact(Number.isInteger(failure.rpcCode));
  }
  if (Object.hasOwn(observation, "lastConfirmation")) {
    const confirmation = observation.lastConfirmation; cancelConfirmation(confirmation);
    requireFact(confirmation.remote.taskId === observation.target.remote.taskId
      && (observation.target.remote.contextId === undefined || confirmation.remote.contextId === observation.target.remote.contextId));
    if (current.kind === "known") requireFact(confirmation.source === "cancel_response" && confirmation.state === current.state);
  }
  observationTaskContent(observation, current.kind === "known" && record(observation.lastConfirmation)
    ? observation.lastConfirmation.remote : undefined);
}
function cancelAdmittedDraft(cancel: A2ACancelAdmission): SessionEventDraft {
  return { type: "a2a_call_admitted", schemaVersion: 1, action: "cancel", cancel };
}
function cancelObservedDraft(cancel: A2ACancelObservationInput): SessionEventDraft {
  return { type: "a2a_call_observed", schemaVersion: 1, action: "cancel", cancel };
}
function cancelEntryAt(entries: readonly AgentTranscriptEntry[], value: A2AFactRef, kind: "admitted" | "observed"):
  Extract<AgentA2ACallAdmittedTranscriptEntry | AgentA2ACallObservedTranscriptEntry, { action: "cancel" }> {
  ref(value); requireFact(value.operationId === operation(value.call, kind));
  const found = entries.filter(entry => entry.runtimeCommit?.operationId === value.operationId);
  requireFact(found.length === 1 && entries.filter(entry => entry.entryId === value.entryId).length === 1);
  const entry = found[0];
  requireFact(entry.type === "a2a_call_admitted" || entry.type === "a2a_call_observed");
  requireFact(entry.type === `a2a_call_${kind}` && entry.schemaVersion === 1 && entry.action === "cancel");
  if (entry.type === "a2a_call_admitted") cancelAdmission(entry.cancel); else cancelObservation(entry.cancel);
  requireFact(isDeepStrictEqual(entry.cancel.call, value.call));
  const draft = entry.type === "a2a_call_admitted" ? cancelAdmittedDraft(entry.cancel) : cancelObservedDraft(entry.cancel);
  requireFact(isDeepStrictEqual(confirm(found, value.call, kind, entry.cancel, draft).fact, value));
  return entry;
}

function taskSource(entries: readonly AgentTranscriptEntry[], binding: FrozenBinding, source: A2ACancelTargetSource): Readonly<{
  target: RemoteTarget; previous?: FollowupConfirmation; requestMessageId?: string;
}> {
  const refs = { binding, admission: source.admission, observation: source.observation };
  if (source.kind === "send") {
    const facts = readA2ASendFacts(entries, refs); const current = facts.observation.current;
    requireFact(current.kind === "task");
    return { target: { originSend: facts.admitted.originSend, binding: facts.admitted.binding, remote: current.remote },
      previous: { remote: current.remote, state: current.state, source: current.source, observedAt: current.observedAt },
      requestMessageId: facts.admitted.request.message.messageId };
  }
  const facts = readA2ATarget(entries, refs); const previous = facts.observation.lastConfirmation;
  return { target: { ...facts.target, remote: previous?.remote ?? facts.target.remote }, ...(previous ? { previous } : {}) };
}
function checkCancelSource(entries: readonly AgentTranscriptEntry[], cancel: A2ACancelAdmission): void {
  const original = taskSource(entries, cancel.target.binding, cancel.targetSource);
  requireFact(isDeepStrictEqual(cancel.target, original.target) && isDeepStrictEqual(cancel.previousConfirmation, original.previous));
}
async function cancelSourceEntries(writer: AgentTranscriptWriter, source: A2ACancelTargetSource): Promise<readonly AgentTranscriptEntry[]> {
  return [...await saved(writer, source.admission.operationId), ...await saved(writer, source.observation.operationId)];
}
function checkCancelObservation(admitted: A2ACancelAdmission, observed: A2ACancelObservationInput): void {
  requireFact(isDeepStrictEqual(admitted.call, observed.call) && isDeepStrictEqual(admitted.target, observed.observation.target));
  if (observed.observation.current.kind === "unknown") {
    requireFact(isDeepStrictEqual(admitted.previousConfirmation, observed.observation.lastConfirmation));
  }
}

/** Cold source facts identify a target; only this call's fresh save can mint its live cancel. */
export async function prepareLiveA2ACancel<Live>(writer: AgentTranscriptWriter, input: A2ACancelAdmission,
  createLive: (admission: A2AConfirmedFact) => Live): Promise<Readonly<{ admission: A2AConfirmedFact; live: Live }>> {
  const cancel = snapshot(input); cancelAdmission(cancel);
  checkCancelSource(await cancelSourceEntries(writer, cancel.targetSource), cancel);
  return prepareFresh(writer, cancel, cancelAdmittedDraft(cancel), createLive);
}

export async function appendA2ACancelObservation(writer: AgentTranscriptWriter, input: A2ACancelObservationInput): Promise<A2AConfirmedFact> {
  const cancel = snapshot(input); cancelObservation(cancel);
  const original = cancelEntryAt(await saved(writer, cancel.admission.operationId), cancel.admission, "admitted");
  requireFact(original.type === "a2a_call_admitted");
  checkCancelSource(await cancelSourceEntries(writer, original.cancel.targetSource), original.cancel);
  checkCancelObservation(original.cancel, cancel);
  return persist(writer, cancel.call, "observed", cancel, cancelObservedDraft(cancel));
}

/** The entries must include the exact source facts and cancel facts. No recovery writes or live state. */
export function readA2ACancelFacts(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; admission: A2AFactRef; observation: A2AFactRef;
}>): A2ACancelFacts {
  const request = snapshot(input); binding(request.binding);
  const admitted = cancelEntryAt(entries, request.admission, "admitted");
  const observed = cancelEntryAt(entries, request.observation, "observed");
  requireFact(admitted.type === "a2a_call_admitted" && observed.type === "a2a_call_observed"
    && isDeepStrictEqual(admitted.cancel.target.binding, request.binding)
    && isDeepStrictEqual(observed.cancel.admission, request.admission));
  checkCancelSource(entries, admitted.cancel); checkCancelObservation(admitted.cancel, observed.cancel);
  return snapshot({ provenance: "local_cancel_observation", admitted: admitted.cancel, observation: observed.cancel.observation });
}

function followupAdmission(value: unknown): asserts value is A2AFollowupAdmission {
  shape(value, ["call", "target", "targetSource", "request"], ["previousConfirmation"]);
  identity(value.call); target(value.target); sameScope(value.call, value.target.binding);
  shape(value.targetSource, ["kind", "admission", "observation"]);
  requireFact(value.targetSource.kind === "send" || value.targetSource.kind === "query");
  ref(value.targetSource.admission); ref(value.targetSource.observation);
  shape(value.request, ["message", "configuration"]); const message = value.request.message;
  shape(message, ["messageId", "role", "taskId", "parts"], ["contextId"]); text(message.messageId);
  requireFact(message.role === "ROLE_USER" && message.taskId === value.target.remote.taskId
    && message.contextId === value.target.remote.contextId
    && Object.hasOwn(message, "contextId") === Object.hasOwn(value.target.remote, "contextId")
    && Array.isArray(message.parts) && message.parts.length > 0);
  for (const part of message.parts) { shape(part, ["text"]); requireFact(typeof part.text === "string"); }
  shape(value.request.configuration, ["acceptedOutputModes", "historyLength", "returnImmediately"]);
  requireFact(isDeepStrictEqual(value.request.configuration, { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true })
    && Buffer.byteLength(JSON.stringify(value.request), "utf8") <= 1024 * 1024);
  if (Object.hasOwn(value, "previousConfirmation")) {
    cancelConfirmation(value.previousConfirmation);
    requireFact(value.previousConfirmation.source !== "cancel_response"
      && isDeepStrictEqual(value.previousConfirmation.remote, value.target.remote)
      && !["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"].includes(value.previousConfirmation.state));
  }
}
function checkFollowupSource(entries: readonly AgentTranscriptEntry[], input: A2AFollowupAdmission): void {
  const original = taskSource(entries, input.target.binding, input.targetSource);
  requireFact(isDeepStrictEqual(input.target, original.target) && isDeepStrictEqual(input.previousConfirmation, original.previous)
    && input.request.message.messageId !== original.requestMessageId);
}
function followupObservation(value: unknown): asserts value is A2AFollowupObservationInput {
  shape(value, ["admission", "call", "observation"]); ref(value.admission); identity(value.call);
  requireFact(isDeepStrictEqual(value.admission.call, value.call));
  const observation = value.observation;
  shape(observation, ["target", "requestMessageId", "current"], ["lastConfirmation", "taskContent"]);
  target(observation.target); sameScope(value.call, observation.target.binding); text(observation.requestMessageId);
  const current = observation.current; requireFact(record(current));
  if (current.kind === "unknown") {
    shape(current, ["kind", "failure"]); const failure = current.failure;
    shape(failure, ["reason"], ["cause", "httpStatus", "rpcCode"]); requireFact(reasons.includes(failure.reason as string));
    if (Object.hasOwn(failure, "httpStatus")) requireFact(Number.isInteger(failure.httpStatus) && (failure.httpStatus as number) >= 100 && (failure.httpStatus as number) <= 599);
    if (Object.hasOwn(failure, "rpcCode")) requireFact(Number.isInteger(failure.rpcCode));
  } else {
    requireFact(current.kind === "task" || current.kind === "message");
    shape(current, current.kind === "task" ? ["kind", "remote", "state", "source", "observedAt"] : ["kind", "remote", "source", "observedAt"]);
    requireFact(current.source === "send_response"); text(current.observedAt); requireFact(Number.isFinite(Date.parse(current.observedAt)));
    if (current.kind === "task") { remote(current.remote); requireFact(taskStates.includes(current.state as string)); }
    else { shape(current.remote, ["messageId", "taskId", "contextId"]); text(current.remote.messageId); text(current.remote.taskId); text(current.remote.contextId); }
    requireFact(record(current.remote) && current.remote.taskId === observation.target.remote.taskId
      && (observation.target.remote.contextId === undefined || current.remote.contextId === observation.target.remote.contextId));
  }
  if (Object.hasOwn(observation, "lastConfirmation")) {
    cancelConfirmation(observation.lastConfirmation);
    requireFact(observation.lastConfirmation.source !== "cancel_response");
  }
  if (current.kind === "task") requireFact(isDeepStrictEqual(observation.lastConfirmation,
    { remote: current.remote, state: current.state, source: current.source, observedAt: current.observedAt }));
  observationTaskContent(observation, current.kind === "task" ? current.remote : undefined);
}
function followupAdmittedDraft(followup: A2AFollowupAdmission): SessionEventDraft {
  return { type: "a2a_call_admitted", schemaVersion: 1, action: "followup", followup };
}
function followupObservedDraft(followup: A2AFollowupObservationInput): SessionEventDraft {
  return { type: "a2a_call_observed", schemaVersion: 1, action: "followup", followup };
}
function followupEntryAt(entries: readonly AgentTranscriptEntry[], value: A2AFactRef, kind: "admitted" | "observed"):
  Extract<AgentA2ACallAdmittedTranscriptEntry | AgentA2ACallObservedTranscriptEntry, { action: "followup" }> {
  ref(value); requireFact(value.operationId === operation(value.call, kind));
  const found = entries.filter(entry => entry.runtimeCommit?.operationId === value.operationId);
  requireFact(found.length === 1 && entries.filter(entry => entry.entryId === value.entryId).length === 1);
  const entry = found[0];
  requireFact(entry.type === "a2a_call_admitted" || entry.type === "a2a_call_observed");
  requireFact(entry.type === `a2a_call_${kind}` && entry.schemaVersion === 1 && entry.action === "followup");
  if (entry.type === "a2a_call_admitted") followupAdmission(entry.followup); else followupObservation(entry.followup);
  requireFact(isDeepStrictEqual(entry.followup.call, value.call));
  const draft = entry.type === "a2a_call_admitted" ? followupAdmittedDraft(entry.followup) : followupObservedDraft(entry.followup);
  requireFact(isDeepStrictEqual(confirm(found, value.call, kind, entry.followup, draft).fact, value));
  return entry;
}
function checkFollowupObservation(admitted: A2AFollowupAdmission, observed: A2AFollowupObservationInput): void {
  requireFact(isDeepStrictEqual(admitted.call, observed.call) && isDeepStrictEqual(admitted.target, observed.observation.target)
    && admitted.request.message.messageId === observed.observation.requestMessageId);
  if (observed.observation.current.kind !== "task") {
    requireFact(isDeepStrictEqual(admitted.previousConfirmation, observed.observation.lastConfirmation));
  }
}

/** One explicit new message to the original task, never a retry of an earlier send. */
export async function prepareLiveA2AFollowup<Live>(writer: AgentTranscriptWriter, input: A2AFollowupAdmission,
  createLive: (admission: A2AConfirmedFact) => Live): Promise<Readonly<{ admission: A2AConfirmedFact; live: Live }>> {
  const followup = snapshot(input); followupAdmission(followup);
  checkFollowupSource(await cancelSourceEntries(writer, followup.targetSource), followup);
  return prepareFresh(writer, followup, followupAdmittedDraft(followup), createLive);
}

export async function appendA2AFollowupObservation(writer: AgentTranscriptWriter, input: A2AFollowupObservationInput): Promise<A2AConfirmedFact> {
  const followup = snapshot(input); followupObservation(followup);
  const original = followupEntryAt(await saved(writer, followup.admission.operationId), followup.admission, "admitted");
  requireFact(original.type === "a2a_call_admitted");
  checkFollowupSource(await cancelSourceEntries(writer, original.followup.targetSource), original.followup);
  checkFollowupObservation(original.followup, followup);
  return persist(writer, followup.call, "observed", followup, followupObservedDraft(followup));
}

/** Exact source and followup facts only; no live object or recovery writes. */
export function readA2AFollowupFacts(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; admission: A2AFactRef; observation: A2AFactRef;
}>): A2AFollowupFacts {
  const request = snapshot(input); binding(request.binding);
  const admitted = followupEntryAt(entries, request.admission, "admitted");
  const observed = followupEntryAt(entries, request.observation, "observed");
  requireFact(admitted.type === "a2a_call_admitted" && observed.type === "a2a_call_observed"
    && isDeepStrictEqual(admitted.followup.target.binding, request.binding)
    && isDeepStrictEqual(observed.followup.admission, request.admission));
  checkFollowupSource(entries, admitted.followup); checkFollowupObservation(admitted.followup, observed.followup);
  return snapshot({ provenance: "local_followup_observation", admitted: admitted.followup, observation: observed.followup.observation });
}

function observationSource(value: unknown): asserts value is A2AObservationSource {
  shape(value, ["action", "admission", "observation"]);
  requireFact(["send", "query", "cancel", "followup"].includes(value.action as string));
  ref(value.admission); ref(value.observation);
}
export function readA2AObservationFacts(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; source: A2AObservationSource;
}>): A2AObservationFacts {
  const request = snapshot(input); binding(request.binding); observationSource(request.source);
  const refs = { binding: request.binding, admission: request.source.admission, observation: request.source.observation };
  switch (request.source.action) {
    case "send": return { action: "send", facts: readA2ASendFacts(entries, refs) };
    case "query": return { action: "query", facts: readA2ATarget(entries, refs) };
    case "cancel": return { action: "cancel", facts: readA2ACancelFacts(entries, refs) };
    case "followup": return { action: "followup", facts: readA2AFollowupFacts(entries, refs) };
  }
}

/** Pure saved view after exact-source validation; never a delivery or receipt validator. */
export function readA2ATaskContent(facts: A2AObservationFacts, source: A2AObservationSource): A2ASavedTaskContentView {
  const captured = snapshot(source); observationSource(captured);
  requireFact(facts.action === captured.action);
  const call = facts.action === "query" ? facts.facts.call : facts.facts.admitted.call;
  requireFact(isDeepStrictEqual(call, captured.admission.call) && isDeepStrictEqual(call, captured.observation.call));
  const content = facts.facts.observation.taskContent;
  return content === undefined ? Object.freeze({ kind: "unavailable", reason: "not_recorded" })
    : snapshot({ kind: "snapshot", source: captured, content });
}
/** Loads only the exact source and its bounded original target facts, without caching or recovery writes. */
export async function loadA2AObservationFacts(writer: AgentTranscriptWriter, input: Readonly<{
  binding: FrozenBinding; source: A2AObservationSource;
}>): Promise<A2AObservationFacts> {
  const request = snapshot(input); binding(request.binding); observationSource(request.source);
  const entries = [...await saved(writer, request.source.admission.operationId), ...await saved(writer, request.source.observation.operationId)];
  if (request.source.action === "cancel" || request.source.action === "followup") {
    const admitted = request.source.action === "cancel"
      ? cancelEntryAt(entries, request.source.admission, "admitted") : followupEntryAt(entries, request.source.admission, "admitted");
    requireFact(admitted.type === "a2a_call_admitted");
    const source = admitted.action === "cancel" ? admitted.cancel.targetSource : admitted.followup.targetSource;
    entries.push(...await cancelSourceEntries(writer, source));
  }
  return readA2AObservationFacts(entries, request);
}

const terminalStates = ["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"];
function terminalConsumer(value: unknown, selected: FrozenBinding): asserts value is A2ATerminalConsumer {
  shape(value, ["kind", "sessionId", "turnId", "subagentId", "subagentSessionId", "definitionId"]);
  requireFact(value.kind === "one-shot-subagent" && value.sessionId === selected.sessionId);
  for (const key of ["sessionId", "turnId", "subagentId", "subagentSessionId", "definitionId"]) text(value[key]);
}
function consumptionOperation(consumer: A2ATerminalConsumer, selected: FrozenBinding, taskId: string): string {
  return JSON.stringify(["a2a-terminal-consume", consumer.kind, consumer.sessionId, consumer.turnId, consumer.subagentId,
    consumer.subagentSessionId, consumer.definitionId, selected.bindingId, selected.generation, selected.projectKey,
    selected.sessionId, selected.endpoint, selected.cardUrl, selected.protocolVersion, selected.protocolBinding, taskId]);
}
function terminalFact(facts: A2AObservationFacts): Readonly<{ target: RemoteTarget; confirmation: CancelTaskConfirmation }> {
  if (facts.action === "send") {
    const current = facts.facts.observation.current;
    requireFact(current.kind === "task" && terminalStates.includes(current.state));
    return { target: { originSend: facts.facts.admitted.originSend, binding: facts.facts.admitted.binding, remote: current.remote },
      confirmation: { remote: current.remote, state: current.state, source: current.source, observedAt: current.observedAt } };
  }
  if (facts.action === "followup") {
    const current = facts.facts.observation.current;
    requireFact(current.kind === "task" && terminalStates.includes(current.state));
    return { target: { ...facts.facts.admitted.target, remote: current.remote }, confirmation: facts.facts.observation.lastConfirmation! };
  }
  const observation = facts.facts.observation;
  requireFact(observation.current.kind === "known" && terminalStates.includes(observation.current.state) && observation.lastConfirmation);
  return { target: { ...observation.target, remote: observation.lastConfirmation.remote }, confirmation: observation.lastConfirmation };
}
function consumptionDraft(consumption: A2ATerminalConsumptionFact): SessionEventDraft {
  return { type: "a2a_terminal_consumed", schemaVersion: 1, consumption };
}
async function confirmedConsumption(writer: AgentTranscriptWriter, entries: readonly AgentTranscriptEntry[], id: string): Promise<Readonly<{
  consumption: A2ATerminalConsumptionFact; confirmed: A2AConfirmedFact;
}>> {
  requireFact(entries.length === 1); const entry = entries[0];
  requireFact(entry.type === "a2a_terminal_consumed" && entry.schemaVersion === 1);
  const value = snapshot(entry.consumption);
  shape(value, ["consumer", "target", "source", "confirmation"]); target(value.target);
  terminalConsumer(value.consumer, value.target.binding); observationSource(value.source); cancelConfirmation(value.confirmation);
  requireFact(entry.sessionId === value.consumer.sessionId && entry.turnId === value.consumer.turnId
    && id === consumptionOperation(value.consumer, value.target.binding, value.target.remote.taskId));
  const original = terminalFact(await loadA2AObservationFacts(writer, { binding: value.target.binding, source: value.source }));
  requireFact(isDeepStrictEqual(original.target, value.target) && isDeepStrictEqual(original.confirmation, value.confirmation));
  const receipt = confirmTranscriptCommitEntries(id, value,
    { sessionId: entry.sessionId, turnId: entry.turnId, expectedEntries: [consumptionDraft(value)] }, entries);
  return { consumption: value, confirmed: confirmed(value.source.observation.call, receipt) };
}
function compatibleConsumption(stored: A2ATerminalConsumptionFact, input: A2ATerminalConsumptionFact): boolean {
  return isDeepStrictEqual(stored.consumer, input.consumer) && isDeepStrictEqual(stored.target.binding, input.target.binding)
    && stored.target.remote.taskId === input.target.remote.taskId && stored.confirmation.state === input.confirmation.state
    && (stored.target.remote.contextId === undefined || input.target.remote.contextId === undefined
      || stored.target.remote.contextId === input.target.remote.contextId);
}
function consumedResult(kind: "consumed" | "already_consumed", value: Awaited<ReturnType<typeof confirmedConsumption>>): A2ATerminalConsumption {
  return snapshot({ kind, ...value.confirmed, target: value.consumption.target, confirmation: value.consumption.confirmation });
}

/** Commits only a per-consumer terminal fact. This never runs network requests, hooks, or completion reports. */
export async function consumeA2ATerminal(writer: AgentTranscriptWriter, input: Readonly<{
  consumer: A2ATerminalConsumer; binding: FrozenBinding; source: A2AObservationSource;
}>): Promise<A2ATerminalConsumption> {
  const request = snapshot(input); binding(request.binding); terminalConsumer(request.consumer, request.binding); observationSource(request.source);
  const current = terminalFact(await loadA2AObservationFacts(writer, request));
  const value: A2ATerminalConsumptionFact = snapshot({ consumer: request.consumer, ...current, source: request.source });
  const id = consumptionOperation(value.consumer, request.binding, value.target.remote.taskId);
  const existing = await saved(writer, id);
  if (existing.length) {
    const stored = await confirmedConsumption(writer, existing, id);
    return compatibleConsumption(stored.consumption, value) ? consumedResult("already_consumed", stored) : { kind: "unknown", reason: "terminal_conflict" };
  }
  let fresh = false;
  let commitReturned = false;
  try {
    const receipt = await commitTranscript(writer, id, value, async recovery => {
      requireFact(recovery.nextEntryIndex === 0 && recovery.confirmedEntries.length === 0);
      await writer.recordSessionEvent(value.consumer.sessionId, value.consumer.turnId, consumptionDraft(value)); fresh = true;
    }, { sessionId: value.consumer.sessionId, turnId: value.consumer.turnId, expectedEntries: [consumptionDraft(value)] });
    commitReturned = true;
    const stored = await confirmedConsumption(writer, await saved(writer, id), id);
    requireFact(stored.confirmed.receipt.receiptId === receipt.receiptId);
    return compatibleConsumption(stored.consumption, value) ? consumedResult(fresh ? "consumed" : "already_consumed", stored)
      : { kind: "unknown", reason: "terminal_conflict" };
  } catch (cause) {
    logCaughtError("a2a.terminal_consumption_unconfirmed", cause, "warn", () => ({
      sessionId: request.consumer.sessionId, turnId: request.source.observation.call.turnId,
      operationId: request.source.observation.call.operationId,
    }));
    if (!commitReturned && !(cause instanceof CommitResultUnknownError)) {
      const winner = await saved(writer, id);
      if (winner.length) {
        const stored = await confirmedConsumption(writer, winner, id);
        return compatibleConsumption(stored.consumption, value) ? consumedResult("already_consumed", stored) : { kind: "unknown", reason: "terminal_conflict" };
      }
    }
    return { kind: "unknown", reason: "append_unconfirmed" };
  }
}
