import { mkdirSync, readFileSync } from "node:fs";
/** Native provider for project-local plan documents. */
export function createNodePlanStoragePort() {
    return {
        ensureDirectory(path) {
            mkdirSync(path, { recursive: true });
        },
        readText(path) {
            return readFileSync(path, "utf8");
        },
    };
}
