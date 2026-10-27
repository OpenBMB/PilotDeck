import { logCatch } from "../catchLogging.js";
import { spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { resolveDefaultCommandShell } from "../../runtime/commandShell.js";
/**
 * Native direct-executable substrate for a detached provider.
 *
 * This is intentionally separate from `createNodeDetachedShellPort()`: the
 * latter preserves the legacy shell-string behavior, while a sandbox provider
 * must dispatch only an already-prepared exact argv.
 */
export function createNodeDetachedExecutableStarter(spawnProgram = spawn) {
    return async (request) => {
        let child;
        try {
            child = spawnProgram(request.executable, request.args, {
                cwd: request.cwd,
                env: request.env,
                stdio: ["ignore", "pipe", "pipe"],
                detached: true,
            });
        }
        catch (error) {
            logCatch("warn", "tool.execution-world.DetachedShellPort.createNodeDetachedExecutableStarter.catch61", error);
            throw error;
        }
        child.unref();
        child.stdout?.on("data", (chunk) => request.onStdout?.(chunk));
        child.stderr?.on("data", (chunk) => request.onStderr?.(chunk));
        child.on("error", (error) => { logCatch("warn", "tool.execution-world.DetachedShellPort.error69", error); return request.onError?.(error); });
        return createDetachedHandle(child);
    };
}
/** Native provider; task ownership and output retention stay with the consumer. */
export function createNodeDetachedShellPort(spawnShell = spawn) {
    return {
        async start(request) {
            let child;
            try {
                const shell = resolveDefaultCommandShell({ env: request.env });
                child = spawnShell(shell.shell, shell.args(request.command), {
                    cwd: request.cwd,
                    env: request.env,
                    stdio: ["ignore", "pipe", "pipe"],
                    detached: process.platform !== "win32",
                    windowsHide: process.platform === "win32",
                    windowsVerbatimArguments: shell.windowsVerbatimArguments,
                });
            }
            catch (error) {
                logCatch("warn", "tool.execution-world.DetachedShellPort.start.catch100", error);
                throw error;
            }
            child.unref();
            child.stdout?.on("data", (chunk) => request.onStdout?.(chunk));
            child.stderr?.on("data", (chunk) => request.onStderr?.(chunk));
            child.on("error", (error) => { logCatch("warn", "tool.execution-world.DetachedShellPort.error108", error); return request.onError?.(error); });
            return createDetachedHandle(child);
        },
    };
}
function createDetachedHandle(child) {
    const pid = child.pid;
    let leaderExited = false;
    let groupClosed = false;
    let disposal;
    const exit = new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", (exitCode, exitSignal) => {
            leaderExited = true;
            resolve({ exitCode, exitSignal });
        });
    });
    const closed = exit.then(async () => {
        if (process.platform !== "win32" && pid) {
            while (await detachedGroupIsLive(pid))
                await new Promise(resolve => setTimeout(resolve, 20).unref());
        }
        groupClosed = true;
    });
    // Callers may consume only exit; disposal still observes any group-check error.
    void closed.catch(error => logCatch("warn", "tool.detachedShell.groupLifetime", error));
    const terminate = (signal) => {
        if (groupClosed || (process.platform === "win32" && leaderExited))
            return;
        terminateDetachedChild(child, signal, leaderExited);
    };
    return {
        pid, exit, closed, terminate,
        dispose(options) {
            disposal ??= (async () => {
                if (groupClosed)
                    return;
                const keepAlive = setInterval(() => undefined, 1000);
                try {
                    terminate("SIGTERM");
                    if (!await waitForDetachedClose(closed, options?.graceMs ?? 1000)) {
                        terminate("SIGKILL");
                        if (!await waitForDetachedClose(closed, 5000))
                            throw new Error("Owned detached process group did not drain.");
                    }
                }
                finally {
                    clearInterval(keepAlive);
                }
            })();
            return disposal;
        },
    };
}
async function detachedGroupIsLive(group) {
    if (process.platform === "linux") {
        // The detached spawn creates this session/group; never infer ownership from a PID tree or age.
        for (const name of await readdir("/proc")) {
            if (!/^\d+$/.test(name))
                continue;
            let stat;
            try {
                stat = await readFile(`/proc/${name}/stat`, "utf8");
            }
            catch (error) {
                if (["ENOENT", "ESRCH"].includes(error.code ?? ""))
                    continue;
                throw error;
            }
            const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
            if (Number(fields[2]) === group && Number(fields[3]) === group && !["Z", "X"].includes(fields[0]))
                return true;
        }
        return false;
    }
    try {
        process.kill(-group, 0);
        return true;
    }
    catch (error) {
        if (error.code === "ESRCH")
            return false;
        throw error;
    }
}
async function waitForDetachedClose(closed, timeoutMs) {
    let timer;
    try {
        return await Promise.race([closed.then(() => true), new Promise(resolve => {
                timer = setTimeout(() => resolve(false), Math.max(0, timeoutMs));
            })]);
    }
    finally {
        if (timer)
            clearTimeout(timer);
    }
}
function terminateDetachedChild(child, signal, leaderExited = false) {
    if (process.platform === "win32" && child.pid) {
        try {
            const killer = spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
                stdio: "ignore",
                windowsHide: true,
            });
            killer.once("error", (error) => {
                logCatch("warn", "tool.detachedShell.taskkillStart", error);
                try {
                    child.kill(signal);
                }
                catch (caughtError) {
                    logCatch("warn", "tool.execution-world.DetachedShellPort.terminateDetachedChild.catch138", caughtError);
                    // Best effort after taskkill startup failure.
                }
            });
            killer.unref();
            return;
        }
        catch (caughtError) {
            logCatch("warn", "tool.execution-world.DetachedShellPort.terminateDetachedChild.catch144", caughtError);
            // Fall back to the process handle below.
        }
    }
    if (process.platform !== "win32" && child.pid) {
        try {
            process.kill(-child.pid, signal);
            return;
        }
        catch (caughtError) {
            logCatch("warn", "tool.execution-world.DetachedShellPort.terminateDetachedChild.catch153", caughtError, {}, ["ESRCH"]);
            if (caughtError.code !== "ESRCH")
                throw caughtError;
            // Fall back to the process handle when no detached group remains.
        }
    }
    if (leaderExited)
        return;
    try {
        child.kill(signal);
    }
    catch (caughtError) {
        logCatch("warn", "tool.execution-world.DetachedShellPort.terminateDetachedChild.catch159", caughtError, {}, ["ESRCH"]);
        // The process may have exited between status observation and kill.
    }
}
