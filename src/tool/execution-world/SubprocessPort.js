import { logCatch } from "../catchLogging.js";
import { spawn } from "node:child_process";
import { NodeShellCommandRunner, } from "../builtin/bash/commandRunner.js";
/** Native provider adapter; the Node runner remains the source of shell semantics. */
export function createNodeSubprocessPort(runner = new NodeShellCommandRunner(), options = {}) {
    if (options.maxOutputBytes !== undefined && (!Number.isSafeInteger(options.maxOutputBytes) || options.maxOutputBytes < 0)) {
        throw new RangeError("maxOutputBytes must be a non-negative integer");
    }
    return {
        execute: (request) => runner.run(request.command, request),
        executeFile: (request) => runNodeExecutable(request, options.maxOutputBytes),
    };
}
function runNodeExecutable(request, maxOutputBytes) {
    if (request.signal?.aborted) {
        return Promise.reject(new Error("Subprocess execution was aborted."));
    }
    const startedAt = Date.now();
    return new Promise((resolve, reject) => {
        let child;
        try {
            child = spawn(request.executable, request.args, {
                cwd: request.cwd,
                env: request.env,
                stdio: ["pipe", "pipe", "pipe"],
                detached: process.platform !== "win32",
                windowsHide: true,
            });
        }
        catch (error) {
            logCatch("warn", "tool.execution-world.SubprocessPort.runNodeExecutable.catch66", error);
            reject(error);
            return;
        }
        let stdout = "";
        let stderr = "";
        let stdoutBytes = 0;
        let stderrBytes = 0;
        let stdoutTruncated = false;
        let stderrTruncated = false;
        const retain = (chunk, used) => maxOutputBytes === undefined ? chunk
            : new TextDecoder().decode(Buffer.from(chunk).subarray(0, Math.max(0, maxOutputBytes - used)), { stream: true });
        let settled = false;
        let aborted = false;
        let timedOut = false;
        let timeout;
        const stop = () => {
            if (process.platform !== "win32" && child.pid) {
                try {
                    process.kill(-child.pid, "SIGTERM");
                }
                catch (caughtError) {
                    logCatch("warn", "tool.execution-world.SubprocessPort.stop.catch85", caughtError, {}, ["ESRCH"]); /* process already exited */
                }
                setTimeout(() => {
                    try {
                        process.kill(-child.pid, "SIGKILL");
                    }
                    catch (caughtError) {
                        logCatch("warn", "tool.execution-world.SubprocessPort.unref.catch87", caughtError, {}, ["ESRCH"]); /* process already exited */
                    }
                }, 1_000).unref();
                return;
            }
            child.kill("SIGTERM");
            setTimeout(() => child.kill("SIGKILL"), 1_000).unref();
        };
        const cleanup = () => {
            if (timeout)
                clearTimeout(timeout);
            request.signal?.removeEventListener("abort", onAbort);
        };
        const finish = (result) => {
            if (settled)
                return;
            settled = true;
            cleanup();
            resolve(result);
        };
        const fail = (error) => {
            if (settled)
                return;
            settled = true;
            cleanup();
            reject(error);
        };
        const onAbort = () => {
            aborted = true;
            stop();
        };
        timeout = setTimeout(() => {
            timedOut = true;
            stop();
        }, request.timeoutMs);
        child.stdout?.setEncoding("utf8");
        child.stderr?.setEncoding("utf8");
        child.stdout?.on("data", (chunk) => {
            const kept = retain(chunk, stdoutBytes);
            stdoutTruncated ||= Buffer.byteLength(kept) < Buffer.byteLength(chunk);
            stdoutBytes += Buffer.byteLength(kept);
            stdout += kept;
            try {
                if (kept)
                    request.onStdout?.(kept);
            }
            catch (caughtError) {
                logCatch("warn", "tool.execution-world.SubprocessPort.runNodeExecutable.catch126", caughtError); /* progress is best-effort */
            }
        });
        child.stderr?.on("data", (chunk) => {
            const kept = retain(chunk, stderrBytes);
            stderrTruncated ||= Buffer.byteLength(kept) < Buffer.byteLength(chunk);
            stderrBytes += Buffer.byteLength(kept);
            stderr += kept;
            try {
                if (kept)
                    request.onStderr?.(kept);
            }
            catch (caughtError) {
                logCatch("warn", "tool.execution-world.SubprocessPort.runNodeExecutable.catch133", caughtError); /* progress is best-effort */
            }
        });
        child.stdin?.end(request.stdin ?? "");
        child.on("error", (error) => { logCatch("warn", "tool.execution-world.SubprocessPort.error137", error); return fail(error); });
        child.on("close", (exitCode, exitSignal) => {
            if (aborted) {
                fail(new Error("Subprocess execution was aborted."));
                return;
            }
            finish({
                exitCode,
                stdout,
                stderr,
                timedOut,
                durationMs: Date.now() - startedAt,
                exitSignal,
                ...(maxOutputBytes !== undefined ? { stdoutTruncated, stderrTruncated } : {}),
            });
        });
        request.signal?.addEventListener("abort", onAbort, { once: true });
        if (request.signal?.aborted)
            onAbort();
    });
}
