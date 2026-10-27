import { logCaughtError } from "../../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { URL } from "node:url";
import { BlueBubblesSessionMapper } from "./BlueBubblesSessionMapper.js";
import { renderBlueBubblesEvent } from "./bluebubbles-render.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
const POLL_MS = 2500;
const MESSAGE_LIMIT = 50;
function normalizeBaseUrl(url) {
    return url.replace(/\/+$/, "");
}
function num(v) {
    if (typeof v === "number" && Number.isFinite(v))
        return v;
    if (typeof v === "string" && v.trim() !== "") {
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }
    return null;
}
export class BlueBubblesChannel {
    channelKey = "bluebubbles";
    mapper;
    serverUrl;
    password;
    gateway;
    logger;
    pollTimer = null;
    pollAbort = new AbortController();
    lastTimestamp = 0;
    cursorRevision = 0;
    seenGuids = new Set();
    activeChats = new Set();
    chatTasks = new Map();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    running = false;
    generation = 0;
    constructor(options = {}) {
        this.mapper = options.mapper ?? new BlueBubblesSessionMapper();
        this.serverUrl = normalizeBaseUrl(options.serverUrl ?? process.env.BLUEBUBBLES_SERVER_URL ?? "");
        this.password = options.password ?? process.env.BLUEBUBBLES_PASSWORD ?? "";
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!this.serverUrl || !this.password) {
            this.logger?.error?.("bluebubbles: serverUrl and password (or BLUEBUBBLES_SERVER_URL / BLUEBUBBLES_PASSWORD) are required");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        const generation = ++this.generation;
        this.pollAbort.abort();
        if (this.pollTimer)
            clearInterval(this.pollTimer);
        this.pollAbort = new AbortController();
        this.activeChats.clear();
        this.chatTasks.clear();
        this.elicitation = new ImElicitationHelper();
        this.permissions = new ImPermissionHelper();
        this.seenGuids.clear();
        this.lastTimestamp = Math.floor(Date.now() / 1000) - 5;
        this.running = true;
        // Each poll owns its response, queued turn and reply through final settlement.
        const pending = new Set();
        const poll = () => {
            if (!this.isCurrent(generation))
                return;
            const task = this.pollMessages(generation);
            pending.add(task);
            void task.then(() => pending.delete(task), () => pending.delete(task));
        };
        this.pollTimer = setInterval(poll, POLL_MS);
        poll();
        this.logger?.info?.(`bluebubbles: polling ${this.serverUrl}/api/v1/message`);
        let stopping;
        return {
            stop: (reason) => {
                if (stopping)
                    return stopping;
                if (generation === this.generation) {
                    this.logger?.info?.(`bluebubbles: stopping (${reason ?? "no reason"})`);
                    this.running = false;
                    this.generation++;
                    this.pollAbort.abort();
                    if (this.pollTimer) {
                        clearInterval(this.pollTimer);
                        this.pollTimer = null;
                    }
                }
                stopping = Promise.allSettled([...pending]).then(() => undefined);
                return stopping;
            },
        };
    }
    isCurrent(generation) {
        return this.running && generation === this.generation;
    }
    async pollMessages(generation) {
        if (!this.isCurrent(generation))
            return;
        const after = this.lastTimestamp;
        const cursorRevision = this.cursorRevision;
        const base = new URL("/api/v1/message", this.serverUrl);
        base.searchParams.set("password", this.password);
        base.searchParams.set("after", String(after));
        base.searchParams.set("limit", String(MESSAGE_LIMIT));
        try {
            const res = await fetch(base.toString(), { signal: this.pollAbort.signal });
            if (!res.ok) {
                this.logger?.warn?.(`bluebubbles: poll ${res.status}`);
                return;
            }
            const data = (await res.json());
            if (!this.isCurrent(generation))
                return;
            const rows = Array.isArray(data)
                ? data
                : Array.isArray(data?.data)
                    ? data.data
                    : Array.isArray(data?.messages)
                        ? data.messages
                        : [];
            let maxTs = this.lastTimestamp;
            for (const row of rows) {
                if (!this.isCurrent(generation))
                    return;
                if (!row || typeof row !== "object")
                    continue;
                const o = row;
                const guid = String(o.guid ?? o.id ?? "");
                if (guid && this.seenGuids.has(guid))
                    continue;
                if (guid)
                    this.seenGuids.add(guid);
                const ts = num(o.dateCreated ?? o.timestamp ?? o.time);
                if (ts != null && ts > maxTs)
                    maxTs = ts;
                await this.dispatchPayload(o, generation, () => {
                    if (!this.isCurrent(generation))
                        return;
                    this.lastTimestamp = Math.min(this.lastTimestamp, after);
                    this.cursorRevision++;
                });
            }
            if (this.isCurrent(generation) && cursorRevision === this.cursorRevision && maxTs > this.lastTimestamp)
                this.lastTimestamp = maxTs;
        }
        catch (e) {
            logCaughtError("adapters/channel/bluebubbles/BlueBubblesChannel.BlueBubblesChannel.pollMessages:127", e, () => e instanceof Error && e.name === "AbortError" ? "debug" : "error", {}, this.logger);
            if (e.name === "AbortError")
                return;
        }
    }
    async dispatchPayload(o, generation, mappingFailed) {
        if (!this.isCurrent(generation))
            return;
        const isFromMe = Boolean(o.isFromMe ?? o.is_from_me);
        if (isFromMe)
            return;
        const text = String(o.text ?? o.body ?? o.message ?? "").trim();
        const chatsField = o.chats;
        const chatGuid = String(o.chatGuid ?? o.chat_guid ?? (Array.isArray(chatsField) ? chatsField[0] : "") ?? "");
        if (!chatGuid || !text)
            return;
        if (this.elicitation.hasPending(chatGuid) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(chatGuid, text, this.gateway);
                if (confirmation)
                    await this.sendReply(chatGuid, confirmation, generation);
            }
            catch (e) {
                logCaughtError("adapters/channel/bluebubbles/BlueBubblesChannel.BlueBubblesChannel.dispatchPayload:148", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            }
            return;
        }
        if (this.permissions.hasPending(chatGuid) && this.gateway) {
            let answerToken;
            try {
                const answer = await this.permissions.answerWithState(chatGuid, text, this.gateway);
                answerToken = answer?.answerToken;
                if (answer?.text) {
                    const confirmationDelivered = await this.sendReply(chatGuid, answer.text, generation);
                    if (!this.isCurrent(generation))
                        return;
                    if (!confirmationDelivered) {
                        this.permissions.releaseAnswer(chatGuid, answer.answerToken);
                        return;
                    }
                    if (!answer.canAdvance && !answer.retryPrompt)
                        return;
                    const nextPrompt = this.permissions.takeNextPrompt(chatGuid, answer.answerToken);
                    if (nextPrompt) {
                        const nextPromptRequestId = this.permissions.getPromptRequestId(chatGuid, answer.answerToken);
                        const delivered = await this.sendReply(chatGuid, nextPrompt, generation);
                        if (!this.isCurrent(generation))
                            return;
                        this.permissions.confirmNextPrompt(chatGuid, delivered, nextPromptRequestId, answer.answerToken);
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/bluebubbles/BlueBubblesChannel.BlueBubblesChannel.dispatchPayload:174", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (this.isCurrent(generation) && answerToken !== undefined)
                    this.permissions.releaseAnswer(chatGuid, answerToken);
            }
            return;
        }
        const previous = this.chatTasks.get(chatGuid) ?? Promise.resolve();
        const task = previous.catch(() => { }).then(async () => {
            if (!this.isCurrent(generation))
                return;
            let mapped;
            try {
                mapped = this.mapper.resolve({ chatId: chatGuid, text });
            }
            catch (error) {
                // No Gateway work or reply was admitted; a later poll may retry mapping.
                if (this.isCurrent(generation))
                    this.seenGuids.delete(String(o.guid ?? o.id ?? ""));
                mappingFailed();
                throw error;
            }
            if (mapped.command === "new" && !mapped.message) {
                await this.sendReply(chatGuid, "已创建新会话。", generation);
                return;
            }
            if (!mapped.message)
                return;
            this.activeChats.add(chatGuid);
            try {
                await this.processMessage(chatGuid, mapped.sessionKey, mapped.message, generation);
            }
            finally {
                if (this.isCurrent(generation))
                    this.activeChats.delete(chatGuid);
            }
        });
        this.chatTasks.set(chatGuid, task);
        try {
            await task;
        }
        finally {
            if (this.chatTasks.get(chatGuid) === task)
                this.chatTasks.delete(chatGuid);
        }
    }
    async processMessage(chatGuid, sessionKey, message, generation) {
        if (!this.gateway || !this.isCurrent(generation))
            return;
        let replyText = "";
        try {
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "bluebubbles",
                message,
            })) {
                if (!this.isCurrent(generation))
                    continue;
                if (event.type === "elicitation_request") {
                    const questionText = this.elicitation.capture(chatGuid, sessionKey, event);
                    await this.sendReply(chatGuid, questionText, generation);
                    continue;
                }
                if (event.type === "permission_request") {
                    const questionText = this.permissions.capture(chatGuid, sessionKey, event);
                    if (questionText) {
                        const delivered = await this.sendReply(chatGuid, questionText, generation);
                        if (this.isCurrent(generation))
                            this.permissions.confirmInitialPrompt(chatGuid, delivered, event.requestId);
                    }
                    continue;
                }
                const fragment = renderBlueBubblesEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/bluebubbles/BlueBubblesChannel.BlueBubblesChannel.processMessage:224", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
            replyText = "处理消息时发生错误，请重试。";
        }
        if (!this.isCurrent(generation))
            return;
        this.elicitation.clear(chatGuid);
        this.permissions.clearAfterTurn(chatGuid);
        const finalText = replyText.trim();
        if (finalText) {
            await this.sendReply(chatGuid, finalText, generation);
        }
    }
    async sendReply(chatGuid, text, generation) {
        if (!this.isCurrent(generation))
            return false;
        const url = new URL("/api/v1/message/text", this.serverUrl);
        const tempGuid = randomUUID();
        const body = {
            chatGuid,
            message: text,
            tempGuid,
            password: this.password,
        };
        try {
            const res = await fetch(url.toString(), {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${this.password}`,
                },
                body: JSON.stringify(body),
                signal: AbortSignal.any([this.pollAbort.signal, AbortSignal.timeout(120_000)]),
            });
            if (!res.ok) {
                const raw = await res.json().catch((caughtError) => { logCaughtError("adapters/channel/bluebubbles/BlueBubblesChannel.BlueBubblesChannel.sendReply.raw:259", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ({}); });
                const err = raw?.message ?? raw?.error ?? res.statusText;
                this.logger?.error?.(`bluebubbles: send HTTP ${res.status}: ${err}`);
                return false;
            }
            await res.arrayBuffer();
            return this.isCurrent(generation);
        }
        catch (e) {
            logCaughtError("adapters/channel/bluebubbles/BlueBubblesChannel.BlueBubblesChannel.sendReply:265", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return false;
        }
    }
}
