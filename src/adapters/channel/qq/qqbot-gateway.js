import { logCaughtError } from "../../../composition/catchLogging.js";
import WebSocket from "ws";
import { EventEmitter } from "node:events";
const API_BASE = "https://api.sgroup.qq.com";
const TOKEN_URL = "https://bots.qq.com/app/getAppAccessToken";
const GATEWAY_URL = `${API_BASE}/gateway`;
const GROUP_INTENTS = 1 << 25; // GROUP_AND_C2C_EVENT
export class QQBotGateway extends EventEmitter {
    ws = null;
    credentials;
    tokenInfo = null;
    heartbeatInterval = null;
    heartbeatMs = 41250;
    lastSeq = null;
    sessionId = null;
    intentionalClose = false;
    reconnectTimer = null;
    tokenRefreshTimer = null;
    identifyTimer = null;
    generation = 0;
    connectionAbort = new AbortController();
    retiringSockets = new Map();
    constructor(credentials) {
        super();
        this.credentials = credentials;
    }
    async connect() {
        this.close();
        this.intentionalClose = false;
        this.connectionAbort = new AbortController();
        const generation = this.generation;
        try {
            await this.ensureAccessToken(generation);
            if (!this.isCurrent(generation))
                return;
            const gatewayUrl = await this.getGatewayUrl();
            if (!this.isCurrent(generation))
                return;
            const ws = new WebSocket(gatewayUrl);
            this.ws = ws;
            const current = () => this.isCurrent(generation) && this.ws === ws;
            ws.on("open", () => {
                if (!current())
                    return;
                this.emit("connected");
            });
            ws.on("message", (data) => {
                if (!current())
                    return;
                try {
                    const msg = JSON.parse(data.toString());
                    this.handleGatewayMessage(msg);
                }
                catch (caughtError) {
                    logCaughtError("adapters/channel/qq/qqbot-gateway.QQBotGateway.connect:80", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ channelSessionId: this?.sessionId })); /* ignore malformed */
                }
            });
            ws.on("close", (code) => {
                if (!current())
                    return;
                this.ws = null;
                this.stopHeartbeat();
                this.clearIdentifyTimer();
                this.emit("disconnected", { code });
                if (this.isCurrent(generation))
                    this.scheduleReconnect();
            });
            ws.on("error", (err) => {
                if (!current())
                    return;
                this.emit("error", err);
            });
        }
        catch (error) {
            if (this.isCurrent(generation))
                this.close();
            throw error;
        }
    }
    close() {
        this.intentionalClose = true;
        this.generation++;
        this.connectionAbort.abort();
        this.stopHeartbeat();
        this.clearIdentifyTimer();
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        if (this.tokenRefreshTimer) {
            clearTimeout(this.tokenRefreshTimer);
            this.tokenRefreshTimer = null;
        }
        const ws = this.ws;
        this.ws = null;
        if (ws && ws.readyState !== WebSocket.CLOSED && !this.retiringSockets.has(ws)) {
            let release;
            const closed = new Promise(resolve => { release = resolve; });
            const onClose = () => { this.retiringSockets.delete(ws); release(); };
            this.retiringSockets.set(ws, closed);
            ws.once("close", onClose);
            try {
                ws.close();
            }
            catch (error) {
                ws.off("close", onClose);
                this.retiringSockets.delete(ws);
                throw error;
            }
        }
        return Promise.all(this.retiringSockets.values()).then(() => undefined);
    }
    isCurrent(generation) {
        return !this.intentionalClose && generation === this.generation;
    }
    clearIdentifyTimer() {
        if (this.identifyTimer)
            clearTimeout(this.identifyTimer);
        this.identifyTimer = null;
    }
    async sendGroupMessage(groupOpenId, content, msgId, msgSeq) {
        const generation = this.generation;
        await this.ensureAccessToken(generation);
        if (!this.isCurrent(generation))
            throw new Error("QQ Gateway connection closed before message admission");
        const url = `${API_BASE}/v2/groups/${groupOpenId}/messages`;
        const body = {
            content,
            msg_type: 0,
        };
        if (msgId) {
            body.msg_id = msgId;
            body.msg_seq = msgSeq ?? 1;
        }
        const resp = await fetch(url, {
            method: "POST",
            headers: {
                "Authorization": `QQBot ${this.tokenInfo.accessToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });
        if (!resp.ok) {
            const text = await resp.text();
            throw new Error(`sendGroupMessage failed: ${resp.status} ${text}`);
        }
        await resp.arrayBuffer();
    }
    async sendC2CMessage(userOpenId, content, msgId, msgSeq) {
        const generation = this.generation;
        await this.ensureAccessToken(generation);
        if (!this.isCurrent(generation))
            throw new Error("QQ Gateway connection closed before message admission");
        const url = `${API_BASE}/v2/users/${userOpenId}/messages`;
        const body = {
            content,
            msg_type: 0,
        };
        if (msgId) {
            body.msg_id = msgId;
            body.msg_seq = msgSeq ?? 1;
        }
        const resp = await fetch(url, {
            method: "POST",
            headers: {
                "Authorization": `QQBot ${this.tokenInfo.accessToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });
        if (!resp.ok) {
            const text = await resp.text();
            throw new Error(`sendC2CMessage failed: ${resp.status} ${text}`);
        }
        await resp.arrayBuffer();
    }
    handleGatewayMessage(msg) {
        if (msg.s != null) {
            this.lastSeq = msg.s;
        }
        switch (msg.op) {
            case 10: // Hello
                this.heartbeatMs = msg.d?.heartbeat_interval ?? 41250;
                if (this.sessionId) {
                    this.sendResume();
                }
                else {
                    this.sendIdentify();
                }
                break;
            case 0: // Dispatch
                this.handleDispatch(msg);
                break;
            case 11: // Heartbeat ACK
                break;
            case 7: // Reconnect
                this.ws?.close();
                break;
            case 9: // Invalid Session
                this.sessionId = null;
                this.lastSeq = null;
                this.clearIdentifyTimer();
                {
                    const generation = this.generation;
                    const ws = this.ws;
                    this.identifyTimer = setTimeout(() => {
                        if (!this.isCurrent(generation) || this.ws !== ws)
                            return;
                        this.identifyTimer = null;
                        this.sendIdentify();
                    }, 2000);
                }
                break;
        }
    }
    handleDispatch(msg) {
        const generation = this.generation;
        const ws = this.ws;
        this.emit("raw_dispatch", { type: msg.t, data: msg.d });
        if (!this.isCurrent(generation) || this.ws !== ws)
            return;
        if (msg.t === "READY") {
            const data = msg.d;
            this.sessionId = data?.session_id ?? null;
            this.startHeartbeat();
            this.emit("ready", data);
            return;
        }
        if (msg.t === "RESUMED") {
            this.startHeartbeat();
            this.emit("resumed");
            return;
        }
        if (msg.t === "GROUP_AT_MESSAGE_CREATE") {
            this.emit("group_message", msg.d);
            return;
        }
        if (msg.t === "C2C_MESSAGE_CREATE") {
            this.emit("c2c_message", msg.d);
            return;
        }
        this.emit("dispatch", { type: msg.t, data: msg.d });
    }
    sendIdentify() {
        if (!this.ws || !this.tokenInfo)
            return;
        this.ws.send(JSON.stringify({
            op: 2,
            d: {
                token: `QQBot ${this.tokenInfo.accessToken}`,
                intents: GROUP_INTENTS,
                shard: [0, 1],
                properties: {
                    $os: "linux",
                    $browser: "pilotdeck",
                    $device: "pilotdeck",
                },
            },
        }));
    }
    sendResume() {
        if (!this.ws || !this.tokenInfo)
            return;
        this.ws.send(JSON.stringify({
            op: 6,
            d: {
                token: `QQBot ${this.tokenInfo.accessToken}`,
                session_id: this.sessionId,
                seq: this.lastSeq,
            },
        }));
    }
    startHeartbeat() {
        this.stopHeartbeat();
        const generation = this.generation;
        const ws = this.ws;
        this.heartbeatInterval = setInterval(() => {
            if (this.isCurrent(generation) && this.ws === ws && ws?.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ op: 1, d: this.lastSeq }));
            }
        }, this.heartbeatMs);
    }
    stopHeartbeat() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }
    }
    scheduleReconnect() {
        if (this.reconnectTimer)
            clearTimeout(this.reconnectTimer);
        const generation = this.generation;
        this.reconnectTimer = setTimeout(() => {
            if (!this.isCurrent(generation))
                return;
            this.reconnectTimer = null;
            this.emit("reconnecting");
            if (!this.isCurrent(generation))
                return;
            void this.connect().catch((e) => { logCaughtError("adapters/channel/qq/qqbot-gateway.QQBotGateway.scheduleReconnect:274", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", () => ({ channelSessionId: this?.sessionId })); return this.emit("error", e); });
        }, 5000);
    }
    async ensureAccessToken(generation = this.generation, refresh = false) {
        if (!this.isCurrent(generation))
            return;
        if (!refresh && this.tokenInfo && Date.now() < this.tokenInfo.expiresAt - 120_000) {
            this.scheduleTokenRefresh(generation);
            return;
        }
        const resp = await fetch(TOKEN_URL, {
            signal: this.connectionAbort.signal,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                appId: this.credentials.appId,
                clientSecret: this.credentials.clientSecret,
            }),
        });
        if (!resp.ok) {
            throw new Error(`getAppAccessToken failed: ${resp.status} ${await resp.text()}`);
        }
        const data = await resp.json();
        if (!this.isCurrent(generation))
            return;
        this.tokenInfo = {
            accessToken: data.access_token,
            expiresAt: Date.now() + Number(data.expires_in) * 1000,
        };
        this.scheduleTokenRefresh(generation);
    }
    scheduleTokenRefresh(generation) {
        if (!this.tokenInfo || !this.isCurrent(generation))
            return;
        if (this.tokenRefreshTimer)
            clearTimeout(this.tokenRefreshTimer);
        const refreshIn = Math.max(0, this.tokenInfo.expiresAt - Date.now() - 300_000);
        this.tokenRefreshTimer = setTimeout(() => {
            if (!this.isCurrent(generation))
                return;
            this.tokenRefreshTimer = null;
            void this.ensureAccessToken(generation, true).catch((caughtError) => { logCaughtError("adapters/channel/qq/qqbot-gateway.QQBotGateway.ensureAccessToken:302", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ channelSessionId: this?.sessionId })); });
        }, refreshIn);
    }
    async getGatewayUrl() {
        const resp = await fetch(GATEWAY_URL, {
            signal: this.connectionAbort.signal,
            headers: { "Authorization": `QQBot ${this.tokenInfo.accessToken}` },
        });
        if (!resp.ok) {
            throw new Error(`getGateway failed: ${resp.status}`);
        }
        const data = await resp.json();
        return data.url;
    }
}
