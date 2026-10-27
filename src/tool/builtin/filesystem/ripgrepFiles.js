import { logCatch } from "../../catchLogging.js";
import path from "node:path";
import { createNodeFsPort } from "../../execution-world/NodeFsPort.js";
import { isIgnoredPath, normalizeRelativePath, runRipgrep, splitRipgrepLines, } from "./ripgrep.js";
const DEFAULT_LIMIT = 1_000;
const GLOB_ESCAPE_CHARS = new Set(["*", "?", "[", "]", "{", "}", "\\"]);
export async function normalizeRipgrepGlobPattern(pattern, cwd, fs = createNodeFsPort()) {
    let normalized = "";
    for (let index = 0; index < pattern.length; index += 1) {
        const char = pattern[index];
        if (char !== "\\") {
            normalized += char;
            continue;
        }
        normalized += await shouldTreatBackslashAsPathSeparator(pattern, index, normalized, cwd, fs)
            ? "/"
            : "\\";
    }
    return normalized;
}
export async function ripgrepFiles(input) {
    const stdout = await runRipgrep({
        cwd: input.cwd,
        args: [
            "--files",
            "--hidden",
            "--no-ignore",
            "--glob",
            await normalizeRipgrepGlobPattern(input.pattern, input.cwd, input.fs ?? createNodeFsPort()),
            ...(input.subprocess?.supportsFileMtimeSort === false ? [] : ["--sort=modified"]),
            ".",
        ],
        env: input.env,
        signal: input.signal,
        subprocess: input.subprocess,
        toolName: "glob",
    });
    const limit = input.limit ?? DEFAULT_LIMIT;
    const files = splitRipgrepLines(stdout)
        .map(normalizeRelativePath)
        .filter((line) => !isIgnoredPath(line));
    if (input.subprocess?.supportsFileMtimeSort === false) {
        const fs = input.fs ?? createNodeFsPort();
        const paths = files.map((file) => path.resolve(input.cwd, file));
        const stats = fs.statMany ? await fs.statMany(paths, input.signal) : await Promise.all(paths.map((file) => fs.stat(file, input.signal)));
        const times = new Map(files.map((file, index) => [file, stats[index].mtimeMs]));
        files.sort((a, b) => times.get(a) - times.get(b) || a.localeCompare(b));
    }
    const selected = files.slice(0, limit);
    return {
        files: selected,
        count: files.length,
        truncated: selected.length < files.length,
    };
}
async function shouldTreatBackslashAsPathSeparator(pattern, index, normalizedPrefix, cwd, fs) {
    const next = pattern[index + 1];
    if (!next) {
        return false;
    }
    if (!GLOB_ESCAPE_CHARS.has(next)) {
        return true;
    }
    if (startsGlobstarPathSegment(pattern, index + 1)) {
        return true;
    }
    if (hasUnescapedGlobSpecialChars(lastPathSegment(normalizedPrefix))) {
        return true;
    }
    return cwd !== undefined && staticPrefixIsDirectory(normalizedPrefix, cwd, fs);
}
function startsGlobstarPathSegment(pattern, index) {
    return pattern.startsWith("**", index)
        && (index + 2 === pattern.length || pattern[index + 2] === "\\" || pattern[index + 2] === "/");
}
function lastPathSegment(pattern) {
    const lastSeparator = pattern.lastIndexOf("/");
    return lastSeparator === -1 ? pattern : pattern.slice(lastSeparator + 1);
}
async function staticPrefixIsDirectory(prefix, cwd, fs) {
    if (prefix.length === 0 || hasUnescapedGlobSpecialChars(prefix)) {
        return false;
    }
    try {
        return (await fs.stat(path.resolve(cwd, prefix))).kind === "directory";
    }
    catch (caughtError) {
        logCatch("warn", "tool.builtin.filesystem.ripgrepFiles.staticPrefixIsDirectory.catch135", caughtError, {}, ["ENOENT", "ENOTDIR"]);
        return false;
    }
}
function hasUnescapedGlobSpecialChars(value) {
    for (let index = 0; index < value.length; index += 1) {
        const char = value[index];
        if (char === "\\") {
            index += 1;
            continue;
        }
        if (char === "*" || char === "?" || char === "[" || char === "{") {
            return true;
        }
    }
    return false;
}
