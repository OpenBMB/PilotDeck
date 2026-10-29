import { logCaughtError } from "../../session/diagnostics/catchLog.js";
/**
 * Discovery plan lifecycle service.
 *
 * Extracted from `ui/server/discovery-plans.js`. Owns:
 *   - plan store read/write/normalize
 *   - queue / update / archive operations (with guards)
 *   - run event + log emission
 *   - overview building
 *
 * Depends on injectable I/O adapters so tests can substitute stubs.
 */
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import { resolve, isAbsolute, join } from "node:path";
import { resolveAlwaysOnPaths } from "../storage/AlwaysOnPaths.js";
import { DiscoveryPlanStore } from "../storage/DiscoveryPlanStore.js";
import { WorkCycleStore } from "../storage/WorkCycleStore.js";
import { computeExecutionStatus, computePlanStatus, normalizeString, normalizeStringList, pickLatestIsoTimestamp, sortDiscoveryPlans, toIsoTimestamp, } from "./DiscoveryPlanStatus.js";
// Re-export so callers only need one import for the full service.
export { computeExecutionStatus, computePlanStatus, sortDiscoveryPlans, } from "./DiscoveryPlanStatus.js";
// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const INDEX_VERSION = 1;
const STRUCTURE_VERSION = 1;
// Share admission ordering across service instances using the same native cycle.
const cycleApplyQueues = new Map();
const EMPTY_STORE = { version: INDEX_VERSION, plans: [] };
// ---------------------------------------------------------------------------
// Paths (mirrors ui/server/discovery-plans.js helpers)
// ---------------------------------------------------------------------------
function resolveProjectDir(pilotHome, resolveProjectId, projectRoot) {
    const projectId = resolveProjectId(resolve(projectRoot));
    return join(pilotHome, "always-on", "projects", projectId);
}
function indexPath(projectDir) {
    return join(projectDir, "plans", "index.json");
}
function relativePlanPath(planId) {
    return join("plans", `${planId}.md`);
}
// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------
function createEmptyContextRefs() {
    return {
        workingDirectory: [],
        memory: [],
        existingPlans: [],
        cronJobs: [],
        recentChats: [],
    };
}
export function normalizeDiscoveryPlanRecord(record) {
    const now = new Date().toISOString();
    const rawContextRefs = record?.contextRefs && typeof record.contextRefs === "object" && !Array.isArray(record.contextRefs)
        ? record.contextRefs
        : null;
    const contextRefs = rawContextRefs
        ? {
            workingDirectory: normalizeStringList(rawContextRefs.workingDirectory),
            memory: normalizeStringList(rawContextRefs.memory),
            existingPlans: normalizeStringList(rawContextRefs.existingPlans),
            cronJobs: normalizeStringList(rawContextRefs.cronJobs),
            recentChats: normalizeStringList(rawContextRefs.recentChats),
        }
        : createEmptyContextRefs();
    const fallbackId = `plan-${randomUUID().slice(0, 8)}`;
    const id = normalizeString(record?.id, fallbackId);
    const sourceId = normalizeString(record?.sourceDiscoverySessionId || record?.sourceRunId);
    const gatewayStatus = normalizeString(record?.status, "ready");
    const mappedStatus = gatewayStatus === "executing" ? "running" :
        gatewayStatus === "superseded" ? "archived" :
            gatewayStatus === "applying" ? "completed" :
                gatewayStatus === "applied" ? "archived" :
                    gatewayStatus === "apply_failed" ? "completed" :
                        gatewayStatus;
    return {
        id,
        title: normalizeString(record?.title, "Untitled discovery plan"),
        createdAt: toIsoTimestamp(record?.createdAt) || now,
        updatedAt: toIsoTimestamp(record?.updatedAt || record?.createdAt) || now,
        status: mappedStatus,
        summary: normalizeString(record?.summary),
        rationale: normalizeString(record?.rationale),
        dedupeKey: normalizeString(record?.dedupeKey, id),
        sourceDiscoverySessionId: sourceId,
        executionSessionId: normalizeString(record?.executionSessionId),
        executionStartedAt: toIsoTimestamp(record?.executionStartedAt),
        executionLastActivityAt: toIsoTimestamp(record?.executionLastActivityAt),
        executionStatus: normalizeString(record?.executionStatus),
        latestSummary: normalizeString(record?.latestSummary),
        contextRefs,
        planFilePath: normalizeString(record?.planFilePath, relativePlanPath(id)),
        reportFilePath: normalizeString(record?.reportFilePath) || undefined,
        structureVersion: typeof record?.structureVersion === "number" ? record.structureVersion : STRUCTURE_VERSION,
        workCycleId: normalizeString(record?.workCycleId) || undefined,
        workspace: normalizeWorkspaceRef(record?.workspace),
    };
}
function normalizeWorkspaceRef(raw) {
    if (!raw || typeof raw !== "object")
        return undefined;
    const obj = raw;
    const strategy = typeof obj.strategy === "string" ? obj.strategy : "";
    const cwd = typeof obj.cwd === "string" ? obj.cwd : "";
    if (!strategy || !cwd)
        return undefined;
    return { strategy, cwd };
}
// ---------------------------------------------------------------------------
// Store I/O
// ---------------------------------------------------------------------------
async function readPlanStore(projectDir) {
    try {
        const raw = await fs.readFile(indexPath(projectDir), "utf8");
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.plans)) {
            return { ...EMPTY_STORE };
        }
        const version = typeof parsed.schemaVersion === "number"
            ? parsed.schemaVersion
            : typeof parsed.version === "number"
                ? parsed.version
                : INDEX_VERSION;
        return {
            version,
            plans: parsed.plans.map((p) => normalizeDiscoveryPlanRecord(p)),
        };
    }
    catch (error) {
        logCaughtError("src/always-on/web/DiscoveryPlanService.ts:243 readPlanStore", error, {}, { expected: error?.code === "ENOENT" });
        if (error?.code === "ENOENT") {
            return { ...EMPTY_STORE };
        }
        throw error;
    }
}
async function readPlanBody(projectDir, planFilePath) {
    const absolutePath = isAbsolute(planFilePath) ? planFilePath : resolve(projectDir, planFilePath);
    try {
        return await fs.readFile(absolutePath, "utf8");
    }
    catch (error) {
        logCaughtError("src/always-on/web/DiscoveryPlanService.ts:264 readPlanBody", error, {}, { expected: error?.code === "ENOENT" });
        if (error?.code === "ENOENT")
            return "";
        throw error;
    }
}
async function readRawPlanRecord(projectDir, planId) {
    try {
        const raw = await fs.readFile(indexPath(projectDir), "utf8");
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.plans))
            return null;
        return parsed.plans.find((p) => p.id === planId) ?? null;
    }
    catch (caughtError) {
        logCaughtError("src/always-on/web/DiscoveryPlanService.ts:276 readRawPlanRecord", caughtError, {}, { expected: caughtError?.code === "ENOENT" });
        if (caughtError?.code === "ENOENT")
            return null;
        throw caughtError;
    }
}
// ---------------------------------------------------------------------------
// Overview building
// ---------------------------------------------------------------------------
function buildOverview(plan, content, session, isSessionActive) {
    const status = computePlanStatus(plan, session, isSessionActive);
    const latestSummary = normalizeString(session?.lastAssistantMessage || session?.summary || session?.title || plan.latestSummary);
    return {
        ...plan,
        status,
        executionStatus: computeExecutionStatus(plan, session, isSessionActive) || undefined,
        executionStartedAt: pickLatestIsoTimestamp(plan.executionStartedAt, session?.createdAt, session?.created_at) || undefined,
        executionLastActivityAt: pickLatestIsoTimestamp(plan.executionLastActivityAt, session?.lastActivity, session?.updated_at) || undefined,
        latestSummary: latestSummary || undefined,
        workspace: plan.workspace,
        content: content.trim(),
    };
}
// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export class DiscoveryPlanService {
    deps;
    constructor(deps) {
        this.deps = deps;
    }
    projectDir(projectRoot) {
        return resolveProjectDir(this.deps.pilotHome, this.deps.resolveProjectId, projectRoot);
    }
    storagePaths(projectRoot) {
        const base = resolveAlwaysOnPaths({
            pilotHome: this.deps.pilotHome,
            projectKey: projectRoot,
        });
        const projectId = this.deps.resolveProjectId(resolve(projectRoot));
        const projectDir = join(base.rootDir, "projects", projectId);
        return {
            ...base,
            projectId,
            projectDir,
            stateFile: join(projectDir, "state.json"),
            plansDir: join(projectDir, "plans"),
            planIndexFile: join(projectDir, "plans", "index.json"),
            cyclesDir: join(projectDir, "cycles"),
            cycleIndexFile: join(projectDir, "cycles", "index.json"),
            reportsDir: join(projectDir, "reports"),
            runsDir: join(projectDir, "runs"),
            runHistoryFile: join(projectDir, "run-history.jsonl"),
            eventsFile: join(projectDir, "events.jsonl"),
            locksDir: join(projectDir, "locks"),
            discoveryLockFile: join(projectDir, "locks", "discovery.lock"),
        };
    }
    planStore(projectRoot) {
        return new DiscoveryPlanStore(this.storagePaths(projectRoot));
    }
    cycleStore(projectRoot) {
        return new WorkCycleStore(this.storagePaths(projectRoot));
    }
    async getPlansOverview(projectName) {
        const projectRoot = await this.deps.paths.extractProjectDirectory(projectName);
        const projectDir = this.projectDir(projectRoot);
        const store = await readPlanStore(projectDir);
        if (store.plans.length === 0)
            return { plans: [] };
        const sessionResult = await this.deps.sessions
            .getSessions(projectName, Number.MAX_SAFE_INTEGER, 0)
            .catch((caughtError) => { logCaughtError("src/always-on/web/DiscoveryPlanService.ts:330 DiscoveryPlanService.getPlansOverview.sessionResult", caughtError, {}); return ({ sessions: [] }); });
        const sessionsById = new Map();
        if (Array.isArray(sessionResult?.sessions)) {
            for (const s of sessionResult.sessions) {
                if (s.id)
                    sessionsById.set(s.id, s);
            }
        }
        const isActive = (id) => this.deps.activity.isSessionActive(id);
        const cycleIndex = await this.cycleStore(projectRoot).readIndex();
        const cycleWorkspaceMap = new Map(cycleIndex.cycles.map((c) => [c.id, c.workspace]));
        const plans = await Promise.all(store.plans.map(async (plan) => {
            const body = await readPlanBody(projectDir, plan.planFilePath);
            const session = plan.executionSessionId
                ? sessionsById.get(plan.executionSessionId) || null
                : null;
            const overview = buildOverview(plan, body, session, isActive);
            if (!overview.workspace && plan.workCycleId) {
                overview.workspace = cycleWorkspaceMap.get(plan.workCycleId);
            }
            return overview;
        }));
        return { plans: sortDiscoveryPlans(plans) };
    }
    /**
     * Archive an entire work cycle: dispose its workspace and mark all
     * associated plans as archived.
     */
    async archiveCycle(projectName, cycleId) {
        const projectRoot = await this.deps.paths.extractProjectDirectory(projectName);
        const cycleIndex = await this.cycleStore(projectRoot).readIndex();
        const cycle = cycleIndex.cycles.find((c) => c.id === cycleId);
        if (!cycle)
            throw makeError("Work cycle not found", "NOT_FOUND");
        if (cycle.status === "applying") {
            throw makeError("Cannot archive a cycle that is currently being applied", "INVALID_STATE");
        }
        // Reserve terminal status before asynchronous cleanup so no apply can be admitted into it.
        const archivedCycle = await this.cycleStore(projectRoot).updateStatus(cycleId, "archived", new Date(), {
            expectedStatus: cycle.status, expectedExecutionToken: cycle.executionToken,
        });
        if (!archivedCycle)
            throw makeError("Work cycle changed before archive was admitted", "INVALID_STATE");
        Object.assign(cycle, archivedCycle);
        if (cycle.workspace?.cwd && this.deps.workspace) {
            try {
                await this.deps.workspace.disposeWorkspace(cycle.workspace.strategy, cycle.workspace.cwd, projectRoot);
            }
            catch (caughtError) {
                logCaughtError("src/always-on/web/DiscoveryPlanService.ts:384 DiscoveryPlanService.archiveCycle", caughtError, {});
                // Best effort — workspace may already be gone.
            }
        }
        await this.archiveLinkedPlans(projectRoot, cycle.planIds);
        if (this.deps.state) {
            try {
                await this.deps.state.clearActiveWorkCycleId(projectRoot, cycleId);
            }
            catch (caughtError) {
                logCaughtError("src/always-on/web/DiscoveryPlanService.ts:406 DiscoveryPlanService.archiveCycle", caughtError, {});
                // Best effort — state cleanup should not block archive.
            }
        }
        return { archived: true };
    }
    async archiveLinkedPlans(projectRoot, planIds) {
        const store = this.planStore(projectRoot);
        const index = await store.readIndex();
        let archived = 0;
        for (const planId of planIds) {
            const plan = index.plans.find(entry => entry.id === planId);
            if (!plan) {
                throw makeError(`Linked plan ${planId} has no archival acknowledgement`, "RESULT_UNKNOWN");
            }
            if (plan.status === "archived")
                continue;
            const updated = await store.updateStatus(planId, { status: "archived" });
            if (!updated) {
                throw makeError(`Linked plan ${planId} disappeared during archival`, "RESULT_UNKNOWN");
            }
            archived++;
        }
        return archived;
    }
    /**
     * Mark a cycle as "applying" and return its metadata. The actual apply
     * agent loop is triggered via `gateway.alwaysOnApply` — the caller
     * (discovery-plans.js) fires that RPC after this method returns.
     */
    async queueCycleApply(projectName, cycleId) {
        const projectRoot = await this.deps.paths.extractProjectDirectory(projectName);
        const key = JSON.stringify([this.projectDir(projectRoot), cycleId]);
        const pending = (cycleApplyQueues.get(key) ?? Promise.resolve())
            .then(() => this.queueCycleApplyInternal(projectRoot, cycleId));
        const settled = pending.then(() => undefined, () => undefined);
        cycleApplyQueues.set(key, settled);
        void settled.then(() => {
            if (cycleApplyQueues.get(key) === settled)
                cycleApplyQueues.delete(key);
        });
        return pending;
    }
    async queueCycleApplyInternal(projectRoot, cycleId) {
        const projectDir = this.projectDir(projectRoot);
        const cycleIndex = await this.cycleStore(projectRoot).readIndex();
        const cycle = cycleIndex.cycles.find((c) => c.id === cycleId);
        if (!cycle)
            throw makeError("Work cycle not found", "NOT_FOUND");
        if (cycle.status !== "active") {
            throw makeError(`Cycle must be in active status to apply (current: ${cycle.status})`, "INVALID_STATE");
        }
        if (!cycle.workspace?.cwd) {
            throw makeError("Cycle has no associated workspace to apply", "MISSING_WORKSPACE");
        }
        const store = await readPlanStore(projectDir);
        const cyclePlans = store.plans.filter((p) => cycle.planIds.includes(p.id));
        const hasCompleted = cyclePlans.some((p) => p.status === "completed" || p.status === "completed_no_report");
        if (!hasCompleted) {
            throw makeError("Cycle has no completed plans to apply", "INVALID_STATE");
        }
        const executionToken = randomUUID();
        const applyingCycle = await this.cycleStore(projectRoot).updateStatus(cycleId, "applying", new Date(), {
            expectedStatus: "active", expectedExecutionToken: cycle.executionToken, executionToken,
        });
        if (!applyingCycle) {
            throw makeError("Cycle changed before apply was admitted", "INVALID_STATE");
        }
        Object.assign(cycle, applyingCycle);
        const now = new Date().toISOString();
        await this.deps.events.appendRunEvent(projectRoot, {
            runId: executionToken,
            kind: "cycle-apply",
            sourceId: cycle.id,
            title: `Apply cycle: ${cyclePlans.map((p) => p.title).join(", ")}`,
            status: "queued",
            timestamp: now,
            startedAt: now,
            metadata: { cycleId: cycle.id, source: "apply" },
        });
        return {
            cycle,
            projectRoot,
            executionToken,
        };
    }
    /**
     * Finalize a cycle apply — called after the gateway apply RPC completes.
     */
    async updateCycleExecution(projectName, cycleId, updates) {
        const normalizedStatus = updates.status;
        const projectRoot = await this.deps.paths.extractProjectDirectory(projectName);
        const cycleIndex = await this.cycleStore(projectRoot).readIndex();
        const cycle = cycleIndex.cycles.find((c) => c.id === cycleId);
        if (!cycle)
            throw makeError("Work cycle not found", "NOT_FOUND");
        // Tokenless callbacks may settle only pre-token legacy records.
        if (cycle.executionToken !== updates.executionToken) {
            throw makeError("Apply execution token does not match the admitted attempt", "INVALID_STATE");
        }
        const now = new Date().toISOString();
        let appliedNow = false;
        if (cycle.status === "applying") {
            const finalStatus = normalizedStatus === "completed" ? "applied" : normalizedStatus === "result_unknown" ? "result_unknown" : "active";
            const updatedCycle = await this.cycleStore(projectRoot).updateStatus(cycleId, finalStatus, new Date(now), {
                expectedStatus: "applying", expectedExecutionToken: updates.executionToken,
            });
            if (!updatedCycle)
                throw makeError("Work cycle changed while finalizing apply", "INVALID_STATE");
            Object.assign(cycle, updatedCycle);
            appliedNow = finalStatus === "applied";
            if (finalStatus === "applied" && cycle.workspace?.cwd && this.deps.workspace) {
                try {
                    await this.deps.workspace.disposeWorkspace(cycle.workspace.strategy, cycle.workspace.cwd, projectRoot);
                }
                catch (caughtError) {
                    logCaughtError("src/always-on/web/DiscoveryPlanService.ts:500 DiscoveryPlanService.updateCycleExecution", caughtError, {});
                    // Best effort cleanup.
                }
            }
        }
        if (cycle.status === "applied" && normalizedStatus === "completed") {
            const archivedPlans = await this.archiveLinkedPlans(projectRoot, cycle.planIds);
            if ((appliedNow || archivedPlans > 0) && this.deps.state) {
                try {
                    await this.deps.state.clearActiveWorkCycleId(projectRoot, cycleId);
                }
                catch (caughtError) {
                    logCaughtError("src/always-on/web/DiscoveryPlanService.ts:522 DiscoveryPlanService.updateCycleExecution", caughtError, {});
                    // Best effort — state cleanup should not block apply finalization.
                }
            }
        }
        return { cycle };
    }
    /**
     * Read cycle records for a project.
     */
    async getCyclesOverview(projectName) {
        const projectRoot = await this.deps.paths.extractProjectDirectory(projectName);
        const cycleIndex = await this.cycleStore(projectRoot).readIndex();
        return { cycles: cycleIndex.cycles };
    }
    /**
     * Read a plan's report markdown by planId.
     * Returns the raw markdown string (empty if no report exists yet).
     */
    async readReport(projectName, planId) {
        const projectRoot = await this.deps.paths.extractProjectDirectory(projectName);
        const projectDir = this.projectDir(projectRoot);
        const rawRecord = await readRawPlanRecord(projectDir, planId);
        if (!rawRecord)
            throw makeError("Discovery plan not found", "NOT_FOUND");
        let reportPath = typeof rawRecord.reportFilePath === "string" ? rawRecord.reportFilePath : "";
        if (!reportPath) {
            const runId = typeof rawRecord.sourceDiscoverySessionId === "string" ? rawRecord.sourceDiscoverySessionId
                : typeof rawRecord.sourceRunId === "string" ? rawRecord.sourceRunId
                    : "";
            if (runId) {
                const inferred = join("reports", `${runId}.md`);
                const inferredContent = await readPlanBody(projectDir, inferred);
                if (inferredContent)
                    return { content: inferredContent };
            }
            return { content: "" };
        }
        const content = await readPlanBody(projectDir, reportPath);
        return { content };
    }
    /**
     * Low-level store reader — used by context aggregation.
     */
    async readStore(projectName) {
        const projectRoot = await this.deps.paths.extractProjectDirectory(projectName);
        return readPlanStore(this.projectDir(projectRoot));
    }
}
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Cycle store I/O
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Error helper
// ---------------------------------------------------------------------------
function makeError(message, code) {
    const error = new Error(message);
    error.code = code;
    return error;
}
