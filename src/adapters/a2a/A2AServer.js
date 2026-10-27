import { randomUUID } from "node:crypto";
import { validatePortAssembly } from "../../composition/portAssembly.js";
import { createServer } from "node:http";
import { isDeepStrictEqual } from "node:util";
import { createGatewayTurnExecution } from "../../agent/runtime/GatewayTurnExecution.js";
import { validateA2AServerExecutingInputContinuation, validateA2AServerExecutingPermissionContinuation } from "../../permission/A2AServerContinuationPolicy.js";
import { createA2AServerPermissionBridge } from "../../permission/A2AServerPermissionBridge.js";
import { logCaughtError } from "../../composition/catchLogging.js";
import { mapA2AMessage } from "./A2AContentMapper.js";
const terminal = new Set(["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"]);
function record(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
function rpcError(code, message) { return Object.assign(new Error(message), { rpcCode: code }); }
function length(value) {
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 0))
        throw rpcError(-32602, "Invalid historyLength");
    return value;
}
/** Network/delivery adapter. Task state is always read from the original native facts. */
export async function startA2AServer(options) {
    validatePortAssembly({ contract: "A2AServer.facts", version: "1", implementationId: "host-selected A2A native facts",
        owner: "A2AServer", scope: { kind: "project", id: options.scope.projectRoot }, port: options.facts,
        methods: ["read", "admit", "append"], optionalMethods: ["suspend", "consume", "release"], entities: ["a2a.server.task"],
        gaps: "A2A 1.0 subset; canonical task and wait facts remain native session owner; network delivery is not a task receipt.",
        lifecycle: { activate: "Validate original facts port before binding listener.", ready: "Await HTTP listen.", stopAccepting: "Seal requests before aborting active projections.",
            drain: "Await requests, releases and session closures.", dispose: "Close original listener and active tasks.", rollback: "Failed preparation closes allocated original session; native facts retain recovery identity." } });
    if (options.continuation && (!options.facts.suspend || !options.facts.consume))
        throw new Error("Continuation requires original wait facts");
    const active = new Map();
    const requests = new Set();
    const releases = new Set();
    const sessionClosures = new Map();
    const closeSession = (sessionKey) => {
        let closing = sessionClosures.get(sessionKey);
        if (!closing) {
            closing = options.gateway.closeSession({ sessionKey, reason: "a2a_task_closed" });
            sessionClosures.set(sessionKey, closing);
        }
        return closing;
    };
    let accepting = true;
    let endpoint = "";
    const scopeFor = (id) => {
        if (typeof id !== "string" || !id.trim())
            throw rpcError(-32602, "Task id required");
        return { projectKey: options.scope.projectRoot, sessionId: id, taskId: id };
    };
    const get = async (id, historyLength) => {
        const found = await options.facts.read(scopeFor(id), historyLength);
        if (!found)
            throw rpcError(-32001, "Task not found");
        return found;
    };
    const publish = async (task, event) => {
        const subscribers = [...task.subscribers];
        const results = await Promise.allSettled(subscribers.map(send => send(event)));
        results.forEach((result, index) => {
            if (result.status === "rejected") {
                task.subscribers.delete(subscribers[index]);
                subscribers[index].close();
                logCaughtError("a2a.server.subscriber_detached", result.reason, "debug");
            }
        });
    };
    const save = async (task, event, runId, wire) => {
        await options.facts.append({ binding: task.binding, eventId: randomUUID(), runId, event });
        if (wire)
            await publish(task, wire);
    };
    const setStatus = async (task, state, runId, message) => {
        const status = { state, timestamp: new Date().toISOString(), ...(message ? { message } : {}) };
        await save(task, { kind: "status", status }, runId, { statusUpdate: { taskId: task.binding.taskId, contextId: task.binding.contextId, status } });
    };
    const closeBridge = async (task) => {
        try {
            await task.permission.close();
        }
        catch (cause) {
            logCaughtError("a2a.server.permission_close", cause, "warn", { sessionId: task.binding.sessionId });
            throw cause;
        }
    };
    const execute = async (bound, message, authorization, runId = bound.runId, suspendPermission = true) => {
        const mapped = mapA2AMessage(message);
        if (!mapped.ok || message.role !== "ROLE_USER")
            throw rpcError(-32602, "Invalid user message");
        const permission = await createA2AServerPermissionBridge({ scope: options.scope,
            gateway: options.gateway, sessionKey: bound.sessionId, authorization });
        let current;
        let start;
        const admitted = new Promise(resolve => { start = resolve; });
        let interrupt;
        const interrupted = new Promise(resolve => { interrupt = resolve; });
        let uncertain = false;
        let pendingWait;
        let waitCancellation;
        const blocks = new Map();
        const execution = createGatewayTurnExecution({ gateway: {
                abortTurnWithConfirmation: options.gateway.abortTurnWithConfirmation?.bind(options.gateway),
                submitTurn: async function* (input) { await admitted; yield* options.gateway.submitTurn(input); },
            }, input: {
                sessionKey: bound.sessionId, projectKey: options.scope.projectRoot, workspaceCwd: options.scope.projectRoot,
                channelKey: "api_server", runId, message: mapped.value.canonical.content.map(block => "text" in block ? block.text : "").join("\n\n"),
                canPrompt: true, canElicit: false, interactionBinding: permission.binding,
                ...(options.facts.release ? { sdkSessionConfig: { userDialogKinds: ["input"] } } : {}),
            }, onEvent: async (event) => {
                await current?.eventGate;
                if (current?.projectionFailure)
                    throw current.projectionFailure;
                if (event.type === "assistant_text_delta" || event.type === "assistant_block" && event.kind === "text") {
                    const id = event.blockId ?? runId;
                    const prior = blocks.get(id) ?? "";
                    const text = event.type === "assistant_block" ? event.text : prior + event.text;
                    if (event.type === "assistant_block" && blocks.has(id)) {
                        if (prior !== text)
                            throw new Error("Assistant snapshot conflicts with deltas");
                        return;
                    }
                    blocks.set(id, text);
                    const artifact = { artifactId: `${runId}:${id}`, parts: [{ text: event.type === "assistant_text_delta" ? event.text : text }] };
                    const append = event.type === "assistant_text_delta" && prior.length > 0;
                    await save(current, { kind: "artifact", artifact, append, lastChunk: event.type === "assistant_block" }, runId, { artifactUpdate: { taskId: bound.taskId, contextId: bound.contextId, artifact, append, lastChunk: event.type === "assistant_block" } });
                }
                else if (event.type === "user_dialog_request" && event.dialogKind === "input" && options.facts.suspend && options.facts.release) {
                    if (pendingWait)
                        throw new Error("Only one executing input wait can be suspended");
                    const now = Date.now();
                    pendingWait = { waitId: randomUUID(), kind: "input", requestId: event.requestId,
                        sourceMessageId: message.messageId, sourceRunId: runId,
                        createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 15 * 60 * 1000).toISOString(),
                        request: { profile: "executing_input", prompt: event.prompt, toolCallId: event.toolCallId, toolName: event.toolName } };
                    await options.facts.suspend({ binding: bound, eventId: randomUUID(), wait: pendingWait, release: { kind: "pending" } });
                    waitCancellation = current.execution.cancel("a2a_input_suspended");
                    void waitCancellation.catch(cause => { logCaughtError("a2a.server.input_cancel", cause, "warn", { sessionId: bound.sessionId, runId }); });
                }
                else if (event.type === "permission_request") {
                    if (suspendPermission && options.facts.suspend && options.facts.release && event.toolCallId) {
                        if (pendingWait)
                            throw new Error("Only one executing wait can be suspended");
                        const now = Date.now();
                        pendingWait = { waitId: randomUUID(), kind: "permission", requestId: event.requestId,
                            sourceMessageId: message.messageId, sourceRunId: runId,
                            createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 15 * 60 * 1000).toISOString(),
                            request: { profile: "executing_permission", prompt: `Approve a new turn for ${event.toolName}.`, toolCallId: event.toolCallId, toolName: event.toolName } };
                        await options.facts.suspend({ binding: bound, eventId: randomUUID(), wait: pendingWait, release: { kind: "pending" } });
                        waitCancellation = current.execution.cancel("a2a_permission_suspended");
                        void waitCancellation.catch(cause => { logCaughtError("a2a.server.permission_cancel", cause, "warn", { sessionId: bound.sessionId, runId }); });
                        return;
                    }
                    const notice = { messageId: `permission:${event.requestId}`, role: "ROLE_AGENT", taskId: bound.taskId, contextId: bound.contextId,
                        parts: [{ data: { type: "pilotdeck.permission", requestId: event.requestId, toolName: event.toolName,
                                    options: ["allow", "deny"] } }] };
                    await setStatus(current, "TASK_STATE_INPUT_REQUIRED", runId, notice);
                    current.interrupt();
                }
                else if (event.type === "error") {
                    uncertain = true;
                }
                else if (event.type === "turn_completed") {
                    if (pendingWait)
                        return;
                    if (uncertain)
                        throw new Error("Gateway reported an unresolved error before completion");
                    const text = [...blocks.values()].join("\n");
                    const response = text ? { messageId: `response:${runId}`, role: "ROLE_AGENT", taskId: bound.taskId,
                        contextId: bound.contextId, parts: [{ text }] } : undefined;
                    await setStatus(current, event.resultType === "success" && event.finishReason === "completed" && !event.errors?.length ? "TASK_STATE_COMPLETED"
                        : event.resultType === "aborted" ? "TASK_STATE_CANCELED" : "TASK_STATE_FAILED", runId, response);
                }
            } });
        current = { binding: bound, execution, permission, subscribers: new Set(), start, interrupted, interrupt,
            released: Promise.resolve() };
        active.set(bound.taskId, current);
        await setStatus(current, "TASK_STATE_WORKING", runId);
        current.released = execution.finished.then(async (outcome) => {
            const failures = [];
            try {
                if (outcome.kind === "unknown") {
                    logCaughtError("a2a.server.run_unknown", outcome.cause ?? new Error(outcome.reason), "warn", { sessionId: bound.sessionId, runId });
                    await options.facts.append({ binding: bound, eventId: randomUUID(), runId,
                        event: { kind: "result_unknown", reason: outcome.reason } });
                }
            }
            catch (cause) {
                failures.push(cause);
            }
            finally {
                const results = await Promise.allSettled([closeBridge(current), closeSession(bound.sessionId)]);
                failures.push(...results.flatMap(result => result.status === "rejected" ? [result.reason] : []));
            }
            if (pendingWait && outcome.kind === "terminal" && !failures.length && waitCancellation) {
                try {
                    const cancellation = await waitCancellation;
                    if (cancellation.request !== "requested" || cancellation.cleanup !== "normal_path_completed")
                        throw new Error("Input suspension cancellation is unconfirmed");
                    await options.facts.release({ binding: bound, waitId: pendingWait.waitId, sourceRunId: runId,
                        cancellation: { ...cancellation, request: "requested", cleanup: "normal_path_completed" } });
                    const released = await get(bound.taskId);
                    await publish(current, { statusUpdate: { taskId: bound.taskId, contextId: bound.contextId, status: released.task.status } });
                    current.interrupt();
                }
                catch (cause) {
                    failures.push(cause);
                    await options.facts.append({ binding: bound, eventId: randomUUID(), runId,
                        event: { kind: "result_unknown", reason: "Executing input release could not be confirmed" } });
                }
            }
            for (const subscriber of current.subscribers)
                subscriber.close();
            current.subscribers.clear();
            if (failures.length)
                throw new AggregateError(failures, "A2A task resource cleanup failed");
        }).finally(() => { if (active.get(bound.taskId) === current)
            active.delete(bound.taskId); });
        releases.add(current.released);
        void current.released.then(() => releases.delete(current.released), cause => {
            logCaughtError("a2a.server.run_release", cause, "warn", { sessionId: bound.sessionId });
        });
        return current;
    };
    const sendMessage = async (params, authorization, authProof) => {
        if (!record(params.message))
            throw rpcError(-32602, "Message required");
        const message = structuredClone(params.message);
        const mapped = mapA2AMessage(message);
        if (!mapped.ok || message.role !== "ROLE_USER")
            throw rpcError(-32602, "Invalid user message");
        const config = params.configuration;
        if (config !== undefined && !record(config))
            throw rpcError(-32602, "Invalid send configuration");
        length(record(config) ? config.historyLength : undefined);
        if (message.taskId !== undefined) {
            const view = await get(message.taskId);
            if (terminal.has(view.task.status.state))
                throw rpcError(-32004, "Terminal tasks cannot accept further messages; create a new task in the same context");
            if (view.execution.kind === "result_unknown")
                throw rpcError(-32004, "Task execution is unresolved; automatic continuation is disabled");
            if (message.contextId !== undefined && message.contextId !== view.binding.contextId)
                throw rpcError(-32602, "Task context mismatch");
            const running = active.get(view.binding.taskId);
            const scoped = { ...message, contextId: view.binding.contextId };
            if (view.wait?.consumed?.messageId === message.messageId) {
                const prior = view.task.history?.find(item => item.messageId === message.messageId);
                if (!prior || !isDeepStrictEqual(prior, scoped))
                    throw rpcError(-32602, "Conflicting continuation message");
                return { binding: view.binding, running };
            }
            if (view.wait && !view.wait.consumed && options.facts.consume
                && (options.continuation || ["executing_input", "executing_permission"].includes(view.wait.wait.request.profile))) {
                const decision = view.wait.wait.request.profile === "executing_permission"
                    ? await validateA2AServerExecutingPermissionContinuation({ binding: view.binding, sourceRunId: view.currentRunId, wait: view.wait.wait,
                        message: scoped, metadata: record(params.metadata) ? params.metadata : undefined })
                    : view.wait.wait.request.profile === "executing_input"
                        ? await validateA2AServerExecutingInputContinuation({ binding: view.binding, sourceRunId: view.currentRunId, wait: view.wait.wait, message: scoped })
                        : await options.continuation.validate({ binding: view.binding, wait: view.wait.wait,
                            message: scoped, metadata: record(params.metadata) ? params.metadata : undefined, authProof });
                let consumed;
                try {
                    consumed = await options.facts.consume({ binding: view.binding, waitId: view.wait.wait.waitId,
                        resumeRunId: randomUUID(), message: scoped });
                }
                catch (cause) {
                    if (record(cause) && cause.code === "AGENT_LOOP_RESULT_UNKNOWN") {
                        throw Object.assign(new Error("Continuation commit is unknown", { cause }), { taskId: view.binding.taskId });
                    }
                    throw cause;
                }
                if (consumed.kind === "already_consumed")
                    return { binding: view.binding, running };
                if (decision.action === "reject") {
                    await options.facts.append({ binding: view.binding, eventId: randomUUID(), runId: consumed.runId,
                        event: { kind: "status", status: { state: "TASK_STATE_REJECTED", timestamp: new Date().toISOString() } } });
                    return { binding: view.binding };
                }
                try {
                    if (running)
                        await running.released;
                    sessionClosures.delete(view.binding.sessionId);
                    await options.prepare(view.binding.sessionId, options.scope.skills);
                    return { binding: view.binding, running: await execute(view.binding, scoped, authorization, consumed.runId, view.wait.wait.request.profile !== "executing_permission") };
                }
                catch (cause) {
                    const cleanup = await Promise.allSettled([
                        options.facts.append({ binding: view.binding, eventId: randomUUID(), runId: consumed.runId,
                            event: { kind: "result_unknown", reason: "Continuation was consumed but execution could not be confirmed" } }),
                        closeSession(view.binding.sessionId),
                    ]);
                    throw Object.assign(new AggregateError([cause, ...cleanup.flatMap(item => item.status === "rejected" ? [item.reason] : [])], "Continuation execution is unknown", { cause }), { taskId: view.binding.taskId });
                }
            }
            const decision = record(params.metadata) ? params.metadata.permissionDecision : undefined;
            if (decision !== undefined) {
                if (!running || !record(decision))
                    throw rpcError(-32602, "Permission task is not waiting");
                if (running.decisionPending)
                    throw rpcError(-32602, "Permission decision is already in progress");
                running.decisionPending = true;
                let release;
                running.eventGate = new Promise(resolve => { release = resolve; });
                let delivered = false;
                try {
                    await running.permission.decide({ authorization }, decision);
                    delivered = true;
                    await save(running, { kind: "message", message: { ...message, contextId: view.binding.contextId } }, randomUUID());
                    await setStatus(running, "TASK_STATE_WORKING", randomUUID());
                    running.interrupted = new Promise(resolve => { running.interrupt = resolve; });
                }
                catch (cause) {
                    if (delivered) {
                        running.projectionFailure = new Error("Permission followup facts could not be committed", { cause });
                        release();
                        const cleanup = await Promise.allSettled([running.execution.cancel("a2a_permission_commit_failed")]);
                        const released = await Promise.allSettled([running.released]);
                        throw Object.assign(new AggregateError([cause, ...[...cleanup, ...released].flatMap(result => result.status === "rejected" ? [result.reason] : [])], "Permission followup result is unknown", { cause }), { taskId: running.binding.taskId });
                    }
                    throw cause;
                }
                finally {
                    running.decisionPending = false;
                    running.eventGate = undefined;
                    release();
                }
                return { binding: running.binding, running };
            }
            // Persisted status cannot recreate an execution or its process-local waiting consumer.
            throw rpcError(-32602, "Task has no live permission wait accepting this followup");
        }
        const fresh = await options.gateway.newSession({ projectKey: options.scope.projectRoot, channelKey: "api_server" });
        const bound = { projectKey: options.scope.projectRoot, sessionId: fresh.sessionKey, taskId: fresh.sessionKey,
            contextId: typeof message.contextId === "string" ? message.contextId : randomUUID(), runId: randomUUID() };
        try {
            const scoped = { ...message, taskId: bound.taskId, contextId: bound.contextId };
            if (!options.continuation)
                await options.prepare(bound.sessionId, options.scope.skills);
            await options.facts.admit({ binding: bound, eventId: randomUUID(), message: scoped });
            if (options.continuation) {
                const wait = options.continuation.produce({ binding: bound, message: scoped });
                await options.facts.suspend({ binding: bound, eventId: randomUUID(), wait, release: { kind: "not_started" } });
                return { binding: bound };
            }
            return { binding: bound, running: await execute(bound, scoped, authorization) };
        }
        catch (cause) {
            await options.gateway.closeSession({ sessionKey: bound.sessionId, reason: "a2a_admission_failed" });
            throw cause;
        }
    };
    const stream = async (res, id, view, task) => {
        if (view.execution.kind === "result_unknown")
            throw rpcError(-32004, "Task execution is unresolved; query its last-known state");
        if (terminal.has(view.task.status.state) && task === undefined)
            throw rpcError(-32004, "Task is not subscribable");
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
        let ended = false;
        const write = Object.assign(async (event) => {
            if (ended || res.destroyed)
                throw new Error("A2A subscriber disconnected");
            const frame = `data: ${JSON.stringify({ jsonrpc: "2.0", id, result: event })}\n\n`;
            if (Buffer.byteLength(frame) > 4 * 1024 * 1024)
                throw new Error("A2A stream frame capacity exceeded");
            if (!res.write(frame))
                await new Promise((resolve, reject) => {
                    const cleanup = () => { res.off("drain", drained); res.off("close", closed); clearTimeout(timer); };
                    const drained = () => { cleanup(); resolve(); };
                    const closed = () => { cleanup(); reject(new Error("A2A subscriber disconnected")); };
                    const timer = setTimeout(() => { cleanup(); res.destroy(); reject(new Error("A2A subscriber backpressure deadline")); }, 30000);
                    res.once("drain", drained);
                    res.once("close", closed);
                });
            const status = record(event.statusUpdate) ? event.statusUpdate.status : undefined;
            if (record(status) && (terminal.has(status.state) || ["TASK_STATE_INPUT_REQUIRED", "TASK_STATE_AUTH_REQUIRED"].includes(status.state))) {
                ended = true;
                current?.subscribers.delete(write);
                res.end();
            }
        }, { close: () => { ended = true; res.destroy(); } });
        const current = task ?? active.get(view.binding.taskId);
        const remove = () => { ended = true; current?.subscribers.delete(write); };
        res.once("close", remove);
        await write({ task: view.task });
        if (terminal.has(view.task.status.state)) {
            ended = true;
            res.end();
            return;
        }
        if (!current) {
            ended = true;
            res.end();
            return;
        }
        current.subscribers.add(write);
    };
    const server = createServer((req, res) => {
        const handling = (async () => {
            let id = null;
            try {
                if (!accepting)
                    throw rpcError(-32004, "Server is stopping");
                const authorization = req.headers.authorization;
                await options.scope.authorize({ authorization });
                if (req.method === "GET" && req.url === "/.well-known/agent-card.json") {
                    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ name: options.name ?? "PilotDeck",
                        description: "PilotDeck project agent", version: "1.0", capabilities: { streaming: true },
                        supportedInterfaces: [{ url: endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }],
                        skills: options.scope.skills.map(skill => ({ id: skill, name: skill, description: skill, tags: [] })),
                        defaultInputModes: ["text/plain", "application/json", "application/octet-stream"],
                        defaultOutputModes: ["text/plain", "application/json", "application/octet-stream"] }));
                    return;
                }
                if (req.method !== "POST" || req.url !== "/rpc") {
                    res.writeHead(404).end();
                    return;
                }
                const chunks = [];
                let bytes = 0;
                for await (const chunk of req) {
                    bytes += chunk.length;
                    if (bytes > 1024 * 1024)
                        throw rpcError(-32602, "Request capacity exceeded");
                    chunks.push(chunk);
                }
                const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
                if (!record(body) || body.jsonrpc !== "2.0" || typeof body.id !== "string" && typeof body.id !== "number" || !record(body.params))
                    throw rpcError(-32600, "Invalid request");
                id = body.id;
                const params = body.params;
                const metadata = record(params.metadata) ? params.metadata : {};
                await options.scope.authorize({ authorization, projectRoot: metadata.projectRoot, skillIds: metadata.skillIds });
                let result;
                if (body.method === "GetTask") {
                    const view = await get(params.id, length(params.historyLength));
                    result = view.execution.kind === "known" ? view.task : { ...view.task, metadata: {
                            ...(record(view.task.metadata) ? view.task.metadata : {}), pilotdeck: { execution: "result_unknown", reason: view.execution.reason }
                        } };
                }
                else if (body.method === "CancelTask") {
                    const view = await get(params.id);
                    const running = active.get(view.binding.taskId);
                    if (!running && view.wait && !view.wait.consumed && !terminal.has(view.task.status.state)) {
                        await options.facts.append({ binding: view.binding, eventId: randomUUID(),
                            event: { kind: "status", expectedWaitId: view.wait.wait.waitId,
                                status: { state: "TASK_STATE_CANCELED", timestamp: new Date().toISOString() } } });
                        result = (await get(params.id)).task;
                    }
                    else {
                        if (!running || terminal.has(view.task.status.state))
                            throw rpcError(-32002, "Task is not cancelable");
                        const cleanup = await Promise.allSettled([closeBridge(running), running.execution.cancel("a2a_cancel")]);
                        const outcome = await running.execution.finished;
                        await running.released;
                        const failures = cleanup.flatMap(result => result.status === "rejected" ? [result.reason] : []);
                        if (failures.length)
                            throw new AggregateError(failures, "A2A cancellation cleanup failed");
                        if (outcome.kind === "unknown")
                            throw Object.assign(rpcError(-32603, "Task cancellation result is unknown"), { taskId: running.binding.taskId });
                        result = (await get(params.id)).task;
                    }
                }
                else if (body.method === "SendMessage" || body.method === "SendStreamingMessage") {
                    const proof = req.headers["x-pilotdeck-task-credential"];
                    const sent = await sendMessage(params, authorization, typeof proof === "string" ? proof : undefined);
                    const running = sent.running;
                    const config = record(params.configuration) ? params.configuration : {};
                    if (body.method === "SendStreamingMessage") {
                        await stream(res, id, await get(sent.binding.taskId, length(config.historyLength)), running);
                        running?.start();
                        return;
                    }
                    running?.start();
                    if (running && config.returnImmediately !== true) {
                        const outcome = await Promise.race([running.execution.finished, running.interrupted]);
                        if (outcome?.kind === "unknown")
                            throw Object.assign(rpcError(-32603, "Task execution result is unknown"), { taskId: running.binding.taskId });
                        if (outcome?.kind === "terminal")
                            await running.released;
                    }
                    result = { task: (await get(sent.binding.taskId, length(config.historyLength))).task };
                }
                else if (body.method === "SubscribeToTask") {
                    await stream(res, id, await get(params.id));
                    return;
                }
                else
                    throw rpcError(-32601, "Method not found");
                res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id, result }));
            }
            catch (cause) {
                logCaughtError("a2a.server.request", cause, "warn");
                if (res.headersSent) {
                    res.destroy();
                    return;
                }
                const code = record(cause) && typeof cause.rpcCode === "number" ? cause.rpcCode : -32603;
                const data = record(cause) && typeof cause.taskId === "string"
                    ? { taskId: cause.taskId, execution: "result_unknown" } : undefined;
                const unauthorized = record(cause) && cause.code === "UNAUTHENTICATED";
                res.writeHead(unauthorized ? 401 : 200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id,
                    error: { code, message: data ? "Task execution result is unknown" : code === -32603 ? "Request failed" : cause instanceof Error ? cause.message : "Request failed", ...(data ? { data } : {}) } }));
            }
        })();
        requests.add(handling);
        void handling.finally(() => requests.delete(handling));
    });
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(options.port ?? 0, options.host ?? "127.0.0.1", () => { server.off("error", reject); resolve(); }); });
    const address = server.address();
    if (!address || typeof address === "string")
        throw new Error("A2A server has no network address");
    endpoint = `http://${options.host ?? "127.0.0.1"}:${address.port}/rpc`;
    let disposal;
    return { endpoint, cardUrl: new URL("/.well-known/agent-card.json", endpoint).href,
        dispose() {
            if (disposal)
                return disposal;
            accepting = false;
            disposal = (async () => {
                for (const task of active.values()) {
                    for (const subscriber of task.subscribers)
                        subscriber.close();
                    task.subscribers.clear();
                    task.start();
                }
                const closing = new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
                const results = await Promise.allSettled([...active.values()].map(async (task) => {
                    const releasing = await Promise.allSettled([closeBridge(task), task.execution.dispose("a2a_server_closed")]);
                    const final = await Promise.allSettled([task.released, closeSession(task.binding.sessionId)]);
                    const failures = [...releasing, ...final].flatMap(result => result.status === "rejected" ? [result.reason] : []);
                    if (failures.length)
                        throw new AggregateError(failures, "A2A task cleanup failed");
                }));
                server.closeAllConnections();
                await closing;
                await Promise.allSettled([...requests]);
                const released = await Promise.allSettled([...releases]);
                const failures = [...results, ...released].flatMap(result => result.status === "rejected" ? [result.reason] : []);
                if (failures.length)
                    throw new AggregateError(failures, "A2A server cleanup failed");
            })();
            return disposal;
        } };
}
