import { resolve } from "node:path";
import { DialogGatewayError } from "./errors.js";
/**
 * Dialog APIs accept real registered projects plus PilotDeck's one virtual
 * General workspace rooted at pilotHome. Keeping that exception here avoids
 * teaching the real-project enumerator about a UI/runtime-only workspace.
 */
export function createDialogProjectRegistry(options) {
    const generalProjectKey = resolve(options.pilotHome);
    const listProjectKeys = async () => {
        const projects = await options.listProjects();
        const byResolvedPath = new Map([[generalProjectKey, generalProjectKey]]);
        for (const project of projects) {
            const resolvedProjectKey = resolve(project.projectKey);
            if (!byResolvedPath.has(resolvedProjectKey)) {
                byResolvedPath.set(resolvedProjectKey, project.projectKey);
            }
        }
        return [...byResolvedPath.values()];
    };
    const resolveProjectKey = async (projectKey) => {
        const requestedProjectKey = resolve(projectKey);
        if (requestedProjectKey === generalProjectKey) {
            return generalProjectKey;
        }
        if (options.resolveProject) {
            const registered = await options.resolveProject(requestedProjectKey);
            if (registered && resolve(registered) === requestedProjectKey)
                return registered;
            throw new DialogGatewayError("PROJECT_NOT_FOUND", `Unknown projectKey: ${projectKey}`);
        }
        const projects = await options.listProjects();
        const match = projects.find((project) => resolve(project.projectKey) === requestedProjectKey);
        if (!match) {
            throw new DialogGatewayError("PROJECT_NOT_FOUND", `Unknown projectKey: ${projectKey}`);
        }
        return match.projectKey;
    };
    return { listProjectKeys, resolveProjectKey };
}
