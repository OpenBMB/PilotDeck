import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { classifyGatewayTurn } from "../../agent/runtime/GatewayTurnOutcome.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { existsSync } from "node:fs";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { getPilotProjectChatDir } from "../../pilot/paths.js";
import { createProjectSessionTranscriptReader, } from "../../session/index.js";
import { buildChatDigest } from "../context/ChatDigestBuilder.js";
import { buildFallbackReport, parseReportMarkdown } from "../contracts/ReportContract.js";
import { AlwaysOnError } from "../protocol/errors.js";
import { deriveDiscoverySessionKey, deriveWorkspaceSessionKey, deriveExecutionSessionKey, deriveReportSessionKey, deriveApplySessionKey } from "../protocol/phaseSessionKey.js";
import { generateWorkspaceDiff } from "../workspace/WorkspaceApply.js";
import { buildDiscoveryPrompt, buildExecutionPrompt, buildWorkspacePrompt, buildReportPrompt, buildApplyPrompt } from "./discoveryPrompts.js";
import { UNATTENDED_SESSION_EXCLUDED_TOOLS, } from "./SessionConfigOverrides.js";
const DISCOVERY_CHANNEL = "always-on/discovery";
const WORKSPACE_CHANNEL = "always-on/workspace";
const EXECUTION_CHANNEL = "always-on/execute";
const REPORT_CHANNEL = "always-on/report";
const APPLY_CHANNEL = "always-on/apply";
/**
 * Deny rules injected into the execution phase session. These override
 * `bypassPermissions` because deny rules always win in `PermissionRuntime.decide()`.
 * Prevents the agent from pushing code or modifying remote configuration.
 */
export const ALWAYS_ON_EXECUTION_DENY_RULES = [
    { source: "policy", behavior: "deny", toolName: "bash", pattern: "git push*" },
    { source: "policy", behavior: "deny", toolName: "bash", pattern: "git remote*" },
    { source: "policy", behavior: "deny", toolName: "bash", pattern: "*git push*" },
    { source: "policy", behavior: "deny", toolName: "bash", pattern: "*git remote*" },
];
function toTelemetryAlwaysOnPhase(phase) {
    if (phase.startsWith("workspace_"))
        return "workspace";
    if (phase.startsWith("execution_"))
        return "execution";
    if (phase.startsWith("report_"))
        return "report";
    if (phase.startsWith("apply_"))
        return "apply";
    return "discovery";
}
/**
 * Look up the project's active work cycle. If a cycle exists with its
 * workspace still on disk, reuse it. Otherwise prepare a new workspace and
 * create a new cycle. Always-On runs at most one active cycle (and one
 * workspace) per project; this function is the single source of truth.
 */
