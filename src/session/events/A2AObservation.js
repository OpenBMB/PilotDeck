import { isDeepStrictEqual } from "node:util";
import { logCaughtError } from "../../composition/catchLogging.js";
import { isA2AMessage, isA2AArtifact, isA2ATaskStatus, mapA2AMessage, isA2AFirstSendRequest, isA2AFollowupRequest } from "../../adapters/a2a/A2AContentMapper.js";
import { validateSessionEventLog } from "./SessionEventLogValidation.js";
import { validateSessionDomainLog } from "./SessionDomainValidation.js";
import { SessionAgentLoopOperationLedger } from "../../agent/modules/transport/sessionOperationLedger.js";
import { commitTranscript, confirmTranscriptCommitEntries, CommitResultUnknownError } from "../../agent/runtime/context/CommitReceipt.js";
const identityKeys = ["projectKey", "sessionId", "turnId", "operationId"];
const bindingKeys = ["bindingId", "generation", "projectKey", "sessionId", "endpoint", "cardUrl", "protocolVersion", "protocolBinding"];
const taskStates = ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_COMPLETED", "TASK_STATE_FAILED",
    "TASK_STATE_CANCELED", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_REJECTED", "TASK_STATE_AUTH_REQUIRED"];
const reasons = ["scope_mismatch", "binding_mismatch", "task_unknown", "unavailable", "auth_required", "deadline", "aborted",
    "transport", "http", "protocol", "capacity"];
