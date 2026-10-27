import { logCaughtError } from "../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from "../protocol/version.js";
/**
 * Structured error preserving the server-side `code` (e.g.
 * `conflict`, `invalid_slug`, `not_found`, `validation_failed`) and
 * any extra payload like the validation report. Hosts use the `code`
 * to map back to UI affordances (HTTP status codes, retry hints,
 * etc.) instead of pattern-matching on the human-readable `message`.
 *
 * Plain `Error` is still thrown for transport-level failures (WS
 * closed, hello timeout, etc.) so callers can distinguish "the
 * gateway said no" from "the gateway is unreachable".
 */
export class GatewayRequestError extends Error {
    code;
    validation;
    details;
    constructor(code, message, extra) {
        super(message);
        this.code = code;
        this.name = "GatewayRequestError";
        if (extra?.validation !== undefined) {
            this.validation = extra.validation;
        }
        if (extra?.details !== undefined) {
            this.details = extra.details;
        }
    }
}
export class GatewayWsClient {
    options;
    pending = new Map();
    streams = new Map();
    streamTerminals = new Map();
    notificationHandlers = [];
    disconnectHandlers = [];
    ws;
    hello;
    disconnectError;
    connecting;
    constructor(options) {
        this.options = options;
    }
    /**
     * Binding assigned by the Gateway to this WebSocket connection.
     *
     * A reconnecting application consumer must retain this exact value and
     * present it on its replacement connection. It is intentionally read-only:
     * only the Gateway server can mint the next binding.
     */
    get interactionBinding() {
        return this.hello?.interactionBinding;
    }
    onNotification(handler) {
        this.notificationHandlers.push(handler);
    }
    onDisconnect(handler) {
        if (this.disconnectError) {
            try {
                handler(this.disconnectError);
            }
            catch (caughtError) {
                logCaughtError("gateway/client/GatewayWsClient.GatewayWsClient.onDisconnect:78", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                // Disconnect observers must not crash the WebSocket client.
            }
            return;
        }
        this.disconnectHandlers.push(handler);
    }
    connect() {
        if (this.ws && (this.ws.readyState === WebSocket.CLOSING || this.ws.readyState === WebSocket.CLOSED)) {
            return Promise.reject(new Error("Gateway WebSocket is closing."));
        }
        if (this.connecting)
            return this.connecting;
        if (this.ws?.readyState === WebSocket.OPEN && this.hello)
            return Promise.resolve(this.hello);
        const connecting = this.connectOnce();
        this.connecting = connecting;
        const settled = () => { if (this.connecting === connecting)
            this.connecting = undefined; };
        void connecting.then(settled, settled);
        return connecting;
    }
    async connectOnce() {
        const ws = new WebSocket(this.options.url);
        this.ws = ws;
        this.hello = undefined;
        this.disconnectError = undefined;
        try {
            await waitForOpen(ws);
        }
        catch (error) {
            if (this.ws === ws)
                this.ws = undefined;
            ws.close();
            throw error;
        }
        ws.addEventListener("message", (event) => {
            if (this.ws === ws)
                this.handleMessage(String(event.data ?? ""));
        });
        ws.addEventListener("close", () => {
            if (this.ws !== ws)
                return;
            const error = new Error("Gateway WebSocket closed.");
            this.ws = undefined;
            this.hello = undefined;
            this.disconnectError = error;
            this.closePending(error);
            for (const handler of this.disconnectHandlers.splice(0)) {
                try {
                    handler(error);
                }
                catch (caughtError) {
                    logCaughtError("gateway/client/GatewayWsClient.GatewayWsClient.connect:103", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                    // Disconnect observers must not crash the WebSocket client.
                }
            }
        });
        ws.send(JSON.stringify({
            type: "hello",
            protocolVersion: this.options.protocolVersion ?? PILOTDECK_GATEWAY_PROTOCOL_VERSION,
            clientName: this.options.clientName ?? "cli",
            clientVersion: this.options.clientVersion ?? "0.1.0",
            token: this.options.token,
        }));
        return new Promise((resolve, reject) => {
            let settled = false;
            const cleanup = () => {
                clearTimeout(timeout);
                ws.removeEventListener("close", onClose);
                ws.removeEventListener("message", onHello);
            };
            const timeout = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    cleanup();
                    ws.close();
                    reject(new Error("Gateway hello timed out."));
                }
            }, 10_000);
            const onClose = (event) => {
                if (!settled) {
                    settled = true;
                    cleanup();
                    const reason = event.reason || `code ${event.code}`;
                    reject(new Error(`Gateway closed during hello: ${reason}`));
                }
            };
            ws.addEventListener("close", onClose, { once: true });
            const onHello = () => {
                if (settled)
                    return;
                if (this.hello) {
                    settled = true;
                    cleanup();
                    resolve(this.hello);
                }
            };
            ws.addEventListener("message", onHello);
            onHello();
        });
    }
    request(method, params) {
        const id = randomUUID();
        this.send({ type: "request", id, method, params });
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
        });
    }
    stream(method, params) {
        const id = randomUUID();
        const queue = new AsyncEventQueue();
        this.streams.set(id, queue);
        this.send({ type: "request", id, method, params });
        return queue;
    }
    close() {
        this.ws?.close();
    }
    send(frame) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            throw new Error("Gateway WebSocket is not connected.");
        }
        this.ws.send(JSON.stringify(frame));
    }
    handleMessage(message) {
        const frame = JSON.parse(message);
        if (frame.type === "hello_ok") {
            this.hello = frame;
            return;
        }
        if (frame.type === "notification") {
            for (const handler of this.notificationHandlers) {
                try {
                    handler(frame.name, frame.payload);
                }
                catch (caughtError) {
                    logCaughtError("gateway/client/GatewayWsClient.GatewayWsClient.handleMessage:189", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* notification handlers must not crash the client */
                }
            }
            return;
        }
        if (frame.type === "response") {
            const pending = this.pending.get(frame.id);
            const stream = this.streams.get(frame.id);
            if (stream && !frame.ok) {
                this.streams.delete(frame.id);
                this.streamTerminals.delete(frame.id);
                stream.fail(new GatewayRequestError(frame.error.code ?? "gateway_request_failed", frame.error.message ?? "Gateway request failed.", frame.error));
                return;
            }
            if (!pending) {
                return;
            }
            this.pending.delete(frame.id);
            if (frame.ok) {
                pending.resolve(frame.result);
            }
            else {
                // Preserve the structured error envelope. The legacy contract
                // was `Error(message)`; we now also carry `code` and any extra
                // payload (e.g. `validation` for SkillValidationError) so
                // hosts can route on a stable identifier instead of parsing
                // the message string.
                const envelope = frame.error;
                pending.reject(new GatewayRequestError(envelope.code ?? "gateway_request_failed", envelope.message ?? "Gateway request failed.", envelope.validation !== undefined || envelope.details !== undefined
                    ? { validation: envelope.validation, details: envelope.details }
                    : undefined));
            }
            return;
        }
        if (frame.type === "event") {
            const stream = this.streams.get(frame.id);
            if (!stream) {
                return;
            }
            if (!frame.final) {
                if (frame.event.type === "turn_completed" || frame.event.type === "error") {
                    let terminals = this.streamTerminals.get(frame.id);
                    if (!terminals)
                        this.streamTerminals.set(frame.id, terminals = new Set());
                    terminals.add(JSON.stringify(frame.event));
                }
                stream.push(frame.event);
                return;
            }
            if (!this.streamTerminals.get(frame.id)?.has(JSON.stringify(frame.event)))
                stream.push(frame.event);
            this.streamTerminals.delete(frame.id);
            this.streams.delete(frame.id);
            stream.close();
        }
    }
    closePending(error) {
        for (const pending of this.pending.values()) {
            pending.reject(error);
        }
        this.pending.clear();
        for (const stream of this.streams.values()) {
            stream.fail(error);
        }
        this.streams.clear();
        this.streamTerminals.clear();
    }
}
class AsyncEventQueue {
    values = [];
    waiters = [];
    closed = false;
    error;
    push(value) {
        const waiter = this.waiters.shift();
        if (waiter) {
            waiter.resolve({ done: false, value });
            return;
        }
        this.values.push(value);
    }
    close() {
        this.closed = true;
        for (const waiter of this.waiters.splice(0)) {
            waiter.resolve({ done: true, value: undefined });
        }
    }
    fail(error) {
        this.error = error;
        this.closed = true;
        for (const waiter of this.waiters.splice(0)) {
            waiter.reject(error);
        }
    }
    [Symbol.asyncIterator]() {
        return {
            next: () => this.next(),
        };
    }
    next() {
        if (this.error) {
            return Promise.reject(this.error);
        }
        const value = this.values.shift();
        if (value) {
            return Promise.resolve({ done: false, value });
        }
        if (this.closed) {
            return Promise.resolve({ done: true, value: undefined });
        }
        return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
    }
}
function waitForOpen(ws) {
    return new Promise((resolve, reject) => {
        const cleanup = () => {
            ws.removeEventListener("open", onOpen);
            ws.removeEventListener("error", onError);
            ws.removeEventListener("close", onClose);
        };
        const onOpen = () => { cleanup(); resolve(); };
        const onError = () => { cleanup(); reject(new Error("Failed to connect to gateway WebSocket.")); };
        const onClose = (event) => {
            cleanup();
            reject(new Error(`Gateway WebSocket closed before open: ${event.reason || `code ${event.code}`}`));
        };
        ws.addEventListener("open", onOpen, { once: true });
        ws.addEventListener("error", onError, { once: true });
        ws.addEventListener("close", onClose, { once: true });
    });
}
