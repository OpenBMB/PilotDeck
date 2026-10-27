import { logCaughtError } from "../../../composition/catchLogging.js";
import { spawn } from "node:child_process";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
import { WhatsAppSessionMapper } from "./WhatsAppSessionMapper.js";
import { renderWhatsAppEvent } from "./whatsapp-render.js";
const DEFAULT_BRIDGE_URL = "http://127.0.0.1:3100";
const POLL_MS = 2000;
const READY_TIMEOUT_MS = 15_000;
function normalizeBaseUrl(url) {
    return url.replace(/\/+$/, "");
}
export class WhatsAppChannel {
    channelKey = "whatsapp";
    mapper;
    bridgePath;
    bridgeUrl;
    gateway;
    logger;
    child = null;
    pollTimer = null;
    pollAbort = new AbortController();
    seenIds = new Set();
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    running = false;
    constructor(options = {}) {
        this.mapper = options.mapper ?? new WhatsAppSessionMapper();
        this.bridgePath = (options.bridgePath ?? process.env.WHATSAPP_BRIDGE_PATH ?? "").trim();
        this.bridgeUrl = normalizeBaseUrl(options.bridgeUrl ?? process.env.WHATSAPP_BRIDGE_URL ?? DEFAULT_BRIDGE_URL);
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!this.bridgePath) {
            this.logger?.error?.("whatsapp: bridgePath / WHATSAPP_BRIDGE_PATH is required");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        this.pollAbort = new AbortController();
        this.seenIds.clear();
        const bridgePort = this.extractPort(this.bridgeUrl);
        try {
            this.child = spawn(process.execPath, [this.bridgePath], {
                stdio: ["ignore", "pipe", "pipe"],
                windowsHide: process.platform === "win32",
                env: {
                    ...process.env,
                    ...(bridgePort != null ? { BRIDGE_PORT: String(bridgePort) } : {}),
                },
            });
            this.child.stderr?.on("data", (d) => {
                this.logger?.warn?.(`whatsapp[bridge]: ${d.toString().trimEnd()}`);
            });
            this.child.on("error", (err) => {
                this.logger?.error?.(`whatsapp: bridge spawn error: ${err}`);
            });
            this.child.on("exit", (code, sig) => {
                if (this.running) {
                    this.logger?.error?.(`whatsapp: bridge exited (code=${code}, signal=${sig ?? "none"})`);
                }
            });
            const ready = await this.waitForBridgeReady(READY_TIMEOUT_MS);
            if (!ready) {
                await this.cleanupChild();
                this.logger?.error?.("whatsapp: bridge HTTP did not become ready");
                return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
            }
            this.running = true;
            this.pollTimer = setInterval(() => void this.pollOnce(), POLL_MS);
            void this.pollOnce();
            this.logger?.info?.(`whatsapp: connected, polling ${this.bridgeUrl}/messages`);
        }
        catch (e) {
            logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.start:105", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            await this.cleanupChild();
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        return {
            stop: async (reason) => {
                this.logger?.info?.(`whatsapp: stopping (${reason ?? "no reason"})`);
                this.running = false;
                this.pollAbort.abort();
                if (this.pollTimer) {
                    clearInterval(this.pollTimer);
                    this.pollTimer = null;
                }
                await this.cleanupChild();
            },
        };
    }
    extractPort(url) {
        try {
            const u = new URL(url);
            const p = Number(u.port);
            return Number.isFinite(p) && p > 0 ? p : null;
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.extractPort:130", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            return null;
        }
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
    }
    async waitForBridgeReady(timeoutMs) {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            try {
                const res = await fetch(`${this.bridgeUrl}/messages`, {
                    signal: AbortSignal.timeout(3000),
                });
                if (res.ok || res.status === 404)
                    return true;
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.waitForBridgeReady:147", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                // bridge still starting
            }
            await new Promise((r) => setTimeout(r, 400));
        }
        return false;
    }
    async pollOnce() {
        if (!this.running)
            return;
        try {
            const res = await fetch(`${this.bridgeUrl}/messages`, { signal: this.pollAbort.signal });
            if (!res.ok) {
                this.logger?.warn?.(`whatsapp: poll ${res.status} ${res.statusText}`);
                return;
            }
            const data = (await res.json());
            const list = this.normalizeMessages(data);
            for (const m of list) {
                if (this.seenIds.has(m.id))
                    continue;
                this.seenIds.add(m.id);
                void this.dispatch(m);
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.pollOnce:170", e, () => e instanceof Error && e.name === "AbortError" ? "debug" : "error", {}, this.logger);
            if (e.name === "AbortError")
                return;
        }
    }
    normalizeMessages(data) {
        const out = [];
        let raw = [];
        if (Array.isArray(data)) {
            raw = data;
        }
        else if (data && typeof data === "object") {
            const o = data;
            if (Array.isArray(o.messages))
                raw = o.messages;
            else if (Array.isArray(o.data))
                raw = o.data;
        }
        for (const item of raw) {
            if (!item || typeof item !== "object")
                continue;
            const o = item;
            const id = String(o.id ?? o.key ?? o.messageId ?? "").trim();
            const chatId = String(o.chatId ?? o.chat_id ?? o.from ?? "").trim();
            const text = String(o.text ?? o.body ?? o.content ?? "").trim();
            if (!id || !chatId)
                continue;
            out.push({ id, chatId, text });
        }
        return out;
    }
    async dispatch(msg) {
        if (!msg.text)
            return;
        if (this.elicitation.hasPending(msg.chatId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(msg.chatId, msg.text, this.gateway);
                if (confirmation)
                    await this.sendReply(msg.chatId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.dispatch:205", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            }
            return;
        }
        if (this.permissions.hasPending(msg.chatId) && this.gateway) {
            let answerToken;
            try {
                const answer = await this.permissions.answerWithState(msg.chatId, msg.text, this.gateway);
                answerToken = answer?.answerToken;
                if (answer?.text) {
                    const confirmationDelivered = await this.sendReply(msg.chatId, answer.text);
                    if (!confirmationDelivered) {
                        this.permissions.releaseAnswer(msg.chatId, answer.answerToken);
                        return;
                    }
                    if (!answer.canAdvance && !answer.retryPrompt)
                        return;
                    const nextPrompt = this.permissions.takeNextPrompt(msg.chatId, answer.answerToken);
                    if (nextPrompt) {
                        const nextPromptRequestId = this.permissions.getPromptRequestId(msg.chatId, answer.answerToken);
                        const delivered = await this.sendReply(msg.chatId, nextPrompt);
                        this.permissions.confirmNextPrompt(msg.chatId, delivered, nextPromptRequestId, answer.answerToken);
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.dispatch:231", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(msg.chatId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(msg.chatId)) {
            this.logger?.info?.(`whatsapp: chat ${msg.chatId} already active, skipping`);
            return;
        }
        const mapped = this.mapper.resolve({ chatId: msg.chatId, text: msg.text });
        if (mapped.command === "new" && !mapped.message) {
            await this.sendReply(msg.chatId, "已创建新会话。");
            return;
        }
        if (!mapped.message)
            return;
        this.activeChats.add(msg.chatId);
        try {
            await this.processMessage(msg.chatId, mapped.sessionKey, mapped.message);
        }
        finally {
            this.activeChats.delete(msg.chatId);
        }
    }
    async processMessage(chatId, sessionKey, message) {
        if (!this.gateway)
            return;
        let replyText = "";
        try {
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "whatsapp",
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
                const fragment = renderWhatsAppEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.processMessage:281", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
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
        if (!this.running)
            return false;
        try {
            const res = await fetch(`${this.bridgeUrl}/send`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ chatId, message: text }),
                signal: AbortSignal.timeout(60_000),
            });
            if (!res.ok) {
                const raw = await res.json().catch((caughtError) => { logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.sendReply.raw:304", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ({}); });
                const err = raw?.error ?? res.statusText;
                this.logger?.error?.(`whatsapp: send HTTP ${res.status}: ${err}`);
                return false;
            }
            return true;
        }
        catch (e) {
            logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.sendReply:310", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return false;
        }
    }
    async cleanupChild() {
        if (!this.child)
            return;
        const proc = this.child;
        this.child = null;
        try {
            proc.kill("SIGTERM");
            await new Promise((resolve) => {
                const t = setTimeout(() => {
                    try {
                        proc.kill("SIGKILL");
                    }
                    catch (caughtError) {
                        logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.cleanupChild.t:326", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                        // ignore
                    }
                    resolve();
                }, 5000);
                proc.once("exit", () => {
                    clearTimeout(t);
                    resolve();
                });
            });
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/whatsapp/WhatsAppChannel.WhatsAppChannel.cleanupChild:336", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            // ignore
        }
    }
}
