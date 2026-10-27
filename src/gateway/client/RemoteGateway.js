import { GatewayWsClient, } from "./GatewayWsClient.js";
import { parseReloadConfigResult } from "../protocol/reloadConfigResult.js";
export class RemoteGateway {
    client;
    constructor(client) {
        this.client = client;
    }
    /**
     * The server-issued binding for this transport connection. Application
     * consumers retain it only to prove ownership during a later reconnect.
     */
    get interactionBinding() {
        return this.client.interactionBinding;
    }
    onNotification(handler) {
        this.client.onNotification(handler);
    }
    onDisconnect(handler) {
        this.client.onDisconnect(handler);
    }
    submitTurn(input) {
        return this.client.stream("submit_turn", input);
    }
    async uploadCreate(input) {
        return await this.client.request("upload_create", input);
    }
    async uploadGet(input) {
        return await this.client.request("upload_get", input);
    }
    async uploadPart(input) {
        return await this.client.request("upload_part", input);
    }
    async uploadComplete(input) {
        return await this.client.request("upload_complete", input);
    }
    async uploadCancel(input) {
        return await this.client.request("upload_cancel", input);
    }
    async runGet(input) {
        return await this.client.request("run_get", input);
    }
    async runEvents(input) {
        return await this.client.request("run_events", input);
    }
    async runReattach(input) {
        return await this.client.request("run_reattach", input);
    }
    async listPermissions(input) {
        return await this.client.request("permission_list", input);
    }
    async memoryList(input) { return await this.client.request("memory_list", input); }
    async memoryWipe(input) { return await this.client.request("memory_wipe", input); }
    async snapshotList(input) { return await this.client.request("snapshot_list", input); }
    async snapshotGet(input) { return await this.client.request("snapshot_get", input); }
    async snapshotRestore(input) { return await this.client.request("snapshot_restore", input); }
    async managerSessions(input) { return await this.client.request("manager_sessions", input); }
    async managerBrowsers(input) { return await this.client.request("manager_browsers", input); }
    async sopStatus(input) {
        return (await this.client.request("sop_status", input));
    }
    async sopExecution(input) {
        return await this.client.request("sop_execution", input);
    }
    async resumeSop(input) {
        return (await this.client.request("sop_resume", input));
    }
    async steerTurn(input) {
        return (await this.client.request("steer_turn", input));
    }
    async cancelSteer(input) {
        return (await this.client.request("cancel_steer", input));
    }
    async abortTurn(input) {
        await this.client.request("abort_turn", input);
    }
    async listSessions(input) {
        return (await this.client.request("list_sessions", input));
    }
    async resumeSession(input) {
        return (await this.client.request("resume_session", input));
    }
    async newSession(input) {
        return (await this.client.request("new_session", input));
    }
    async closeProjectSessions(input) {
        return await this.client.request("close_project_sessions", input);
    }
    async closeSession(input) {
        await this.client.request("close_session", input);
    }
    async deleteSession(input) {
        await this.client.request("delete_session", input);
    }
    async exportSessionTranscript(input) {
        return (await this.client.request("export_session_transcript", input));
    }
    async restoreSessionTranscript(input) {
        return (await this.client.request("restore_session_transcript", input));
    }
    async nativeArchiveManifest(input) { return await this.client.request("native_archive_manifest", input); }
    async nativeArchiveEntries(input) { return await this.client.request("native_archive_entries", input); }
    async nativeArchiveArtifact(input) { return await this.client.request("native_archive_artifact", input); }
    async renameSession(input) {
        return (await this.client.request("rename_session", input));
    }
    async tagSession(input) {
        return (await this.client.request("tag_session", input));
    }
    async recordAgentStatusMessage(input) {
        return (await this.client.request("record_agent_status_message", input));
    }
    async describeServer() {
        return (await this.client.request("describe_server", {}));
    }
    async projectFilesList(input) {
        return (await this.client.request("project_files_list", input));
    }
    async commandsList(input) {
        return (await this.client.request("commands_list", input));
    }
    async modelCatalogList(input) {
        return (await this.client.request("model_catalog_list", input));
    }
    async sessionModelGet(input) {
        return (await this.client.request("session_model_get", input));
    }
    async sessionModelSet(input) {
        return (await this.client.request("session_model_set", input));
    }
    async sessionModelClear(input) {
        await this.client.request("session_model_clear", input);
    }
    async supportedAgents() {
        return (await this.client.request("supported_agents", {}));
    }
    async mcpServerStatus(input) {
        return (await this.client.request("mcp_server_status", input));
    }
    async setMcpServers(input) {
        return (await this.client.request("set_mcp_servers", input));
    }
    async reconnectMcpServer(input) {
        await this.client.request("mcp_server_reconnect", input);
    }
    async toggleMcpServer(input) {
        await this.client.request("mcp_server_toggle", input);
    }
    async setMcpPermissionModeOverride(input) {
        return (await this.client.request("set_mcp_permission_mode_override", input));
    }
    async projectFileRead(input) {
        return (await this.client.request("project_file_read", input));
    }
    async setPermissionMode(input) {
        return (await this.client.request("set_permission_mode", input));
    }
    async applyFlagSettings(input) {
        return (await this.client.request("apply_flag_settings", input));
    }
    async updateSettings(input) {
        return (await this.client.request("update_settings", input));
    }
    async resolveSettings() {
        return (await this.client.request("resolve_settings", {}));
    }
    async setSessionThinking(input) {
        return (await this.client.request("set_session_thinking", input));
    }
    async outputStylesList(input) {
        return (await this.client.request("output_styles_list", input));
    }
    async setOutputStyle(input) {
        return (await this.client.request("set_output_style", input));
    }
    async reloadOutputStyles(input = {}) {
        return (await this.client.request("reload_output_styles", input));
    }
    async usageSnapshot(input) {
        return (await this.client.request("usage_snapshot", input));
    }
    async modelUsageSnapshot(input) {
        return (await this.client.request("model_usage_snapshot", input));
    }
    async rewindFiles(input) {
        return (await this.client.request("rewind_files", input));
    }
    async stopBackgroundTask(input) {
        return (await this.client.request("background_task_stop", input));
    }
    async backgroundTasks(input) {
        return (await this.client.request("background_tasks", input));
    }
    async submitAsyncHookResult(input) {
        return (await this.client.request("hook_async_result", input));
    }
    async seedReadState(input) {
        return (await this.client.request("seed_read_state", input));
    }
    async getActiveTurnSnapshot(input) {
        return (await this.client.request("active_turn_snapshot", input));
    }
    async reconnectInteraction(input) {
        return (await this.client.request("reconnect_interaction", input));
    }
    async cronCreate(input) {
        return (await this.client.request("cron_create", input));
    }
    async cronList(input) {
        return (await this.client.request("cron_list", input));
    }
    async cronUpdate(input) {
        return (await this.client.request("cron_update", input));
    }
    async cronDelete(input) {
        return (await this.client.request("cron_delete", input));
    }
    async cronStop(input) {
        return (await this.client.request("cron_stop", input));
    }
    async cronRunNow(input) {
        return (await this.client.request("cron_run_now", input));
    }
    async respondElicitation(input) {
        return (await this.client.request("elicitation_respond", input));
    }
    async respondUserDialog(input) {
        return (await this.client.request("user_dialog_respond", input));
    }
    async listUserDialogs(input) {
        return (await this.client.request("user_dialog_list", input));
    }
    async claimUserDialog(input) {
        return (await this.client.request("user_dialog_claim", input));
    }
    async releaseUserDialog(input) {
        return (await this.client.request("user_dialog_release", input));
    }
    async permissionDecide(input) {
        return (await this.client.request("permission_decide", input));
    }
    async grantSessionPermission(input) {
        return (await this.client.request("grant_session_permission", input));
    }
    async readSessionMessages(input) {
        return (await this.client.request("read_session_messages", input));
    }
    async readSubagentMessages(input) {
        return (await this.client.request("read_subagent_messages", input));
    }
    async forkSession(input) {
        return (await this.client.request("fork_session", input));
    }
    async queryForkOperation(input) {
        return await this.client.request("query_fork_operation", input);
    }
    async replaceLastTurn(input) {
        return (await this.client.request("replace_last_turn", input));
    }
    async finalizeLastTurnReplacement(input) {
        return (await this.client.request("finalize_last_turn_replacement", input));
    }
    async listProjects() {
        return (await this.client.request("list_projects", {}));
    }
    async describeProject(input) {
        return (await this.client.request("describe_project", input));
    }
    async reloadConfig() {
        return parseReloadConfigResult(await this.client.request("reload_config", {}));
    }
    async prepareWeixinLogin() {
        return (await this.client.request("prepare_weixin_login", {}));
    }
    async reloadExtensions(input = {}) {
        return (await this.client.request("reload_extensions", input));
    }
    async beginPluginDeletion(input) {
        const unknown = { version: 1, status: "result_unknown", reason: "Deletion response is unsupported or unconfirmed." };
        if (input?.version !== 1)
            return unknown;
        try {
            const result = await this.client.request("begin_plugin_deletion", input);
            if (result?.version !== 1)
                return unknown;
            if (result.status === "result_unknown" && typeof result.reason === "string")
                return { ...unknown, reason: result.reason };
            if (result.status !== "permitted" || result.operationId !== input.operationId
                || result.pluginName !== input.pluginName || result.pluginPath !== input.pluginPath
                || typeof result.permitId !== "string" || !result.permitId)
                return unknown;
            return { version: 1, status: "permitted", operationId: input.operationId, permitId: result.permitId,
                pluginName: input.pluginName, pluginPath: input.pluginPath };
        }
        catch {
            return unknown;
        }
    }
    async finishPluginDeletion(input) {
        const unknown = { version: 1, status: "result_unknown", reason: "Deletion completion is unsupported or unconfirmed." };
        if (input?.version !== 1)
            return unknown;
        try {
            const result = await this.client.request("finish_plugin_deletion", input);
            if (result?.version !== 1)
                return unknown;
            if (result.status === "released")
                return { version: 1, status: "released" };
            return result.status === "result_unknown" && typeof result.reason === "string" ? { ...unknown, reason: result.reason } : unknown;
        }
        catch {
            return unknown;
        }
    }
    async skillsList(input) {
        return (await this.client.request("skill_list", input));
    }
    async skillRead(input) {
        return (await this.client.request("skill_read", input));
    }
    async skillWrite(input) {
        return (await this.client.request("skill_write", input));
    }
    async skillCreate(input) {
        return (await this.client.request("skill_create", input));
    }
    async skillDelete(input) {
        return (await this.client.request("skill_delete", input));
    }
    async skillImport(input) {
        return (await this.client.request("skill_import", input));
    }
    async skillValidate(input) {
        return (await this.client.request("skill_validate", input));
    }
    async skillScan(input) {
        return (await this.client.request("skill_scan", input));
    }
    async alwaysOnApply(input) {
        return (await this.client.request("always_on_apply", input));
    }
    async alwaysOnAbort(input) {
        return (await this.client.request("always_on_abort", input));
    }
    async alwaysOnRerunPlan(input) {
        return (await this.client.request("always_on_rerun_plan", input));
    }
}
export async function createRemoteGateway(options) {
    const client = new GatewayWsClient(options);
    await client.connect();
    return new RemoteGateway(client);
}
