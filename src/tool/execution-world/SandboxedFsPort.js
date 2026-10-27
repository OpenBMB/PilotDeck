import { logCatch } from "../catchLogging.js";
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PilotDeckToolRuntimeError } from "../protocol/errors.js";
/**
 * DSH-style filesystem sandbox provider.
 *
 * Reads deliberately pass through. For mutations, `read-only` denies every
 * write while `workspace-write` canonicalizes the target immediately before
 * the underlying provider sees it and requires it to remain inside the
 * consumer-authorized workspace or a platform temporary directory. This is a
 * trusted-process containment fence, not a kernel sandbox for untrusted code.
 */
export function createNodeSandboxedFsPort(options) {
    const { fs, sandboxMode, workspaceRoot } = options;
    const checkedReadPath = async (filePath) => workspaceRoot ? checkedSessionPath(filePath, workspaceRoot) : filePath;
    return {
        stat: async (filePath, signal) => fs.stat(await checkedReadPath(filePath), signal),
        readDirectory: async (directory, signal) => fs.readDirectory(await checkedReadPath(directory), signal),
        readFile: async (filePath, readOptions) => fs.readFile(await checkedReadPath(filePath), readOptions),
        readFileInRange: async (filePath, startLine, limit, signal) => fs.readFileInRange(await checkedReadPath(filePath), startLine, limit, signal),
        async writeText(filePath, content, writeOptions = {}) {
            const { workspaceRoot: suppliedWorkspaceRoot, ...delegateOptions } = writeOptions;
            if (sandboxMode === "read-only")
                throw sandboxDenied(filePath, sandboxMode);
            const authorizedRoot = workspaceRoot ?? suppliedWorkspaceRoot;
            const checkedPath = authorizedRoot
                ? await checkedSessionPath(filePath, authorizedRoot)
                : await checkedWritePath(filePath, authorizedRoot, sandboxMode);
            return fs.writeText(checkedPath, content, delegateOptions);
        },
    };
}
async function checkedSessionPath(filePath, workspaceRoot) {
    const root = await canonicalizeRoot(workspaceRoot);
    const target = await canonicalizeTarget(filePath);
    const relative = path.relative(root, target);
    if (relative !== "" && (relative.startsWith("..") || path.isAbsolute(relative))) {
        throw sandboxDenied(filePath, "workspace-write", "the path is outside the session workspace");
    }
    return target;
}
async function checkedWritePath(filePath, workspaceRoot, sandboxMode) {
    if (sandboxMode === "danger-full-access")
        return filePath;
    if (sandboxMode === "read-only") {
        throw sandboxDenied(filePath, sandboxMode);
    }
    if (!workspaceRoot) {
        throw sandboxDenied(filePath, sandboxMode, "no workspace root was supplied");
    }
    const target = await canonicalizeTarget(filePath);
    const rootCandidates = process.platform === "win32"
        ? [workspaceRoot, tmpdir()]
        : [workspaceRoot, tmpdir(), "/tmp"];
    const writableRoots = await Promise.all(rootCandidates.map(canonicalizeRoot));
    if (!writableRoots.some((root) => isPathWithinRoot(target, root))) {
        throw sandboxDenied(filePath, sandboxMode);
    }
    return target;
}
async function canonicalizeRoot(value) {
    try {
        return await realpath(path.resolve(value));
    }
    catch (caughtError) {
        logCatch("warn", "tool.execution-world.SandboxedFsPort.canonicalizeRoot.catch87", caughtError);
        throw sandboxDenied(value, "workspace-write", "the writable root cannot be canonicalized");
    }
}
/** Resolve existing symlinks before passing a concrete target to the trusted filesystem provider. */
async function canonicalizeTarget(value) {
    let candidate = path.resolve(value);
    const missingSegments = [];
    while (true) {
        try {
            const existing = await realpath(candidate);
            return path.join(existing, ...missingSegments);
        }
        catch (error) {
            logCatch(isMissingPathError(error) ? "debug" : "warn", "tool.execution-world.SandboxedFsPort.canonicalizeTarget.catch100", error);
            if (!isMissingPathError(error))
                throw error;
            const parent = path.dirname(candidate);
            if (parent === candidate) {
                throw sandboxDenied(value, "workspace-write", "no existing ancestor can be canonicalized");
            }
            missingSegments.unshift(path.basename(candidate));
            candidate = parent;
        }
    }
}
function isPathWithinRoot(candidate, root) {
    const relative = path.relative(root, candidate);
    return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
function isMissingPathError(error) {
    return error instanceof Error
        && "code" in error
        && (error.code === "ENOENT" || error.code === "ENOTDIR");
}
function sandboxDenied(filePath, mode, detail) {
    return new PilotDeckToolRuntimeError("permission_denied", `Writing to ${filePath} is denied by the ${mode} sandbox policy${detail ? `: ${detail}` : "."}`, { sandboxMode: mode, filePath });
}
