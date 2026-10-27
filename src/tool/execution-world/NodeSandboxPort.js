import { logCatch } from "../catchLogging.js";
import { existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { SandboxUnavailableError, } from "./SandboxPort.js";
/**
 * Native host adapter for per-process file-effect confinement.
 *
 * macOS uses Seatbelt through `sandbox-exec`; unsupported platforms fail
 * closed for constrained policies. `danger-full-access` intentionally does
 * not probe or wrap the command.
 */
export function createNodeSandboxPort(options = {}) {
    const platform = options.platform ?? process.platform;
    const seatbeltExecutable = options.seatbeltExecutable ?? "/usr/bin/sandbox-exec";
    let seatbeltAvailable;
    return {
        async prepare(request) {
            request.signal?.throwIfAborted();
            if (request.policy.mode === "danger-full-access") {
                return {
                    executable: request.executable,
                    args: [...request.args],
                    cwd: request.cwd,
                    env: request.env,
                };
            }
            if (platform !== "darwin" || !isSeatbeltAvailable()) {
                throw new SandboxUnavailableError(request.policy.mode);
            }
            return {
                executable: seatbeltExecutable,
                args: [...seatbeltProfileArgs(request.policy), "--", request.executable, ...request.args],
                cwd: request.cwd,
                env: request.env,
            };
        },
    };
    function isSeatbeltAvailable() {
        if (seatbeltAvailable !== undefined)
            return seatbeltAvailable;
        seatbeltAvailable = options.probeSeatbelt?.(seatbeltExecutable) ?? probeSeatbelt(seatbeltExecutable);
        return seatbeltAvailable;
    }
}
/** DSH-equivalent macOS Seatbelt profile for one exact child argv. */
export function seatbeltProfileArgs(policy) {
    const forms = [
        "(version 1)",
        "(allow default)",
        "(deny file-write*)",
        `(allow file-write* (literal ${sbplString("/dev/null")}))`,
    ];
    const writableRoots = getWritableRoots(policy);
    if (writableRoots.length > 0) {
        forms.push(`(allow file-write* ${writableRoots.map((root) => `(subpath ${sbplString(root)})`).join(" ")})`);
    }
    return ["-p", forms.join(" ")];
}
function probeSeatbelt(executable) {
    if (!existsSync(executable))
        return false;
    try {
        return spawnSync(executable, [...seatbeltProfileArgs({ mode: "read-only", workspaceRoot: "/" }), "--", "/usr/bin/true"], { stdio: "ignore", timeout: 5_000 }).status === 0;
    }
    catch (caughtError) {
        logCatch("debug", "tool.execution-world.NodeSandboxPort.probeSeatbelt.catch85", caughtError);
        return false;
    }
}
function getWritableRoots(policy) {
    if (policy.mode !== "workspace-write")
        return [];
    return [...new Set([
            policy.workspaceRoot,
            policy.executionRoot,
            "/tmp",
            tmpdir(),
        ].filter((root) => !!root).map(canonicalPath))];
}
function canonicalPath(value) {
    const absolute = resolve(value);
    try {
        return realpathSync.native(absolute);
    }
    catch (caughtError) {
        logCatch("warn", "tool.execution-world.NodeSandboxPort.canonicalPath.catch104", caughtError, {}, ["ENOENT", "ENOTDIR"]);
        return absolute;
    }
}
function sbplString(value) {
    return `"${value.replaceAll("\\", "\\\\").replaceAll("\"", "\\\"")}"`;
}
