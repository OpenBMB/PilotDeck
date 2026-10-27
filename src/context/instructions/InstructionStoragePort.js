import { readFile, readdir } from "node:fs/promises";
/** Native Node provider for context instruction storage. */
export function createNodeInstructionStoragePort() {
    return {
        readText: (path) => readFile(path, "utf8"),
        async readDirectory(path) {
            const entries = await readdir(path, { withFileTypes: true });
            return entries.map((entry) => ({
                name: entry.name,
                kind: entry.isFile() ? "file" : entry.isDirectory() ? "directory" : "other",
            }));
        },
    };
}