export async function ensureActiveWorkCycle(input) {
    const fileExists = input.fileExists ?? existsSync;
    if (input.state.activeWorkCycleId) {
        const existing = await input.cycleStore.getRecord(input.state.activeWorkCycleId);
        if (existing && existing.status === "active" && fileExists(existing.workspace.cwd)) {
            return {
                handle: {
                    runId: existing.createdByRunId,
                    projectKey: input.projectKey,
                    strategy: existing.workspace.strategy,
                    cwd: existing.workspace.cwd,
                    metadata: { ...existing.workspace.metadata },
                },
                cycle: existing,
                reused: true,
            };
        }
    }
    // Legacy migration: state still has currentWorkspace but no activeWorkCycleId
    if (input.state.currentWorkspace && fileExists(input.state.currentWorkspace.cwd)) {
        const ref = input.state.currentWorkspace;
        const handle = {
            runId: ref.runId,
            projectKey: input.projectKey,
            strategy: ref.strategy,
            cwd: ref.cwd,
            metadata: { ...ref.metadata },
        };
        const cycle = await input.cycleStore.create(handle, ref.runId, input.cycleId, input.now());
        await input.stateStore.setActiveWorkCycleId(cycle.id, input.now());
        return { handle, cycle, reused: true };
    }
    const prepared = await input.workspaceRegistry.prepare({
        projectRoot: input.projectKey,
        runId: input.runId,
        planTitle: input.planTitle,
    });
    const cycle = await input.cycleStore.create(prepared.handle, input.runId, input.cycleId, input.now());
    await input.stateStore.setActiveWorkCycleId(cycle.id, input.now());
    return { handle: prepared.handle, cycle, reused: false };
}
const activePlanReruns = new Set();
export class DiscoveryFire {
    deps;
    sessionTranscriptReader;
    pendingEvents = new Set();
    constructor(deps) {
        this.deps = deps;
        this.sessionTranscriptReader = deps.sessionTranscriptReader ?? createProjectSessionTranscriptReader();
    }
    async drainEvents() {
        while (this.pendingEvents.size)
            await Promise.all([...this.pendingEvents]);
    }
    emitEvent(runId, phase, extra) {
        const telemetryPhase = extra?.telemetryPhase ?? toTelemetryAlwaysOnPhase(phase);
        const { telemetryPhase: _telemetryPhase, ...eventExtra } = extra ?? {};
        try {
            this.deps.telemetry?.trackFeatureLoopStage({
                module: "always_on",
                ownerModule: "always_on",
                executionKind: "always_on",
                phase: telemetryPhase,
                loopStage: "module_event",
                outcome: phase === "run_failed" ? "failed" : "success",
                metadata: {
                    event: phase,
                    runId,
                    planId: extra?.planId,
                    outcome: extra?.outcome,
                },
            });
            if (extra?.error) {
                this.deps.telemetry?.trackError(extra.error.message, {
                    module: "always_on",
                    ownerModule: "always_on",
                    executionKind: "always_on",
                    phase: telemetryPhase,
                    loopStage: "loop_end",
                    errorCategory: "loop_error",
                    code: extra.error.code,
                    metadata: {
                        runId,
                        phase,
                        planId: extra.planId,
                    },
                });
            }
        }
        catch (error) {
            logCaughtError("always-on.phase-observer", error, { runId });
        }
        const event = {
            schemaVersion: 1,
            eventId: this.deps.uuid(),
            runId,
            projectKey: this.deps.projectKey,
            phase,
            timestamp: this.deps.now().toISOString(),
            ...eventExtra,
        };
        // Phase events are advisory; their failure must stay visible without changing business settlement.
        const observation = this.deps.entityObservationSink
            ? new RuntimeObservation({ projectId: this.deps.projectKey, runId }, this.deps.entityObservationSink)
            : RuntimeObservation.current();
        const pending = Promise.resolve().then(() => this.deps.eventStore.appendEvent(event))
            .catch((caughtError) => {
            logCaughtError("src/always-on/runtime/DiscoveryFire.ts:231 DiscoveryFire.emitEvent", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger });
            observation?.record("diagnostic", "always-on.phase.source-incomplete", {
                source: this.deps.paths.eventsFile, completeness: "incomplete", reason: "advisory_append_failed", eventId: event.eventId, phase,
            });
        });
        this.pendingEvents.add(pending);
        void pending.then(() => this.pendingEvents.delete(pending));
    }
    static deriveDiscoverySessionKey(projectKey, runId) {
        return deriveDiscoverySessionKey(projectKey, runId);
    }
    static deriveWorkspaceSessionKey(projectKey, runId) {
        return deriveWorkspaceSessionKey(projectKey, runId);
    }
    static deriveExecutionSessionKey(projectKey, runId) {
        return deriveExecutionSessionKey(projectKey, runId);
    }
    static deriveReportSessionKey(projectKey, runId) {
        return deriveReportSessionKey(projectKey, runId);
    }
    static deriveApplySessionKey(projectKey, runId) {
        return deriveApplySessionKey(projectKey, runId);
    }
    async runApplyPhase(input) {
        if (input.cycle.status === "result_unknown")
            return { events: [], sessionKey: "", error: {
                    code: "result_unknown", message: `Query original work cycle ${input.cycle.id} before applying again.`,
                } };
        const acquired = await acquireDiscoveryLock(this.deps.paths, {
            pid: process.pid, startedAt: this.deps.now().toISOString(), runId: input.runId,
        });
        if (!acquired)
            return { events: [], sessionKey: "", error: {
                    code: "discovery_busy", message: "Another Always-On operation owns this project's discovery lock.",
                } };
        try {
            const cycle = await this.deps.cycleStore.getRecord(input.cycle.id);
            if (!cycle)
                return { events: [], sessionKey: "", error: {
                        code: "cycle_not_found", message: `Work cycle ${input.cycle.id} not found`,
                    } };
            if (cycle.status === "result_unknown")
                return { events: [], sessionKey: "", error: {
                        code: "result_unknown", message: `Query original work cycle ${cycle.id} before applying again.`,
                    } };
            return await this.runClaimedApplyPhase({ ...input, cycle });
        }
        finally {
            await releaseDiscoveryLock(this.deps.paths);
        }
    }
    async runClaimedApplyPhase(input) {
        const { cycle, projectRoot } = input;
        const diff = await generateWorkspaceDiff(cycle.workspace.strategy, cycle.workspace.cwd, projectRoot);
        const sessionKey = DiscoveryFire.deriveApplySessionKey(this.deps.projectKey, input.runId);
        const previousStatus = cycle.status;
        // Persist the uncertainty before dispatch so a process loss cannot replay an apply effect.
        const claimed = await this.deps.cycleStore.updateStatus(cycle.id, "result_unknown", this.deps.now());
        if (!claimed)
            return { events: [], sessionKey: "", error: {
                    code: "cycle_not_found", message: `Work cycle ${cycle.id} not found`,
                } };
        this.emitEvent(input.runId, "apply_started", { outcome: "executed" });
        this.deps.sessionOverrides.set(sessionKey, {
            cwd: projectRoot,
            permissionMode: "bypassPermissions",
            bypassAvailable: true,
            canPrompt: false,
            excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS],
        });
        try {
            const events = await this.drainTurn({
                sessionKey,
                channelKey: APPLY_CHANNEL,
                runId: `${input.runId}.apply`,
                message: buildApplyPrompt({
                    plan: {
                        id: cycle.id,
                        title: input.plans.map((p) => p.title).join("; "),
                        workspace: { cwd: cycle.workspace.cwd, strategy: cycle.workspace.strategy },
                    },
                    projectName: input.projectName,
                    projectRoot,
                    diff,
                    branchName: cycle.workspace.metadata?.branchName,
                    language: this.deps.config.language,
                }),
                mode: "bypassPermissions",
                persistEvents: true,
            });
            let error = pickFirstError(events);
            let settled;
            if (failureOutcome(error ?? {}) === "result_unknown") {
                settled = await this.deps.cycleStore.updateStatus(cycle.id, "result_unknown", this.deps.now());
            }
            else {
                settled = await this.deps.cycleStore.updateStatus(cycle.id, previousStatus, this.deps.now());
            }
            if (!settled)
                error = { code: "result_unknown", message: `Work cycle ${cycle.id} disappeared before apply settlement` };
            if (error) {
                this.emitEvent(input.runId, "run_failed", {
                    outcome: failureOutcome(error),
                    telemetryPhase: "apply",
                    error: { code: error.code ?? "apply_failed", message: error.message },
                });
            }
            else {
                this.emitEvent(input.runId, "apply_completed", { outcome: "executed" });
            }
            return {
                events,
                sessionKey,
                error: error ? { code: error.code ?? "apply_failed", message: error.message } : undefined,
            };
        }
        finally {
            this.deps.sessionOverrides.delete(sessionKey);
            await this.deps.gateway
                .closeSession({ sessionKey, reason: "always-on/done" })
                .catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryFire.ts:326 DiscoveryFire.runApplyPhase", caughtError, { sessionKey: sessionKey, runId: input.runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }); return undefined; });
        }
    }
    async rerunPlan(input) {
        const key = JSON.stringify([this.deps.paths.planIndexFile, input.planId]);
        if (activePlanReruns.has(key))
            return {
                outcome: "result_unknown", runId: input.runId, planId: input.planId,
                startedAt: input.startedAt.toISOString(), finishedAt: input.startedAt.toISOString(),
                error: { code: "result_unknown", message: "Reconcile the original plan execution before retrying." },
            };
        activePlanReruns.add(key);
        let acquired = false;
        try {
            acquired = await acquireDiscoveryLock(this.deps.paths, {
                pid: process.pid,
                startedAt: input.startedAt.toISOString(),
                runId: input.runId,
            });
            if (!acquired)
                return {
                    outcome: "result_unknown", runId: input.runId, planId: input.planId,
                    startedAt: input.startedAt.toISOString(), finishedAt: input.startedAt.toISOString(),
                    error: { code: "discovery_busy", message: "Another Always-On operation owns this project's discovery lock." },
                };
            return await this.executeRerunPlan(input);
        }
        finally {
            if (acquired)
                await releaseDiscoveryLock(this.deps.paths);
            activePlanReruns.delete(key);
        }
    }
    async executeRerunPlan(input) {
        const { planId, runId, startedAt } = input;
        const planRecord = await this.deps.planStore.getRecord(planId);
        if (!planRecord) {
            return {
                outcome: "failed",
                runId,
                startedAt: startedAt.toISOString(),
                finishedAt: startedAt.toISOString(),
                planId,
                error: { code: "plan_not_found", message: `Plan ${planId} not found` },
            };
        }
        if (planRecord.status === "result_unknown" || planRecord.status === "executing")
            return {
                outcome: "result_unknown", runId, planId, startedAt: startedAt.toISOString(), finishedAt: startedAt.toISOString(),
                error: { code: "result_unknown", message: "Reconcile the original plan execution before retrying." },
            };
        const planMarkdown = await this.deps.planStore.readPlanMarkdown(planId);
        if (!planMarkdown) {
            return {
                outcome: "failed",
                runId,
                startedAt: startedAt.toISOString(),
                finishedAt: startedAt.toISOString(),
                planId,
                error: { code: "plan_body_missing", message: `Plan markdown for ${planId} not found on disk` },
            };
        }
        await this.deps.planStore.updateStatus(planId, { status: "ready" });
        const baseHistory = {
            schemaVersion: 1,
            runId,
            planId,
            startedAt: startedAt.toISOString(),
            outcome: "no_plan",
        };
        const state = await this.deps.stateStore.read(startedAt);
        // Phase 2: Workspace
        this.emitEvent(runId, "workspace_started", { planId });
        let workspace;
        let workCycle;
        try {
            const wsResult = await this.runWorkspacePhase({ runId, state, planTitle: planRecord.title });
            workspace = wsResult.handle;
            workCycle = wsResult.cycle;
            if (!wsResult.reused) {
                this.assertWorkspaceCwdSafe(workspace);
            }
        }
        catch (error) {
            logCaughtError("src/always-on/runtime/DiscoveryFire.ts:386 DiscoveryFire.rerunPlan", error, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger });
            const finishedAt = this.deps.now();
            const code = failureOutcome(error) === "result_unknown" ? "result_unknown" : error instanceof AlwaysOnError ? error.code : "workspace_prepare_failed";
            const outcome = failureOutcome({ code });
            const message = error instanceof Error ? error.message : String(error);
            this.emitEvent(runId, "run_failed", { planId, error: { code, message }, outcome, telemetryPhase: "workspace" });
            await this.deps.stateStore.markFireCompleted({ outcome, runId, planId, now: finishedAt });
            await this.deps.reportStore.appendHistory({ ...baseHistory, outcome, finishedAt: finishedAt.toISOString(), error: { code, message } });
            return { outcome, runId, startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(), planId, error: { code, message } };
        }
        workspace.metadata.startedAt = startedAt.toISOString();
        this.emitEvent(runId, "workspace_ready", { planId });
        // Phase 3: Execution
        const executionSessionKey = DiscoveryFire.deriveExecutionSessionKey(this.deps.projectKey, runId);
        this.deps.sessionOverrides.set(executionSessionKey, {
            cwd: workspace.cwd,
            permissionMode: "bypassPermissions",
            bypassAvailable: true,
            canPrompt: false,
            excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS],
            permissionRules: { deny: ALWAYS_ON_EXECUTION_DENY_RULES },
        });
        const executionCtx = {
            kind: "execution",
            sessionKey: executionSessionKey,
            runId,
            projectKey: this.deps.projectKey,
            paths: this.deps.paths,
            workspace,
            plan: planRecord,
        };
        this.deps.runContexts.register(executionCtx);
        let executionError;
        try {
            const claimed = await this.deps.planStore.updateStatus(planId, { status: "executing", workCycleId: workCycle.id });
            if (!claimed) {
                executionError = { code: "plan_not_found", message: `Plan ${planId} disappeared before execution claim` };
            }
            else {
                await this.deps.cycleStore.addPlan(workCycle.id, planId);
                if (!await this.deps.cycleStore.getRecord(workCycle.id)) {
                    executionError = { code: "cycle_not_found", message: `Work cycle ${workCycle.id} disappeared before execution claim` };
                }
                else {
                    this.emitEvent(runId, "execution_started", { planId, title: planRecord.title });
                    const events = await this.drainTurn({
                        sessionKey: executionSessionKey,
                        channelKey: EXECUTION_CHANNEL,
                        runId: `${runId}.execute`,
                        message: buildExecutionPrompt({
                            plan: planRecord,
                            planMarkdown,
                            workspaceCwd: workspace.cwd,
                            workspaceStrategy: workspace.strategy,
                            language: this.deps.config.language,
                        }),
                        mode: "bypassPermissions",
                        persistEvents: true,
                    });
                    executionError = pickFirstError(events);
                }
            }
        }
        finally {
            this.deps.runContexts.unregister(executionSessionKey);
            this.deps.sessionOverrides.delete(executionSessionKey);
            await this.deps.gateway.closeSession({ sessionKey: executionSessionKey, reason: "always-on/done" }).catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryFire.ts:443 DiscoveryFire.rerunPlan", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }); return undefined; });
        }
        if (executionError) {
            const outcome = failureOutcome(executionError);
            this.emitEvent(runId, "run_failed", { planId, error: { code: executionError.code ?? "execution_failed", message: executionError.message }, outcome, telemetryPhase: "execution" });
            const finishedAt = this.deps.now();
            const reportFilePath = await this.writeFallbackReport({ runId, plan: planRecord, startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(), reason: `execution_failed: ${executionError.message}`, workspaceStrategy: workspace.strategy, workspaceHandle: workspace.cwd, outcome });
            await this.deps.planStore.updateStatus(planId, { status: outcome === "result_unknown" ? "result_unknown" : "failed", reportFilePath, workCycleId: workCycle.id });
            await this.deps.stateStore.markFireCompleted({ outcome, runId, planId, now: finishedAt });
            await this.deps.reportStore.appendHistory({ ...baseHistory, outcome, finishedAt: finishedAt.toISOString(), workCycleId: workCycle.id, workspace: { strategy: workspace.strategy, handle: workspace.cwd }, error: { code: executionError.code ?? "execution_failed", message: executionError.message } });
            return { outcome, runId, startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(), planId, workspace, reportFilePath, error: { code: executionError.code ?? "execution_failed", message: executionError.message } };
        }
        this.emitEvent(runId, "execution_completed", { planId, title: planRecord.title });
        // Phase 4: Report
        this.emitEvent(runId, "report_started", { planId, title: planRecord.title });
        const reportSessionKey = DiscoveryFire.deriveReportSessionKey(this.deps.projectKey, runId);
        this.deps.sessionOverrides.set(reportSessionKey, { cwd: workspace.cwd, permissionMode: "bypassPermissions", bypassAvailable: true, canPrompt: false, excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS] });
        const reportCtx = {
            kind: "report",
            sessionKey: reportSessionKey,
            runId,
            projectKey: this.deps.projectKey,
            paths: this.deps.paths,
            workspace,
            plan: planRecord,
            reportStore: this.deps.reportStore,
            reportCallCount: 0,
        };
        this.deps.runContexts.register(reportCtx);
        let reportEvents = [];
        let reportError;
        try {
            reportEvents = await this.drainTurn({
                sessionKey: reportSessionKey,
                channelKey: REPORT_CHANNEL,
                runId: `${runId}.report`,
                message: buildReportPrompt({ plan: planRecord, planMarkdown, workspaceCwd: workspace.cwd, workspaceStrategy: workspace.strategy, language: this.deps.config.language }),
                mode: "bypassPermissions",
                persistEvents: true,
            });
            reportError = pickFirstError(reportEvents);
        }
        finally {
            this.deps.runContexts.unregister(reportSessionKey);
            this.deps.sessionOverrides.delete(reportSessionKey);
            await this.deps.gateway.closeSession({ sessionKey: reportSessionKey, reason: "always-on/done" }).catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryFire.ts:491 DiscoveryFire.rerunPlan", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }); return undefined; });
        }
        const finishedAt = this.deps.now();
        if (!reportCtx.report) {
            const assistantText = extractAssistantText(reportEvents);
            if (assistantText) {
                const metadata = {
                    runId,
                    planId,
                    startedAt: startedAt.toISOString(),
                    finishedAt: finishedAt.toISOString(),
                    outcome: "executed",
                    workspaceStrategy: workspace.strategy === "git-worktree" ? "git-worktree" : "snapshot-copy",
                    workspaceHandle: workspace.cwd,
                };
                const parsed = parseReportMarkdown(assistantText, metadata);
                const filePath = await this.deps.reportStore.writeReport(runId, parsed.rawContent);
                reportCtx.report = { markdown: parsed.rawContent, filePath, finishedAt };
            }
        }
        const reportDegraded = !reportCtx.report || !!reportError;
        const outcome = "executed";
        const planStatus = reportDegraded ? "completed_no_report" : "completed";
        if (!reportDegraded) {
            this.emitEvent(runId, "report_produced", { planId, title: planRecord.title, outcome });
        }
        this.emitEvent(runId, "run_completed", { planId, title: planRecord.title, outcome });
        let reportFilePath = reportCtx.report?.filePath;
        if (!reportCtx.report) {
            reportFilePath = await this.writeFallbackReport({ runId, plan: planRecord, startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(), reason: reportError ? `report_failed: ${reportError.message}` : "report_tool_not_invoked", workspaceStrategy: workspace.strategy, workspaceHandle: workspace.cwd });
        }
        await this.deps.planStore.updateStatus(planId, { status: planStatus, reportFilePath, workCycleId: workCycle.id });
        await this.deps.stateStore.markFireCompleted({ outcome, runId, planId, now: finishedAt });
        await this.deps.reportStore.appendHistory({ ...baseHistory, outcome, finishedAt: finishedAt.toISOString(), workCycleId: workCycle.id, workspace: { strategy: workspace.strategy, handle: workspace.cwd }, error: reportError ? { code: reportError.code ?? "report_degraded", message: reportError.message } : undefined });
        return { outcome, runId, startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(), planId, workspace, reportFilePath, error: reportError ? { code: reportError.code ?? "report_degraded", message: reportError.message } : undefined };
    }
    async run(input) {
        const { runId, startedAt } = input;
        const state = await this.deps.stateStore.read(startedAt);
        const baseHistory = {
            schemaVersion: 1,
            runId,
            startedAt: startedAt.toISOString(),
            outcome: "no_plan",
        };
        // ── Phase 1: Discovery (bypassPermissions) ──
        this.emitEvent(runId, "discovery_started");
        const discoverySessionKey = DiscoveryFire.deriveDiscoverySessionKey(this.deps.projectKey, runId);
        const activeCycle = state.activeWorkCycleId
            ? await this.deps.cycleStore.getRecord(state.activeWorkCycleId)
            : undefined;
        const existingWorkspace = activeCycle && activeCycle.status === "active" && existsSync(activeCycle.workspace.cwd)
            ? { cwd: activeCycle.workspace.cwd, strategy: activeCycle.workspace.strategy, metadata: activeCycle.workspace.metadata }
            : state.currentWorkspace && existsSync(state.currentWorkspace.cwd)
                ? state.currentWorkspace
                : undefined;
        const discoveryCtx = {
            kind: "discovery",
            sessionKey: discoverySessionKey,
            runId,
            projectKey: this.deps.projectKey,
            paths: this.deps.paths,
            startedAt,
            planStore: this.deps.planStore,
            planCallCount: 0,
        };
        this.deps.runContexts.register(discoveryCtx);
        this.deps.sessionOverrides.set(discoverySessionKey, {
            cwd: existingWorkspace?.cwd ?? this.deps.projectKey,
            permissionMode: "bypassPermissions",
            bypassAvailable: true,
            canPrompt: false,
            excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS],
        });
        let discoveryEvents;
        try {
            const chatDigest = await buildChatDigest({
                projectRoot: this.deps.projectKey,
                pilotHome: this.deps.paths.pilotHome,
                sessionCatalog: this.deps.sessionCatalog,
                sessionTranscriptReader: this.sessionTranscriptReader,
                maxSessions: 10,
                maxPromptsPerSession: 8,
                maxPromptLength: 500,
            });
            discoveryCtx.chatSessionAliases = chatDigest.aliasMap;
            const planIndex = await this.deps.planStore.readIndex();
            const existingPlans = planIndex.plans.map((p) => ({
                id: p.id,
                title: p.title,
                dedupeKey: p.dedupeKey,
                status: p.status,
            }));
            discoveryEvents = await this.drainTurn({
                sessionKey: discoverySessionKey,
                channelKey: DISCOVERY_CHANNEL,
                runId: `${runId}.discovery`,
                message: buildDiscoveryPrompt({
                    projectRoot: this.deps.projectKey,
                    runId,
                    createdAt: startedAt.toISOString(),
                    chatDir: getPilotProjectChatDir(this.deps.projectKey, this.deps.paths.pilotHome),
                    workspace: existingWorkspace
                        ? { cwd: existingWorkspace.cwd, strategy: existingWorkspace.strategy }
                        : undefined,
                    chatDigest,
                    existingPlans,
                    language: this.deps.config.language,
                }),
                mode: "bypassPermissions",
            });
        }
        finally {
            this.deps.runContexts.unregister(discoverySessionKey);
            this.deps.sessionOverrides.delete(discoverySessionKey);
            await this.deps.gateway
                .closeSession({ sessionKey: discoverySessionKey, reason: "always-on/done" })
                .catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryFire.ts:621 DiscoveryFire.run", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }); return undefined; });
        }
        const discoveryError = pickFirstError(discoveryEvents);
        if (discoveryError) {
            const outcome = failureOutcome(discoveryError);
            const finishedAt = this.deps.now();
            this.emitEvent(runId, "run_failed", {
                error: { code: discoveryError.code ?? "discovery_failed", message: discoveryError.message },
                outcome,
            });
            await this.markFailedNoPlan(runId, discoveryError, finishedAt, baseHistory);
            return {
                outcome,
                runId,
                startedAt: startedAt.toISOString(),
                finishedAt: finishedAt.toISOString(),
                planId: "",
                error: { code: discoveryError.code ?? "discovery_failed", message: discoveryError.message },
            };
        }
        if (!discoveryCtx.plan) {
            this.emitEvent(runId, "no_plan", { outcome: "no_plan" });
            const finishedAt = this.deps.now();
            await this.deps.stateStore.markFireCompleted({
                outcome: "no_plan",
                runId,
                now: finishedAt,
            });
            await this.deps.stateStore.setDormant(finishedAt);
            await this.deps.reportStore.appendHistory({
                ...baseHistory,
                finishedAt: finishedAt.toISOString(),
                outcome: "no_plan",
            });
            return {
                outcome: "no_plan",
                runId,
                startedAt: startedAt.toISOString(),
                finishedAt: finishedAt.toISOString(),
            };
        }
        const planRecord = discoveryCtx.plan.record;
        this.emitEvent(runId, "plan_produced", { title: planRecord.title, planId: planRecord.id });
        // ── Phase 2: Workspace (bypassPermissions, agent-driven) ──
        this.emitEvent(runId, "workspace_started", { planId: planRecord.id });
        let workspace;
        let workCycle;
        try {
            const wsResult = await this.runWorkspacePhase({ runId, state, planTitle: planRecord.title });
            workspace = wsResult.handle;
            workCycle = wsResult.cycle;
            if (!wsResult.reused) {
                this.assertWorkspaceCwdSafe(workspace);
            }
        }
        catch (error) {
            logCaughtError("src/always-on/runtime/DiscoveryFire.ts:680 DiscoveryFire.run", error, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger });
            const finishedAt = this.deps.now();
            const code = failureOutcome(error) === "result_unknown" ? "result_unknown" : error instanceof AlwaysOnError ? error.code : "workspace_prepare_failed";
            const outcome = failureOutcome({ code });
            const message = error instanceof Error ? error.message : String(error);
            this.emitEvent(runId, "run_failed", {
                planId: planRecord.id,
                error: { code, message },
                outcome,
                telemetryPhase: "workspace",
            });
            await this.deps.stateStore.markFireCompleted({
                outcome,
                runId,
                planId: planRecord.id,
                now: finishedAt,
            });
            await this.deps.reportStore.appendHistory({
                ...baseHistory,
                planId: planRecord.id,
                outcome,
                finishedAt: finishedAt.toISOString(),
                error: { code, message },
            });
            return {
                outcome,
                runId,
                startedAt: startedAt.toISOString(),
                finishedAt: finishedAt.toISOString(),
                planId: planRecord.id,
                error: { code, message },
            };
        }
        workspace.metadata.startedAt = startedAt.toISOString();
        this.emitEvent(runId, "workspace_ready", { planId: planRecord.id });
        // ── Phase 3: Execution (bypassPermissions, plan only) ──
        const executionSessionKey = DiscoveryFire.deriveExecutionSessionKey(this.deps.projectKey, runId);
        this.deps.sessionOverrides.set(executionSessionKey, {
            cwd: workspace.cwd,
            permissionMode: "bypassPermissions",
            bypassAvailable: true,
            canPrompt: false,
            excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS],
            permissionRules: {
                deny: ALWAYS_ON_EXECUTION_DENY_RULES,
            },
        });
        const executionCtx = {
            kind: "execution",
            sessionKey: executionSessionKey,
            runId,
            projectKey: this.deps.projectKey,
            paths: this.deps.paths,
            workspace,
            plan: planRecord,
        };
        this.deps.runContexts.register(executionCtx);
        let executionError;
        try {
            const claimed = await this.deps.planStore.updateStatus(planRecord.id, {
                status: "executing",
                workCycleId: workCycle.id,
            });
            if (!claimed) {
                executionError = { code: "plan_not_found", message: `Plan ${planRecord.id} disappeared before execution claim` };
            }
            else {
                await this.deps.cycleStore.addPlan(workCycle.id, planRecord.id);
                if (!await this.deps.cycleStore.getRecord(workCycle.id)) {
                    executionError = { code: "cycle_not_found", message: `Work cycle ${workCycle.id} disappeared before execution claim` };
                }
                else {
                    this.emitEvent(runId, "execution_started", { planId: planRecord.id, title: planRecord.title });
                    const events = await this.drainTurn({
                        sessionKey: executionSessionKey,
                        channelKey: EXECUTION_CHANNEL,
                        runId: `${runId}.execute`,
                        message: buildExecutionPrompt({
                            plan: planRecord,
                            planMarkdown: discoveryCtx.plan.markdown,
                            workspaceCwd: workspace.cwd,
                            workspaceStrategy: workspace.strategy,
                            language: this.deps.config.language,
                        }),
                        mode: "bypassPermissions",
                        persistEvents: true,
                    });
                    executionError = pickFirstError(events);
                }
            }
        }
        finally {
            this.deps.runContexts.unregister(executionSessionKey);
            this.deps.sessionOverrides.delete(executionSessionKey);
            await this.deps.gateway
                .closeSession({ sessionKey: executionSessionKey, reason: "always-on/done" })
                .catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryFire.ts:765 DiscoveryFire.run", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }); return undefined; });
        }
        if (executionError) {
            const outcome = failureOutcome(executionError);
            this.emitEvent(runId, "run_failed", {
                planId: planRecord.id,
                error: { code: executionError.code ?? "execution_failed", message: executionError.message },
                outcome,
                telemetryPhase: "execution",
            });
            const finishedAt = this.deps.now();
            const reportFilePath = await this.writeFallbackReport({
                runId,
                plan: planRecord,
                startedAt: startedAt.toISOString(),
                finishedAt: finishedAt.toISOString(),
                reason: `execution_failed: ${executionError.message}`,
                outcome,
                workspaceStrategy: workspace.strategy,
                workspaceHandle: workspace.cwd,
            });
            await this.deps.planStore.updateStatus(planRecord.id, {
                status: outcome === "result_unknown" ? "result_unknown" : "failed",
                reportFilePath,
                workCycleId: workCycle.id,
            });
            await this.deps.stateStore.markFireCompleted({ outcome, runId, planId: planRecord.id, now: finishedAt });
            await this.deps.reportStore.appendHistory({
                ...baseHistory,
                planId: planRecord.id,
                outcome,
                finishedAt: finishedAt.toISOString(),
                workCycleId: workCycle.id,
                workspace: { strategy: workspace.strategy, handle: workspace.cwd },
                error: { code: executionError.code ?? "execution_failed", message: executionError.message },
            });
            return {
                outcome,
                runId,
                startedAt: startedAt.toISOString(),
                finishedAt: finishedAt.toISOString(),
                planId: planRecord.id,
                workspace,
                reportFilePath,
                error: { code: executionError.code ?? "execution_failed", message: executionError.message },
            };
        }
        this.emitEvent(runId, "execution_completed", { planId: planRecord.id, title: planRecord.title });
        // ── Phase 4: Report (bypassPermissions, independent agent loop) ──
        this.emitEvent(runId, "report_started", { planId: planRecord.id, title: planRecord.title });
        const reportSessionKey = DiscoveryFire.deriveReportSessionKey(this.deps.projectKey, runId);
        this.deps.sessionOverrides.set(reportSessionKey, {
            cwd: workspace.cwd,
            permissionMode: "bypassPermissions",
            bypassAvailable: true,
            canPrompt: false,
            excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS],
        });
        const reportCtx = {
            kind: "report",
            sessionKey: reportSessionKey,
            runId,
            projectKey: this.deps.projectKey,
            paths: this.deps.paths,
            workspace,
            plan: planRecord,
            reportStore: this.deps.reportStore,
            reportCallCount: 0,
        };
        this.deps.runContexts.register(reportCtx);
        let reportEvents = [];
        let reportError;
        try {
            reportEvents = await this.drainTurn({
                sessionKey: reportSessionKey,
                channelKey: REPORT_CHANNEL,
                runId: `${runId}.report`,
                message: buildReportPrompt({
                    plan: planRecord,
                    planMarkdown: discoveryCtx.plan.markdown,
                    workspaceCwd: workspace.cwd,
                    workspaceStrategy: workspace.strategy,
                    language: this.deps.config.language,
                }),
                mode: "bypassPermissions",
                persistEvents: true,
            });
            reportError = pickFirstError(reportEvents);
        }
        finally {
            this.deps.runContexts.unregister(reportSessionKey);
            this.deps.sessionOverrides.delete(reportSessionKey);
            await this.deps.gateway
                .closeSession({ sessionKey: reportSessionKey, reason: "always-on/done" })
                .catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryFire.ts:861 DiscoveryFire.run", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }); return undefined; });
        }
        const finishedAt = this.deps.now();
        if (!reportCtx.report) {
            const assistantText = extractAssistantText(reportEvents);
            if (assistantText) {
                const metadata = {
                    runId,
                    planId: planRecord.id,
                    startedAt: startedAt.toISOString(),
                    finishedAt: finishedAt.toISOString(),
                    outcome: "executed",
                    workspaceStrategy: workspace.strategy === "git-worktree" ? "git-worktree" : "snapshot-copy",
                    workspaceHandle: workspace.cwd,
                };
                const parsed = parseReportMarkdown(assistantText, metadata);
                const filePath = await this.deps.reportStore.writeReport(runId, parsed.rawContent);
                reportCtx.report = { markdown: parsed.rawContent, filePath, finishedAt };
            }
        }
        const reportDegraded = !reportCtx.report || !!reportError;
        const outcome = "executed";
        const planStatus = reportDegraded ? "completed_no_report" : "completed";
        if (!reportDegraded) {
            this.emitEvent(runId, "report_produced", { planId: planRecord.id, title: planRecord.title, outcome });
        }
        this.emitEvent(runId, "run_completed", { planId: planRecord.id, title: planRecord.title, outcome });
        let reportFilePath = reportCtx.report?.filePath;
        if (!reportCtx.report) {
            reportFilePath = await this.writeFallbackReport({
                runId,
                plan: planRecord,
                startedAt: startedAt.toISOString(),
                finishedAt: finishedAt.toISOString(),
                reason: reportError
                    ? `report_failed: ${reportError.message}`
                    : "report_tool_not_invoked",
                workspaceStrategy: workspace.strategy,
                workspaceHandle: workspace.cwd,
            });
        }
        await this.deps.planStore.updateStatus(planRecord.id, {
            status: planStatus,
            reportFilePath,
            workCycleId: workCycle.id,
        });
        await this.deps.stateStore.markFireCompleted({
            outcome,
            runId,
            planId: planRecord.id,
            now: finishedAt,
        });
        await this.deps.reportStore.appendHistory({
            ...baseHistory,
            planId: planRecord.id,
            outcome,
            finishedAt: finishedAt.toISOString(),
            workCycleId: workCycle.id,
            workspace: { strategy: workspace.strategy, handle: workspace.cwd },
            error: reportError ? { code: reportError.code ?? "report_degraded", message: reportError.message } : undefined,
        });
        return {
            outcome,
            runId,
            startedAt: startedAt.toISOString(),
            finishedAt: finishedAt.toISOString(),
            planId: planRecord.id,
            workspace,
            reportFilePath,
            error: reportError ? { code: reportError.code ?? "report_degraded", message: reportError.message } : undefined,
        };
    }
    /**
     * Phase 2: Ensure an isolated workspace exists for plan execution.
     *
     * The runtime decides deterministically whether to reuse an existing
     * workspace or create a new one — the agent loop is only started when
     * a fresh workspace is needed.
     */
    async runWorkspacePhase(input) {
        const { runId, state, planTitle } = input;
        // ── Deterministic reuse check ──
        if (state.activeWorkCycleId) {
            const activeCycle = await this.deps.cycleStore.getRecord(state.activeWorkCycleId);
            if (activeCycle && activeCycle.status === "active" && existsSync(activeCycle.workspace.cwd)) {
                return {
                    handle: {
                        runId: activeCycle.createdByRunId,
                        projectKey: this.deps.projectKey,
                        strategy: activeCycle.workspace.strategy,
                        cwd: activeCycle.workspace.cwd,
                        metadata: { ...activeCycle.workspace.metadata },
                    },
                    cycle: activeCycle,
                    reused: true,
                };
            }
        }
        // ── No reusable workspace — start agent loop to create one ──
        const workspaceSessionKey = DiscoveryFire.deriveWorkspaceSessionKey(this.deps.projectKey, runId);
        const workspaceCtx = {
            kind: "workspace",
            sessionKey: workspaceSessionKey,
            runId,
            planTitle,
            projectKey: this.deps.projectKey,
            paths: this.deps.paths,
            workspaceRegistry: this.deps.workspaceRegistry,
            stateStore: this.deps.stateStore,
            cycleStore: this.deps.cycleStore,
            now: this.deps.now,
        };
        this.deps.runContexts.register(workspaceCtx);
        this.deps.sessionOverrides.set(workspaceSessionKey, {
            cwd: this.deps.projectKey,
            permissionMode: "bypassPermissions",
            bypassAvailable: true,
            canPrompt: false,
            excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS],
        });
        try {
            const events = await this.drainTurn({
                sessionKey: workspaceSessionKey,
                channelKey: WORKSPACE_CHANNEL,
                runId: `${runId}.workspace`,
                message: buildWorkspacePrompt({
                    projectRoot: this.deps.projectKey,
                    runId,
                    planTitle,
                    language: this.deps.config.language,
                }),
                mode: "bypassPermissions",
            });
            const error = pickFirstError(events);
            if (error)
                throw Object.assign(new Error(error.message), { code: error.code });
        }
        finally {
            this.deps.runContexts.unregister(workspaceSessionKey);
            this.deps.sessionOverrides.delete(workspaceSessionKey);
            await this.deps.gateway
                .closeSession({ sessionKey: workspaceSessionKey, reason: "always-on/done" })
                .catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryFire.ts:1015 DiscoveryFire.runWorkspacePhase", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }); return undefined; });
        }
        const cycleId = this.deps.uuid();
        if (workspaceCtx.handle) {
            const cycle = await this.deps.cycleStore.create(workspaceCtx.handle, runId, cycleId, this.deps.now());
            await this.deps.stateStore.setActiveWorkCycleId(cycle.id, this.deps.now());
            return { handle: workspaceCtx.handle, cycle, reused: false };
        }
        const ensured = await ensureActiveWorkCycle({
            state,
            projectKey: this.deps.projectKey,
            runId,
            planTitle,
            cycleId,
            workspaceRegistry: this.deps.workspaceRegistry,
            stateStore: this.deps.stateStore,
            cycleStore: this.deps.cycleStore,
            now: this.deps.now,
        });
        return { handle: ensured.handle, cycle: ensured.cycle, reused: ensured.reused };
    }
    assertWorkspaceCwdSafe(workspace) {
        if (workspace.cwd === this.deps.projectKey) {
            throw new AlwaysOnError("workspace_unavailable", "workspace cwd must not equal projectRoot — refusing to run Always-On turns in the project root.");
        }
        const inWorktree = workspace.cwd.startsWith(this.deps.paths.worktreesDir);
        const inSnapshot = workspace.cwd.startsWith(this.deps.paths.snapshotsDir);
        if (!inWorktree && !inSnapshot) {
            throw new AlwaysOnError("workspace_unavailable", `workspace cwd ${workspace.cwd} is outside the configured Always-On workspace bases.`);
        }
    }
    async drainTurn(input) {
        const events = [];
        try {
            for await (const event of this.deps.gateway.submitTurn({
                sessionKey: input.sessionKey,
                channelKey: input.channelKey,
                message: input.message,
                mode: input.mode,
                runId: input.runId,
                projectKey: this.deps.projectKey,
                telemetry: {
                    ownerModule: "always_on",
                    executionKind: "always_on",
                    phase: String(input.channelKey).startsWith("always-on/")
                        ? String(input.channelKey).slice("always-on/".length)
                        : undefined,
                },
            })) {
                events.push(event);
                try {
                    this.deps.onTurnEvent?.(input.sessionKey, input.channelKey, event);
                }
                catch (error) {
                    logCaughtError("always-on.turn-observer", error, { sessionKey: input.sessionKey, runId: input.runId });
                }
                if (input.persistEvents) {
                    await this.deps.reportStore
                        .appendRunEvent(input.runId, event)
                        .catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryFire.ts:1091 DiscoveryFire.drainTurn", caughtError, { sessionKey: input.sessionKey, runId: input.runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }); return undefined; });
                }
            }
        }
        catch (error) {
            logCaughtError("always-on.turn-disconnected", error, { runId: input.runId, sessionKey: input.sessionKey });
            events.push({ type: "error", code: "result_unknown", message: error instanceof Error ? error.message : String(error) });
        }
        const result = classifyGatewayTurn(events);
        const observation = this.deps.entityObservationSink ? new RuntimeObservation({ projectId: this.deps.projectKey, sessionId: input.sessionKey, runId: input.runId }, this.deps.entityObservationSink) : RuntimeObservation.current();
        observation?.record("lifecycle", "always-on.phase.settled", { entityChange: {
                entity: { type: "always-on.phase", id: input.runId, owner: "always-on", scope: "project" },
                action: result.outcome, phase: result.outcome === "result_unknown" ? "result_unknown" : result.outcome === "failed" ? "failed" : "confirmed",
            } });
        return events;
    }
    async writeFallbackReport(input) {
        const metadata = {
            runId: input.runId,
            planId: input.plan.id,
            startedAt: input.startedAt,
            finishedAt: input.finishedAt,
            outcome: input.outcome ?? (input.reason.includes("result_unknown") ? "result_unknown" : "failed"),
            workspaceStrategy: input.workspaceStrategy === "git-worktree" ? "git-worktree" : "snapshot-copy",
            workspaceHandle: input.workspaceHandle,
        };
        const markdown = buildFallbackReport({
            metadata,
            title: input.plan.title,
            reason: input.reason,
        });
        return this.deps.reportStore.writeReport(input.runId, markdown);
    }
    async markFailedNoPlan(runId, error, finishedAt, baseHistory) {
        await this.deps.stateStore.markFireCompleted({
            outcome: failureOutcome(error),
            runId,
            now: finishedAt,
        });
        await this.deps.reportStore.appendHistory({
            ...baseHistory,
            outcome: failureOutcome(error),
            finishedAt: finishedAt.toISOString(),
            error: { code: error.code ?? "discovery_failed", message: error.message },
        });
    }
}
export async function acquireDiscoveryLock(paths, payload) {
    await mkdir(dirname(paths.discoveryLockFile), { recursive: true });
    try {
        await writeFile(paths.discoveryLockFile, JSON.stringify(payload, null, 2), { flag: "wx" });
        return true;
    }
    catch (error) {
        logCaughtError("src/always-on/runtime/DiscoveryFire.ts:1153 acquireDiscoveryLock", error, {});
        if (error.code === "EEXIST") {
            return false;
        }
        throw error;
    }
}
export async function releaseDiscoveryLock(paths) {
    await unlink(paths.discoveryLockFile).catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryFire.ts:1162 releaseDiscoveryLock", caughtError, {}); return undefined; });
}
function pickFirstError(events) {
    return classifyGatewayTurn(events).error;
}
function failureOutcome(error) {
    const code = error && typeof error === "object" ? error.code : undefined;
    return code === "result_unknown" || code === "RESULT_UNKNOWN" ? "result_unknown" : "failed";
}
function extractAssistantText(events) {
    let text = "";
    for (const event of events) {
        if (event.type === "assistant_text_delta") {
            text += event.text;
        }
    }
    return text.trim();
}
