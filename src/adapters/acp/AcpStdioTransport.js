import { deserializeMessage, serializeMessage } from "@modelcontextprotocol/sdk/shared/stdio.js";
import { logCaughtError } from "../../composition/catchLogging.js";
function record(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
function id(value) {
    return value === null || typeof value === "string" || typeof value === "number" && Number.isSafeInteger(value);
}
function error(message, cause) {
    return Object.assign(new Error(message, cause === undefined ? undefined : { cause }), { code: "result_unknown" });
}
function lateStreamError(cause) {
    logCaughtError("acp.transport.closed_stream", cause, "warn");
}
function metadata(value) {
    return value._meta === undefined || value._meta === null || record(value._meta);
}
function capability(value, booleans, children = {}) {
    return record(value) && metadata(value)
        && booleans.every(key => value[key] === undefined || typeof value[key] === "boolean")
        && Object.entries(children).every(([key, validate]) => value[key] === undefined || validate(value[key]));
}
function nullableCapability(value) { return value === null || capability(value, []); }
function clientCapabilities(value) {
    return capability(value, ["terminal"], {
        fs: value => capability(value, ["readTextFile", "writeTextFile"]),
        auth: value => capability(value, ["terminal"]),
        session: value => value === null || capability(value, [], {
            compaction: nullableCapability,
            configOptions: value => value === null || capability(value, [], { boolean: nullableCapability }),
            notices: nullableCapability,
        }),
        elicitation: value => value === null || capability(value, [], { form: nullableCapability, url: nullableCapability }),
    });
}
function params(method, value) {
    if (!record(value) || !metadata(value))
        return false;
    switch (method) {
        case "initialize": return typeof value.protocolVersion === "number" && Number.isInteger(value.protocolVersion)
            && value.protocolVersion >= 0 && value.protocolVersion <= 65535
            && (value.clientCapabilities === undefined || clientCapabilities(value.clientCapabilities))
            && (value.clientInfo === undefined || value.clientInfo === null || record(value.clientInfo)
                && metadata(value.clientInfo) && typeof value.clientInfo.name === "string" && typeof value.clientInfo.version === "string"
                && (value.clientInfo.title === undefined || value.clientInfo.title === null || typeof value.clientInfo.title === "string"));
        case "session/load": return typeof value.sessionId === "string" && typeof value.cwd === "string" && Array.isArray(value.mcpServers);
        case "session/new": return typeof value.cwd === "string" && Array.isArray(value.mcpServers)
            && (value.additionalDirectories === undefined || Array.isArray(value.additionalDirectories)
                && value.additionalDirectories.every(item => typeof item === "string"));
        case "session/prompt": return typeof value.sessionId === "string" && Array.isArray(value.prompt);
        case "session/cancel": return typeof value.sessionId === "string";
        default: return false;
    }
}
/** ACP stable v1 subset over newline JSON-RPC. No MCP protocol or root lifecycle ownership. */
export class AcpStdioTransport {
    options;
    completed;
    completeConnection;
    failConnection;
    adapter;
    limits;
    started = false;
    stopped = false;
    shutdown;
    shutdownCause;
    inbound = new Map();
    handlers = new Set();
    outbound = new Map();
    sequence = 0;
    fragments = [];
    frameBytes = 0;
    queuedBytes = 0;
    writes = new Set();
    writeTail = Promise.resolve();
    constructor(options) {
        this.options = options;
        let complete;
        let failed;
        this.completed = new Promise((resolve, reject) => { complete = resolve; failed = reject; });
        this.completeConnection = complete;
        this.failConnection = failed;
        void this.completed.catch(cause => { logCaughtError("acp.transport.completed", cause, "warn"); });
        this.limits = { maxFrameBytes: 1024 * 1024, maxPending: 128, maxQueuedBytes: 4 * 1024 * 1024,
            maxQueuedWrites: 256, ...options.limits };
        for (const value of Object.values(this.limits))
            if (!Number.isSafeInteger(value) || value < 1)
                throw new Error("Invalid ACP transport limit");
        this.adapter = options.createAdapter({
            sendUpdate: input => this.send({ jsonrpc: "2.0", method: "session/update", params: input }),
            requestPermission: (input, { signal }) => this.requestPermission(input, signal),
        });
    }
    start() {
        if (this.started || this.stopped)
            throw new Error("ACP transport cannot start again");
        this.started = true;
        this.options.input.on("data", this.onData);
        this.options.input.on("end", this.onEnd);
        this.options.input.on("close", this.onClose);
        this.options.input.on("error", this.onError);
        this.options.output.on("error", this.onError);
        this.options.output.on("close", this.onOutputClose);
    }
    onEnd = () => { this.fail(this.frameBytes ? error("ACP input ended inside a frame") : undefined); };
    onClose = () => { this.fail(); };
    onOutputClose = () => { this.fail(error("ACP output closed")); };
    onError = (cause) => { this.fail(error("ACP stream failed", cause)); };
    fail(cause) {
        void this.stop(cause).catch(failure => logCaughtError("acp.transport.shutdown", failure, "warn"));
    }
    onData = (chunk) => {
        if (this.stopped)
            return;
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        let offset = 0;
        while (offset < bytes.length && !this.stopped) {
            const newline = bytes.indexOf(10, offset);
            const end = newline < 0 ? bytes.length : newline;
            const size = end - offset;
            if (this.frameBytes + size > this.limits.maxFrameBytes) {
                this.fail(error("ACP frame capacity exceeded"));
                return;
            }
            if (size)
                this.fragments.push(Buffer.from(bytes.subarray(offset, end)));
            this.frameBytes += size;
            if (newline < 0)
                break;
            const line = Buffer.concat(this.fragments, this.frameBytes).toString("utf8").replace(/\r$/, "");
            this.fragments = [];
            this.frameBytes = 0;
            this.receive(line);
            offset = end + 1;
        }
    };
    receive(line) {
        let value;
        try {
            value = JSON.parse(line);
        }
        catch (cause) {
            logCaughtError("acp.transport.parse", cause, "debug");
            this.respondError(null, -32700, "Parse error");
            return;
        }
        if (!record(value) || value.jsonrpc !== "2.0") {
            this.respondError(null, -32600, "Invalid request");
            return;
        }
        const hasId = Object.hasOwn(value, "id");
        if (hasId && !id(value.id)) {
            this.respondError(null, -32600, "Invalid request id");
            return;
        }
        const hasMethod = Object.hasOwn(value, "method");
        if (hasMethod && (typeof value.method !== "string" || "result" in value || "error" in value)
            || !hasMethod && (!hasId || Number("result" in value) + Number("error" in value) !== 1)) {
            if (!hasMethod && ("result" in value || "error" in value)) {
                this.rejectResponse(value.id, error("Invalid ACP response envelope"));
                return;
            }
            this.respondError(null, -32600, "Invalid request");
            return;
        }
        try {
            // MCP's codec rejects ACP's legal null ID. Validate with a temporary scalar ID, preserving the original.
            deserializeMessage(value.id === null ? JSON.stringify({ ...value, id: 0 }) : line);
        }
        catch (cause) {
            logCaughtError("acp.transport.envelope", cause, "debug");
            if (typeof value.method !== "string" && ("result" in value || "error" in value)) {
                this.rejectResponse(value.id, cause);
                return;
            }
            if (hasId)
                this.respondError(value.id, -32600, "Invalid request");
            return;
        }
        if (typeof value.method !== "string") {
            this.response(value);
            return;
        }
        const method = value.method;
        const correlation = { method, requestId: hasId ? String(value.id) : undefined,
            sessionId: record(value.params) && typeof value.params.sessionId === "string" ? value.params.sessionId : undefined };
        if (hasId && this.inbound.has(value.id)) {
            this.fail(error("Duplicate in-flight ACP request id"));
            return;
        }
        if (this.handlers.size >= this.limits.maxPending) {
            this.fail(error("ACP request capacity exceeded"));
            return;
        }
        const task = Promise.resolve().then(async () => {
            if (this.stopped)
                return;
            if (!hasId) {
                if (method === "session/cancel" && params(method, value.params)) {
                    await this.adapter.cancel(value.params);
                }
                return;
            }
            let result;
            try {
                if (!["initialize", "session/new", "session/load", "session/prompt"].includes(method)
                    || method === "session/load" && !this.adapter.loadSession) {
                    await this.sendError(value.id, -32601, "Method not found");
                    return;
                }
                if (!params(method, value.params)) {
                    await this.sendError(value.id, -32602, "Invalid params");
                    return;
                }
                if (method === "initialize")
                    result = await this.adapter.initialize(value.params);
                else if (method === "session/new")
                    result = await this.adapter.newSession(value.params);
                else if (method === "session/load")
                    result = await this.adapter.loadSession(value.params);
                else
                    result = await this.adapter.prompt(value.params);
            }
            catch (cause) {
                logCaughtError("acp.transport.request", cause, "warn", correlation);
                const originalCode = record(cause) ? cause.code : undefined;
                const invalidParams = originalCode === "INVALID_PARAMS";
                const allowedCodes = ["result_unknown", "SESSION_BUSY", "session_busy", "unsupported_content", "CAPABILITY_UNAVAILABLE",
                    "INVALID_STATE", "INVALID_SESSION", "CAPACITY_EXCEEDED", "UNSUPPORTED_VERSION"];
                const code = typeof originalCode === "string" && allowedCodes.includes(originalCode) ? originalCode : "request_failed";
                const runId = record(cause) && typeof cause.runId === "string" && /^[A-Za-z0-9_.:-]{1,200}$/.test(cause.runId) ? cause.runId : undefined;
                if (!this.stopped)
                    await this.sendError(value.id, invalidParams ? -32602 : 1000, "ACP request failed", invalidParams ? undefined : { pilotdeck: { code, ...(runId ? { runId } : {}), requiresHostCheck: code === "result_unknown" || code === "request_failed" } });
                return;
            }
            if (!this.stopped)
                await this.send({ jsonrpc: "2.0", id: value.id, result });
        }).catch(cause => {
            logCaughtError("acp.transport.handler", cause, "warn", correlation);
            // Never await shutdown here: shutdown waits this handler's own completion.
            this.fail(error("ACP handler delivery failed", cause));
        }).finally(() => {
            this.handlers.delete(task);
            if (hasId)
                this.inbound.delete(value.id);
        });
        this.handlers.add(task);
        if (hasId)
            this.inbound.set(value.id, task);
    }
    rejectResponse(responseId, cause) {
        if (typeof responseId === "string")
            this.outbound.get(responseId)?.settle({ outcome: { outcome: "cancelled" } }, cause);
    }
    response(value) {
        if (typeof value.id !== "string")
            return;
        const pending = this.outbound.get(value.id);
        if (!pending)
            return;
        const outcome = record(value.result) ? value.result.outcome : undefined;
        if (!record(outcome) || outcome.outcome !== "cancelled" && !(outcome.outcome === "selected" && typeof outcome.optionId === "string")) {
            pending.settle({ outcome: { outcome: "cancelled" } }, error("Invalid ACP permission response"));
            return;
        }
        pending.settle({ outcome: outcome.outcome === "cancelled" ? { outcome: "cancelled" }
                : { outcome: "selected", optionId: outcome.optionId } });
    }
    requestPermission(input, signal) {
        if (this.stopped || signal.aborted)
            return Promise.resolve({ outcome: { outcome: "cancelled" } });
        if (this.outbound.size >= this.limits.maxPending)
            return Promise.reject(error("ACP permission capacity exceeded"));
        const requestId = `permission:${++this.sequence}`;
        return new Promise((resolve, reject) => {
            const abort = () => settle({ outcome: { outcome: "cancelled" } });
            const settle = (result, cause) => {
                if (!this.outbound.delete(requestId))
                    return;
                signal.removeEventListener("abort", abort);
                if (cause !== undefined)
                    reject(cause);
                else
                    resolve(result);
            };
            this.outbound.set(requestId, { settle });
            signal.addEventListener("abort", abort, { once: true });
            void this.send({ jsonrpc: "2.0", id: requestId, method: "session/request_permission", params: input })
                .catch(cause => {
                logCaughtError("acp.transport.permission_delivery", cause, "warn", { requestId, sessionId: input.sessionId });
                settle({ outcome: { outcome: "cancelled" } }, cause);
                this.fail(error("ACP permission delivery failed", cause));
            });
        });
    }
    respondError(requestId, code, message) {
        void this.sendError(requestId, code, message).catch(cause => {
            logCaughtError("acp.transport.error_delivery", cause, "warn", { requestId: String(requestId) });
            this.fail(error("ACP error delivery failed", cause));
        });
    }
    sendError(requestId, code, message, data) {
        return this.send({ jsonrpc: "2.0", id: requestId, error: { code, message, ...(data ? { data } : {}) } });
    }
    send(message) {
        if (this.stopped)
            return Promise.reject(error("ACP transport is stopped"));
        // serializeMessage only encodes JSON; the null-ID extension is validated at our ACP boundary above.
        const encoded = serializeMessage(message);
        const bytes = Buffer.byteLength(encoded);
        if (this.writes.size >= this.limits.maxQueuedWrites || this.queuedBytes + bytes > this.limits.maxQueuedBytes) {
            const cause = error("ACP output capacity exceeded");
            this.fail(cause);
            return Promise.reject(cause);
        }
        let resolve;
        let reject;
        let settled = false;
        let cleanup = () => { };
        const task = new Promise((done, failed) => { resolve = done; reject = failed; });
        const entry = { task, cancel: (cause) => finish(cause) };
        const finish = (cause) => {
            if (settled)
                return;
            settled = true;
            cleanup();
            this.writes.delete(entry);
            this.queuedBytes -= bytes;
            if (cause)
                reject(cause);
            else
                resolve();
        };
        this.writes.add(entry);
        this.queuedBytes += bytes;
        const writing = this.writeTail.then(() => {
            if (settled)
                return;
            const output = this.options.output;
            const failed = (cause) => this.fail(error("ACP output write failed", cause));
            const closed = () => this.fail(error("ACP output closed during write"));
            cleanup = () => { output.off("error", failed); output.off("close", closed); };
            output.once("error", failed);
            output.once("close", closed);
            try {
                if (output.destroyed || !output.writable) {
                    this.fail(error("ACP output is not writable"));
                    return;
                }
                output.write(encoded, cause => { if (cause)
                    failed(cause);
                else
                    finish(); });
            }
            catch (cause) {
                logCaughtError("acp.transport.write", cause, "warn");
                this.fail(error("ACP output write failed", cause));
            }
            return task;
        });
        this.writeTail = writing.catch(cause => {
            logCaughtError("acp.transport.output", cause, "warn");
            this.fail(error("ACP output failed", cause));
        });
        return task;
    }
    stop(cause) {
        if (cause) {
            this.shutdownCause ??= cause;
            for (const write of [...this.writes])
                write.cancel(cause);
        }
        if (this.shutdown)
            return this.shutdown;
        let complete;
        let reject;
        this.shutdown = new Promise((resolve, failed) => { complete = resolve; reject = failed; });
        this.stopped = true;
        this.options.input.off("data", this.onData);
        this.options.input.pause();
        this.fragments = [];
        this.frameBytes = 0;
        let disposal;
        try {
            disposal = this.adapter.dispose();
        }
        catch (failure) {
            logCaughtError("acp.transport.adapter_dispose", failure, "warn");
            disposal = Promise.reject(failure);
        }
        for (const pending of [...this.outbound.values()])
            pending.settle({ outcome: { outcome: "cancelled" } });
        const writes = [...this.writes];
        if (cause)
            for (const write of writes)
                write.cancel(cause);
        void Promise.resolve().then(async () => {
            const results = await Promise.allSettled([disposal,
                ...this.handlers, ...writes.map(write => write.task), this.writeTail]);
            this.options.input.off("end", this.onEnd);
            this.options.input.off("close", this.onClose);
            this.options.output.off("close", this.onOutputClose);
            // A failed write may emit its error after its callback. Observe it until stream close.
            for (const stream of [this.options.input, this.options.output]) {
                stream.on("error", lateStreamError);
                stream.off("error", this.onError);
                stream.once("close", () => stream.off("error", lateStreamError));
            }
            const failures = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
            for (const failure of failures)
                logCaughtError("acp.transport.cleanup", failure, "warn");
            if (this.shutdownCause)
                failures.unshift(this.shutdownCause);
            if (failures.length)
                throw error("ACP connection cleanup or delivery is unknown", new AggregateError(failures));
        }).then(() => { complete(); this.completeConnection(); }, failure => {
            logCaughtError("acp.transport.stop", failure, "warn");
            reject(failure);
            this.failConnection(failure);
        });
        return this.shutdown;
    }
}
