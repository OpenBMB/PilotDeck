import { logCaughtError } from "../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from "../protocol/version.js";
import { SkillManagerError, SkillValidationError } from "../../extension/skills/index.js";
import { DialogGatewayError } from "../dialog/errors.js";
let connectionGeneration = 0;
function nextConnectionGeneration() {
    connectionGeneration += 1;
    return connectionGeneration;
}
export class GatewayWsConnection {
    ws;
    options;
    authed = false;
    pluginDeletionCaller = Object.freeze({ scope: Object.freeze({}) });
    clientName;
    inFlightSessions = new Set();
    /** Sessions whose interaction ownership is bound to this socket. */
    interactionSessions = new Set();
    interactionBinding = Object.freeze({
        connectionId: randomUUID(),
        generation: nextConnectionGeneration(),
    });
    constructor(ws, options) {
        this.ws = ws;
        this.options = options;
        ws.onMessage((message) => void this.handleMessage(message));
        ws.onClose(() => { void this.handleClose(); });
    }
    async handleClose() {
        const sessions = new Set([...this.inFlightSessions, ...this.interactionSessions]);
        for (const sessionKey of sessions) {
            const disconnected = this.options.gateway.disconnectInteraction
                ? await this.options.gateway.disconnectInteraction({
                    sessionKey,
                    binding: this.interactionBinding,
                })
                : undefined;
            if (this.inFlightSessions.has(sessionKey) && !disconnected?.preserveTurn) {
                await this.options.gateway.abortTurn({ sessionKey }).catch((caughtError) => { logCaughtError("gateway/server/GatewayWsConnection.GatewayWsConnection.handleClose:58", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey }); return undefined; });
            }
        }
        this.inFlightSessions.clear();
        this.interactionSessions.clear();
    }
    sendNotification(name, payload) {
        if (!this.authed)
            return;
        this.ws.sendText(JSON.stringify({ type: "notification", name, payload }));
    }
    onClose(callback) {
        this.ws.onClose(callback);
    }
    close() {
        this.ws.close(1001, "server_shutdown");
    }
    async handleMessage(message) {
        let frame;
        try {
            frame = JSON.parse(message);
        }
        catch (caughtError) {
            logCaughtError("gateway/server/GatewayWsConnection.GatewayWsConnection.handleMessage:78", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            this.ws.close(4002, "invalid_json");
            return;
        }
        if (!this.authed) {
            await this.handleHello(frame);
            return;
        }
        if (!isRequestFrame(frame)) {
            this.ws.close(4002, "invalid_frame");
            return;
        }
        await this.handleRequest(frame);
    }
    async handleHello(frame) {
        if (!isHelloFrame(frame)) {
            this.ws.close(4001, "hello_required");
            return;
        }
        if (frame.protocolVersion !== PILOTDECK_GATEWAY_PROTOCOL_VERSION) {
            this.ws.close(4001, "protocol_mismatch");
            return;
        }
        if (frame.token !== this.options.token) {
            this.ws.close(4003, "auth_failed");
            return;
        }
        this.authed = true;
        this.clientName = frame.clientName;
        this.ws.sendText(JSON.stringify({
            type: "hello_ok",
            protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
            serverVersion: this.options.serverVersion,
            serverInfo: await this.options.gateway.describeServer(),
            interactionBinding: this.interactionBinding,
        }));
    }
    async handleRequest(frame) {
        try {
            if (frame.method === "submit_turn") {
                const sessionKey = frame.params?.sessionKey;
                if (sessionKey) {
                    this.inFlightSessions.add(sessionKey);
                    this.interactionSessions.add(sessionKey);
                }
                let seq = 0;
                let lastCompleted;
                let lastError;
                try {
                    const params = {
                        ...(frame.params ?? {}),
                        interactionBinding: this.interactionBinding,
                    };
                    for await (const event of this.options.gateway.submitTurn(params)) {
                        if (event.type === "turn_completed") {
                            lastCompleted = event;
                        }
                        if (event.type === "error") {
                            lastError = event;
                        }
                        if (event.type === "permission_request" && sessionKey) {
                            this.sendNotification("permission_changed", {
                                type: "requested",
                                sessionKey,
                                projectKey: params.projectKey,
                                requestId: event.requestId,
                            });
                        }
                        this.ws.sendText(JSON.stringify({ type: "event", id: frame.id, seq: seq++, final: false, event }));
                    }
                }
                finally {
                    if (sessionKey)
                        this.inFlightSessions.delete(sessionKey);
                }
                const terminalEvent = lastError ?? lastCompleted ?? {
                    type: "error",
                    code: "result_unknown",
                    message: "Gateway stream ended without a terminal result.",
                    recoverable: true,
                };
                this.ws.sendText(JSON.stringify({
                    type: "event",
                    id: frame.id,
                    seq,
                    final: true,
                    event: terminalEvent,
                }));
                return;
            }
            const result = await this.dispatchRequest(frame);
            if (frame.method === "permission_decide") {
                const input = frame.params;
                if (typeof input.sessionKey === "string" && typeof input.requestId === "string") {
                    this.sendNotification("permission_changed", {
                        type: "resolved",
                        sessionKey: input.sessionKey,
                        ...(typeof input.projectKey === "string" ? { projectKey: input.projectKey } : {}),
                        requestId: input.requestId,
                    });
                }
            }
            this.ws.sendText(JSON.stringify({ type: "response", id: frame.id, ok: true, result }));
        }
        catch (error) {
            logCaughtError("gateway/server/GatewayWsConnection.GatewayWsConnection.handleRequest:188", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            // SkillManagerError carries a structured `code` we want to round-
            // trip to the client (so the UI can surface "conflict", "not_found",
            // "invalid_slug", etc. as actionable messages instead of a generic
            // 500). SkillValidationError additionally carries the structured
            // validation payload that powers the compliance panel.
            if (error instanceof SkillValidationError) {
                this.ws.sendText(JSON.stringify({
                    type: "response",
                    id: frame.id,
                    ok: false,
                    error: {
                        code: error.code,
                        message: error.message,
                        validation: error.validation,
                    },
                }));
                return;
            }
            if (error instanceof SkillManagerError) {
                this.ws.sendText(JSON.stringify({
                    type: "response",
                    id: frame.id,
                    ok: false,
                    error: {
                        code: error.code,
                        message: error.message,
                    },
                }));
                return;
            }
            if (error instanceof DialogGatewayError || hasStructuredErrorCode(error)) {
                const status = "status" in error ? error.status : undefined;
                const sopHttpStatus = (frame.method === "sop_status" || frame.method === "sop_resume")
                    && typeof status === "number" && Number.isInteger(status) && status >= 400 && status <= 599 ? status : undefined;
                this.ws.sendText(JSON.stringify({
                    type: "response",
                    id: frame.id,
                    ok: false,
                    error: {
                        code: error.code,
                        message: error instanceof Error ? error.message : String(error),
                        ...("details" in error && error.details !== undefined ? { details: error.details } : {}),
                        ...(sopHttpStatus === undefined ? {} : { details: {
                                ...("details" in error && typeof error.details === "object" && error.details !== null ? error.details : {}),
                                httpStatus: sopHttpStatus,
                            } }),
                    },
                }));
                return;
            }
            this.ws.sendText(JSON.stringify({
                type: "response",
                id: frame.id,
                ok: false,
                error: {
                    code: "gateway_request_failed",
                    message: error instanceof Error ? error.message : String(error),
                },
            }));
        }
    }
    dispatchRequest(frame) {
        switch (frame.method) {
            case "upload_create":
                if (this.options.gateway.uploadCreate)
                    return this.options.gateway.uploadCreate(frame.params);
                return Promise.reject(Object.assign(new Error("upload_create is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "upload_get":
                if (this.options.gateway.uploadGet)
                    return this.options.gateway.uploadGet(frame.params);
                return Promise.reject(Object.assign(new Error("upload_get is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "upload_part":
                if (this.options.gateway.uploadPart)
                    return this.options.gateway.uploadPart(frame.params);
                return Promise.reject(Object.assign(new Error("upload_part is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "upload_complete":
                if (this.options.gateway.uploadComplete)
                    return this.options.gateway.uploadComplete(frame.params);
                return Promise.reject(Object.assign(new Error("upload_complete is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "upload_cancel":
                if (this.options.gateway.uploadCancel)
                    return this.options.gateway.uploadCancel(frame.params);
                return Promise.reject(Object.assign(new Error("upload_cancel is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "steer_turn":
                return this.options.gateway.steerTurn(frame.params);
            case "cancel_steer":
                return this.options.gateway.cancelSteer(frame.params);
            case "abort_turn":
                return this.options.gateway.abortTurn(frame.params).then(() => ({ ok: true }));
            case "run_get":
                if (this.options.gateway.runGet)
                    return this.options.gateway.runGet(frame.params);
                return Promise.reject(Object.assign(new Error("run_get is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "run_events":
                if (this.options.gateway.runEvents)
                    return this.options.gateway.runEvents(frame.params);
                return Promise.reject(Object.assign(new Error("run_events is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "run_reattach":
                if (this.options.gateway.runReattach)
                    return this.options.gateway.runReattach(frame.params);
                return Promise.reject(Object.assign(new Error("run_reattach is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "permission_list":
                if (this.options.gateway.listPermissions)
                    return this.options.gateway.listPermissions(frame.params);
                return Promise.reject(Object.assign(new Error("permission_list is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "memory_list":
                if (this.options.gateway.memoryList)
                    return this.options.gateway.memoryList(frame.params);
                return Promise.reject(Object.assign(new Error("memory_list is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "memory_wipe":
                if (this.options.gateway.memoryWipe)
                    return this.options.gateway.memoryWipe(frame.params);
                return Promise.reject(Object.assign(new Error("memory_wipe is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "entities_query":
                if (this.options.gateway.entitiesQuery)
                    return this.options.gateway.entitiesQuery(frame.params);
                return Promise.reject(Object.assign(new Error("entities_query is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "entities_query_v2":
                if (this.options.gateway.entitiesQueryV2)
                    return this.options.gateway.entitiesQueryV2(frame.params);
                return Promise.reject(Object.assign(new Error("entities_query_v2 is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "execution_entities_query":
                if (this.options.gateway.executionEntitiesQuery)
                    return this.options.gateway.executionEntitiesQuery(frame.params);
                return Promise.reject(Object.assign(new Error("execution_entities_query is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "snapshot_list":
                if (this.options.gateway.snapshotList)
                    return this.options.gateway.snapshotList(frame.params);
                return Promise.reject(Object.assign(new Error("snapshot_list is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "snapshot_get":
                if (this.options.gateway.snapshotGet)
                    return this.options.gateway.snapshotGet(frame.params);
                return Promise.reject(Object.assign(new Error("snapshot_get is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "snapshot_restore":
                if (this.options.gateway.snapshotRestore)
                    return this.options.gateway.snapshotRestore(frame.params);
                return Promise.reject(Object.assign(new Error("snapshot_restore is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "manager_sessions":
                if (this.options.gateway.managerSessions)
                    return this.options.gateway.managerSessions(frame.params);
                return Promise.reject(Object.assign(new Error("manager_sessions is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "manager_browsers":
                if (this.options.gateway.managerBrowsers)
                    return this.options.gateway.managerBrowsers(frame.params);
                return Promise.reject(Object.assign(new Error("manager_browsers is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "native_archive_manifest":
                if (this.options.gateway.nativeArchiveManifest)
                    return this.options.gateway.nativeArchiveManifest(frame.params);
                return Promise.reject(Object.assign(new Error("native_archive_manifest is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "native_archive_entries":
                if (this.options.gateway.nativeArchiveEntries)
                    return this.options.gateway.nativeArchiveEntries(frame.params);
                return Promise.reject(Object.assign(new Error("native_archive_entries is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "native_archive_artifact":
                if (this.options.gateway.nativeArchiveArtifact)
                    return this.options.gateway.nativeArchiveArtifact(frame.params);
                return Promise.reject(Object.assign(new Error("native_archive_artifact is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "list_sessions":
                return this.options.gateway.listSessions(frame.params);
            case "resume_session":
                return this.options.gateway.resumeSession(frame.params);
            case "sop_status":
                if (!this.options.gateway.sopStatus)
                    throw Object.assign(new Error("sop_status is unavailable."), { code: "CAPABILITY_UNAVAILABLE" });
                return this.options.gateway.sopStatus(frame.params);
            case "sop_execution":
                if (!this.options.gateway.sopExecution)
                    throw Object.assign(new Error("SOP execution unavailable"), { code: "CAPABILITY_UNAVAILABLE" });
                return this.options.gateway.sopExecution(frame.params);
            case "sop_resume":
                if (!this.options.gateway.resumeSop)
                    throw Object.assign(new Error("sop_resume is unavailable."), { code: "CAPABILITY_UNAVAILABLE" });
                return this.options.gateway.resumeSop(frame.params);
            case "new_session":
                return this.options.gateway.newSession(frame.params);
            case "close_project_sessions":
                if (!this.options.gateway.closeProjectSessions)
                    throw new Error("Project session closure is unavailable.");
                return this.options.gateway.closeProjectSessions(frame.params);
            case "close_session":
                return this.options.gateway.closeSession(frame.params).then(() => ({ ok: true }));
            case "delete_session":
                if (this.options.gateway.deleteSession)
                    return this.options.gateway.deleteSession(frame.params).then(() => ({ ok: true }));
                return Promise.reject(Object.assign(new Error("delete_session is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "export_session_transcript":
                if (this.options.gateway.exportSessionTranscript)
                    return this.options.gateway.exportSessionTranscript(frame.params);
                return Promise.reject(Object.assign(new Error("export_session_transcript is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "restore_session_transcript":
                if (this.options.gateway.restoreSessionTranscript)
                    return this.options.gateway.restoreSessionTranscript(frame.params);
                return Promise.reject(Object.assign(new Error("restore_session_transcript is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "rename_session":
                if (this.options.gateway.renameSession)
                    return this.options.gateway.renameSession(frame.params);
                return Promise.reject(Object.assign(new Error("rename_session is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "tag_session":
                if (this.options.gateway.tagSession)
                    return this.options.gateway.tagSession(frame.params);
                return Promise.reject(Object.assign(new Error("tag_session is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "record_agent_status_message":
                if (this.options.gateway.recordAgentStatusMessage) {
                    return this.options.gateway.recordAgentStatusMessage(frame.params);
                }
                return Promise.resolve({ recorded: false });
            case "describe_server":
                return this.options.gateway.describeServer();
            case "project_files_list":
                return this.requireCapability("project_files_list", "projectFilesList", frame.params);
            case "commands_list":
                return this.requireCapability("commands_list", "commandsList", frame.params);
            case "model_catalog_list":
                return this.requireCapability("model_catalog_list", "modelCatalogList", frame.params);
            case "session_model_get":
                return this.requireCapability("session_model_get", "sessionModelGet", frame.params);
            case "session_model_set":
                return this.requireCapability("session_model_set", "sessionModelSet", frame.params);
            case "session_model_clear":
                return this.requireCapability("session_model_clear", "sessionModelClear", frame.params);
            case "active_turn_snapshot":
                if (this.options.gateway.getActiveTurnSnapshot) {
                    return this.options.gateway.getActiveTurnSnapshot(frame.params);
                }
                return Promise.resolve({
                    active: false,
                    sessionKey: frame.params?.sessionKey ?? "",
                    events: [],
                });
            case "mcp_server_status":
                if (this.options.gateway.mcpServerStatus)
                    return this.options.gateway.mcpServerStatus(frame.params);
                return Promise.reject(Object.assign(new Error("mcp_server_status is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "set_mcp_servers":
                if (this.options.gateway.setMcpServers)
                    return this.options.gateway.setMcpServers(frame.params);
                return Promise.reject(Object.assign(new Error("set_mcp_servers is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "mcp_server_reconnect":
                if (this.options.gateway.reconnectMcpServer)
                    return this.options.gateway.reconnectMcpServer(frame.params).then(() => ({ ok: true }));
                return Promise.reject(Object.assign(new Error("mcp_server_reconnect is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "mcp_server_toggle":
                if (this.options.gateway.toggleMcpServer)
                    return this.options.gateway.toggleMcpServer(frame.params).then(() => ({ ok: true }));
                return Promise.reject(Object.assign(new Error("mcp_server_toggle is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "set_mcp_permission_mode_override":
                if (this.options.gateway.setMcpPermissionModeOverride)
                    return this.options.gateway.setMcpPermissionModeOverride(frame.params);
                return Promise.reject(Object.assign(new Error("set_mcp_permission_mode_override is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "project_file_read":
                if (this.options.gateway.projectFileRead)
                    return this.options.gateway.projectFileRead(frame.params);
                return Promise.reject(Object.assign(new Error("project_file_read is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "set_permission_mode":
                if (this.options.gateway.setPermissionMode)
                    return this.options.gateway.setPermissionMode(frame.params);
                return Promise.reject(Object.assign(new Error("set_permission_mode is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "apply_flag_settings":
                if (this.options.gateway.applyFlagSettings)
                    return this.options.gateway.applyFlagSettings(frame.params);
                return Promise.reject(Object.assign(new Error("apply_flag_settings is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "update_settings":
                if (this.options.gateway.updateSettings)
                    return this.options.gateway.updateSettings(frame.params);
                return Promise.reject(Object.assign(new Error("update_settings is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "resolve_settings":
                if (this.options.gateway.resolveSettings)
                    return this.options.gateway.resolveSettings();
                return Promise.reject(Object.assign(new Error("resolve_settings is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "set_session_thinking":
                if (this.options.gateway.setSessionThinking)
                    return this.options.gateway.setSessionThinking(frame.params);
                return Promise.reject(Object.assign(new Error("set_session_thinking is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "output_styles_list":
                if (this.options.gateway.outputStylesList)
                    return this.options.gateway.outputStylesList(frame.params);
                return Promise.reject(Object.assign(new Error("output_styles_list is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "set_output_style":
                if (this.options.gateway.setOutputStyle)
                    return this.options.gateway.setOutputStyle(frame.params);
                return Promise.reject(Object.assign(new Error("set_output_style is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "reload_output_styles":
                if (this.options.gateway.reloadOutputStyles)
                    return this.options.gateway.reloadOutputStyles(frame.params);
                return Promise.reject(Object.assign(new Error("reload_output_styles is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "usage_snapshot":
                if (this.options.gateway.usageSnapshot)
                    return this.options.gateway.usageSnapshot(frame.params);
                return Promise.reject(Object.assign(new Error("usage_snapshot is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "model_usage_snapshot":
                if (this.options.gateway.modelUsageSnapshot)
                    return this.options.gateway.modelUsageSnapshot(frame.params);
                return Promise.reject(Object.assign(new Error("model_usage_snapshot is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "rewind_files":
                if (this.options.gateway.rewindFiles)
                    return this.options.gateway.rewindFiles(frame.params);
                return Promise.reject(Object.assign(new Error("rewind_files is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "background_task_stop":
                if (this.options.gateway.stopBackgroundTask)
                    return this.options.gateway.stopBackgroundTask(frame.params);
                return Promise.reject(Object.assign(new Error("background_task_stop is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "background_tasks":
                if (this.options.gateway.backgroundTasks)
                    return this.options.gateway.backgroundTasks(frame.params);
                return Promise.reject(Object.assign(new Error("background_tasks is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "hook_async_result":
                if (this.options.gateway.submitAsyncHookResult)
                    return this.options.gateway.submitAsyncHookResult(frame.params);
                return Promise.reject(Object.assign(new Error("hook_async_result is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "seed_read_state":
                if (this.options.gateway.seedReadState)
                    return this.options.gateway.seedReadState(frame.params);
                return Promise.reject(Object.assign(new Error("seed_read_state is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "supported_agents":
                if (this.options.gateway.supportedAgents)
                    return this.options.gateway.supportedAgents();
                return Promise.reject(Object.assign(new Error("supported_agents is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "reconnect_interaction":
                if (this.options.gateway.reconnectInteraction) {
                    const params = (frame.params ?? {});
                    if (params.sessionKey)
                        this.interactionSessions.add(params.sessionKey);
                    return Promise.resolve(this.options.gateway.reconnectInteraction({
                        sessionKey: params.sessionKey ?? "",
                        previousBinding: params.previousBinding,
                        nextBinding: this.interactionBinding,
                    }));
                }
                return Promise.resolve({ outcome: "stale_binding", requests: [] });
            case "cron_create":
                return this.options.gateway.cronCreate(frame.params);
            case "cron_list":
                return this.options.gateway.cronList(frame.params);
            case "cron_update":
                return this.options.gateway.cronUpdate(frame.params);
            case "cron_delete":
                return this.options.gateway.cronDelete(frame.params);
            case "cron_stop":
                return this.options.gateway.cronStop(frame.params);
            case "cron_run_now":
                return this.options.gateway.cronRunNow(frame.params);
            case "elicitation_respond":
                return this.options.gateway.respondElicitation({
                    ...(frame.params ?? {}),
                    interactionBinding: this.interactionBinding,
                });
            case "user_dialog_list":
                if (this.options.gateway.listUserDialogs)
                    return this.options.gateway.listUserDialogs(frame.params);
                return Promise.reject(Object.assign(new Error("user_dialog_list is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "user_dialog_claim":
                if (this.options.gateway.claimUserDialog)
                    return this.options.gateway.claimUserDialog(frame.params);
                return Promise.reject(Object.assign(new Error("user_dialog_claim is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "user_dialog_release":
                if (this.options.gateway.releaseUserDialog)
                    return this.options.gateway.releaseUserDialog(frame.params);
                return Promise.reject(Object.assign(new Error("user_dialog_release is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "user_dialog_respond":
                return this.options.gateway.respondUserDialog(frame.params);
            case "permission_decide":
                {
                    const params = (frame.params ?? {});
                    const sessionKey = typeof params.sessionKey === "string" ? params.sessionKey : undefined;
                    // SDK permission resources are intentionally independent of the
                    // WebSocket that owns the running turn. Keep binding checks on an
                    // SDK run connection (which owns the session interaction); only a
                    // separate SDK control connection takes the resource path.
                    const sdkControlConnection = this.clientName === "sdk"
                        && (!sessionKey || !this.interactionSessions.has(sessionKey));
                    return this.options.gateway.permissionDecide({
                        ...params,
                        ...(sdkControlConnection ? {} : { interactionBinding: this.interactionBinding }),
                    });
                }
            case "grant_session_permission":
                return this.options.gateway.grantSessionPermission(frame.params);
            case "read_session_messages":
                return this.options.gateway.readSessionMessages(frame.params);
            case "read_subagent_messages":
                return this.options.gateway.readSubagentMessages(frame.params);
            case "fork_session":
                return this.options.gateway.forkSession(frame.params);
            case "query_fork_operation":
                if (this.options.gateway.queryForkOperation)
                    return this.options.gateway.queryForkOperation(frame.params);
                return Promise.reject(Object.assign(new Error("query_fork_operation is unavailable."), { code: "CAPABILITY_UNAVAILABLE" }));
            case "replace_last_turn":
                return this.options.gateway.replaceLastTurn(frame.params);
            case "finalize_last_turn_replacement":
                return this.options.gateway.finalizeLastTurnReplacement(frame.params);
            case "list_projects":
                return this.options.gateway.listProjects();
            case "describe_project":
                return this.options.gateway.describeProject(frame.params);
            case "reload_config":
                if (this.options.gateway.reloadConfig) {
                    return this.options.gateway.reloadConfig();
                }
                return Promise.resolve({ reloaded: false, reason: "unsupported" });
            case "prepare_weixin_login":
                if (this.options.gateway.prepareWeixinLogin) {
                    return this.options.gateway.prepareWeixinLogin();
                }
                return Promise.resolve({
                    requested: false,
                    requestedAt: new Date().toISOString(),
                    reason: "unsupported",
                });
            case "reload_extensions":
                if (this.options.gateway.reloadExtensions) {
                    return this.options.gateway.reloadExtensions(frame.params);
                }
                return Promise.resolve({ reloaded: false, reason: "unsupported" });
            case "begin_plugin_deletion":
                return this.options.gateway.beginPluginDeletion
                    ? this.options.gateway.beginPluginDeletion(frame.params, this.pluginDeletionCaller)
                    : Promise.resolve({ version: 1, status: "result_unknown", reason: "Deletion protocol unsupported." });
            case "finish_plugin_deletion":
                return this.options.gateway.finishPluginDeletion
                    ? this.options.gateway.finishPluginDeletion(frame.params, this.pluginDeletionCaller)
                    : Promise.resolve({ version: 1, status: "result_unknown", reason: "Deletion protocol unsupported." });
            case "skill_list":
                return requireSkillMethod(this.options.gateway.skillsList, this.options.gateway)(frame.params);
            case "skill_read":
                return requireSkillMethod(this.options.gateway.skillRead, this.options.gateway)(frame.params);
            case "skill_write":
                return requireSkillMethod(this.options.gateway.skillWrite, this.options.gateway)(frame.params);
            case "skill_create":
                return requireSkillMethod(this.options.gateway.skillCreate, this.options.gateway)(frame.params);
            case "skill_delete":
                return requireSkillMethod(this.options.gateway.skillDelete, this.options.gateway)(frame.params);
            case "skill_import":
                return requireSkillMethod(this.options.gateway.skillImport, this.options.gateway)(frame.params);
            case "skill_validate":
                return requireSkillMethod(this.options.gateway.skillValidate, this.options.gateway)(frame.params);
            case "skill_scan":
                return requireSkillMethod(this.options.gateway.skillScan, this.options.gateway)(frame.params);
            case "always_on_apply":
                if (this.options.gateway.alwaysOnApply) {
                    return this.options.gateway.alwaysOnApply(frame.params);
                }
                return Promise.resolve({ sessionKey: "", error: { code: "not_configured", message: "Always-On apply not available" } });
            case "always_on_abort":
                if (this.options.gateway.alwaysOnAbort) {
                    return this.options.gateway.alwaysOnAbort(frame.params);
                }
                return Promise.resolve({ aborted: false, sessionKey: "", error: { code: "not_configured", message: "Always-On abort not available" } });
            case "always_on_rerun_plan":
                if (this.options.gateway.alwaysOnRerunPlan) {
                    return this.options.gateway.alwaysOnRerunPlan(frame.params);
                }
                return Promise.resolve({ runId: "", error: { code: "not_configured", message: "Always-On rerun not available" } });
            default:
                throw new Error(`Unknown gateway method ${frame.method}.`);
        }
    }
    requireCapability(capability, method, params) {
        const handler = this.options.gateway[method];
        if (!handler) {
            return Promise.reject(Object.assign(new Error(`Gateway capability ${capability} is unavailable.`), {
                code: "CAPABILITY_UNAVAILABLE",
            }));
        }
        return handler.call(this.options.gateway, params);
    }
}
function hasStructuredErrorCode(error) {
    return error instanceof Error
        && typeof error.code === "string";
}
/**
 * Guard for optional Skill RPC methods on the Gateway. The Gateway
 * interface marks every `skill*` method as optional so older
 * RemoteGateway-backed servers don't break the type contract. When a
 * client invokes a method this server's gateway doesn't implement, we
 * fail with a structured `not_configured` error instead of crashing
 * the dispatcher.
 */
function requireSkillMethod(method, gateway) {
    if (!method) {
        throw new SkillManagerError("not_configured", "Skill management is not enabled on this gateway.");
    }
    return method.bind(gateway);
}
function isHelloFrame(value) {
    return (isRecord(value) &&
        value.type === "hello" &&
        typeof value.protocolVersion === "string" &&
        typeof value.clientName === "string" &&
        typeof value.clientVersion === "string" &&
        typeof value.token === "string");
}
function isRequestFrame(value) {
    return (isRecord(value) &&
        value.type === "request" &&
        typeof value.id === "string" &&
        typeof value.method === "string");
}
function isRecord(value) {
    return typeof value === "object" && value !== null;
}
