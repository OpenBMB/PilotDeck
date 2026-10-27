import { randomUUID } from "node:crypto";
import { validatePortAssembly } from "../../composition/portAssembly.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { isAbsolute } from "node:path";
import { logCaughtError } from "../../composition/catchLogging.js";
import { acpToolCallId, createGatewayContentProjectionState, projectAcpPrompt, projectAcpHistory, projectGatewayContent } from "./GatewayAcpContentProjector.js";
function failure(code, message, cause) {
    return Object.assign(new Error(message, cause === undefined ? undefined : { cause }), { code });
}
function record(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function parseServers(value) {
    if (!Array.isArray(value))
        throw failure("INVALID_PARAMS", "mcpServers must be an array");
    const result = Object.create(null);
    for (const server of value) {
        if (!record(server) || server.type !== undefined || typeof server.name !== "string" || !server.name
            || Object.hasOwn(result, server.name) || typeof server.command !== "string" || !isAbsolute(server.command)
            || !Array.isArray(server.args) || !server.args.every(arg => typeof arg === "string") || !Array.isArray(server.env)) {
            throw failure("CAPABILITY_UNAVAILABLE", "Only valid uniquely named stdio MCP servers are supported");
        }
        const env = Object.create(null);
        for (const item of server.env) {
            if (!record(item) || typeof item.name !== "string" || !item.name || typeof item.value !== "string" || Object.hasOwn(env, item.name)) {
                throw failure("INVALID_PARAMS", "Invalid or duplicate MCP environment entry");
            }
            env[item.name] = item.value;
        }
        result[server.name] = { type: "stdio", command: server.command, args: [...server.args], env };
    }
    return result;
}
/** In-process ACP stable-v1 subset. The injected Gateway remains owned by its caller. */
export class AcpGatewayAdapter {
    initialized = false;
    closed = false;
    preparing = new Set();
    loadingSessions = new Set();
    bindings = new Map();
    disposal;
    options;
    connectionId = randomUUID();
    observe(sessionId, action, phase) {
        const observation = this.options.observation ?? RuntimeObservation.current();
        observation?.child({ sessionId }).record("lifecycle", "acp.session", { entityChange: {
                entity: { type: "acp.session", id: sessionId, owner: "AcpGatewayAdapter", scope: "session" }, action, phase,
            } });
    }
    constructor(options) {
        validatePortAssembly({ contract: "AcpGatewayAdapter.Gateway", version: "1", implementationId: "host-selected Gateway",
            owner: "AcpGatewayAdapter", scope: { kind: "project", id: options.projectKey }, port: options.gateway,
            methods: ["newSession", "submitTurn", "closeSession"], optionalMethods: ["abortTurnWithConfirmation", "listPermissions", "permissionDecide", "reconnectInteraction"],
            entities: ["acp.session"], gaps: "ACP stable-v1 subset; host turn facts remain canonical, local binding history is process-local.",
            lifecycle: { activate: "Validate selected Gateway before initializing connection.", ready: "initialize accepts stable-v1 subset.", stopAccepting: "Closed connection rejects new operations.",
                drain: "Await preparing, active prompts and permission callbacks.", dispose: "Close allocated sessions exactly once where confirmed.", rollback: "Prepare failure closes its allocated session; uncertain cleanup is not blindly repeated." } });
        this.options = { ...options };
    }
    initialize(input) {
        if (this.closed || this.initialized)
            throw failure("INVALID_STATE", "Connection cannot initialize again");
        if (input.protocolVersion !== 1)
            throw failure("UNSUPPORTED_VERSION", "Only ACP stable v1 is supported");
        this.initialized = true;
        return { protocolVersion: 1, authMethods: [], agentCapabilities: {
                loadSession: Boolean(this.options.loadSession), promptCapabilities: { image: false, audio: false, embeddedContext: false },
                mcpCapabilities: { http: false, sse: false }, sessionCapabilities: {},
            } };
    }
    requireReady() {
        if (!this.initialized || this.closed)
            throw failure("INVALID_STATE", "Connection is not initialized or has closed");
    }
    newSession(input) {
        return this.admitSession(input);
    }
    async loadSession(input) {
        this.requireReady();
        const load = this.options.loadSession;
        if (!load)
            throw failure("CAPABILITY_UNAVAILABLE", "Session loading is unavailable");
        const sessionId = input.sessionId;
        const cwd = input.cwd;
        if (typeof sessionId !== "string" || !sessionId.trim() || typeof cwd !== "string" || !isAbsolute(cwd)) {
            throw failure("INVALID_PARAMS", "A saved session identity and absolute cwd are required");
        }
        if (this.bindings.has(sessionId) || this.loadingSessions.has(sessionId)) {
            throw failure("SESSION_BUSY", "Session is already bound or loading on this connection");
        }
        if (this.bindings.size + this.preparing.size >= 128)
            throw failure("CAPACITY_EXCEEDED", "Connection session limit reached");
        const servers = parseServers(input.mcpServers);
        this.loadingSessions.add(sessionId);
        const preparation = Promise.resolve().then(async () => {
            const prepared = await load({ sessionKey: sessionId, projectKey: this.options.projectKey,
                workspaceCwd: cwd, channelKey: "api_server", servers });
            try {
                if (prepared.sessionKey !== sessionId)
                    throw failure("result_unknown", "Load returned a different session identity");
                if (this.closed)
                    throw failure("INVALID_STATE", "Connection closed during session loading");
                for (const update of projectAcpHistory(prepared.messages)) {
                    await this.options.sendUpdate({ sessionId, update });
                    if (this.closed)
                        throw failure("INVALID_STATE", "Connection closed during history delivery");
                }
                this.bindings.set(sessionId, { cwd, permissionPrompt: prepared.permissionPrompt?.available === true });
                this.observe(sessionId, "load", "confirmed");
            }
            catch (error) {
                logCaughtError("acp.load.rollback", error, "warn", { sessionId });
                try {
                    await this.options.gateway.closeSession({ sessionKey: sessionId, reason: "acp_load_failed" });
                }
                catch (cleanup) {
                    throw failure("result_unknown", "Session load cleanup failed", new AggregateError([error, cleanup]));
                }
                throw error;
            }
        });
        this.preparing.add(preparation);
        try {
            await preparation;
            return {};
        }
        finally {
            this.preparing.delete(preparation);
            this.loadingSessions.delete(sessionId);
        }
    }
    async admitSession(input) {
        this.requireReady();
        if (typeof input.cwd !== "string" || !isAbsolute(input.cwd))
            throw failure("INVALID_PARAMS", "cwd must be absolute");
        if (input.additionalDirectories?.length)
            throw failure("CAPABILITY_UNAVAILABLE", "Additional roots are unsupported");
        const servers = parseServers(input.mcpServers);
        const cwd = input.cwd;
        if (this.bindings.size + this.preparing.size >= 128)
            throw failure("CAPACITY_EXCEEDED", "Connection session limit reached");
        const preparation = Promise.resolve().then(async () => {
            const { sessionKey } = await this.options.gateway.newSession({ projectKey: this.options.projectKey, channelKey: "api_server" });
            if (!sessionKey || this.bindings.has(sessionKey))
                throw failure("INVALID_STATE", "Gateway did not allocate a fresh session");
            if (this.closed) {
                await this.options.gateway.closeSession({ sessionKey, reason: "acp_connection_closed" });
                return undefined;
            }
            let prepared;
            try {
                prepared = await this.options.prepareSession({ sessionKey, projectKey: this.options.projectKey,
                    workspaceCwd: cwd, channelKey: "api_server", servers });
                if (prepared.sessionKey !== sessionKey)
                    throw failure("result_unknown", "Preparation returned a different session identity");
            }
            catch (error) {
                if (error?.sessionCleanupAttempted !== sessionKey
                    && error?.sessionCleanupConfirmed !== sessionKey) {
                    try {
                        await this.options.gateway.closeSession({ sessionKey, reason: "acp_preparation_failed" });
                    }
                    catch (cleanupError) {
                        throw Object.assign(new AggregateError([error, cleanupError], "ACP preparation cleanup is unknown.", { cause: error }), { code: "result_unknown" });
                    }
                }
                throw error;
            }
            if (this.closed) {
                await this.options.gateway.closeSession({ sessionKey, reason: "acp_connection_closed" });
                return undefined;
            }
            this.bindings.set(sessionKey, { cwd, permissionPrompt: prepared.permissionPrompt?.available === true });
            this.observe(sessionKey, "prepare", "confirmed");
            return { sessionId: sessionKey };
        });
        this.preparing.add(preparation);
        try {
            const prepared = await preparation;
            if (!prepared || this.closed)
                throw failure("INVALID_STATE", "Connection closed during session preparation");
            return prepared;
        }
        finally {
            this.preparing.delete(preparation);
        }
    }
    async prompt(input) {
        this.requireReady();
        const sessionId = input.sessionId;
        const binding = this.bindings.get(sessionId);
        if (!binding)
            throw failure("INVALID_SESSION", "Session is not bound to this connection");
        if (binding.active)
            throw failure("SESSION_BUSY", "Session already has an active prompt");
        if (binding.uncertain)
            throw failure("result_unknown", "Session has an unresolved prompt; automatic reuse is disabled");
        const content = projectAcpPrompt(input.prompt);
        if (!content.ok)
            throw failure("INVALID_PARAMS", content.issue.reason);
        // Defer execution until the admission marker is installed, including synchronous host callbacks.
        let finish;
        const finished = new Promise(resolve => { finish = resolve; });
        const active = { runId: randomUUID(), started: false, submitted: false, finished, cancelRequested: false,
            permissions: new Map(), seenPermissions: new Set(),
            promise: Promise.resolve().then(() => {
                if (active.cancelRequested)
                    throw failure("CAPABILITY_UNAVAILABLE", "Cancelled before host admission; no turn was submitted");
                active.started = true;
                return this.execute(sessionId, binding, active, content.message);
            }) };
        binding.active = active;
        try {
            return await active.promise;
        }
        catch (error) {
            logCaughtError("acp.prompt.unresolved", error, "warn", { sessionId });
            if (!active.cleanupConfirmed || error !== active.projectionRejection)
                binding.uncertain = true;
            throw error;
        }
        finally {
            try {
                await this.stopPermissions(sessionId, binding, active);
                await Promise.all([...active.permissions.values()].map(pending => pending.task));
                // A cancel may arrive after execute chose its result but before this await resumes.
                if (active.cancellation) {
                    try {
                        await active.cancellation;
                    }
                    catch (error) {
                        binding.uncertain = true;
                        logCaughtError("acp.prompt.late_cancel", error, "warn", { sessionId });
                    }
                }
                binding.active = undefined;
            }
            finally {
                finish();
            }
        }
    }
    /** ACP notification: no response body; the original prompt owns its single terminal response. */
    async cancel(input) {
        this.requireReady();
        const sessionId = input.sessionId;
        const binding = this.bindings.get(sessionId);
        if (!binding)
            throw failure("INVALID_SESSION", "Session is not bound to this connection");
        const active = binding.active;
        if (!active)
            return;
        return this.cancelActive(sessionId, binding, active);
    }
    async cancelActive(sessionId, binding, active) {
        active.cancelRequested = true;
        if (active.cleanupConfirmed)
            return;
        if (!active.started)
            return;
        if (!active.cancellation) {
            // Install before calling host code, which may synchronously reenter this adapter.
            active.cancellation = Promise.resolve().then(() => {
                return this.stopPermissions(sessionId, binding, active);
            }).then(() => {
                const abort = this.options.gateway.abortTurnWithConfirmation;
                if (!abort)
                    throw failure("CAPABILITY_UNAVAILABLE", "Exact cancellation confirmation is unavailable");
                return abort.call(this.options.gateway, { sessionKey: sessionId, runId: active.runId, reason: "acp_cancel" });
            }).then(result => {
                if (result.sessionKey !== sessionId || result.runId !== active.runId) {
                    binding.uncertain = true;
                    throw failure("result_unknown", "Cancellation confirmation identity does not match the prompt");
                }
                if (result.request !== "requested" || result.cleanup !== "normal_path_completed")
                    binding.uncertain = true;
                return result;
            });
            // Retain a handled result even if a notification caller drops its returned Promise.
            void active.cancellation.catch(error => { logCaughtError("acp.cancel.confirm", error, "warn", { sessionId, runId: active.runId }); });
        }
        try {
            await active.cancellation;
        }
        catch (error) {
            logCaughtError("acp.cancel.wait", error, "warn", { sessionId, runId: active.runId });
            binding.uncertain = true;
            throw error;
        }
    }
    async execute(sessionId, binding, active, message) {
        const { runId } = active;
        const cursor = createGatewayContentProjectionState();
        let terminal;
        let problem;
        const cancelDelivery = () => {
            void this.cancelActive(sessionId, binding, active).catch(error => logCaughtError("acp.prompt.delivery_cancel", error, "warn", { sessionId, runId }));
        };
        const gateway = this.options.gateway;
        const canPrompt = Boolean(binding.permissionPrompt && this.options.requestPermission && gateway.listPermissions
            && gateway.permissionDecide && gateway.reconnectInteraction && gateway.abortTurnWithConfirmation);
        if (canPrompt) {
            const next = { connectionId: this.connectionId, generation: (binding.interaction?.generation ?? -1) + 1 };
            const connected = await gateway.reconnectInteraction({ sessionKey: sessionId,
                previousBinding: binding.interaction, nextBinding: next });
            if (connected.outcome === "stale_binding" || connected.binding?.connectionId !== next.connectionId
                || connected.binding.generation !== next.generation || connected.requests.length) {
                throw failure("CAPABILITY_UNAVAILABLE", "Permission connection is stale or has unrelated pending requests");
            }
            binding.interaction = Object.freeze(next);
        }
        if (active.cancelRequested || binding.active !== active) {
            throw failure("CAPABILITY_UNAVAILABLE", "Cancelled during permission connection preparation; no turn was submitted");
        }
        try {
            active.submitted = true;
            for await (const event of this.options.gateway.submitTurn({ sessionKey: sessionId, projectKey: this.options.projectKey,
                channelKey: "api_server", workspaceCwd: binding.cwd, message, runId, canPrompt, canElicit: false,
                ...(canPrompt ? { interactionBinding: binding.interaction } : {}) })) {
                if (event.runId !== runId) {
                    problem ??= failure("result_unknown", "Gateway event has no matching run identity");
                    cancelDelivery();
                    continue;
                }
                if (event.type === "turn_completed") {
                    if (terminal)
                        problem ??= failure("result_unknown", "Multiple terminal events");
                    terminal = event;
                    continue;
                }
                if (event.type === "permission_request") {
                    if (!canPrompt || problem || active.projectionRejection || active.permissionError || active.cancelRequested) {
                        active.permissionError ??= failure("CAPABILITY_UNAVAILABLE", "Permission prompting is unavailable for this prepared session");
                        try {
                            await this.denyPermission(sessionId, binding, event.requestId);
                        }
                        catch (error) {
                            logCaughtError("acp.permission.unavailable", error, "warn", { sessionId });
                            void this.cancelActive(sessionId, binding, active).catch(cancelError => logCaughtError("acp.permission.cancel", cancelError, "warn", { sessionId }));
                        }
                    }
                    else
                        this.startPermission(sessionId, binding, active, event);
                    continue;
                }
                // Routine host diagnostics carry no ACP content; terminal facts still decide the result.
                if (event.type === "permission_denied" && canPrompt && active.seenPermissions.size)
                    continue;
                if (event.type === "agent_status" && (event.event === "hook_execution_started"
                    || event.event === "hook_execution_completed" && event.detail?.outcome === "success"
                    || event.event === "turn_continued" && event.detail?.reason === "next_turn"))
                    continue;
                if (event.type === "error" || event.type === "agent_status") {
                    problem ??= failure("result_unknown", "Gateway reported an error or unsupported status");
                    cancelDelivery();
                    continue;
                }
                if (problem || active.projectionRejection)
                    continue;
                const projection = projectGatewayContent([event], cursor);
                if (projection.unmappable.length) {
                    const rejection = failure("CAPABILITY_UNAVAILABLE", projection.unmappable[0].reason);
                    // A known unsupported artifact is an application refusal; drain the original turn.
                    if (event.type === "file_artifacts")
                        active.projectionRejection = rejection;
                    else {
                        problem = rejection;
                        cancelDelivery();
                    }
                    continue;
                }
                for (const update of projection.updates) {
                    try {
                        await this.options.sendUpdate({ sessionId, update });
                    }
                    catch (error) {
                        logCaughtError("acp.update.send", error, "warn", { sessionId, runId });
                        problem = failure("result_unknown", "Update delivery failed; do not resubmit automatically", error);
                        cancelDelivery();
                        break;
                    }
                }
            }
        }
        catch (error) {
            logCaughtError("acp.prompt.consume", error, "warn", { sessionId, runId });
            const refusal = problem ?? active.projectionRejection;
            throw failure("result_unknown", "Gateway iteration or cleanup failed", refusal ? new AggregateError([refusal, error]) : error);
        }
        await this.stopPermissions(sessionId, binding, active);
        await Promise.all([...active.permissions.values()].map(pending => pending.task));
        problem ??= active.permissionError;
        if (problem) {
            if (active.projectionRejection)
                throw failure("result_unknown", "Projection refused and host result is unresolved", new AggregateError([active.projectionRejection, problem]));
            throw problem;
        }
        let cancellation;
        if (active.cancellation) {
            try {
                cancellation = await active.cancellation;
            }
            catch (error) {
                logCaughtError("acp.prompt.cancel", error, "warn", { sessionId, runId });
                if (active.projectionRejection)
                    throw failure("result_unknown", "Projection refused and cancellation cleanup failed", new AggregateError([active.projectionRejection, error]));
                throw error;
            }
            if (cancellation.sessionKey !== sessionId || cancellation.runId !== runId) {
                throw failure("result_unknown", "Cancellation confirmation identity does not match the prompt");
            }
            if (cancellation.request !== "requested" || cancellation.cleanup !== "normal_path_completed")
                binding.uncertain = true;
        }
        if (terminal?.resultType === "aborted" && ["aborted_streaming", "aborted_tools"].includes(terminal.finishReason)
            && !terminal.errors?.length && cancellation?.request === "requested" && cancellation.cleanup === "normal_path_completed") {
            if (active.projectionRejection) {
                active.cleanupConfirmed = true;
                throw active.projectionRejection;
            }
            return { stopReason: "cancelled" };
        }
        if (!terminal || terminal.resultType !== "success" || terminal.finishReason !== "completed" || terminal.errors?.length) {
            throw failure("result_unknown", "No confirmed normal host result; cancellation and timeout are unsupported", active.projectionRejection);
        }
        if (active.projectionRejection) {
            if (binding.uncertain)
                throw failure("result_unknown", "Projection refused without confirmed cancellation cleanup", active.projectionRejection);
            active.cleanupConfirmed = true;
            throw active.projectionRejection;
        }
        return { stopReason: "end_turn" };
    }
    async denyPermission(sessionId, binding, requestId) {
        const decide = this.options.gateway.permissionDecide;
        if (!decide || !binding.interaction)
            throw failure("CAPABILITY_UNAVAILABLE", "Bound permission answer capability is unavailable");
        const result = await decide.call(this.options.gateway, { sessionKey: sessionId, requestId, decision: "deny", remember: false,
            interactionBinding: binding.interaction, reason: "ACP permission response unavailable or invalidated" });
        return result.delivered;
    }
    async stopPermissions(sessionId, binding, active) {
        const pending = [...active.permissions.entries()];
        for (const [, value] of pending)
            value.controller.abort();
        await Promise.all(pending.map(async ([requestId]) => {
            try {
                await this.denyPermission(sessionId, binding, requestId);
            }
            catch (error) {
                logCaughtError("acp.permission.deny", error, "warn", { sessionId, requestId });
                active.permissionError ??= failure("result_unknown", "Permission denial delivery failed", error);
            }
        }));
    }
    startPermission(sessionId, binding, active, event) {
        if (active.seenPermissions.has(event.requestId))
            return;
        if (!event.requestId || active.seenPermissions.size >= 8192 || active.permissions.size >= 128) {
            active.permissionError ??= failure("CAPABILITY_UNAVAILABLE", "Permission delivery capacity exceeded");
            void this.cancelActive(sessionId, binding, active).catch(error => logCaughtError("acp.permission.capacity", error, "warn", { sessionId }));
            return;
        }
        active.seenPermissions.add(event.requestId);
        const controller = new AbortController();
        const interaction = binding.interaction;
        const task = Promise.resolve().then(async () => {
            const live = await this.options.gateway.listPermissions({ sessionKey: sessionId, projectKey: this.options.projectKey });
            const matches = live.requests.filter(request => request.requestId === event.requestId);
            const request = matches[0];
            if (matches.length !== 1 || !request?.toolCallId?.trim() || !request.toolName?.trim() || request.toolName !== event.toolName) {
                throw failure("CAPABILITY_UNAVAILABLE", "Permission event has no exact live tool association");
            }
            if (controller.signal.aborted || active.cancelRequested || binding.active !== active)
                return;
            const answer = await this.options.requestPermission({ sessionId,
                toolCall: { toolCallId: acpToolCallId(active.runId, request.toolCallId), title: request.toolName, status: "pending" },
                options: [{ optionId: "allow_once", name: "Allow Once", kind: "allow_once" },
                    { optionId: "reject_once", name: "Reject Once", kind: "reject_once" }] }, { signal: controller.signal });
            if (controller.signal.aborted || active.cancelRequested || binding.active !== active)
                return;
            const outcome = answer?.outcome;
            if (outcome?.outcome !== "selected" || !["allow_once", "reject_once"].includes(outcome.optionId)) {
                if (outcome?.outcome === "cancelled") {
                    controller.abort();
                    await this.denyPermission(sessionId, binding, event.requestId);
                    void this.cancelActive(sessionId, binding, active).catch(error => logCaughtError("acp.permission.cancel", error, "warn", { sessionId }));
                    return;
                }
                throw failure("CAPABILITY_UNAVAILABLE", "Permission callback was cancelled or returned an invalid option");
            }
            const current = await this.options.gateway.listPermissions({ sessionKey: sessionId, projectKey: this.options.projectKey });
            const exact = current.requests.filter(item => item.requestId === request.requestId);
            if (controller.signal.aborted || active.cancelRequested || binding.active !== active)
                return;
            if (exact.length !== 1 || exact[0].toolCallId !== request.toolCallId || exact[0].toolName !== request.toolName) {
                throw failure("CAPABILITY_UNAVAILABLE", "Permission request expired or changed during approval");
            }
            const result = await this.options.gateway.permissionDecide({ sessionKey: sessionId, requestId: request.requestId,
                decision: outcome.optionId === "allow_once" ? "allow" : "deny", remember: false, interactionBinding: interaction });
            if (!result.delivered)
                throw failure("result_unknown", "Permission response was stale or undeliverable");
        }).catch(async (error) => {
            logCaughtError("acp.permission.response", error, controller.signal.aborted && Object.is(error, controller.signal.reason) ? "debug" : "warn", { sessionId, runId: active.runId, requestId: event.requestId });
            if (controller.signal.aborted)
                return;
            active.permissionError ??= failure("CAPABILITY_UNAVAILABLE", "Permission delivery failed", error);
            controller.abort();
            try {
                if (!await this.denyPermission(sessionId, binding, event.requestId)) {
                    void this.cancelActive(sessionId, binding, active).catch(error => logCaughtError("acp.permission.stale", error, "warn", { sessionId }));
                }
            }
            catch (denyError) {
                logCaughtError("acp.permission.fallback", denyError, "warn", { sessionId });
                void this.cancelActive(sessionId, binding, active).catch(cancelError => logCaughtError("acp.permission.cancel", cancelError, "warn", { sessionId }));
            }
        }).finally(() => { active.permissions.delete(event.requestId); });
        active.permissions.set(event.requestId, { controller, task });
    }
    /** Stops admission synchronously and drains only work captured from this connection. */
    dispose() {
        if (this.disposal)
            return this.disposal;
        this.closed = true;
        const bindings = [...this.bindings.entries()].map(([sessionId, binding]) => ({ sessionId, binding, active: binding.active }));
        for (const { active } of bindings)
            if (active)
                active.cancelRequested = true;
        const preparing = [...this.preparing];
        this.disposal = Promise.resolve().then(() => this.closeBindings(bindings, preparing));
        return this.disposal;
    }
    async closeBindings(bindings, preparing) {
        const failures = [];
        const closing = bindings.map(async ({ sessionId, binding, active }) => {
            let safe = !binding.uncertain;
            if (active) {
                const cancelling = this.cancelActive(sessionId, binding, active);
                const results = await Promise.allSettled([cancelling, active.promise, active.finished]);
                for (const result of results)
                    if (result.status === "rejected"
                        && !(active.cleanupConfirmed && result.reason === active.projectionRejection)) {
                        logCaughtError("acp.connection.active_release", result.reason, "warn", { sessionId, runId: active.runId });
                        failures.push(result.reason);
                    }
                safe = !active.submitted || !binding.uncertain && active.cleanupConfirmed === true;
                if (active.submitted && results[0].status === "fulfilled" && active.cancellation) {
                    const confirmation = await active.cancellation;
                    safe = !binding.uncertain && confirmation.request === "requested" && confirmation.cleanup === "normal_path_completed";
                }
            }
            if (!safe) {
                failures.push(failure("result_unknown", `Session ${sessionId} cleanup could not be confirmed`));
                return;
            }
            await this.options.gateway.closeSession({ sessionKey: sessionId, reason: "acp_connection_closed" });
            this.bindings.delete(sessionId);
        });
        const results = await Promise.allSettled([...closing, ...preparing]);
        for (const [index, result] of results.entries()) {
            if (result.status === "rejected") {
                logCaughtError("acp.connection.close", result.reason, "warn", { sessionId: bindings[index]?.sessionId });
                failures.push(result.reason);
            }
        }
        if (failures.length)
            throw failure("result_unknown", "Session cleanup failed", new AggregateError(failures));
    }
}
