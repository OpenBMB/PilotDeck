import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { reportMarkdownPath, runEventsPath } from "./AlwaysOnPaths.js";
import { readJsonlSource } from "./JsonlSource.js";
import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";
export class DiscoveryReportStore {
    paths;
    constructor(paths) {
        this.paths = paths;
    }
    async writeReport(runId, markdown) {
        const filePath = reportMarkdownPath(this.paths, runId);
        await mkdir(dirname(filePath), { recursive: true });
        await writeFile(filePath, markdown, "utf-8");
        return filePath;
    }
    async appendRunEvent(runId, payload) {
        const filePath = runEventsPath(this.paths, runId);
        await withStoreWriteLock(this.paths.projectDir, async () => {
            await readJsonlSource(filePath);
            await mkdir(dirname(filePath), { recursive: true });
            await appendFile(filePath, JSON.stringify(payload) + "\n", "utf-8");
        });
    }
    async appendHistory(event) {
        await withStoreWriteLock(this.paths.projectDir, async () => {
            await readJsonlSource(this.paths.runHistoryFile);
            await mkdir(dirname(this.paths.runHistoryFile), { recursive: true });
            await appendFile(this.paths.runHistoryFile, JSON.stringify(event) + "\n", "utf-8");
        });
    }
}
