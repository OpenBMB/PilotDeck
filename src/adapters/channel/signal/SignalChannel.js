import { logCaughtError } from "../../../composition/catchLogging.js";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { SignalSessionMapper } from "./SignalSessionMapper.js";
import { renderSignalEvent } from "./signal-render.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
const MAX_MESSAGE_LENGTH = 2000;
const DEFAULT_REST_URL = "http://127.0.0.1:8080";
function normalizeBaseUrl(url) {
    return url.replace(/\/+$/, "");
}
function extractTextFromEnvelope(raw) {
    const envelope = raw.envelope;
    if (!envelope)
        return { text: "" };
    const sync = envelope.syncMessage;
    const sent = sync?.sentMessage;
    const dm = envelope.dataMessage;
    const msg = (typeof sent?.message === "string" && sent.message) ||
        (typeof dm?.message === "string" && dm.message) ||
        "";
    const source = (typeof envelope.source === "string" && envelope.source) ||
        (typeof envelope.sourceNumber === "string" && envelope.sourceNumber) ||
        undefined;
    const sourceUuid = typeof envelope.sourceUuid === "string" ? envelope.sourceUuid : undefined;
    const ts = (typeof dm?.timestamp === "number" && String(dm.timestamp)) ||
        (typeof sent?.timestamp === "number" && String(sent.timestamp)) ||
        undefined;
    const groupId = dm?.groupInfo?.groupId ??
        sent?.groupInfo?.groupId;
    const chatId = typeof groupId === "string" ? `group:${groupId}` : source ? `dm:${source}` : undefined;
    return { text: msg, sourceNumber: source, sourceUuid, messageId: ts, chatId };
}
export class SignalChannel {
    channelKey = "signal";
    mapper;
    restUrl;
    account;
    gateway;
    logger;
    abort = null;
    receivePromise = null;
    running = false;
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    recipientByChat = new Map();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new SignalSessionMapper();
        this.restUrl = normalizeBaseUrl(options.restUrl ?? process.env.SIGNAL_HTTP_URL ?? DEFAULT_REST_URL);
        this.account = options.account ?? process.env.SIGNAL_ACCOUNT ?? "";
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!this.account) {
            this.logger?.error?.("signal: SIGNAL_ACCOUNT / account not set");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        this.abort = new AbortController();
        this.running = true;
        this.receivePromise = this.runReceiveLoop(this.abort.signal);
        this.logger?.info?.(`signal: SSE receive at ${this.restUrl}/v1/receive/${encodeURIComponent(this.account)}`);
        return {
            stop: async (reason) => {
                this.logger?.info?.(`signal: stopping (${reason ?? "no reason"})`);
                this.running = false;
                this.abort?.abort();
                this.abort = null;
                if (this.receivePromise) {
                    try {
                        await this.receivePromise;
                    }
                    catch (caughtError) {
                        logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.start:112", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* best effort */
                    }
                    this.receivePromise = null;
                }
            },
        };
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
    }
    async runReceiveLoop(signal) {
        const url = `${this.restUrl}/v1/receive/${encodeURIComponent(this.account)}`;
        let carry = "";
        while (!signal.aborted && this.running) {
            try {
                const res = await fetch(url, {
                    signal,
                    headers: { Accept: "text/event-stream, application/json, */*" },
                });
                if (!res.ok) {
                    this.logger?.error?.(`signal: receive HTTP ${res.status}: ${await res.text().catch((caughtError) => { logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.runReceiveLoop:135", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ""; })}`);
                    await this.sleepBackoff(signal);
                    continue;
                }
                if (!res.body) {
                    await this.sleepBackoff(signal);
                    continue;
                }
                const reader = res.body.getReader();
                const dec = new TextDecoder();
                while (!signal.aborted) {
                    const { done, value } = await reader.read();
                    if (done)
                        break;
                    carry += dec.decode(value, { stream: true });
                    const lines = carry.split(/\r?\n/);
                    carry = lines.pop() ?? "";
                    for (const line of lines) {
                        void this.parseLine(line).catch((e) => {
                            logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.runReceiveLoop:154", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                        });
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.runReceiveLoop:159", e, () => signal.aborted ? "debug" : "error", {}, this.logger);
                if (signal.aborted)
                    break;
                await this.sleepBackoff(signal);
            }
        }
    }
    async parseLine(line) {
        let payload = line.trim();
        if (!payload)
            return;
        if (payload.startsWith("data:"))
            payload = payload.slice(5).trim();
        if (payload === "[DONE]" || payload === ":ok")
            return;
        let data;
        try {
            data = JSON.parse(payload);
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.parseLine:176", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            return;
        }
        const { text, sourceNumber, chatId } = extractTextFromEnvelope(data);
        if (!text.trim())
            return;
        const sessionChatId = chatId ?? (sourceNumber ? `dm:${sourceNumber}` : this.account);
        const recipient = sourceNumber ?? sessionChatId.replace(/^(dm:|group:)/, "");
        if (recipient)
            this.recipientByChat.set(sessionChatId, recipient);
        if (this.elicitation.hasPending(sessionChatId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(sessionChatId, text, this.gateway);
                if (confirmation)
                    await this.sendReply(sessionChatId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.parseLine:191", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            }
            return;
        }
        if (this.permissions.hasPending(sessionChatId) && this.gateway) {
            let answerToken;
            try {
                const answer = await this.permissions.answerWithState(sessionChatId, text, this.gateway);
                answerToken = answer?.answerToken;
                if (answer?.text) {
                    const confirmationDelivered = await this.sendReply(sessionChatId, answer.text);
                    if (!confirmationDelivered) {
                        this.permissions.releaseAnswer(sessionChatId, answer.answerToken);
                        return;
                    }
                    if (!answer.canAdvance && !answer.retryPrompt)
                        return;
                    const nextPrompt = this.permissions.takeNextPrompt(sessionChatId, answer.answerToken);
                    if (nextPrompt) {
                        const nextPromptRequestId = this.permissions.getPromptRequestId(sessionChatId, answer.answerToken);
                        const delivered = await this.sendReply(sessionChatId, nextPrompt);
                        this.permissions.confirmNextPrompt(sessionChatId, delivered, nextPromptRequestId, answer.answerToken);
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.parseLine:217", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(sessionChatId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(sessionChatId)) {
            this.logger?.info?.(`signal: chat ${sessionChatId} already active, skipping`);
            return;
        }
        const mapped = this.mapper.resolve({ chatId: sessionChatId, text });
        if (mapped.command === "new" && !mapped.message) {
            await this.sendReply(sessionChatId, "已创建新会话。");
            return;
        }
        if (!mapped.message)
            return;
        this.activeChats.add(sessionChatId);
        try {
            await this.processMessage(sessionChatId, mapped.sessionKey, mapped.message);
        }
        finally {
            this.activeChats.delete(sessionChatId);
        }
    }
    async processMessage(chatId, sessionKey, message) {
        if (!this.gateway)
            return;
        let replyText = "";
        try {
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "signal",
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
                const fragment = renderSignalEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.processMessage:267", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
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
        const recipient = this.recipientByChat.get(chatId) ?? chatId.replace(/^(dm:|group:)/, "");
        if (!recipient) {
            this.logger?.warn?.(`signal: no recipient for ${chatId}, cannot send`);
            return false;
        }
        const chunks = chunkText(text, MAX_MESSAGE_LENGTH);
        let ok = true;
        for (const chunk of chunks) {
            const body = {
                message: chunk,
                number: this.account,
                recipients: [recipient],
            };
            try {
                const res = await fetch(`${this.restUrl}/v2/send`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(body),
                });
                if (!res.ok) {
                    const raw = await res.text().catch((caughtError) => { logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.sendReply.raw:304", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ""; });
                    this.logger?.error?.(`signal: send HTTP ${res.status}: ${raw.slice(0, 500)}`);
                    ok = false;
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/signal/SignalChannel.SignalChannel.sendReply:308", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                ok = false;
            }
        }
        return ok;
    }
    async sleepBackoff(signal) {
        await new Promise((resolve) => {
            const t = setTimeout(() => resolve(), 3000);
            signal.addEventListener("abort", () => {
                clearTimeout(t);
                resolve();
            }, { once: true });
        });
    }
}
function chunkText(content, max) {
    if (content.length <= max)
        return [content];
    const out = [];
    let rest = content;
    while (rest.length > max) {
        let split = rest.lastIndexOf("\n", max);
        if (split < max / 2)
            split = rest.lastIndexOf(" ", max);
        if (split < max / 2)
            split = max;
        out.push(rest.slice(0, split));
        rest = rest.slice(split).replace(/^\n+/, "");
    }
    if (rest)
        out.push(rest);
    return out;
}
