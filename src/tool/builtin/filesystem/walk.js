import path from "node:path";
import { createNodeFsPort } from "../../execution-world/NodeFsPort.js";
const DEFAULT_IGNORED_DIRECTORIES = new Set([".git", "node_modules", "dist"]);
export async function walkFiles(root, fs = createNodeFsPort(), signal) {
    const files = [];
    await walk(root, root, files, fs, signal);
    return files.sort((left, right) => left.localeCompare(right));
}
async function walk(root, current, files, fs, signal) {
    const entries = await fs.readDirectory(current, signal);
    for (const entry of entries) {
        if (entry.kind === "directory" && DEFAULT_IGNORED_DIRECTORIES.has(entry.name)) {
            continue;
        }
        const fullPath = path.join(current, entry.name);
        if (entry.kind === "directory") {
            await walk(root, fullPath, files, fs, signal);
        }
        else if (entry.kind === "file") {
            files.push(path.relative(root, fullPath));
        }
    }
}