const serverTerminalStates = ["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"];
function serverBinding(value) {
    shape(value, ["projectKey", "sessionId", "taskId", "contextId", "runId"]);
    for (const item of Object.values(value))
        text(item);
}
function serverMessage(value, bound) {
    requireFact(isA2AMessage(value));
    requireFact((value.taskId === undefined || value.taskId === bound.taskId)
        && (value.contextId === undefined || value.contextId === bound.contextId));
}
function serverEvent(value) {
    shape(value, ["binding", "eventId", "event"], ["runId"]);
    serverBinding(value.binding);
    text(value.eventId);
    if (value.runId !== undefined)
        text(value.runId);
    requireFact(record(value.event));
    if (value.event.kind === "message") {
        shape(value.event, ["kind", "message"]);
        serverMessage(value.event.message, value.binding);
    }
    else if (value.event.kind === "status") {
        shape(value.event, ["kind", "status"], ["expectedWaitId"]);
        requireFact(isA2ATaskStatus(value.event.status));
        if (value.event.expectedWaitId !== undefined) {
            text(value.event.expectedWaitId);
            requireFact(value.event.status.state === "TASK_STATE_CANCELED");
        }
        if (value.event.status.message !== undefined)
            serverMessage(value.event.status.message, value.binding);
    }
    else if (value.event.kind === "result_unknown") {
        shape(value.event, ["kind", "reason"]);
        text(value.event.reason);
    }
    else if (value.event.kind === "wait") {
        shape(value.event, ["kind", "wait", "release"]);
        serverWait(value.event.wait);
        shape(value.event.release, ["kind"]);
        requireFact(["not_started", "pending"].includes(value.event.release.kind));
    }
    else if (value.event.kind === "wait_released") {
        shape(value.event, ["kind", "waitId", "release"]);
        text(value.event.waitId);
        shape(value.event.release, ["kind", "terminal", "cancellation"]);
        requireFact(value.event.release.kind === "terminal_drained");
        serverRunTerminal(value.event.release.terminal);
        serverCancellation(value.event.release.cancellation, value.binding, value.event.release.terminal.sourceRunId);
    }
    else if (value.event.kind === "wait_consumed") {
        shape(value.event, ["kind", "waitId", "resumeRunId", "message"]);
        text(value.event.waitId);
        text(value.event.resumeRunId);
        serverMessage(value.event.message, value.binding);
        requireFact(value.event.message.role === "ROLE_USER");
    }
    else {
        shape(value.event, ["kind", "artifact", "append", "lastChunk"]);
        requireFact(value.event.kind === "artifact" && isA2AArtifact(value.event.artifact)
            && typeof value.event.append === "boolean" && typeof value.event.lastChunk === "boolean");
    }
}
function serverWait(value) {
    shape(value, ["waitId", "kind", "requestId", "sourceMessageId", "sourceRunId", "createdAt", "expiresAt", "request"]);
    for (const key of ["waitId", "requestId", "sourceMessageId", "sourceRunId"])
        text(value[key]);
    requireFact(["input", "permission", "auth"].includes(value.kind));
    requireFact(typeof value.createdAt === "string" && Number.isFinite(Date.parse(value.createdAt))
        && typeof value.expiresAt === "string" && Number.isFinite(Date.parse(value.expiresAt))
        && Date.parse(value.expiresAt) > Date.parse(value.createdAt));
    requireFact(record(value.request));
    snapshot(value.request);
}
function serverRunTerminal(value) {
    shape(value, ["sourceRunId", "turnResultEntryId", "operationTerminalEntryIds"]);
    text(value.sourceRunId);
    text(value.turnResultEntryId);
    requireFact(Array.isArray(value.operationTerminalEntryIds) && value.operationTerminalEntryIds.length > 0);
    value.operationTerminalEntryIds.forEach(text);
}
function serverCancellation(value, bound, runId) {
    shape(value, ["sessionKey", "runId", "request", "cleanup"]);
    requireFact(value.sessionKey === bound.sessionId && value.runId === runId
        && value.request === "requested" && value.cleanup === "normal_path_completed");
}
/** Reuses the original domain and operation readers; no execution or new ledger is written. */
function serverRunTerminalFrom(entries, bound, runId) {
    const domain = validateSessionDomainLog(entries);
    requireFact(domain.turnInbox.size === 0 && [...domain.turns.values()].every(turn => turn.closed)
        && domain.turns.get(runId)?.closed);
    const results = entries.filter(entry => entry.type === "turn_result" && entry.sessionId === bound.sessionId && entry.turnId === runId);
    requireFact(results.length === 1);
    const result = results[0];
    requireFact(result.type === "turn_result" && result.result.sessionId === bound.sessionId && result.result.turnId === runId);
    requireFact(result.result.type === "aborted" && ["aborted_streaming", "aborted_tools"].includes(result.result.stopReason));
    text(result.entryId);
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: bound.sessionId,
        transcript: { recordSessionEvent: rejectReaderWrite, recordAcceptedInput: rejectReaderWrite,
            recordDurableMessage: rejectReaderWrite, recordTurnResult: rejectReaderWrite }, restoredEntries: entries });
    const sourceTerminals = [];
    for (const entry of entries) {
        if (entry.type !== "agent_loop_operation_started" || entry.sessionId !== bound.sessionId)
            continue;
        const recovered = ledger.recover({ sessionId: entry.sessionId, turnId: entry.turnId, runId: entry.runId,
            operationId: entry.operationId, requestId: entry.requestId, binding: entry.binding,
            ...(entry.idempotencyKey ? { idempotencyKey: entry.idempotencyKey } : {}) });
        requireFact(recovered?.state === "terminal");
        if (entry.runId !== runId)
            continue;
        requireFact(entry.turnId === runId && recovered.resolution.result.type === result.result.type
            && recovered.resolution.outcome === "cancelled");
        const terminal = [...entries].reverse().find(item => item.type === "agent_loop_operation_terminal" && item.operationId === entry.operationId);
        requireFact(terminal?.type === "agent_loop_operation_terminal" && terminal.outcome !== "result_unknown");
        text(terminal.entryId);
        sourceTerminals.push(terminal.entryId);
    }
    requireFact(sourceTerminals.length > 0);
    return { sourceRunId: runId, turnResultEntryId: result.entryId, operationTerminalEntryIds: sourceTerminals };
}
function rejectReaderWrite() { throw new Error("Server terminal reader cannot write"); }
function requireUnusedServerRun(entries, runId, bound) {
    requireFact(runId !== bound.runId && !entries.some(entry => entry.type === "turn_started" && entry.turnId === runId
        || entry.type === "a2a_server_task_event" && entry.fact.event.kind === "wait_consumed"
            && entry.fact.event.resumeRunId === runId));
}
function requireExecutingWait(entries, bound, wait) {
    validateSessionDomainLog(entries);
    text(wait.request.toolCallId);
    text(wait.request.toolName);
    requireFact(entries.some(entry => entry.type === "tool_call" && entry.sessionId === bound.sessionId
        && entry.turnId === wait.sourceRunId && entry.call.id === wait.request.toolCallId && entry.call.name === wait.request.toolName)
        && !entries.some(entry => entry.type === "turn_result" && entry.turnId === wait.sourceRunId));
    if (wait.kind === "input")
        requireFact(wait.request.profile === "executing_input" && wait.request.toolName === "request_user_input");
    else {
        requireFact(wait.kind === "permission" && wait.request.profile === "executing_permission"
            && entries.some(entry => entry.type === "permission_started" && entry.turnId === wait.sourceRunId
                && entry.toolCallId === wait.request.toolCallId && entry.operationId === wait.request.toolCallId && entry.toolName === wait.request.toolName)
            && !entries.some(entry => entry.turnId === wait.sourceRunId && ((entry.type === "permission_completed" || entry.type === "permission_failed") && entry.toolCallId === wait.request.toolCallId
                || entry.type === "tool_result" && entry.result.toolCallId === wait.request.toolCallId
                || entry.type === "tool_result_message" && entry.message.content.some(block => block.type === "tool_result"
                    && block.toolCallId === wait.request.toolCallId))));
    }
}
function requirePermissionWaitDenied(entries, wait) {
    if (wait.kind !== "permission")
        return;
    const decisions = entries.filter(entry => entry.type === "permission_completed" && entry.turnId === wait.sourceRunId
        && entry.toolCallId === wait.request.toolCallId && entry.toolName === wait.request.toolName);
    requireFact(decisions.length === 1 && decisions[0].type === "permission_completed" && decisions[0].decision === "deny"
        && !entries.some(entry => entry.type === "permission_failed" && entry.turnId === wait.sourceRunId && entry.toolCallId === wait.request.toolCallId));
    const results = entries.flatMap(entry => entry.type === "tool_result_message" && entry.turnId === wait.sourceRunId
        ? entry.message.content.filter(block => block.type === "tool_result" && block.toolCallId === wait.request.toolCallId) : []);
    requireFact(results.length === 1);
    const result = results[0];
    requireFact(result.type === "tool_result" && result.isError === true && record(result.raw)
        && result.raw.type === "error" && result.raw.toolCallId === wait.request.toolCallId && result.raw.toolName === wait.request.toolName
        && record(result.raw.error) && result.raw.error.code === "permission_required");
}
function requireServerNotStarted(entries, bound) {
    validateSessionDomainLog(entries);
    requireFact(!entries.some(entry => entry.sessionId === bound.sessionId && (entry.type === "accepted_input" || entry.type === "agent_turn_enqueued" || entry.type === "turn_started"
        || entry.type === "model_request" || entry.type === "tool_call" || entry.type === "tool_result"
        || entry.type === "agent_loop_operation_started" || entry.type === "agent_loop_operation_terminal"
        || entry.type === "turn_result")));
}
function requireCancelableServerWait(entries, binding, wait, execution, expectedWaitId) {
    requireFact(wait && wait.wait.waitId === expectedWaitId && !wait.consumed && execution.kind === "known");
    if (wait.release.kind === "not_started")
        requireServerNotStarted(entries, binding);
    else {
        requireFact(wait.release.kind === "terminal_drained" && isDeepStrictEqual(wait.release.terminal, serverRunTerminalFrom(entries, binding, wait.wait.sourceRunId)));
        requirePermissionWaitDenied(entries, wait.wait);
    }
}
/** Projects only original committed task facts. A read never authorizes or resumes execution. */
export function readServerTask(entries, scope, historyLength) {
    if (historyLength !== undefined)
        requireFact(Number.isSafeInteger(historyLength) && historyLength >= 0);
    validateSessionEventLog(entries);
    let bound;
    let status = { state: "TASK_STATE_SUBMITTED" };
    let execution = { kind: "known" };
    let wait;
    let currentRunId = "";
    let currentMessageId = "";
    const history = [];
    const messages = new Map();
    const artifacts = new Map();
    const events = [];
    const eventIds = new Map();
    const addMessage = (message) => {
        const id = message.messageId;
        const prior = messages.get(id);
        requireFact(prior === undefined || isDeepStrictEqual(prior, message));
        if (!prior) {
            messages.set(id, message);
            history.push(message);
        }
    };
    for (const [index, entry] of entries.entries()) {
        if (entry.type !== "a2a_server_task_admitted" && entry.type !== "a2a_server_task_event")
            continue;
        const binding = entry.type === "a2a_server_task_admitted" ? entry.binding : entry.fact.binding;
        serverBinding(binding);
        if (binding.taskId !== scope.taskId)
            continue;
        requireFact(entry.schemaVersion === 1 && entry.sessionId === binding.sessionId
            && binding.projectKey === scope.projectKey && binding.sessionId === scope.sessionId
            && (scope.contextId === undefined || binding.contextId === scope.contextId));
        const draft = entry.type === "a2a_server_task_admitted"
            ? { type: entry.type, schemaVersion: 1, binding, eventId: entry.eventId, message: entry.message }
            : { type: entry.type, schemaVersion: 1, fact: entry.fact };
        const factInput = entry.type === "a2a_server_task_admitted"
            ? { binding, eventId: entry.eventId, message: entry.message } : entry.fact;
        const operationId = serverOperation(binding, entry.type === "a2a_server_task_admitted" ? entry.eventId : entry.fact.eventId);
        confirmTranscriptCommitEntries(operationId, factInput, { sessionId: binding.sessionId, turnId: binding.runId, expectedEntries: [draft] }, [entry]);
        if (entry.type === "a2a_server_task_admitted") {
            serverMessage(entry.message, binding);
            requireFact(bound === undefined);
            bound = binding;
            currentRunId = binding.runId;
            currentMessageId = entry.message.messageId;
            eventIds.set(entry.eventId, factInput);
            addMessage(entry.message);
            continue;
        }
        requireFact(bound !== undefined && isDeepStrictEqual(bound, binding));
        serverEvent(entry.fact);
        const prior = eventIds.get(entry.fact.eventId);
        if (prior !== undefined) {
            requireFact(isDeepStrictEqual(prior, entry.fact));
            continue;
        }
        requireFact(!serverTerminalStates.includes(status.state));
        eventIds.set(entry.fact.eventId, entry.fact);
        events.push(entry.fact);
        const event = entry.fact.event;
        if (wait && !wait.consumed)
            requireFact(event.kind === "wait_consumed" || event.kind === "wait_released" || event.kind === "result_unknown"
                || event.kind === "status" && ["TASK_STATE_CANCELED", "TASK_STATE_REJECTED"].includes(event.status.state));
        if (event.kind === "status" && event.expectedWaitId !== undefined) {
            requireCancelableServerWait(entries.slice(0, index), binding, wait, execution, event.expectedWaitId);
        }
        if (event.kind === "message")
            addMessage(event.message);
        if (event.kind === "status") {
            status = event.status;
            execution = { kind: "known" };
            if (record(status.message))
                addMessage(status.message);
        }
        if (event.kind === "result_unknown")
            execution = { kind: "result_unknown", reason: event.reason };
        if (event.kind === "wait") {
            requireFact((wait === undefined || wait.consumed) && execution.kind === "known"
                && event.wait.sourceRunId === currentRunId && event.wait.sourceMessageId === currentMessageId
                && !messages.has(event.wait.requestId));
            if (event.release.kind === "not_started") {
                requireFact(status.state === "TASK_STATE_SUBMITTED");
                requireServerNotStarted(entries.slice(0, index), binding);
            }
            else {
                requireFact(event.release.kind === "pending");
                requireExecutingWait(entries.slice(0, index), binding, event.wait);
            }
            wait = { eventId: entry.fact.eventId, wait: event.wait, release: event.release };
            status = { state: event.wait.kind === "auth" ? "TASK_STATE_AUTH_REQUIRED" : "TASK_STATE_INPUT_REQUIRED",
                timestamp: event.wait.createdAt, message: { messageId: event.wait.requestId, role: "ROLE_AGENT",
                    taskId: binding.taskId, contextId: binding.contextId,
                    parts: [{ data: { ...event.wait.request, type: "pilotdeck.wait", kind: event.wait.kind, waitId: event.wait.waitId,
                                requestId: event.wait.requestId } }] } };
            addMessage(status.message);
        }
        if (event.kind === "wait_released") {
            requireFact(wait && !wait.consumed && wait.release.kind === "pending" && wait.wait.waitId === event.waitId
                && execution.kind === "known" && event.release.terminal.sourceRunId === wait.wait.sourceRunId
                && isDeepStrictEqual(event.release.terminal, serverRunTerminalFrom(entries.slice(0, index), binding, wait.wait.sourceRunId)));
            requirePermissionWaitDenied(entries.slice(0, index), wait.wait);
            wait = { ...wait, release: event.release };
        }
        if (event.kind === "wait_consumed") {
            requireFact(wait && !wait.consumed && wait.wait.waitId === event.waitId && execution.kind === "known"
                && event.resumeRunId !== binding.runId && event.message.messageId !== wait.wait.sourceMessageId
                && !messages.has(event.message.messageId)
                && Date.parse(entry.createdAt) <= Date.parse(wait.wait.expiresAt));
            requireUnusedServerRun(entries.slice(0, index), event.resumeRunId, binding);
            if (wait.release.kind === "not_started")
                requireServerNotStarted(entries.slice(0, index), binding);
            else
                requireFact(wait.release.kind === "terminal_drained" && isDeepStrictEqual(wait.release.terminal, serverRunTerminalFrom(entries.slice(0, index), binding, wait.wait.sourceRunId)));
            if (wait.release.kind === "terminal_drained")
                requirePermissionWaitDenied(entries.slice(0, index), wait.wait);
            wait = { ...wait, consumed: { resumeRunId: event.resumeRunId, messageId: event.message.messageId } };
            currentRunId = event.resumeRunId;
            currentMessageId = event.message.messageId;
            addMessage(event.message);
            status = { state: "TASK_STATE_WORKING", timestamp: entry.createdAt };
        }
        if (event.kind === "artifact") {
            const id = event.artifact.artifactId;
            const previous = artifacts.get(id);
            artifacts.set(id, event.append && previous ? { ...previous, ...event.artifact,
                parts: [...previous.parts, ...event.artifact.parts] } : event.artifact);
        }
    }
    if (!bound)
        return undefined;
    return snapshot({ binding: bound, task: { id: bound.taskId, contextId: bound.contextId, status,
            artifacts: [...artifacts.values()], ...(historyLength === 0 ? {} : {
                history: historyLength === undefined ? history : history.slice(-historyLength),
            }) }, events, execution, currentRunId, currentMessageId, ...(wait ? { wait } : {}) });
}
function serverOperation(bound, eventId) {
    return JSON.stringify(["a2a-server", bound.projectKey, bound.sessionId, bound.taskId, eventId]);
}
async function serverEntries(storage) {
    const loaded = await storage.persistence.load();
    requireFact(!loaded.diagnostics.some(item => item.severity === "error"));
    return loaded.entries;
}
async function persistServerFact(storage, bound, eventId, input, draft) {
    const id = serverOperation(bound, eventId);
    const descriptor = { sessionId: bound.sessionId, turnId: bound.runId, expectedEntries: [draft] };
    const receipt = await commitTranscript(storage.transcript, id, input, async () => {
        await storage.transcript.recordSessionEvent(bound.sessionId, bound.runId, draft);
    }, descriptor);
    try {
        return confirmTranscriptCommitEntries(id, input, descriptor, await saved(storage.transcript, id));
    }
    catch (cause) {
        throw new CommitResultUnknownError({ ...receipt, confirmation: "unknown" }, cause);
    }
}
/** Call under the original session write coordinator, using its existing writer. */
export async function admitServerTask(storage, input) {
    input = snapshot(input);
    serverBinding(input.binding);
    text(input.eventId);
    serverMessage(input.message, input.binding);
    requireFact(input.message.role === "ROLE_USER");
    const draft = { type: "a2a_server_task_admitted", schemaVersion: 1, ...input };
    const prior = await saved(storage.transcript, serverOperation(input.binding, input.eventId));
    if (prior.length)
        return confirmTranscriptCommitEntries(serverOperation(input.binding, input.eventId), input, { sessionId: input.binding.sessionId, turnId: input.binding.runId, expectedEntries: [draft] }, prior);
    requireFact(readServerTask(await serverEntries(storage), input.binding) === undefined);
    return persistServerFact(storage, input.binding, input.eventId, input, draft);
}
/** Persists one delta; repeated event ids confirm their original commit rather than duplicate it. */
export async function appendServerTaskEvent(storage, fact) {
    fact = snapshot(fact);
    serverEvent(fact);
    const draft = { type: "a2a_server_task_event", schemaVersion: 1, fact };
    const prior = await saved(storage.transcript, serverOperation(fact.binding, fact.eventId));
    if (prior.length)
        return confirmTranscriptCommitEntries(serverOperation(fact.binding, fact.eventId), fact, { sessionId: fact.binding.sessionId, turnId: fact.binding.runId, expectedEntries: [draft] }, prior);
    const entries = await serverEntries(storage);
    const view = readServerTask(entries, fact.binding);
    requireFact(view && isDeepStrictEqual(view.binding, fact.binding)
        && !serverTerminalStates.includes(view.task.status.state));
    if (view.wait && !view.wait.consumed)
        requireFact(fact.event.kind === "result_unknown"
            || fact.event.kind === "status" && ["TASK_STATE_CANCELED", "TASK_STATE_REJECTED"].includes(fact.event.status.state));
    if (fact.event.kind === "status" && fact.event.expectedWaitId !== undefined) {
        requireCancelableServerWait(entries, fact.binding, view.wait, view.execution, fact.event.expectedWaitId);
    }
    requireFact(!["wait", "wait_consumed", "wait_released"].includes(fact.event.kind));
    const message = fact.event.kind === "message" ? fact.event.message
        : fact.event.kind === "status" ? fact.event.status.message : undefined;
    if (record(message)) {
        const priorMessage = view.task.history.find(item => item.messageId === message.messageId);
        requireFact(priorMessage === undefined || isDeepStrictEqual(priorMessage, message));
    }
    return persistServerFact(storage, fact.binding, fact.eventId, fact, draft);
}
/** Call inside the same original session write coordinator as consumeServerTaskWait.
 * A stale/live wait rejects without a cancellation receipt; retries confirm the original guarded fact.
 */
