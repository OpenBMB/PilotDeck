import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { resolveCronTimezone } from "../CronTimezone.js";
import { computeNextRunAt } from "./CronSchedule.js";
import { CRON_SCHEDULE_COMPUTATION_VERSION } from "./CronSchedule.js";
import { classifyGatewayTurn } from "../../agent/runtime/GatewayTurnOutcome.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
export class CronFire {
    deps;
    accepting = true;
    pending = new Map();
    constructor(deps) {
        this.deps = deps;
    }
    emitPhase(event) {
        try {
            this.deps.onPhaseEvent?.(event);
        }
        catch (error) {
            logCaughtError("cron.phase-observer", error, { runId: event.runId }, { logger: this.deps.logger });
        }
    }
    stopAccepting() { this.accepting = false; }
    async drain() {
        const results = await Promise.allSettled([...this.pending.values()]);
        const errors = results.filter((result) => result.status === "rejected").map(result => result.reason);
        if (errors.length)
            throw new AggregateError(errors, "Cron runs failed to settle.");
    }
    waitFor(runId) { return this.pending.get(runId) ?? Promise.resolve(); }
    getPendingRunCount() { return this.pending.size; }
    runTask(taskSnapshot, runId) {
        if (!this.accepting)
            return Promise.reject(new Error("Cron fire is draining."));
        const run = this.executeTask(taskSnapshot, runId);
        this.pending.set(runId, run);
        void run.then(() => this.pending.delete(runId), () => this.pending.delete(runId));
        return run;
    }
    async executeTask(taskSnapshot, runId) {
        try {
            const execute = () => this.executeAdmittedTask(taskSnapshot, runId);
            if (this.deps.store.withTaskExecutionLock) {
                await this.deps.store.withTaskExecutionLock(taskSnapshot.taskId, execute);
            }
            else {
                await execute();
            }
        }
        finally {
            this.deps.unregisterActiveRun(runId);
        }
    }
    async executeAdmittedTask(taskSnapshot, runId) {
        const startedAt = this.deps.now();
        const activeRun = {
            runId,
            taskId: taskSnapshot.taskId,
            sessionKey: taskSnapshot.sessionKey,
            scheduleType: taskSnapshot.schedule.type,
            stopRequested: false,
        };
        this.deps.registerActiveRun(activeRun);
        const observation = this.deps.entityObservationSink ? new RuntimeObservation({ projectId: taskSnapshot.projectKey, sessionId: taskSnapshot.sessionKey, runId }, this.deps.entityObservationSink) : RuntimeObservation.current();
        const observe = (action, phase) => observation?.record("lifecycle", "cron.run.changed", {
            entityChange: { entity: { type: "cron.run", id: runId, owner: "cron", scope: "project" }, action, phase,
                related: [{ type: "cron.task", id: taskSnapshot.taskId, owner: "cron", scope: "project" }] },
        });
        let task = taskSnapshot;
        let outcome = "result_unknown";
        const resultEvents = [];
        let error;
        let forcedFailure = false;
        let abortRequested = false;
        let startedRun = false;
        let assistantText = "";
        try {
            let claimed = false;
            const currentTask = await this.deps.store.updateTask(taskSnapshot.taskId, (current) => {
                if (!matchesScheduledSnapshot(current, taskSnapshot)) {
                    return current;
                }
                claimed = true;
                return {
                    ...current,
                    status: "running",
                    lastRunId: runId,
                    revision: (current.revision ?? 0) + 1,
                    updatedAt: startedAt.toISOString(),
                };
            });
            if (!claimed || !currentTask) {
                outcome = "aborted";
                return;
            }
            task = currentTask;
            startedRun = true;
            observe("running", "started");
            this.emitPhase({
                phase: "cron_started",
                runId,
                taskId: task.taskId,
                projectKey: task.projectKey,
                timestamp: startedAt.toISOString(),
                title: task.message.trimStart().split(/\r?\n/, 1)[0]?.trim().slice(0, 120),
            });
            for await (const event of this.deps.gateway.submitTurn({
                sessionKey: task.sessionKey,
                channelKey: task.channelKey,
                projectKey: task.projectKey,
                message: task.message,
                mode: "bypassPermissions",
                runId,
                timeoutMs: this.deps.runTimeoutMs,
            })) {
                if (event.type === "error" || event.type === "turn_completed")
                    resultEvents.push(event);
                await this.deps.store.appendRunEvent(runId, event);
                this.forwardTurnEvent(task, event);
                if (event.type === "assistant_text_delta") {
                    assistantText += event.text;
                }
                if (event.type === "elicitation_request" || event.type === "permission_request") {
                    outcome = "failed";
                    forcedFailure = true;
                    error = {
                        code: "cron_interaction_required",
                        message: `Cron run requested unsupported user interaction through ${event.type}.`,
                    };
                    if (!abortRequested) {
                        abortRequested = true;
                        void this.deps.gateway
                            .abortTurn({ sessionKey: task.sessionKey, runId, reason: "system:interaction_required" })
                            .catch((caughtError) => { logCaughtError("src/cron/runtime/CronFire.ts:119 CronFire.runTask", caughtError, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger }); return undefined; });
                    }
                    continue;
                }
                if (event.type === "error") {
                    if (event.code === "turn_timeout") {
                        outcome = "failed";
                        forcedFailure = true;
                        error = {
                            code: "cron_run_timeout",
                            message: event.message,
                        };
                        continue;
                    }
                    if (forcedFailure) {
                        continue;
                    }
                    outcome = event.code === "agent_aborted" ? "aborted" : "failed";
                    error = { code: event.code ?? "cron_run_failed", message: event.message };
                }
            }
            const classified = classifyGatewayTurn(resultEvents);
            if (!forcedFailure || classified.outcome === "result_unknown") {
                outcome = classified.outcome;
                error = classified.error;
            }
        }
        catch (caught) {
            logCaughtError("src/cron/runtime/CronFire.ts:142 CronFire.runTask", caught, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger });
            outcome = "result_unknown";
            error = { code: "result_unknown", message: caught instanceof Error ? caught.message : String(caught) };
        }
        finally {
            const currentActive = this.deps.getActiveRun(runId);
            if (currentActive?.stopRequested && outcome === "aborted") {
                outcome = "stopped";
            }
            if (!startedRun) {
                return;
            }
            const finishedAt = this.deps.now();
            await this.deps.store
                .appendRun({
                schemaVersion: 1,
                runId,
                taskId: task.taskId,
                sessionKey: task.sessionKey,
                projectKey: task.projectKey,
                startedAt: startedAt.toISOString(),
                finishedAt: finishedAt.toISOString(),
                outcome,
                error,
            }).catch(error => { observe("commit_unconfirmed", "result_unknown"); throw error; });
            observe(outcome, outcome === "result_unknown" ? "result_unknown" : outcome === "failed" ? "failed" : "confirmed");
            this.emitPhase({
                phase: outcome === "completed" ? "cron_completed" : "cron_failed",
                runId,
                taskId: task.taskId,
                projectKey: task.projectKey,
                timestamp: finishedAt.toISOString(),
                title: task.message.trimStart().split(/\r?\n/, 1)[0]?.trim().slice(0, 120),
                error,
            });
            await this.deliverResult(task, runId, outcome, assistantText, error).catch((deliveryError) => {
                logCaughtError("src/cron/runtime/CronFire.ts:188 CronFire.runTask", deliveryError, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger });
            });
            await this.updateTaskAfterRun(task, runId, finishedAt, outcome).catch((updateError) => {
                logCaughtError("src/cron/runtime/CronFire.ts:195 CronFire.runTask", updateError, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger });
            });
        }
    }
    forwardTurnEvent(task, event) {
        try {
            this.deps.onTurnEvent?.(task.sessionKey, task.channelKey, event);
        }
        catch (error) {
            logCaughtError("src/cron/runtime/CronFire.ts:208 CronFire.forwardTurnEvent", error, { sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger });
            this.deps.logger?.warn("cron turn event delivery failed", {
                sessionKey: task.sessionKey,
                taskId: task.taskId,
                projectKey: task.projectKey,
            });
        }
    }
    async deliverResult(task, runId, outcome, assistantText, error) {
        const text = outcome === "completed"
            ? assistantText.trim()
            : error?.message?.trim() || "Cron task failed.";
        const deliveryText = text || "定时任务已完成，但没有返回内容。";
        await this.deps.onResultDelivery?.({
            taskId: task.taskId,
            runId,
            sessionKey: task.sessionKey,
            channelKey: task.channelKey,
            originSessionKey: task.originSessionKey,
            originChannelKey: task.originChannelKey,
            projectKey: task.projectKey,
            outcome,
            text: deliveryText,
            error,
        });
    }
    async updateTaskAfterRun(task, runId, finishedAt, outcome) {
        if (outcome === "result_unknown") {
            await this.deps.store.updateTask(task.taskId, current => matchesRunningTask(current, task, runId)
                ? { ...current, status: "result_unknown", updatedAt: finishedAt.toISOString(), revision: (current.revision ?? 0) + 1 }
                : current);
            return;
        }
        if (task.schedule.type === "once") {
            let deleted = false;
            await this.deps.store.updateTask(task.taskId, (current) => {
                if (!matchesRunningTask(current, task, runId)) {
                    return current;
                }
                deleted = true;
                return undefined;
            });
            if (deleted) {
                await this.deps.releaseTaskSession(task);
            }
            return;
        }
        const timezone = resolveCronTimezone(task.schedule.timezone, task.timezone, this.deps.defaultTimezone);
        const schedule = { ...task.schedule, timezone };
        const nextRunAt = computeNextRunAt(schedule, finishedAt, timezone)?.toISOString();
        await this.deps.store.updateTask(task.taskId, (current) => {
            if (!matchesRunningTask(current, task, runId)) {
                return current;
            }
            return {
                ...current,
                schedule,
                timezone,
                status: "scheduled",
                nextRunAt,
                revision: (current.revision ?? 0) + 1,
                scheduleComputationVersion: CRON_SCHEDULE_COMPUTATION_VERSION,
                updatedAt: finishedAt.toISOString(),
            };
        });
        void outcome;
    }
}
function matchesScheduledSnapshot(current, snapshot) {
    return current.status === "scheduled"
        && (current.revision ?? 0) === (snapshot.revision ?? 0)
        && current.nextRunAt === snapshot.nextRunAt
        && current.lastRunId === snapshot.lastRunId;
}
function matchesRunningTask(current, claimedTask, runId) {
    return current.status === "running"
        && current.lastRunId === runId
        && (current.revision ?? 0) === (claimedTask.revision ?? 0);
}
