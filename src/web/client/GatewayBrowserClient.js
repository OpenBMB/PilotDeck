/**
 * Browser-friendly Gateway WebSocket client.
 *
 * Mirrors the protocol behavior of `src/gateway/client/GatewayWsClient.ts`
 * but uses only browser-safe globals (`WebSocket`, `crypto.randomUUID`,
 * `fetch`). Node 22+ exposes the same globals so this module is also used
 * by the parity / contract tests under `tests/web-ui-client/`.
 */
import { logCaughtError } from "../../../packages/sdk/src/catch-logging.js";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION_WEB, } from "./protocol.js";
const DEFAULT_HELLO_TIMEOUT_MS = 5000;
export class GatewayBrowserClient {
    options;
    ws;
    hello;
    pending = new Map();
    streams = new Map();
    connectError;
    closed = false;
    helloResolve;
    helloReject;
    constructor(options) {
        this.options = options;
    }
    /** True after `hello_ok` has been received. */
    get connected() {
        return this.hello !== undefined && !this.closed;
    }
    get serverInfo() {
        return this.hello?.serverInfo;
    }
    /** Binding issued to this connection; pass it to a new client on reconnect. */
    get interactionBinding() {
        return this.hello?.interactionBinding;
    }
    async connect() {
        if (this.closed) {
            throw new Error("GatewayBrowserClient was closed.");
        }
        if (this.hello) {
            return this.hello;
        }
        const ws = this.openSocket();
        this.ws = ws;
        await waitForOpen(ws);
        ws.addEventListener("message", (event) => {
            this.handleMessage(typeof event.data === "string" ? event.data : String(event.data ?? ""));
        });
        ws.addEventListener("close", (event) => {
            this.handleClose(event.code, event.reason);
        });
        ws.addEventListener("error", () => {
            this.connectError ??= new Error("Gateway WebSocket error.");
        });
        ws.send(JSON.stringify({
            type: "hello",
            protocolVersion: this.options.protocolVersion ?? PILOTDECK_GATEWAY_PROTOCOL_VERSION_WEB,
            clientName: this.options.clientName ?? "web",
            clientVersion: this.options.clientVersion ?? "0.1.0",
            token: this.options.token,
        }));
        const timeoutMs = this.options.helloTimeoutMs ?? DEFAULT_HELLO_TIMEOUT_MS;
        return await this.waitForHello(timeoutMs);
    }
    request(method, params) {
        this.ensureConnected();
        const id = this.newId();
        return new Promise((resolve, reject) => {
            this.pending.set(id, {
                resolve: (value) => resolve(value),
                reject,
            });
            this.send({ type: "request", id, method, params });
        });
    }
    stream(method, params) {
        this.ensureConnected();
        const id = this.newId();
        const queue = new AsyncEventQueue();
        this.streams.set(id, queue);
        this.send({ type: "request", id, method, params });
        return queue;
    }
    submitTurn(input) {
        return this.stream("submit_turn", input);
    }
    steerTurn(input) {
        return this.request("steer_turn", input);
    }
    cancelSteer(input) {
        return this.request("cancel_steer", input);
    }
    /** Convenience helpers. */
    abortTurn(input) {
        return this.request("abort_turn", input);
    }
    listSessions(input) {
        return this.request("list_sessions", input);
    }
    newSession(input) {
        return this.request("new_session", input);
    }
    resumeSession(input) {
        return this.request("resume_session", input);
    }
    closeSession(input) {
        return this.request("close_session", input);
    }
    describeServer() {
        return this.request("describe_server", {});
    }
    projectFilesList(input) {
        return this.request("project_files_list", input);
    }
    commandsList(input) {
        return this.request("commands_list", input);
    }
    modelCatalogList(input) {
        return this.request("model_catalog_list", input);
    }
    sessionModelGet(input) {
        return this.request("session_model_get", input);
    }
    sessionModelSet(input) {
        return this.request("session_model_set", input);
    }
    sessionModelClear(input) {
        return this.request("session_model_clear", input);
    }
    getActiveTurnSnapshot(input) {
        return this.request("active_turn_snapshot", input);
    }
    replaceLastTurn(input) {
        return this.request("replace_last_turn", input);
    }
    finalizeLastTurnReplacement(input) {
        return this.request("finalize_last_turn_replacement", input);
    }
    permissionDecide(input) {
        return this.request("permission_decide", input);
    }
    grantSessionPermission(input) {
        return this.request("grant_session_permission", input);
    }
    elicitationRespond(input) {
        return this.request("elicitation_respond", input);
    }
    reconnectInteraction(input) {
        return this.request("reconnect_interaction", input);
    }
    readSessionMessages(input) {
        return this.request("read_session_messages", input);
    }
    readSubagentMessages(input) {
        return this.request("read_subagent_messages", input);
    }
    listProjects() {
        return this.request("list_projects", {});
    }
    describeProject(input) {
        return this.request("describe_project", input);
    }
    cronCreate(input) {
        return this.request("cron_create", input);
    }
    cronList(input) {
        return this.request("cron_list", input);
    }
    cronUpdate(input) {
        return this.request("cron_update", input);
    }
    cronDelete(input) {
        return this.request("cron_delete", input);
    }
    cronStop(input) {
        return this.request("cron_stop", input);
    }
    close() {
        if (this.closed) {
            return;
        }
        this.closed = true;
        this.ws?.close();
        this.failPendingAndStreams(new Error("Gateway client closed."));
    }
    // ---- internals ----------------------------------------------------------
    openSocket() {
        if (this.options.webSocketFactory) {
            return this.options.webSocketFactory(this.options.url);
        }
        if (typeof WebSocket === "undefined") {
            throw new Error("WebSocket is not available in this environment.");
        }
        return new WebSocket(this.options.url);
    }
    send(frame) {
        if (!this.ws || this.closed) {
            throw new Error("Gateway WebSocket is not connected.");
        }
        this.ws.send(JSON.stringify(frame));
    }
    waitForHello(timeoutMs) {
        if (this.hello)
            return Promise.resolve(this.hello);
        if (this.connectError || this.closed) {
            return Promise.reject(this.connectError ?? new Error("Gateway WebSocket closed before hello."));
        }
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.helloResolve = undefined;
                this.helloReject = undefined;
                reject(new Error("Gateway hello timed out."));
            }, timeoutMs);
            this.helloResolve = (hello) => {
                clearTimeout(timer);
                this.helloResolve = undefined;
                this.helloReject = undefined;
                resolve(hello);
            };
            this.helloReject = (err) => {
                clearTimeout(timer);
                this.helloResolve = undefined;
                this.helloReject = undefined;
                reject(err);
            };
        });
    }
    ensureConnected() {
        if (!this.hello) {
            throw new Error("GatewayBrowserClient: call connect() before requests.");
        }
        if (this.closed) {
            throw new Error("GatewayBrowserClient: client is closed.");
        }
    }
    handleMessage(raw) {
        let frame;
        try {
            frame = JSON.parse(raw);
        }
        catch (caughtError) {
            logCaughtError("web/client/GatewayBrowserClient.GatewayBrowserClient.handleMessage:366", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            return;
        }
        if (frame.type === "hello_ok") {
            this.hello = frame;
            this.helloResolve?.(this.hello);
            return;
        }
        if (frame.type === "response") {
            const pending = this.pending.get(frame.id);
            if (!pending)
                return;
            this.pending.delete(frame.id);
            if (frame.ok) {
                pending.resolve(frame.result);
            }
            else {
                pending.reject(Object.assign(new Error(frame.error.message), { code: frame.error.code, details: frame.error.details }));
            }
            return;
        }
        if (frame.type === "event") {
            const stream = this.streams.get(frame.id);
            if (!stream)
                return;
            if (!frame.final) {
                stream.push(frame.event);
                return;
            }
            // `final: true` is a synthetic stream-end marker emitted by
            // `GatewayWsConnection`. The real `turn_completed` (if any) was
            // already pushed by the agent stream above. Dropping the synthetic
            // payload prevents double-rendering — see
            // docs/old-ui-adaptation/01-old-ui-current-state/03-data-protocols-and-state.md
            // §175.
            this.streams.delete(frame.id);
            stream.close();
        }
    }
    handleClose(code, reason) {
        if (this.closed) {
            return;
        }
        this.closed = true;
        const error = new Error(`Gateway WebSocket closed (code=${code ?? "?"}${reason ? `, reason=${reason}` : ""}).`);
        if (!this.hello) {
            this.connectError ??= error;
            this.helloReject?.(error);
        }
        this.failPendingAndStreams(error);
    }
    failPendingAndStreams(error) {
        for (const pending of this.pending.values()) {
            pending.reject(error);
        }
        this.pending.clear();
        for (const stream of this.streams.values()) {
            stream.fail(error);
        }
        this.streams.clear();
    }
    newId() {
        if (this.options.newId) {
            return this.options.newId();
        }
        const c = typeof globalThis !== "undefined" &&
            globalThis.crypto;
        if (c && typeof c.randomUUID === "function") {
            return c.randomUUID();
        }
        return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    }
}
export async function readLocalGatewayToken(fetcher = (url) => fetch(url), url = "/auth/local-token") {
    const response = await fetcher(url);
    if (!response.ok) {
        throw new Error(`Failed to read local token (HTTP ${response.status}).`);
    }
    const body = (await response.json());
    if (typeof body.token !== "string" || body.token.length === 0) {
        throw new Error("Local token endpoint returned an invalid body.");
    }
    return body.token;
}
class AsyncEventQueue {
    values = [];
    waiters = [];
    closed = false;
    error;
    push(value) {
        if (this.closed) {
            return;
        }
        const waiter = this.waiters.shift();
        if (waiter) {
            waiter({ done: false, value });
            return;
        }
        this.values.push(value);
    }
    close() {
        if (this.closed)
            return;
        this.closed = true;
        for (const waiter of this.waiters.splice(0)) {
            waiter({ done: true, value: undefined });
        }
    }
    fail(error) {
        this.error = error;
        this.close();
    }
    [Symbol.asyncIterator]() {
        return {
            next: () => this.next(),
        };
    }
    next() {
        if (this.error) {
            const err = this.error;
            this.error = undefined;
            return Promise.reject(err);
        }
        const value = this.values.shift();
        if (value !== undefined) {
            return Promise.resolve({ done: false, value });
        }
        if (this.closed) {
            return Promise.resolve({ done: true, value: undefined });
        }
        return new Promise((resolve) => this.waiters.push(resolve));
    }
}
function waitForOpen(ws) {
    return new Promise((resolve, reject) => {
        const onOpen = () => {
            cleanup();
            resolve();
        };
        const onError = () => {
            cleanup();
            reject(new Error("Failed to open Gateway WebSocket."));
        };
        function cleanup() {
            // Some implementations of WebSocket may not support removeEventListener
            // — we set listeners with `once` semantics to avoid leaks.
        }
        ws.addEventListener("open", onOpen, { once: true });
        ws.addEventListener("error", onError, { once: true });
    });
}