export async function cancelServerTaskWait(storage, input) {
    const captured = snapshot(input);
    text(captured.expectedWaitId);
    requireFact(captured.status.state === "TASK_STATE_CANCELED");
    const receipt = await appendServerTaskEvent(storage, { binding: captured.binding, eventId: captured.eventId,
        event: { kind: "status", expectedWaitId: captured.expectedWaitId, status: captured.status } });
    return { kind: "canceled", waitId: captured.expectedWaitId, receipt };
}
/** Publishes either a not-started admission wait or a pending live-tool suspension. */
export async function publishServerTaskWait(storage, input) {
    const captured = snapshot(input);
    const fact = { binding: captured.binding, eventId: captured.eventId,
        event: { kind: "wait", wait: captured.wait, release: captured.release } };
    serverEvent(fact);
    const prior = await saved(storage.transcript, serverOperation(fact.binding, fact.eventId));
    const draft = { type: "a2a_server_task_event", schemaVersion: 1, fact };
    if (prior.length)
        return confirmTranscriptCommitEntries(serverOperation(fact.binding, fact.eventId), fact, { sessionId: fact.binding.sessionId, turnId: fact.binding.runId, expectedEntries: [draft] }, prior);
    const entries = await serverEntries(storage);
    const view = readServerTask(entries, fact.binding);
    requireFact(view && isDeepStrictEqual(view.binding, fact.binding) && (!view.wait || view.wait.consumed)
        && view.execution.kind === "known" && !serverTerminalStates.includes(view.task.status.state)
        && view.currentRunId === captured.wait.sourceRunId
        && view.currentMessageId === captured.wait.sourceMessageId
        && !view.task.history.some(message => message.messageId === captured.wait.requestId)
        && Date.parse(captured.wait.createdAt) <= Date.now() && Date.now() < Date.parse(captured.wait.expiresAt));
    if (captured.release.kind === "not_started") {
        requireFact(view.task.status.state === "TASK_STATE_SUBMITTED");
        requireServerNotStarted(entries, captured.binding);
    }
    else {
        requireFact(captured.release.kind === "pending");
        requireExecutingWait(entries, captured.binding, captured.wait);
    }
    return persistServerFact(storage, fact.binding, fact.eventId, fact, draft);
}
/** Called only after the original exact cancellation and execution EOF have both completed. */
export async function releaseServerTaskWait(storage, input) {
    const captured = snapshot(input);
    serverBinding(captured.binding);
    text(captured.waitId);
    text(captured.sourceRunId);
    serverCancellation(captured.cancellation, captured.binding, captured.sourceRunId);
    const entries = await serverEntries(storage);
    const view = readServerTask(entries, captured.binding);
    requireFact(view && isDeepStrictEqual(view.binding, captured.binding) && view.wait
        && view.wait.wait.waitId === captured.waitId && view.wait.wait.sourceRunId === captured.sourceRunId);
    const terminal = serverRunTerminalFrom(entries, captured.binding, captured.sourceRunId);
    requirePermissionWaitDenied(entries, view.wait.wait);
    const fact = { binding: captured.binding, eventId: JSON.stringify(["wait-released", captured.waitId]),
        event: { kind: "wait_released", waitId: captured.waitId, release: { kind: "terminal_drained", terminal, cancellation: captured.cancellation } } };
    const prior = await saved(storage.transcript, serverOperation(captured.binding, fact.eventId));
    const draft = { type: "a2a_server_task_event", schemaVersion: 1, fact };
    if (prior.length)
        return confirmTranscriptCommitEntries(serverOperation(captured.binding, fact.eventId), fact, { sessionId: captured.binding.sessionId, turnId: captured.binding.runId, expectedEntries: [draft] }, prior);
    requireFact(view.execution.kind === "known" && !view.wait.consumed && view.wait.release.kind === "pending"
        && !serverTerminalStates.includes(view.task.status.state));
    return persistServerFact(storage, captured.binding, fact.eventId, fact, draft);
}
/** Only a fresh confirmed consumption grants this caller permission to start its new run. */
export async function consumeServerTaskWait(storage, input) {
    const captured = snapshot(input);
    serverBinding(captured.binding);
    text(captured.waitId);
    text(captured.resumeRunId);
    serverMessage(captured.message, captured.binding);
    requireFact(captured.message.role === "ROLE_USER");
    const entries = await serverEntries(storage);
    const view = readServerTask(entries, captured.binding);
    requireFact(view && isDeepStrictEqual(view.binding, captured.binding) && view.wait
        && view.wait.wait.waitId === captured.waitId);
    const eventId = JSON.stringify(["wait-consumed", captured.waitId]);
    const id = serverOperation(captured.binding, eventId);
    const previous = await saved(storage.transcript, id);
    if (previous.length) {
        const entry = previous[0];
        requireFact(previous.length === 1 && entry.type === "a2a_server_task_event" && entry.fact.event.kind === "wait_consumed"
            && entry.fact.event.waitId === captured.waitId && isDeepStrictEqual(entry.fact.event.message, captured.message));
        const receipt = confirmTranscriptCommitEntries(id, entry.fact, { sessionId: captured.binding.sessionId, turnId: captured.binding.runId,
            expectedEntries: [{ type: "a2a_server_task_event", schemaVersion: 1, fact: entry.fact }] }, previous);
        return { kind: "already_consumed", receipt, runId: entry.fact.event.resumeRunId };
    }
    requireFact(view.execution.kind === "known"
        && !serverTerminalStates.includes(view.task.status.state)
        && !view.wait.consumed && captured.resumeRunId !== captured.binding.runId
        && Date.now() < Date.parse(view.wait.wait.expiresAt)
        && !view.task.history.some(message => message.messageId === captured.message.messageId));
    if (view.wait.release.kind === "not_started")
        requireServerNotStarted(entries, captured.binding);
    else
        requireFact(view.wait.release.kind === "terminal_drained" && isDeepStrictEqual(view.wait.release.terminal, serverRunTerminalFrom(entries, captured.binding, view.wait.wait.sourceRunId)));
    if (view.wait.release.kind === "terminal_drained")
        requirePermissionWaitDenied(entries, view.wait.wait);
    requireUnusedServerRun(entries, captured.resumeRunId, captured.binding);
    const fact = { binding: captured.binding, eventId,
        event: { kind: "wait_consumed", waitId: captured.waitId, resumeRunId: captured.resumeRunId, message: captured.message } };
    const draft = { type: "a2a_server_task_event", schemaVersion: 1, fact };
    let fresh = false;
    const descriptor = { sessionId: captured.binding.sessionId, turnId: captured.binding.runId, expectedEntries: [draft] };
    const receipt = await commitTranscript(storage.transcript, id, fact, async () => {
        await storage.transcript.recordSessionEvent(captured.binding.sessionId, captured.binding.runId, draft);
        fresh = true;
    }, descriptor);
    try {
        const confirmedReceipt = confirmTranscriptCommitEntries(id, fact, descriptor, await saved(storage.transcript, id));
        requireFact(receipt.receiptId === confirmedReceipt.receiptId);
        return { kind: fresh ? "consumed" : "already_consumed", receipt: confirmedReceipt, runId: captured.resumeRunId };
    }
    catch (cause) {
        throw new CommitResultUnknownError({ ...receipt, confirmation: "unknown" }, cause);
    }
}
function requireFact(condition) {
    if (!condition)
        throw new Error("Invalid or conflicting A2A query fact");
}
function record(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function shape(value, required, optional = []) {
    requireFact(record(value) && required.every(key => Object.hasOwn(value, key))
        && Object.keys(value).every(key => required.includes(key) || optional.includes(key)));
}
function text(value) { requireFact(typeof value === "string" && value.trim().length > 0); }
function identity(value) {
    shape(value, identityKeys);
    for (const key of identityKeys)
        text(value[key]);
}
function hostUrl(value) {
    text(value);
    const parsed = new URL(value);
    requireFact(["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password && !parsed.hash
        && (parsed.protocol !== "http:" || ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)) && parsed.href === value);
}
function binding(value) {
    shape(value, bindingKeys);
    for (const key of ["bindingId", "projectKey", "sessionId"])
        text(value[key]);
    requireFact(Number.isSafeInteger(value.generation) && value.generation >= 0
        && value.protocolVersion === "1.0" && value.protocolBinding === "JSONRPC");
    hostUrl(value.endpoint);
    hostUrl(value.cardUrl);
    requireFact(new URL(value.endpoint).origin === new URL(value.cardUrl).origin);
}
function remote(value) {
    shape(value, ["taskId"], ["contextId"]);
    text(value.taskId);
    if (Object.hasOwn(value, "contextId"))
        text(value.contextId);
}
function target(value) {
    shape(value, ["originSend", "binding", "remote"]);
    identity(value.originSend);
    binding(value.binding);
    remote(value.remote);
    requireFact(value.originSend.projectKey === value.binding.projectKey && value.originSend.sessionId === value.binding.sessionId);
}
function sameScope(call, value) {
    requireFact(call.projectKey === value.projectKey && call.sessionId === value.sessionId);
}
function admission(value) {
    shape(value, ["call", "target", "request"]);
    identity(value.call);
    target(value.target);
    sameScope(value.call, value.target.binding);
    shape(value.request, ["method", "params"]);
    shape(value.request.params, ["id"], ["historyLength"]);
    requireFact(value.request.method === "GetTask" && value.request.params.id === value.target.remote.taskId
        && (value.request.params.historyLength === undefined || Number.isSafeInteger(value.request.params.historyLength)
            && value.request.params.historyLength >= 0));
}
function ref(value) {
    shape(value, ["call", "operationId", "receiptId", "entryId", "sequence"]);
    identity(value.call);
    for (const key of ["operationId", "receiptId", "entryId"])
        text(value[key]);
    requireFact(Number.isSafeInteger(value.sequence) && value.sequence > 0);
}
function observationInput(value) {
    shape(value, ["admission", "call", "observation"]);
    ref(value.admission);
    identity(value.call);
    requireFact(isDeepStrictEqual(value.admission.call, value.call));
    const observation = value.observation;
    shape(observation, ["target", "current"], ["lastConfirmation", "taskContent"]);
    target(observation.target);
    sameScope(value.call, observation.target.binding);
    requireFact(record(observation.current));
    if (observation.current.kind === "known") {
        shape(observation.current, ["kind", "state"]);
        requireFact(taskStates.includes(observation.current.state));
        requireFact(Object.hasOwn(observation, "lastConfirmation"));
    }
    else {
        shape(observation.current, ["kind", "failure"]);
        requireFact(observation.current.kind === "unknown");
        const failure = observation.current.failure;
        shape(failure, ["reason"], ["cause", "httpStatus", "rpcCode"]);
        requireFact(reasons.includes(failure.reason));
        if (Object.hasOwn(failure, "httpStatus"))
            requireFact(Number.isInteger(failure.httpStatus) && failure.httpStatus >= 100 && failure.httpStatus <= 599);
        if (Object.hasOwn(failure, "rpcCode"))
            requireFact(Number.isInteger(failure.rpcCode));
    }
    if (Object.hasOwn(observation, "lastConfirmation")) {
        const previous = observation.lastConfirmation;
        shape(previous, ["remote", "state", "source", "observedAt"]);
        remote(previous.remote);
        requireFact(taskStates.includes(previous.state) && previous.source === "task_query");
        text(previous.observedAt);
        requireFact(Number.isFinite(Date.parse(previous.observedAt)));
        requireFact(previous.remote.taskId === observation.target.remote.taskId);
        if (observation.current.kind === "known") {
            requireFact(previous.state === observation.current.state
                && (observation.target.remote.contextId === undefined || previous.remote.contextId === observation.target.remote.contextId));
        }
        else
            requireFact(previous.remote.contextId === observation.target.remote.contextId);
    }
    observationTaskContent(observation, observation.current.kind === "known" && record(observation.lastConfirmation)
        ? observation.lastConfirmation.remote : undefined);
}
function contentMetadata(value) {
    if (Object.hasOwn(value, "metadata"))
        requireFact(record(value.metadata));
    if (Object.hasOwn(value, "extensions"))
        requireFact(Array.isArray(value.extensions)
            && value.extensions.every(item => typeof item === "string"));
}
function observationTaskContent(observation, currentRemote) {
    if (!Object.hasOwn(observation, "taskContent"))
        return;
    remote(currentRemote);
    const value = observation.taskContent;
    requireFact(record(value));
    shape(value, value.kind === "supported" ? ["kind", "taskId", "artifacts", "usage"] : ["kind", "taskId", "issue"], ["contextId", "statusMessage", "history"]);
    requireFact(value.taskId === currentRemote.taskId && value.contextId === currentRemote.contextId);
    text(value.taskId);
    if (Object.hasOwn(value, "contextId"))
        text(value.contextId);
    if (value.kind === "unsupported") {
        shape(value.issue, ["path", "reason"]);
        text(value.issue.path);
        text(value.issue.reason);
        return;
    }
    requireFact(value.kind === "supported");
    shape(value.usage, ["availability"]);
    requireFact(value.usage.availability === "unavailable" && Array.isArray(value.artifacts));
    if (value.statusMessage !== undefined)
        mappedMessage(value.statusMessage, currentRemote);
    if (value.history !== undefined) {
        requireFact(Array.isArray(value.history));
        for (const item of value.history)
            mappedMessage(item, currentRemote);
    }
    const ids = new Set();
    for (const [index, artifact] of value.artifacts.entries()) {
        shape(artifact, ["index", "artifactId", "canonical", "parts"], ["name", "description", "metadata", "extensions"]);
        text(artifact.artifactId);
        requireFact(artifact.index === index && !ids.has(artifact.artifactId));
        ids.add(artifact.artifactId);
        for (const key of ["name", "description"])
            if (Object.hasOwn(artifact, key))
                requireFact(typeof artifact[key] === "string");
        contentMetadata(artifact);
        shape(artifact.canonical, ["role", "content"]);
        requireFact(artifact.canonical.role === "assistant" && Array.isArray(artifact.canonical.content)
            && Array.isArray(artifact.parts) && artifact.parts.length > 0 && artifact.parts.length === artifact.canonical.content.length);
        for (const [partIndex, part] of artifact.parts.entries()) {
            shape(part, ["index", "content"], ["value", "filename", "mediaType", "metadata", "extensions"]);
            requireFact(part.index === partIndex && ["text", "url", "raw", "data"].includes(part.content));
            for (const key of ["filename", "mediaType"])
                if (Object.hasOwn(part, key))
                    requireFact(typeof part[key] === "string");
            contentMetadata(part);
            const block = artifact.canonical.content[partIndex];
            shape(block, ["type", "text"]);
            requireFact(block.type === "text" && typeof block.text === "string");
            if (Object.hasOwn(part, "value")) {
                const { index: _index, content: kind, value: payload, ...extra } = part;
                const mapped = mapA2AMessage({ messageId: "part-validation", role: "ROLE_AGENT", contextId: currentRemote.contextId ?? "part-validation",
                    parts: [{ [kind]: payload, ...extra }] });
                requireFact(mapped.ok && isDeepStrictEqual(mapped.value.canonical.content[0], block));
            }
            else
                requireFact(part.content === "text" || part.content === "url");
        }
    }
}
function mappedMessage(value, currentRemote) {
    requireFact(record(value) && record(value.source) && Array.isArray(value.parts));
    const { kind: _kind, ...source } = value.source;
    requireFact(value.source.kind === "message" && record(value.canonical));
    const parts = value.parts.map(part => {
        requireFact(record(part) && Object.hasOwn(part, "value"));
        const { index: _index, content: kind, value: payload, ...extra } = part;
        return { [kind]: payload, ...extra };
    });
    const mapped = mapA2AMessage({ ...source, role: value.canonical.role === "user" ? "ROLE_USER" : "ROLE_AGENT", parts });
    requireFact(mapped.ok && isDeepStrictEqual(mapped.value, value)
        && (source.taskId === undefined || source.taskId === currentRemote.taskId)
        && (source.contextId === undefined || source.contextId === currentRemote.contextId));
}
function freeze(value) {
    if (value && typeof value === "object") {
        Object.values(value).forEach(freeze);
        Object.freeze(value);
    }
    return value;
}
function snapshot(value) {
    const cloned = structuredClone(value);
    const json = JSON.parse(JSON.stringify(cloned));
    requireFact(isDeepStrictEqual(cloned, json));
    return freeze(json);
}
function operation(call, kind) {
    return JSON.stringify(["a2a", call.projectKey, call.sessionId, call.turnId, call.operationId, kind]);
}
function admittedDraft(query) {
    return { type: "a2a_call_admitted", schemaVersion: 1, action: "query", query };
}
function observedDraft(query) {
    return { type: "a2a_call_observed", schemaVersion: 1, action: "query", query };
}
function descriptor(call, draft) {
    return { sessionId: call.sessionId, turnId: call.turnId, expectedEntries: [draft] };
}
function confirmed(call, receipt) {
    requireFact(receipt.confirmation === "entries" && receipt.entries.length === 1);
    const entry = receipt.entries[0];
    return freeze({ receipt, fact: { call, operationId: receipt.operationId, receiptId: receipt.receiptId, entryId: entry.entryId, sequence: entry.sequence } });
}
function confirm(entries, call, kind, input, draft) {
    const id = operation(call, kind);
    return confirmed(call, confirmTranscriptCommitEntries(id, input, descriptor(call, draft), entries));
}
async function saved(writer, id) {
    if (!writer.queryCommitEntries)
        throw new Error("A2A query facts require original commit read capability");
    return writer.queryCommitEntries(id);
}
async function persist(writer, call, kind, input, draft) {
    const id = operation(call, kind);
    const prior = await saved(writer, id);
    if (prior.length)
        return confirm(prior, call, kind, input, draft);
    const receipt = await commitTranscript(writer, id, input, async () => {
        await writer.recordSessionEvent(call.sessionId, call.turnId, draft);
    }, descriptor(call, draft));
    try {
        const checked = confirm(await saved(writer, id), call, kind, input, draft);
        requireFact(checked.receipt.receiptId === receipt.receiptId);
        return checked;
    }
    catch (cause) {
        logCaughtError("a2a.fact.confirmation_unconfirmed", cause, "warn", () => ({
            sessionId: call.sessionId, turnId: call.turnId, operationId: call.operationId,
        }));
        throw new CommitResultUnknownError({ ...receipt, confirmation: "unknown" }, cause);
    }
}
function entryAt(entries, value, kind) {
    ref(value);
    requireFact(value.operationId === operation(value.call, kind));
    const found = entries.filter(entry => entry.runtimeCommit?.operationId === value.operationId);
    requireFact(found.length === 1 && entries.filter(entry => entry.entryId === value.entryId).length === 1);
    const entry = found[0];
    requireFact(entry.type === "a2a_call_admitted" || entry.type === "a2a_call_observed");
    requireFact(entry.type === `a2a_call_${kind}` && entry.schemaVersion === 1 && entry.action === "query");
    if (entry.type === "a2a_call_admitted")
        admission(entry.query);
    else if (entry.type === "a2a_call_observed")
        observationInput(entry.query);
    else
        throw new Error("Invalid A2A query event");
    requireFact(isDeepStrictEqual(entry.query.call, value.call));
    const draft = entry.type === "a2a_call_admitted" ? admittedDraft(entry.query) : observedDraft(entry.query);
    const checked = confirm(found, value.call, kind, entry.query, draft);
    requireFact(isDeepStrictEqual(checked.fact, value));
    return entry;
}
export async function admitA2ACall(writer, input) {
    const query = snapshot(input);
    admission(query);
    return persist(writer, query.call, "admitted", query, admittedDraft(query));
}
export async function appendA2AObservation(writer, input) {
    const query = snapshot(input);
    observationInput(query);
    const original = entryAt(await saved(writer, query.admission.operationId), query.admission, "admitted");
    requireFact(original.type === "a2a_call_admitted" && isDeepStrictEqual(original.query.target, query.observation.target));
    return persist(writer, query.call, "observed", query, observedDraft(query));
}
/** Pure read of validated original entries. This never authorizes or replays a send. */
export function readA2ATarget(entries, input) {
    const request = snapshot(input);
    binding(request.binding);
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
function sendAdmission(value) {
    shape(value, ["call", "originSend", "binding", "request"]);
    identity(value.call);
    identity(value.originSend);
    binding(value.binding);
    sameScope(value.call, value.binding);
    requireFact(isDeepStrictEqual(value.call, value.originSend));
    requireFact(isA2AFirstSendRequest(value.request));
}
function sendObservation(value) {
    shape(value, ["admission", "call", "observation"]);
    ref(value.admission);
    identity(value.call);
    requireFact(isDeepStrictEqual(value.admission.call, value.call));
    const observation = value.observation;
    shape(observation, ["originSend", "binding", "requestMessageId", "current"], ["taskContent"]);
    identity(observation.originSend);
    binding(observation.binding);
    sameScope(value.call, observation.binding);
    requireFact(isDeepStrictEqual(value.call, observation.originSend));
    text(observation.requestMessageId);
    const current = observation.current;
    requireFact(record(current));
    if (current.kind === "unknown") {
        shape(current, ["kind", "failure"]);
        const failure = current.failure;
        shape(failure, ["reason"], ["cause", "httpStatus", "rpcCode"]);
        requireFact(reasons.includes(failure.reason));
        if (Object.hasOwn(failure, "httpStatus"))
            requireFact(Number.isInteger(failure.httpStatus) && failure.httpStatus >= 100 && failure.httpStatus <= 599);
        if (Object.hasOwn(failure, "rpcCode"))
            requireFact(Number.isInteger(failure.rpcCode));
    }
    else {
        requireFact(current.kind === "task" || current.kind === "message");
        shape(current, current.kind === "task" ? ["kind", "remote", "state", "source", "observedAt"] : ["kind", "remote", "source", "observedAt"]);
        requireFact(current.source === "send_response");
        text(current.observedAt);
        requireFact(Number.isFinite(Date.parse(current.observedAt)));
        if (current.kind === "task") {
            remote(current.remote);
            requireFact(taskStates.includes(current.state));
        }
        else {
            shape(current.remote, ["messageId", "contextId"]);
            text(current.remote.messageId);
            text(current.remote.contextId);
        }
    }
    observationTaskContent(observation, current.kind === "task" ? current.remote : undefined);
}
function sendAdmittedDraft(send) {
    return { type: "a2a_call_admitted", schemaVersion: 1, action: "send", send };
}
function sendObservedDraft(send) {
    return { type: "a2a_call_observed", schemaVersion: 1, action: "send", send };
}
function sendEntryAt(entries, value, kind) {
    ref(value);
    requireFact(value.operationId === operation(value.call, kind));
    const found = entries.filter(entry => entry.runtimeCommit?.operationId === value.operationId);
    requireFact(found.length === 1 && entries.filter(entry => entry.entryId === value.entryId).length === 1);
    const entry = found[0];
    requireFact(entry.type === "a2a_call_admitted" || entry.type === "a2a_call_observed");
    requireFact(entry.type === `a2a_call_${kind}` && entry.schemaVersion === 1 && entry.action === "send");
    if (entry.type === "a2a_call_admitted")
        sendAdmission(entry.send);
    else
        sendObservation(entry.send);
    requireFact(isDeepStrictEqual(entry.send.call, value.call));
    const draft = entry.type === "a2a_call_admitted" ? sendAdmittedDraft(entry.send) : sendObservedDraft(entry.send);
    requireFact(isDeepStrictEqual(confirm(found, value.call, kind, entry.send, draft).fact, value));
    return entry;
}
/** Only this invocation's successful original save can mint one live object. Receipts cannot. */
export async function prepareLiveA2ASend(writer, input, createLive) {
    const send = snapshot(input);
    sendAdmission(send);
    return prepareFresh(writer, send, sendAdmittedDraft(send), createLive);
}
async function prepareFresh(writer, input, draft, createLive) {
    if (!writer.queryCommitEntries)
        throw new Error("A2A live facts require original commit read capability");
    const id = operation(input.call, "admitted");
    let fresh = false;
    const receipt = await commitTranscript(writer, id, input, async (recovery) => {
        requireFact(recovery.nextEntryIndex === 0 && recovery.confirmedEntries.length === 0);
        await writer.recordSessionEvent(input.call.sessionId, input.call.turnId, draft);
        fresh = true;
    }, descriptor(input.call, draft));
    let admission;
    try {
        admission = confirm(await saved(writer, id), input.call, "admitted", input, draft);
        requireFact(admission.receipt.receiptId === receipt.receiptId);
    }
    catch (cause) {
        logCaughtError("a2a.live.confirmation_unconfirmed", cause, "warn", () => ({
            sessionId: input.call.sessionId, turnId: input.call.turnId, operationId: input.call.operationId,
        }));
        throw new CommitResultUnknownError({ ...receipt, confirmation: "unknown" }, cause);
    }
    if (!fresh)
        throw new Error("A2A admission is not fresh; live capability cannot be reconstructed");
    return Object.freeze({ admission, live: createLive(admission) });
}
export async function appendA2ASendObservation(writer, input) {
    const send = snapshot(input);
    sendObservation(send);
    const original = sendEntryAt(await saved(writer, send.admission.operationId), send.admission, "admitted");
    requireFact(original.type === "a2a_call_admitted"
        && isDeepStrictEqual(original.send.originSend, send.observation.originSend)
        && isDeepStrictEqual(original.send.binding, send.observation.binding)
        && original.send.request.message.messageId === send.observation.requestMessageId);
    return persist(writer, send.call, "observed", send, sendObservedDraft(send));
}
/** Cold facts have no live constructor, callback or send permission. */
export function readA2ASendFacts(entries, input) {
    const request = snapshot(input);
    binding(request.binding);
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
function cancelConfirmation(value) {
    shape(value, ["remote", "state", "source", "observedAt"]);
    remote(value.remote);
    requireFact(taskStates.includes(value.state)
        && ["send_response", "task_query", "cancel_response"].includes(value.source));
    text(value.observedAt);
    requireFact(Number.isFinite(Date.parse(value.observedAt)));
}
function cancelAdmission(value) {
    shape(value, ["call", "target", "targetSource", "request"], ["previousConfirmation"]);
    identity(value.call);
    target(value.target);
    sameScope(value.call, value.target.binding);
    shape(value.targetSource, ["kind", "admission", "observation"]);
    requireFact(value.targetSource.kind === "send" || value.targetSource.kind === "query");
    ref(value.targetSource.admission);
    ref(value.targetSource.observation);
    shape(value.request, ["id"]);
    requireFact(value.request.id === value.target.remote.taskId);
    if (Object.hasOwn(value, "previousConfirmation")) {
        cancelConfirmation(value.previousConfirmation);
        requireFact(isDeepStrictEqual(value.previousConfirmation.remote, value.target.remote));
    }
}
function cancelObservation(value) {
    shape(value, ["admission", "call", "observation"]);
    ref(value.admission);
    identity(value.call);
    requireFact(isDeepStrictEqual(value.admission.call, value.call));
    const observation = value.observation;
    shape(observation, ["target", "current"], ["lastConfirmation", "taskContent"]);
    target(observation.target);
    sameScope(value.call, observation.target.binding);
    const current = observation.current;
    requireFact(record(current));
    if (current.kind === "known") {
        shape(current, ["kind", "state"]);
        requireFact(taskStates.includes(current.state));
        requireFact(Object.hasOwn(observation, "lastConfirmation"));
    }
    else {
        shape(current, ["kind", "failure"]);
        requireFact(current.kind === "unknown");
        const failure = current.failure;
        shape(failure, ["reason"], ["cause", "httpStatus", "rpcCode"]);
        requireFact([...reasons, "not_cancelable"].includes(failure.reason));
        if (Object.hasOwn(failure, "httpStatus"))
            requireFact(Number.isInteger(failure.httpStatus) && failure.httpStatus >= 100 && failure.httpStatus <= 599);
        if (Object.hasOwn(failure, "rpcCode"))
            requireFact(Number.isInteger(failure.rpcCode));
    }
    if (Object.hasOwn(observation, "lastConfirmation")) {
        const confirmation = observation.lastConfirmation;
        cancelConfirmation(confirmation);
        requireFact(confirmation.remote.taskId === observation.target.remote.taskId
            && (observation.target.remote.contextId === undefined || confirmation.remote.contextId === observation.target.remote.contextId));
        if (current.kind === "known")
            requireFact(confirmation.source === "cancel_response" && confirmation.state === current.state);
    }
    observationTaskContent(observation, current.kind === "known" && record(observation.lastConfirmation)
        ? observation.lastConfirmation.remote : undefined);
}
function cancelAdmittedDraft(cancel) {
    return { type: "a2a_call_admitted", schemaVersion: 1, action: "cancel", cancel };
}
function cancelObservedDraft(cancel) {
    return { type: "a2a_call_observed", schemaVersion: 1, action: "cancel", cancel };
}
function cancelEntryAt(entries, value, kind) {
    ref(value);
    requireFact(value.operationId === operation(value.call, kind));
    const found = entries.filter(entry => entry.runtimeCommit?.operationId === value.operationId);
    requireFact(found.length === 1 && entries.filter(entry => entry.entryId === value.entryId).length === 1);
    const entry = found[0];
    requireFact(entry.type === "a2a_call_admitted" || entry.type === "a2a_call_observed");
    requireFact(entry.type === `a2a_call_${kind}` && entry.schemaVersion === 1 && entry.action === "cancel");
    if (entry.type === "a2a_call_admitted")
        cancelAdmission(entry.cancel);
    else
        cancelObservation(entry.cancel);
    requireFact(isDeepStrictEqual(entry.cancel.call, value.call));
    const draft = entry.type === "a2a_call_admitted" ? cancelAdmittedDraft(entry.cancel) : cancelObservedDraft(entry.cancel);
    requireFact(isDeepStrictEqual(confirm(found, value.call, kind, entry.cancel, draft).fact, value));
    return entry;
}
function taskSource(entries, binding, source) {
    const refs = { binding, admission: source.admission, observation: source.observation };
    if (source.kind === "send") {
        const facts = readA2ASendFacts(entries, refs);
        const current = facts.observation.current;
        requireFact(current.kind === "task");
        return { target: { originSend: facts.admitted.originSend, binding: facts.admitted.binding, remote: current.remote },
            previous: { remote: current.remote, state: current.state, source: current.source, observedAt: current.observedAt },
            requestMessageId: facts.admitted.request.message.messageId };
    }
    const facts = readA2ATarget(entries, refs);
    const previous = facts.observation.lastConfirmation;
    return { target: { ...facts.target, remote: previous?.remote ?? facts.target.remote }, ...(previous ? { previous } : {}) };
}
function checkCancelSource(entries, cancel) {
    const original = taskSource(entries, cancel.target.binding, cancel.targetSource);
    requireFact(isDeepStrictEqual(cancel.target, original.target) && isDeepStrictEqual(cancel.previousConfirmation, original.previous));
}
async function cancelSourceEntries(writer, source) {
    return [...await saved(writer, source.admission.operationId), ...await saved(writer, source.observation.operationId)];
}
function checkCancelObservation(admitted, observed) {
    requireFact(isDeepStrictEqual(admitted.call, observed.call) && isDeepStrictEqual(admitted.target, observed.observation.target));
    if (observed.observation.current.kind === "unknown") {
        requireFact(isDeepStrictEqual(admitted.previousConfirmation, observed.observation.lastConfirmation));
    }
}
/** Cold source facts identify a target; only this call's fresh save can mint its live cancel. */
export async function prepareLiveA2ACancel(writer, input, createLive) {
    const cancel = snapshot(input);
    cancelAdmission(cancel);
    checkCancelSource(await cancelSourceEntries(writer, cancel.targetSource), cancel);
    return prepareFresh(writer, cancel, cancelAdmittedDraft(cancel), createLive);
}
export async function appendA2ACancelObservation(writer, input) {
    const cancel = snapshot(input);
    cancelObservation(cancel);
    const original = cancelEntryAt(await saved(writer, cancel.admission.operationId), cancel.admission, "admitted");
    requireFact(original.type === "a2a_call_admitted");
    checkCancelSource(await cancelSourceEntries(writer, original.cancel.targetSource), original.cancel);
    checkCancelObservation(original.cancel, cancel);
    return persist(writer, cancel.call, "observed", cancel, cancelObservedDraft(cancel));
}
/** The entries must include the exact source facts and cancel facts. No recovery writes or live state. */
export function readA2ACancelFacts(entries, input) {
    const request = snapshot(input);
    binding(request.binding);
    const admitted = cancelEntryAt(entries, request.admission, "admitted");
    const observed = cancelEntryAt(entries, request.observation, "observed");
    requireFact(admitted.type === "a2a_call_admitted" && observed.type === "a2a_call_observed"
        && isDeepStrictEqual(admitted.cancel.target.binding, request.binding)
        && isDeepStrictEqual(observed.cancel.admission, request.admission));
    checkCancelSource(entries, admitted.cancel);
    checkCancelObservation(admitted.cancel, observed.cancel);
    return snapshot({ provenance: "local_cancel_observation", admitted: admitted.cancel, observation: observed.cancel.observation });
}
function followupAdmission(value) {
    shape(value, ["call", "target", "targetSource", "request"], ["previousConfirmation"]);
    identity(value.call);
    target(value.target);
    sameScope(value.call, value.target.binding);
    shape(value.targetSource, ["kind", "admission", "observation"]);
    requireFact(value.targetSource.kind === "send" || value.targetSource.kind === "query");
    ref(value.targetSource.admission);
    ref(value.targetSource.observation);
    requireFact(isA2AFollowupRequest(value.request, value.target));
    if (Object.hasOwn(value, "previousConfirmation")) {
        cancelConfirmation(value.previousConfirmation);
        requireFact(value.previousConfirmation.source !== "cancel_response"
            && isDeepStrictEqual(value.previousConfirmation.remote, value.target.remote)
            && !["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"].includes(value.previousConfirmation.state));
    }
}
function checkFollowupSource(entries, input) {
    const original = taskSource(entries, input.target.binding, input.targetSource);
    requireFact(isDeepStrictEqual(input.target, original.target) && isDeepStrictEqual(input.previousConfirmation, original.previous)
        && input.request.message.messageId !== original.requestMessageId);
}
function followupObservation(value) {
    shape(value, ["admission", "call", "observation"]);
    ref(value.admission);
    identity(value.call);
    requireFact(isDeepStrictEqual(value.admission.call, value.call));
    const observation = value.observation;
    shape(observation, ["target", "requestMessageId", "current"], ["lastConfirmation", "taskContent"]);
    target(observation.target);
    sameScope(value.call, observation.target.binding);
    text(observation.requestMessageId);
    const current = observation.current;
    requireFact(record(current));
    if (current.kind === "unknown") {
        shape(current, ["kind", "failure"]);
        const failure = current.failure;
        shape(failure, ["reason"], ["cause", "httpStatus", "rpcCode"]);
        requireFact(reasons.includes(failure.reason));
        if (Object.hasOwn(failure, "httpStatus"))
            requireFact(Number.isInteger(failure.httpStatus) && failure.httpStatus >= 100 && failure.httpStatus <= 599);
        if (Object.hasOwn(failure, "rpcCode"))
            requireFact(Number.isInteger(failure.rpcCode));
    }
    else {
        requireFact(current.kind === "task" || current.kind === "message");
        shape(current, current.kind === "task" ? ["kind", "remote", "state", "source", "observedAt"] : ["kind", "remote", "source", "observedAt"]);
        requireFact(current.source === "send_response");
        text(current.observedAt);
        requireFact(Number.isFinite(Date.parse(current.observedAt)));
        if (current.kind === "task") {
            remote(current.remote);
            requireFact(taskStates.includes(current.state));
        }
        else {
            shape(current.remote, ["messageId", "taskId", "contextId"]);
            text(current.remote.messageId);
            text(current.remote.taskId);
            text(current.remote.contextId);
        }
        requireFact(record(current.remote) && current.remote.taskId === observation.target.remote.taskId
            && (observation.target.remote.contextId === undefined || current.remote.contextId === observation.target.remote.contextId));
    }
    if (Object.hasOwn(observation, "lastConfirmation")) {
        cancelConfirmation(observation.lastConfirmation);
        requireFact(observation.lastConfirmation.source !== "cancel_response");
    }
    if (current.kind === "task")
        requireFact(isDeepStrictEqual(observation.lastConfirmation, { remote: current.remote, state: current.state, source: current.source, observedAt: current.observedAt }));
    observationTaskContent(observation, current.kind === "task" ? current.remote : undefined);
}
function followupAdmittedDraft(followup) {
    return { type: "a2a_call_admitted", schemaVersion: 1, action: "followup", followup };
}
function followupObservedDraft(followup) {
    return { type: "a2a_call_observed", schemaVersion: 1, action: "followup", followup };
}
function followupEntryAt(entries, value, kind) {
    ref(value);
    requireFact(value.operationId === operation(value.call, kind));
    const found = entries.filter(entry => entry.runtimeCommit?.operationId === value.operationId);
    requireFact(found.length === 1 && entries.filter(entry => entry.entryId === value.entryId).length === 1);
    const entry = found[0];
    requireFact(entry.type === "a2a_call_admitted" || entry.type === "a2a_call_observed");
    requireFact(entry.type === `a2a_call_${kind}` && entry.schemaVersion === 1 && entry.action === "followup");
    if (entry.type === "a2a_call_admitted")
        followupAdmission(entry.followup);
    else
        followupObservation(entry.followup);
    requireFact(isDeepStrictEqual(entry.followup.call, value.call));
    const draft = entry.type === "a2a_call_admitted" ? followupAdmittedDraft(entry.followup) : followupObservedDraft(entry.followup);
    requireFact(isDeepStrictEqual(confirm(found, value.call, kind, entry.followup, draft).fact, value));
    return entry;
}
function checkFollowupObservation(admitted, observed) {
    requireFact(isDeepStrictEqual(admitted.call, observed.call) && isDeepStrictEqual(admitted.target, observed.observation.target)
        && admitted.request.message.messageId === observed.observation.requestMessageId);
    if (observed.observation.current.kind !== "task") {
        requireFact(isDeepStrictEqual(admitted.previousConfirmation, observed.observation.lastConfirmation));
    }
}
/** One explicit new message to the original task, never a retry of an earlier send. */
export async function prepareLiveA2AFollowup(writer, input, createLive) {
    const followup = snapshot(input);
    followupAdmission(followup);
    checkFollowupSource(await cancelSourceEntries(writer, followup.targetSource), followup);
    return prepareFresh(writer, followup, followupAdmittedDraft(followup), createLive);
}
export async function appendA2AFollowupObservation(writer, input) {
    const followup = snapshot(input);
    followupObservation(followup);
    const original = followupEntryAt(await saved(writer, followup.admission.operationId), followup.admission, "admitted");
    requireFact(original.type === "a2a_call_admitted");
    checkFollowupSource(await cancelSourceEntries(writer, original.followup.targetSource), original.followup);
    checkFollowupObservation(original.followup, followup);
    return persist(writer, followup.call, "observed", followup, followupObservedDraft(followup));
}
/** Exact source and followup facts only; no live object or recovery writes. */
export function readA2AFollowupFacts(entries, input) {
    const request = snapshot(input);
    binding(request.binding);
    const admitted = followupEntryAt(entries, request.admission, "admitted");
    const observed = followupEntryAt(entries, request.observation, "observed");
    requireFact(admitted.type === "a2a_call_admitted" && observed.type === "a2a_call_observed"
        && isDeepStrictEqual(admitted.followup.target.binding, request.binding)
        && isDeepStrictEqual(observed.followup.admission, request.admission));
    checkFollowupSource(entries, admitted.followup);
    checkFollowupObservation(admitted.followup, observed.followup);
    return snapshot({ provenance: "local_followup_observation", admitted: admitted.followup, observation: observed.followup.observation });
}
function observationSource(value) {
    shape(value, ["action", "admission", "observation"]);
    requireFact(["send", "query", "cancel", "followup"].includes(value.action));
    ref(value.admission);
    ref(value.observation);
}
export function readA2AObservationFacts(entries, input) {
    const request = snapshot(input);
    binding(request.binding);
    observationSource(request.source);
    const refs = { binding: request.binding, admission: request.source.admission, observation: request.source.observation };
    switch (request.source.action) {
        case "send": return { action: "send", facts: readA2ASendFacts(entries, refs) };
        case "query": return { action: "query", facts: readA2ATarget(entries, refs) };
        case "cancel": return { action: "cancel", facts: readA2ACancelFacts(entries, refs) };
        case "followup": return { action: "followup", facts: readA2AFollowupFacts(entries, refs) };
    }
}
/** Pure saved view after exact-source validation; never a delivery or receipt validator. */
export function readA2ATaskContent(facts, source) {
    const captured = snapshot(source);
    observationSource(captured);
    requireFact(facts.action === captured.action);
    const call = facts.action === "query" ? facts.facts.call : facts.facts.admitted.call;
    requireFact(isDeepStrictEqual(call, captured.admission.call) && isDeepStrictEqual(call, captured.observation.call));
    const content = facts.facts.observation.taskContent;
    return content === undefined ? Object.freeze({ kind: "unavailable", reason: "not_recorded" })
        : snapshot({ kind: "snapshot", source: captured, content });
}
/** Loads only the exact source and its bounded original target facts, without caching or recovery writes. */
export async function loadA2AObservationFacts(writer, input) {
    const request = snapshot(input);
    binding(request.binding);
    observationSource(request.source);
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
function terminalConsumer(value, selected) {
    shape(value, ["kind", "sessionId", "turnId", "subagentId", "subagentSessionId", "definitionId"]);
    requireFact(value.kind === "one-shot-subagent" && value.sessionId === selected.sessionId);
    for (const key of ["sessionId", "turnId", "subagentId", "subagentSessionId", "definitionId"])
        text(value[key]);
}
function consumptionOperation(consumer, selected, taskId) {
    return JSON.stringify(["a2a-terminal-consume", consumer.kind, consumer.sessionId, consumer.turnId, consumer.subagentId,
        consumer.subagentSessionId, consumer.definitionId, selected.bindingId, selected.generation, selected.projectKey,
        selected.sessionId, selected.endpoint, selected.cardUrl, selected.protocolVersion, selected.protocolBinding, taskId]);
}
function terminalFact(facts) {
    if (facts.action === "send") {
        const current = facts.facts.observation.current;
        requireFact(current.kind === "task" && terminalStates.includes(current.state));
        return { target: { originSend: facts.facts.admitted.originSend, binding: facts.facts.admitted.binding, remote: current.remote },
            confirmation: { remote: current.remote, state: current.state, source: current.source, observedAt: current.observedAt } };
    }
    if (facts.action === "followup") {
        const current = facts.facts.observation.current;
        requireFact(current.kind === "task" && terminalStates.includes(current.state));
        return { target: { ...facts.facts.admitted.target, remote: current.remote }, confirmation: facts.facts.observation.lastConfirmation };
    }
    const observation = facts.facts.observation;
    requireFact(observation.current.kind === "known" && terminalStates.includes(observation.current.state) && observation.lastConfirmation);
    return { target: { ...observation.target, remote: observation.lastConfirmation.remote }, confirmation: observation.lastConfirmation };
}
function consumptionDraft(consumption) {
    return { type: "a2a_terminal_consumed", schemaVersion: 1, consumption };
}
async function confirmedConsumption(writer, entries, id) {
    requireFact(entries.length === 1);
    const entry = entries[0];
    requireFact(entry.type === "a2a_terminal_consumed" && entry.schemaVersion === 1);
    const value = snapshot(entry.consumption);
    shape(value, ["consumer", "target", "source", "confirmation"]);
    target(value.target);
    terminalConsumer(value.consumer, value.target.binding);
    observationSource(value.source);
    cancelConfirmation(value.confirmation);
    requireFact(entry.sessionId === value.consumer.sessionId && entry.turnId === value.consumer.turnId
        && id === consumptionOperation(value.consumer, value.target.binding, value.target.remote.taskId));
    const original = terminalFact(await loadA2AObservationFacts(writer, { binding: value.target.binding, source: value.source }));
    requireFact(isDeepStrictEqual(original.target, value.target) && isDeepStrictEqual(original.confirmation, value.confirmation));
    const receipt = confirmTranscriptCommitEntries(id, value, { sessionId: entry.sessionId, turnId: entry.turnId, expectedEntries: [consumptionDraft(value)] }, entries);
    return { consumption: value, confirmed: confirmed(value.source.observation.call, receipt) };
}
function compatibleConsumption(stored, input) {
    return isDeepStrictEqual(stored.consumer, input.consumer) && isDeepStrictEqual(stored.target.binding, input.target.binding)
        && stored.target.remote.taskId === input.target.remote.taskId && stored.confirmation.state === input.confirmation.state
        && (stored.target.remote.contextId === undefined || input.target.remote.contextId === undefined
            || stored.target.remote.contextId === input.target.remote.contextId);
}
function consumedResult(kind, value) {
    return snapshot({ kind, ...value.confirmed, target: value.consumption.target, confirmation: value.consumption.confirmation });
}
/** Commits only a per-consumer terminal fact. This never runs network requests, hooks, or completion reports. */
export async function consumeA2ATerminal(writer, input) {
    const request = snapshot(input);
    binding(request.binding);
    terminalConsumer(request.consumer, request.binding);
    observationSource(request.source);
    const current = terminalFact(await loadA2AObservationFacts(writer, request));
    const value = snapshot({ consumer: request.consumer, ...current, source: request.source });
    const id = consumptionOperation(value.consumer, request.binding, value.target.remote.taskId);
    const existing = await saved(writer, id);
    if (existing.length) {
        const stored = await confirmedConsumption(writer, existing, id);
        return compatibleConsumption(stored.consumption, value) ? consumedResult("already_consumed", stored) : { kind: "unknown", reason: "terminal_conflict" };
    }
    let fresh = false;
    let commitReturned = false;
    try {
        const receipt = await commitTranscript(writer, id, value, async (recovery) => {
            requireFact(recovery.nextEntryIndex === 0 && recovery.confirmedEntries.length === 0);
            await writer.recordSessionEvent(value.consumer.sessionId, value.consumer.turnId, consumptionDraft(value));
            fresh = true;
        }, { sessionId: value.consumer.sessionId, turnId: value.consumer.turnId, expectedEntries: [consumptionDraft(value)] });
        commitReturned = true;
        const stored = await confirmedConsumption(writer, await saved(writer, id), id);
        requireFact(stored.confirmed.receipt.receiptId === receipt.receiptId);
        return compatibleConsumption(stored.consumption, value) ? consumedResult(fresh ? "consumed" : "already_consumed", stored)
            : { kind: "unknown", reason: "terminal_conflict" };
    }
    catch (cause) {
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
