import { logCaughtError } from "../../../composition/catchLogging.js";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
const DEFAULT_KILL_TIMEOUT_MS = 5_000;
const DEFAULT_MAX_STDERR_BYTES = 64 * 1024;
/**
 * Application-owned stdio provider for one sidecar turn. The connection only
 * owns a child process and its streams; Session, Gateway, Router, tools and
 * persistence remain in the host capability view.
 */
export function createStdioAgentLoopSidecarConnectionFactory(options) {
    const command = requiredText(options.command, "sidecar command");
    const args = options.args.map((value) => String(value));
    const killTimeoutMs = positiveInteger(options.killTimeoutMs ?? DEFAULT_KILL_TIMEOUT_MS, "killTimeoutMs");
    const maxStderrBytes = positiveInteger(options.maxStderrBytes ?? DEFAULT_MAX_STDERR_BYTES, "maxStderrBytes");
    const cwd = options.cwd;
    const env = options.env;
    return () => new StdioAgentLoopSidecarConnection({
        command,
        args,
        cwd,
        env,
        killTimeoutMs,
        maxStderrBytes,
    });
}
class StdioAgentLoopSidecarConnection {
    options;
    child;
    lines;
    exit;
    stderr;
    closePromise;
    closed = false;
    constructor(options) {
        this.options = options;
        this.child = spawn(options.command, [...options.args], {
            cwd: options.cwd,
            env: options.env,
            stdio: ["pipe", "pipe", "pipe"],
            windowsHide: true,
        });
        this.lines = createInterface({ input: this.child.stdout, crlfDelay: Infinity });
        this.stderr = new BoundedTextBuffer(options.maxStderrBytes);
        this.child.stderr.on("data", (chunk) => this.stderr.append(String(chunk)));
        this.exit = observeExit(this.child);
    }
    async send(message) {
        if (this.closed || this.child.stdin.destroyed || !this.child.stdin.writable) {
            throw this.transportError("Sidecar stdin is not writable.");
        }
        let encoded;
        try {
            encoded = `${JSON.stringify(message)}\n`;
        }
        catch (error) {
            logCaughtError("agent/modules/transport/stdioAgentLoopSidecarConnection.StdioAgentLoopSidecarConnection.send:94", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            throw this.transportError("Sidecar message is not JSON serializable.", error);
        }
        await write(this.child.stdin, encoded, () => this.transportError("Failed to write to sidecar stdin."));
    }
    async *receive() {
        try {
            for await (const line of this.lines) {
                if (!line.trim())
                    continue;
                try {
                    yield JSON.parse(line);
                }
                catch (error) {
                    logCaughtError("agent/modules/transport/stdioAgentLoopSidecarConnection.StdioAgentLoopSidecarConnection.receive:106", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
                    throw this.transportError("Sidecar stdout contains malformed NDJSON.", error);
                }
            }
        }
        catch (error) {
            logCaughtError("agent/modules/transport/stdioAgentLoopSidecarConnection.StdioAgentLoopSidecarConnection.receive:110", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            if (error instanceof Error && error.message.includes("Sidecar stdout contains malformed NDJSON.")) {
                throw error;
            }
            throw this.transportError("Failed while reading sidecar stdout.", error);
        }
        if (!this.closed) {
            const status = await this.exit;
            throw this.exitBeforeTerminalError(status);
        }
    }
    async close(_reason) {
        if (this.closePromise)
            return this.closePromise;
        this.closed = true;
        this.closePromise = this.closeChild();
        return this.closePromise;
    }
    async closeChild() {
        this.lines.close();
        if (!this.child.stdin.destroyed && this.child.stdin.writable)
            this.child.stdin.end();
        if (await waitForExit(this.exit, this.options.killTimeoutMs))
            return;
        this.child.kill("SIGTERM");
        if (await waitForExit(this.exit, this.options.killTimeoutMs))
            return;
        this.child.kill("SIGKILL");
        await this.exit;
    }
    exitBeforeTerminalError(status) {
        const exit = status.startupError
            ? `failed to start: ${status.startupError.message}`
            : status.signal
                ? `exited from signal ${status.signal}`
                : `exited with code ${status.code ?? "unknown"}`;
        return this.transportError(`Sidecar ${exit} before execute reached a terminal event.`);
    }
    transportError(message, cause) {
        const stderr = this.stderr.value();
        const diagnostic = stderr ? `${message} stderr: ${stderr}` : message;
        return cause === undefined ? new Error(diagnostic) : new Error(diagnostic, { cause });
    }
}
class BoundedTextBuffer {
    maximumBytes;
    text = "";
    constructor(maximumBytes) {
        this.maximumBytes = maximumBytes;
    }
    append(value) {
        this.text += value;
        if (Buffer.byteLength(this.text, "utf8") <= this.maximumBytes)
            return;
        this.text = Buffer.from(this.text, "utf8")
            .subarray(-this.maximumBytes)
            .toString("utf8");
    }
    value() {
        return this.text.trim();
    }
}
function observeExit(child) {
    return new Promise((resolve) => {
        let settled = false;
        const finish = (status) => {
            if (settled)
                return;
            settled = true;
            resolve(status);
        };
        child.once("error", (error) => finish({ code: null, signal: null, startupError: error }));
        child.once("exit", (code, signal) => finish({ code, signal }));
    });
}
async function write(stream, value, onFailure) {
    await new Promise((resolve, reject) => {
        let settled = false;
        const finish = (error) => {
            if (settled)
                return;
            settled = true;
            stream.removeListener("error", onError);
            if (error)
                reject(error);
            else
                resolve();
        };
        const onError = () => finish(onFailure());
        stream.once("error", onError);
        try {
            stream.write(value, (error) => finish(error ? onFailure() : undefined));
        }
        catch (caughtError) {
            logCaughtError("agent/modules/transport/stdioAgentLoopSidecarConnection.write:207", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            finish(onFailure());
        }
    });
}
async function waitForExit(exit, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            exit.then(() => true),
            new Promise((resolve) => {
                timer = setTimeout(() => resolve(false), timeoutMs);
                timer.unref();
            }),
        ]);
    }
    finally {
        if (timer)
            clearTimeout(timer);
    }
}
function requiredText(value, label) {
    const normalized = value.trim();
    if (!normalized)
        throw new Error(`${label} must not be empty.`);
    return normalized;
}
function positiveInteger(value, label) {
    if (!Number.isInteger(value) || value <= 0)
        throw new Error(`${label} must be a positive integer.`);
    return value;
}
