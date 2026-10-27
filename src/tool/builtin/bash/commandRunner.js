import { logCatch } from "../../catchLogging.js";
import { spawn } from "node:child_process";
import { TextDecoder } from "node:util";
import { resolveDefaultCommandShell } from "../../../runtime/commandShell.js";
export class NodeShellCommandRunner {
    spawnShell;
    constructor(spawnShell = spawn) {
        this.spawnShell = spawnShell;
    }
    run(command, options) {
        const startedAt = Date.now();
        return new Promise((resolve, reject) => {
            options.signal?.throwIfAborted();
            const isWindows = process.platform === "win32";
            const shell = resolveDefaultCommandShell({ env: options.env });
            const child = this.spawnShell(shell.shell, shell.args(command), {
                cwd: options.cwd,
                env: options.env,
                detached: !isWindows,
                windowsHide: isWindows,
                windowsVerbatimArguments: shell.windowsVerbatimArguments,
                stdio: ["pipe", "pipe", "pipe"],
            });
            let stdout = "";
            let stderr = "";
            let timedOut = false;
            let settled = false;
            function killProcessGroup() {
                const pid = child.pid;
                if (!pid)
                    return;
                if (process.platform === "win32") {
                    try {
                        const killer = spawn("taskkill", ["/pid", String(pid), "/t", "/f"], {
                            stdio: "ignore",
                            windowsHide: true,
                        });
                        killer.on("error", (caughtError) => { logCatch("warn", "tool.builtin.bash.commandRunner.error64", caughtError); return undefined; });
                        killer.unref();
                    }
                    catch (caughtError) {
                        logCatch("warn", "tool.builtin.bash.commandRunner.killProcessGroup.catch65", caughtError); /* best-effort */
                    }
                }
                else {
                    try {
                        process.kill(-pid, "SIGTERM");
                    }
                    catch (caughtError) {
                        logCatch("warn", "tool.builtin.bash.commandRunner.killProcessGroup.catch67", caughtError, {}, ["ESRCH"]); /* already dead */
                    }
                    setTimeout(() => {
                        try {
                            process.kill(-pid, "SIGKILL");
                        }
                        catch (caughtError) {
                            logCatch("warn", "tool.builtin.bash.commandRunner.unref.catch69", caughtError, {}, ["ESRCH"]); /* already dead */
                        }
                    }, 3000).unref();
                }
            }
            const timeout = setTimeout(() => {
                timedOut = true;
                killProcessGroup();
                forceResolveAfterKill();
            }, options.timeoutMs);
            const ABORT_FORCE_RESOLVE_MS = 15_000;
            function forceResolveAfterKill() {
                setTimeout(() => {
                    if (settled)
                        return;
                    cleanup();
                    resolve({
                        exitCode: null,
                        stdout,
                        stderr: stderr + "\n[PilotDeck] Process did not exit within 15s after termination; force-resolved.",
                        timedOut: true,
                        durationMs: Date.now() - startedAt,
                    });
                }, ABORT_FORCE_RESOLVE_MS).unref();
            }
            const onAbort = () => {
                if (settled)
                    return;
                killProcessGroup();
                forceResolveAfterKill();
            };
            options.signal?.addEventListener("abort", onAbort, { once: true });
            if (options.signal?.aborted)
                onAbort();
            function cleanup() {
                settled = true;
                clearTimeout(timeout);
                options.signal?.removeEventListener("abort", onAbort);
            }
            const stdoutDecoder = createShellOutputDecoder();
            const stderrDecoder = createShellOutputDecoder();
            let closeFallback;
            function finish(exitCode) {
                if (closeFallback) {
                    clearTimeout(closeFallback);
                    closeFallback = undefined;
                }
                stdout += stdoutDecoder.flush();
                stderr += stderrDecoder.flush();
                cleanup();
                resolve({
                    exitCode,
                    stdout,
                    stderr,
                    timedOut,
                    durationMs: Date.now() - startedAt,
                });
            }
            child.stdout?.on("data", (chunk) => {
                const text = stdoutDecoder.decode(chunk);
                stdout += text;
                if (options.onStdout) {
                    try {
                        options.onStdout(text);
                    }
                    catch (caughtError) {
                        logCatch("warn", "tool.builtin.bash.commandRunner.run.catch136", caughtError);
                        // Progress callbacks are fire-and-forget; never crash the runner.
                    }
                }
            });
            child.stderr?.on("data", (chunk) => {
                const text = stderrDecoder.decode(chunk);
                stderr += text;
                if (options.onStderr) {
                    try {
                        options.onStderr(text);
                    }
                    catch (caughtError) {
                        logCatch("warn", "tool.builtin.bash.commandRunner.run.catch147", caughtError);
                        // Progress callbacks are fire-and-forget; never crash the runner.
                    }
                }
            });
            child.stdin?.on("error", (error) => {
                logCatch(isBrokenPipeError(error) || settled ? "debug" : "warn", "tool.builtin.bash.commandRunner.error153", error);
                // A command can exit before this runner closes its input. EPIPE is the
                // normal result of that race; process exit still owns the outcome.
                if (isBrokenPipeError(error) || settled)
                    return;
                stdout += stdoutDecoder.flush();
                stderr += stderrDecoder.flush();
                cleanup();
                reject(error);
            });
            child.stdin?.end(options.stdin ?? "");
            child.on("error", (error) => {
                logCatch("warn", "tool.builtin.bash.commandRunner.error163", error);
                stdout += stdoutDecoder.flush();
                stderr += stderrDecoder.flush();
                cleanup();
                if (options.signal?.aborted) {
                    resolve({
                        exitCode: null,
                        stdout,
                        stderr,
                        timedOut: true,
                        durationMs: Date.now() - startedAt,
                    });
                    return;
                }
                reject(error);
            });
            child.on("exit", (exitCode) => {
                if (process.platform !== "win32" || settled || closeFallback) {
                    return;
                }
                closeFallback = setTimeout(() => {
                    if (settled)
                        return;
                    finish(exitCode);
                }, 250);
                closeFallback.unref();
            });
            child.on("close", (exitCode) => {
                finish(exitCode);
            });
        });
    }
}
function isBrokenPipeError(error) {
    return error instanceof Error && "code" in error && error.code === "EPIPE";
}
export function createShellOutputDecoder() {
    if (process.platform !== "win32") {
        const decoder = new TextDecoder("utf-8");
        return {
            decode: (chunk) => decoder.decode(chunk, { stream: true }),
            flush: () => decoder.decode(),
        };
    }
    return createWindowsShellOutputDecoder();
}
export function decodeShellOutput(chunk) {
    if (process.platform !== "win32") {
        return chunk.toString("utf8");
    }
    const decoder = createWindowsShellOutputDecoder();
    return decoder.decode(chunk) + decoder.flush();
}
function createWindowsShellOutputDecoder() {
    let mode = "unknown";
    let pending = Buffer.alloc(0);
    const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
    let gb18030Decoder;
    return {
        decode: (chunk) => {
            if (mode === "utf8") {
                return utf8Decoder.decode(chunk, { stream: true });
            }
            if (mode === "gb18030") {
                gb18030Decoder ??= new TextDecoder("gb18030");
                return gb18030Decoder.decode(chunk, { stream: true });
            }
            pending = pending.length > 0 ? Buffer.concat([pending, chunk]) : Buffer.from(chunk);
            if (!hasNonAsciiByte(pending)) {
                const text = pending.toString("utf8");
                pending = Buffer.alloc(0);
                return text;
            }
            const utf8Status = inspectUtf8(pending);
            if (utf8Status === "incomplete") {
                return "";
            }
            if (utf8Status === "valid") {
                mode = "utf8";
                const text = utf8Decoder.decode(pending, { stream: true });
                pending = Buffer.alloc(0);
                return text;
            }
            mode = "gb18030";
            gb18030Decoder = new TextDecoder("gb18030");
            const text = gb18030Decoder.decode(pending, { stream: true });
            pending = Buffer.alloc(0);
            return text;
        },
        flush: () => {
            if (mode === "utf8") {
                return utf8Decoder.decode();
            }
            if (mode === "gb18030") {
                return gb18030Decoder?.decode() ?? "";
            }
            const text = pending.toString("utf8");
            pending = Buffer.alloc(0);
            return text;
        },
    };
}
function hasNonAsciiByte(chunk) {
    return chunk.some((byte) => byte >= 0x80);
}
function inspectUtf8(chunk) {
    for (let i = 0; i < chunk.length; i += 1) {
        const byte = chunk[i];
        if (byte <= 0x7f)
            continue;
        let expectedContinuation = 0;
        let minCodePoint = 0;
        let codePoint = 0;
        if (byte >= 0xc2 && byte <= 0xdf) {
            expectedContinuation = 1;
            minCodePoint = 0x80;
            codePoint = byte & 0x1f;
        }
        else if (byte >= 0xe0 && byte <= 0xef) {
            expectedContinuation = 2;
            minCodePoint = 0x800;
            codePoint = byte & 0x0f;
        }
        else if (byte >= 0xf0 && byte <= 0xf4) {
            expectedContinuation = 3;
            minCodePoint = 0x10000;
            codePoint = byte & 0x07;
        }
        else {
            return "invalid";
        }
        if (i + expectedContinuation >= chunk.length) {
            return "incomplete";
        }
        for (let offset = 1; offset <= expectedContinuation; offset += 1) {
            const continuation = chunk[i + offset];
            if ((continuation & 0xc0) !== 0x80) {
                return "invalid";
            }
            codePoint = (codePoint << 6) | (continuation & 0x3f);
        }
        if (codePoint < minCodePoint ||
            codePoint > 0x10ffff ||
            (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
            return "invalid";
        }
        i += expectedContinuation;
    }
    return "valid";
}
