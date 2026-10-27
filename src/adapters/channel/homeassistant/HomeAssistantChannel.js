import { logCaughtError } from "../../../composition/catchLogging.js";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { HomeAssistantSessionMapper } from "./HomeAssistantSessionMapper.js";
import { renderHomeAssistantEvent } from "./homeassistant-render.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
let WebSocketImpl;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const wsMod = require("ws");
    WebSocketImpl = wsMod.WebSocket ?? wsMod;
}
catch (caughtError) {
    logCaughtError("adapters/channel/homeassistant/HomeAssistantChannel.callback:15", caughtError, () => typeof globalThis.WebSocket === "function" ? "debug" : "warn", {});
    WebSocketImpl = globalThis.WebSocket;
}
const DEFAULT_URL = "http://127.0.0.1:8123";
const SERVICE_CALL_TIMEOUT_MS = 10_000;
function httpToWs(base) {
    const u = new URL(base.startsWith("http") ? base : `http://${base}`);
    const proto = u.protocol === "https:" ? "wss:" : "ws:";
    const path = u.pathname.replace(/\/$/, "");
    return `${proto}//${u.host}${path}/api/websocket`;
}
export class HomeAssistantChannel {
    channelKey = "homeassistant";
    mapper;
    url;
    token;
    watchPrefixes;
    notificationTitle;
    gateway;
    logger;
    ws = null;
    idCounter = 1;
    closed = false;
    wsSessionReady = false;
    reconnectTimer = null;
    authSettle = null;
    pendingServiceCalls = new Map();
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new HomeAssistantSessionMapper();
        this.url = options.url ?? process.env.HASS_URL ?? DEFAULT_URL;
        this.token = options.token ?? process.env.HASS_TOKEN;
        this.watchPrefixes = options.watchPrefixes?.length ? options.watchPrefixes : ["conversation."];
        this.notificationTitle = options.notificationTitle;
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!this.token) {
            this.logger?.error?.("homeassistant: HASS_TOKEN not set");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        if (!WebSocketImpl) {
            this.logger?.error?.("homeassistant: WebSocket unavailable; run `npm install ws`");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        this.closed = false;
        this.wsSessionReady = false;
        const authOk = await new Promise((resolve) => {
            let settled = false;
            const finish = (ok) => {
                if (settled)
                    return;
                settled = true;
                resolve(ok);
            };
            const t = setTimeout(() => finish(false), 20_000);
            this.authSettle = (ok) => {
                clearTimeout(t);
                finish(ok);
            };
            this.openSocket();
        });
        this.authSettle = null;
        if (!authOk) {
            this.logger?.error?.("homeassistant: WebSocket auth failed or timed out");
            await this.cleanupWs();
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        this.logger?.info?.(`homeassistant: WebSocket ${httpToWs(this.url)}`);
        return {
            stop: async (reason) => {
                this.logger?.info?.(`homeassistant: stopping (${reason ?? "no reason"})`);
                this.closed = true;
                this.wsSessionReady = false;
                if (this.reconnectTimer) {
                    clearTimeout(this.reconnectTimer);
                    this.reconnectTimer = null;
                }
                await this.cleanupWs();
            },
        };
    }
    openSocket() {
        const wsUrl = httpToWs(this.url);
        try {
            const ws = new WebSocketImpl(wsUrl);
            this.ws = ws;
            const onMessage = (data) => {
                void this.onRawMessage(String(data));
            };
            const onClose = () => {
                this.ws = null;
                this.failPendingServiceCalls();
                this.authSettle?.(false);
                if (this.wsSessionReady && !this.closed) {
                    this.reconnectTimer = setTimeout(() => this.openSocket(), 5000);
                }
            };
            const onError = (e) => this.logger?.error?.(`homeassistant: ws error: ${e}`);
            if (typeof ws.addEventListener === "function") {
                ws.addEventListener("message", (ev) => onMessage(ev.data));
                ws.addEventListener("close", onClose);
                ws.addEventListener("error", onError);
            }
            else {
                ws.on("message", onMessage);
                ws.on("close", onClose);
                ws.on("error", onError);
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/homeassistant/HomeAssistantChannel.HomeAssistantChannel.openSocket:154", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            this.authSettle?.(false);
        }
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
    }
    async cleanupWs() {
        this.failPendingServiceCalls();
        if (this.ws) {
            try {
                this.ws.close();
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/homeassistant/HomeAssistantChannel.HomeAssistantChannel.cleanupWs:167", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* best effort */
            }
            this.ws = null;
        }
    }
    sendJson(obj) {
        if (!this.ws || this.ws.readyState !== 1)
            return false;
        try {
            this.ws.send(JSON.stringify(obj));
            return true;
        }
        catch (e) {
            logCaughtError("adapters/channel/homeassistant/HomeAssistantChannel.HomeAssistantChannel.sendJson:177", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return false;
        }
    }
    sendServiceCall(obj) {
        const id = obj.id;
        if (typeof id !== "number")
            return Promise.resolve(false);
        return new Promise((resolve) => {
            const timer = setTimeout(() => {
                this.pendingServiceCalls.delete(id);
                resolve(false);
            }, SERVICE_CALL_TIMEOUT_MS);
            this.pendingServiceCalls.set(id, { resolve, timer });
            if (!this.sendJson(obj)) {
                clearTimeout(timer);
                this.pendingServiceCalls.delete(id);
                resolve(false);
            }
        });
    }
    failPendingServiceCalls() {
        for (const [id, pending] of this.pendingServiceCalls) {
            clearTimeout(pending.timer);
            this.pendingServiceCalls.delete(id);
            pending.resolve(false);
        }
    }
    handleServiceCallResult(msg) {
        const id = msg.id;
        if (typeof id !== "number")
            return;
        const pending = this.pendingServiceCalls.get(id);
        if (!pending)
            return;
        clearTimeout(pending.timer);
        this.pendingServiceCalls.delete(id);
        pending.resolve(msg.success === true);
    }
    nextId() {
        return this.idCounter++;
    }
    async onRawMessage(raw) {
        let msg;
        try {
            msg = JSON.parse(raw);
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/homeassistant/HomeAssistantChannel.HomeAssistantChannel.onRawMessage:226", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            return;
        }
        const type = msg.type;
        if (type === "result") {
            this.handleServiceCallResult(msg);
            return;
        }
        if (type === "auth_required") {
            this.sendJson({ type: "auth", access_token: this.token });
            return;
        }
        if (type === "auth_ok") {
            const sid = this.nextId();
            this.sendJson({
                id: sid,
                type: "subscribe_events",
                event_type: "state_changed",
            });
            this.wsSessionReady = true;
            this.authSettle?.(true);
            this.authSettle = null;
            return;
        }
        if (type === "auth_invalid") {
            this.authSettle?.(false);
            this.authSettle = null;
            this.logger?.error?.(`homeassistant: auth invalid: ${msg.message ?? "invalid token"}`);
            return;
        }
        if (type === "event") {
            await this.handleHaEvent(msg);
        }
    }
    async handleHaEvent(msg) {
        const ev = msg.event;
        if (!ev)
            return;
        if (ev.event_type !== "state_changed")
            return;
        const data = ev.data;
        const entityId = data?.entity_id;
        if (!entityId || !this.watchPrefixes.some((p) => entityId.startsWith(p)))
            return;
        const newState = data?.new_state?.state;
        const oldState = data?.old_state?.state;
        if (newState === oldState)
            return;
        const text = typeof newState === "string" ? newState : JSON.stringify(newState);
        if (!text || !text.trim())
            return;
        void this.handleIncoming(entityId, text);
    }
    async handleIncoming(chatId, text) {
        if (this.elicitation.hasPending(chatId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(chatId, text, this.gateway);
                if (confirmation)
                    await this.sendReply(chatId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/homeassistant/HomeAssistantChannel.HomeAssistantChannel.handleIncoming:292", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            }
            return;
        }
        if (this.permissions.hasPending(chatId) && this.gateway) {
            let answerToken;
            try {
                const answer = await this.permissions.answerWithState(chatId, text, this.gateway);
                answerToken = answer?.answerToken;
                if (answer?.text) {
                    const confirmationDelivered = await this.sendReply(chatId, answer.text);
                    if (!confirmationDelivered) {
                        this.permissions.releaseAnswer(chatId, answer.answerToken);
                        return;
                    }
                    if (!answer.canAdvance && !answer.retryPrompt)
                        return;
                    const nextPrompt = this.permissions.takeNextPrompt(chatId, answer.answerToken);
                    if (nextPrompt) {
                        const nextPromptRequestId = this.permissions.getPromptRequestId(chatId, answer.answerToken);
                        const delivered = await this.sendReply(chatId, nextPrompt);
                        this.permissions.confirmNextPrompt(chatId, delivered, nextPromptRequestId, answer.answerToken);
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/homeassistant/HomeAssistantChannel.HomeAssistantChannel.handleIncoming:318", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(chatId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(chatId)) {
            this.logger?.info?.(`homeassistant: chat ${chatId} already active, skipping`);
            return;
        }
        const mapped = this.mapper.resolve({ chatId, text });
        if (mapped.command === "new" && !mapped.message) {
            await this.sendReply(chatId, "已创建新会话。");
            return;
        }
        if (!mapped.message)
            return;
        this.activeChats.add(chatId);
        try {
            await this.processMessage(chatId, mapped.sessionKey, mapped.message);
        }
        finally {
            this.activeChats.delete(chatId);
        }
    }
    async processMessage(chatId, sessionKey, message) {
        if (!this.gateway)
            return;
        let replyText = "";
        try {
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "homeassistant",
                message,
            })) {
                if (event.type === "elicitation_request") {
                    const questionText = this.elicitation.capture(chatId, sessionKey, event);
                    await this.sendReply(chatId, questionText);
                    continue;
                }
                if (event.type === "permission_request") {
                    const questionText = this.permissions.capture(chatId, sessionKey, event);
                    if (questionText)
                        this.permissions.confirmInitialPrompt(chatId, await this.sendReply(chatId, questionText), event.requestId);
                    continue;
                }
                const fragment = renderHomeAssistantEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/homeassistant/HomeAssistantChannel.HomeAssistantChannel.processMessage:368", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
            replyText = "处理消息时发生错误，请重试。";
        }
        this.elicitation.clear(chatId);
        this.permissions.clearAfterTurn(chatId);
        const finalText = replyText.trim();
        if (finalText) {
            await this.sendReply(chatId, finalText);
        }
    }
    async sendReply(chatId, text) {
        if (!this.ws || this.ws.readyState !== 1) {
            this.logger?.warn?.(`homeassistant: not connected, cannot send to ${chatId}`);
            return false;
        }
        const title = this.notificationTitle ?? `Gateway · ${chatId}`;
        return this.sendServiceCall({
            id: this.nextId(),
            type: "call_service",
            domain: "persistent_notification",
            service: "create",
            service_data: {
                title,
                message: text,
                notification_id: `gw_${Date.now()}`,
            },
        });
    }
}
