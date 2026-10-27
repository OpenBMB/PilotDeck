import { homedir } from "node:os";
import { resolve } from "node:path";
import { resolveProjectStorageId } from "../../pilot/paths.js";
const ROOT_DIR_NAME = "always-on";
export function resolveAlwaysOnPaths(input) {
    const pilotHome = resolve(input.pilotHome);
    const projectKey = resolve(input.projectKey);
    const projectId = resolveProjectStorageId(projectKey, pilotHome);
    const rootDir = resolve(pilotHome, ROOT_DIR_NAME);
    const projectDir = resolve(rootDir, "projects", projectId);
    const worktreesBaseDir = resolveBaseDir(input.worktreesBaseDir, resolve(rootDir, "worktrees"));
    const snapshotsBaseDir = resolveBaseDir(input.snapshotsBaseDir, resolve(rootDir, "snapshots"));
    const worktreesDir = resolve(worktreesBaseDir, projectId);
    const snapshotsDir = resolve(snapshotsBaseDir, projectId);
    return {
        pilotHome,
        projectKey,
        projectId,
        rootDir,
        projectDir,
        stateFile: resolve(projectDir, "state.json"),
        plansDir: resolve(projectDir, "plans"),
        planIndexFile: resolve(projectDir, "plans", "index.json"),
        cyclesDir: resolve(projectDir, "cycles"),
        cycleIndexFile: resolve(projectDir, "cycles", "index.json"),
        reportsDir: resolve(projectDir, "reports"),
        runsDir: resolve(projectDir, "runs"),
        runHistoryFile: resolve(projectDir, "run-history.jsonl"),
        eventsFile: resolve(projectDir, "events.jsonl"),
        locksDir: resolve(projectDir, "locks"),
        discoveryLockFile: resolve(projectDir, "locks", "discovery.lock"),
        worktreesDir,
        snapshotsDir,
    };
}
export function planMarkdownPath(paths, planId) {
    return resolve(paths.plansDir, `${sanitizeId(planId)}.md`);
}
export function reportMarkdownPath(paths, runId) {
    return resolve(paths.reportsDir, `${sanitizeId(runId)}.md`);
}
export function runEventsPath(paths, runId) {
    return resolve(paths.runsDir, `${sanitizeId(runId)}.events.jsonl`);
}
function sanitizeId(value) {
    return value.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "unnamed";
}
function resolveBaseDir(value, fallback) {
    if (!value) {
        return fallback;
    }
    if (value === "~") {
        return homedir();
    }
    if (value.startsWith("~/") || value.startsWith("~\\")) {
        return resolve(homedir(), value.slice(2));
    }
    return resolve(value);
}
