import { logCatch } from "../../catchLogging.js";
import { createRequire } from "node:module";
import path from "node:path";
import { PilotDeckToolRuntimeError } from "../../protocol/errors.js";
import { createNodeSubprocessPort, } from "../../execution-world/SubprocessPort.js";
const require = createRequire(import.meta.url);
const DEFAULT_TIMEOUT_MS = 20_000;
export const IGNORED_DIRECTORIES = new Set([".git", "node_modules", "dist"]);
let cachedRipgrepPath;
export async function runRipgrep(input) {
    const env = input.env ?? process.env;
    const ripgrepPath = resolveBundledRipgrepPath(input.toolName);
    const subprocess = input.subprocess ?? createNodeSubprocessPort();
    if (!subprocess.executeFile) {
        throw new PilotDeckToolRuntimeError("unsupported_tool", `${input.toolName} requires a subprocess provider with direct executable support.`);
    }
    let result;
    try {
        result = await subprocess.executeFile({
            executable: ripgrepPath,
            args: input.args,
            cwd: input.cwd,
            env,
            timeoutMs: DEFAULT_TIMEOUT_MS,
            signal: input.signal,
        });
    }
    catch (error) {
        logCatch("warn", "tool.builtin.filesystem.ripgrep.runRipgrep.catch47", error);
        if (input.signal?.aborted) {
            throw new PilotDeckToolRuntimeError("tool_aborted", `${input.toolName} search aborted.`);
        }
        if (isEnoent(error)) {
            throw createBundledRipgrepUnavailableError(input.toolName, error);
        }
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `ripgrep ${input.toolName} search failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (input.signal?.aborted) {
        throw new PilotDeckToolRuntimeError("tool_aborted", `${input.toolName} search aborted.`);
    }
    if (result.timedOut) {
        throw new PilotDeckToolRuntimeError("tool_timeout", `${input.toolName} search timed out after ${DEFAULT_TIMEOUT_MS}ms.`);
    }
    if (result.exitCode === 0 || result.exitCode === 1) {
        return result.stdout;
    }
    if (result.exitSignal) {
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `ripgrep ${input.toolName} search exited via signal ${result.exitSignal}.`);
    }
    const stderrText = result.stderr.trim();
    throw new PilotDeckToolRuntimeError("tool_execution_failed", stderrText.length > 0
        ? `ripgrep ${input.toolName} search failed: ${stderrText}`
        : `ripgrep ${input.toolName} search failed with exit code ${result.exitCode}.`, { exitCode: result.exitCode, stderr: stderrText || undefined });
}
function resolveBundledRipgrepPath(toolName) {
    if (cachedRipgrepPath) {
        return cachedRipgrepPath;
    }
    try {
        const resolved = require("@vscode/ripgrep");
        if (typeof resolved.rgPath !== "string" || resolved.rgPath.length === 0) {
            throw new Error("@vscode/ripgrep did not expose a valid rgPath.");
        }
        cachedRipgrepPath = resolved.rgPath;
        return cachedRipgrepPath;
    }
    catch (error) {
        logCatch("warn", "tool.builtin.filesystem.ripgrep.resolveBundledRipgrepPath.catch101", error);
        throw createBundledRipgrepUnavailableError(toolName, error);
    }
}
function createBundledRipgrepUnavailableError(toolName, cause) {
    return new PilotDeckToolRuntimeError("unsupported_tool", `${toolName} requires the bundled ripgrep binary from @vscode/ripgrep, but it is not available for ${process.platform}-${process.arch}. Reinstall dependencies with optional dependencies enabled.`, { cause: cause instanceof Error ? cause.message : String(cause) });
}
export function splitRipgrepLines(stdout) {
    return stdout
        .split(/\r?\n/)
        .map((line) => line.trimEnd())
        .filter((line) => line.length > 0);
}
export function normalizeRelativePath(file) {
    const normalized = file.split(path.sep).join("/");
    const withoutDotPrefix = normalized.replace(/^\.\//, "");
    return path.posix.normalize(withoutDotPrefix);
}
export function isIgnoredPath(file) {
    return file.split("/").some((segment) => IGNORED_DIRECTORIES.has(segment));
}
function isEnoent(error) {
    return error instanceof Error && "code" in error && error.code === "ENOENT";
}
