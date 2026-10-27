import { resolve } from "node:path";
import { createProjectId } from "../../pilot/paths.js";
const ROOT_DIR_NAME = "cron";
export function resolveCronPaths(input) {
    const pilotHome = resolve(input.pilotHome);
    const projectKey = resolve(input.projectKey);
    const projectId = createProjectId(projectKey);
    const rootDir = resolve(pilotHome, ROOT_DIR_NAME);
    const projectDir = resolve(rootDir, "projects", projectId);
    return {
        pilotHome,
        projectKey,
        projectId,
        rootDir,
        projectDir,
        tasksFile: resolve(projectDir, "tasks.json"),
        runsDir: resolve(projectDir, "runs"),
        runHistoryFile: resolve(projectDir, "run-history.jsonl"),
    };
}
export function cronRunEventsPath(paths, runId) {
    return resolve(paths.runsDir, `${sanitizeId(runId)}.events.jsonl`);
}
function sanitizeId(value) {
    return value.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "unnamed";
}
