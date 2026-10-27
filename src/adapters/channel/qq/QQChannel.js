import { logCaughtError } from "../../../composition/catchLogging.js";
import { QQBotGateway } from "./qqbot-gateway.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
import { QQSessionMapper } from "./QQSessionMapper.js";
import { renderQQEvent } from "./qq-render.js";
const DEFAULT_PREFIXES = ["/ask", "/chat"];
const DEFAULT_MAX_MSG_LEN = 2000;
export class QQChannel {
    channelKey = "qq";
    credentials;
    allowGroups;
    triggerPrefixes;
    mapper;
    maxMessageLength;
    onStateChange;
    logger;
    botGateway;
    messageScope;
    pendingSends = new WeakMap();
    constructor(options = {}) {
        this.credentials = {
            appId: options.appId ?? process.env.QQ_BOT_APPID ?? "",
            clientSecret: options.clientSecret ?? process.env.QQ_BOT_SECRET ?? "",
        };
        this.allowGroups = options.allowGroups ?? this.parseEnvList(process.env.QQ_ALLOW_GROUPS) ?? ["*"];
        this.triggerPrefixes = options.triggerPrefixes ?? DEFAULT_PREFIXES;
        this.mapper = options.mapper ?? new QQSessionMapper();
        this.maxMessageLength = options.maxMessageLength ?? DEFAULT_MAX_MSG_LEN;
        this.onStateChange = options.onStateChange;
    }
    async start(deps) {
        this.logger = deps.logger;
        if (!this.credentials.appId || !this.credentials.clientSecret) {
            this.logger?.info?.("qq: QQ_BOT_APPID or QQ_BOT_SECRET not set, QQ channel disabled.");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        const botGateway = new QQBotGateway(this.credentials);
        this.botGateway = botGateway;
        const scope = {
            accepting: true, pending: new Set(), gateway: deps.gateway, logger: deps.logger,
            activeChats: new Set(), elicitation: new ImElicitationHelper(), permissions: new ImPermissionHelper(),
            sendGroup: (id, text, msgId, sequence) => this.sendReply(id, text, msgId, sequence, botGateway),
            sendDirect: (id, text, msgId, sequence) => this.sendC2CReply(id, text, msgId, sequence, botGateway),
            sendGroupChunked: (id, text, msgId) => this.sendReplyChunked(id, text, msgId, botGateway),
            sendDirectChunked: (id, text, msgId) => this.sendC2CReplyChunked(id, text, msgId, botGateway),
        };
        this.messageScope = scope;
        const admit = (handle) => {
            if (!scope.accepting || this.messageScope !== scope)
                return;
            const task = Promise.resolve().then(() => {
                if (scope.accepting && this.messageScope === scope)
                    return handle();
            }).catch(error => {
                logCaughtError("adapters/channel/qq/QQChannel.inbound", error, "error", {}, scope.logger);
            });
            scope.pending.add(task);
            void task.finally(() => scope.pending.delete(task));
        };
        this.botGateway.on("connected", () => {
            this.logger?.info?.("qq: WebSocket connected to QQ Gateway");
        });
        this.botGateway.on("ready", () => {
            this.logger?.info?.("qq: authenticated, listening for group messages");
        });
        this.botGateway.on("resumed", () => {
            this.logger?.info?.("qq: session resumed");
        });
        this.botGateway.on("disconnected", ({ code }) => {
            this.logger?.warn?.(`qq: disconnected (code=${code}), will reconnect...`);
        });
        this.botGateway.on("reconnecting", () => {
            this.logger?.info?.("qq: reconnecting...");
        });
        this.botGateway.on("error", (err) => {
            this.logger?.error?.(`qq: error: ${err.message}`);
        });
        this.botGateway.on("raw_dispatch", (event) => {
            this.logger?.info?.(`qq: [dispatch] type=${event.type} data=${JSON.stringify(event.data).slice(0, 200)}`);
        });
        this.botGateway.on("group_message", (event) => {
            this.logger?.info?.(`qq: [group_msg] group=${event.group_openid} user=${event.author.member_openid} content="${event.content}"`);
            admit(() => this.handleGroupMessage(event, scope));
        });
        this.botGateway.on("c2c_message", (event) => {
            this.logger?.info?.(`qq: [c2c_msg] user=${event.author.user_openid} content="${event.content}"`);
            admit(() => this.handleC2CMessage(event, scope));
        });
        let startupFailed = false;
        try {
            await botGateway.connect();
            this.logger?.info?.(`qq: connecting to QQ Official Bot Gateway (appId=${this.credentials.appId})...`);
        }
        catch (e) {
            logCaughtError("adapters/channel/qq/QQChannel.QQChannel.start:103", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            startupFailed = true;
        }
        let stopping;
        return {
            readiness: startupFailed ? { state: "failed", reason: "QQ Gateway connection failed." }
                : { state: "starting", reason: "QQ Gateway connection started; authentication is reported by the ready event." },
            stop: (reason) => {
                if (stopping)
                    return stopping;
                scope.accepting = false;
                if (this.botGateway === botGateway)
                    this.botGateway = undefined;
                stopping = Promise.resolve().then(async () => {
                    this.logger?.info?.(`qq: stopping (${reason ?? "no reason"})`);
                    try {
                        await botGateway.close();
                    }
                    finally {
                        await Promise.allSettled([...scope.pending, ...(this.pendingSends.get(botGateway) ?? [])]);
                        if (this.messageScope === scope)
                            this.messageScope = undefined;
                    }
                });
                return stopping;
            },
        };
    }
    async handleGroupMessage(event, scope) {
        const groupOpenId = event.group_openid;
        const userOpenId = event.author.member_openid;
        if (!groupOpenId || !userOpenId)
            return;
        if (!this.isGroupAllowed(groupOpenId))
            return;
        const rawText = (event.content ?? "").trim();
        if (!rawText)
            return;
        const text = this.extractText(rawText);
        if (!text)
            return;
        const chatKey = `${groupOpenId}:${userOpenId}`;
        if (scope.elicitation.hasPending(chatKey) && scope.gateway) {
            try {
                const confirmation = await scope.elicitation.answer(chatKey, text, scope.gateway);
                if (confirmation)
                    await scope.sendGroup(groupOpenId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/qq/QQChannel.QQChannel.handleGroupMessage:135", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, scope.logger);
            }
            return;
        }
        if (scope.permissions.hasPending(chatKey) && scope.gateway) {
            let answerToken;
            try {
                const answer = await scope.permissions.answerWithState(chatKey, text, scope.gateway);
                answerToken = answer?.answerToken;
                if (answer?.text) {
                    const confirmationDelivered = await scope.sendGroup(groupOpenId, answer.text);
                    if (!confirmationDelivered) {
                        scope.permissions.releaseAnswer(chatKey, answer.answerToken);
                        return;
                    }
                    if (!answer.canAdvance && !answer.retryPrompt)
                        return;
                    const nextPrompt = scope.permissions.takeNextPrompt(chatKey, answer.answerToken);
                    if (nextPrompt) {
                        const nextPromptRequestId = scope.permissions.getPromptRequestId(chatKey, answer.answerToken);
                        const delivered = await scope.sendGroup(groupOpenId, nextPrompt);
                        scope.permissions.confirmNextPrompt(chatKey, delivered, nextPromptRequestId, answer.answerToken);
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/qq/QQChannel.QQChannel.handleGroupMessage:160", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, scope.logger);
                if (answerToken !== undefined)
                    scope.permissions.releaseAnswer(chatKey, answerToken);
            }
            return;
        }
        if (scope.activeChats.has(chatKey)) {
            scope.logger?.info?.(`qq: chat ${chatKey} already active, skipping`);
            return;
        }
        const mapped = this.mapper.resolve({ groupId: groupOpenId, userId: userOpenId, text });
        if (mapped.command === "new") {
            this.onStateChange?.(this.mapper.snapshot());
        }
        if (mapped.command === "new" && !mapped.message) {
            await scope.sendGroup(groupOpenId, "已创建新会话。", event.id);
            return;
        }
        if (!mapped.message)
            return;
        scope.activeChats.add(chatKey);
        try {
            await this.processMessage(chatKey, groupOpenId, mapped.sessionKey, mapped.message, event.id, scope);
        }
        finally {
            scope.activeChats.delete(chatKey);
        }
    }
    async handleC2CMessage(event, scope) {
        const userOpenId = event.author.user_openid;
        if (!userOpenId)
            return;
        const rawText = (event.content ?? "").trim();
        if (!rawText)
            return;
        const chatKey = `c2c:${userOpenId}`;
        if (scope.elicitation.hasPending(chatKey) && scope.gateway) {
            try {
                const confirmation = await scope.elicitation.answer(chatKey, rawText, scope.gateway);
                if (confirmation)
                    await scope.sendDirect(userOpenId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/qq/QQChannel.QQChannel.handleC2CMessage:205", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, scope.logger);
            }
            return;
        }
        if (scope.permissions.hasPending(chatKey) && scope.gateway) {
            let answerToken;
            try {
                const answer = await scope.permissions.answerWithState(chatKey, rawText, scope.gateway);
                answerToken = answer?.answerToken;
                if (answer?.text) {
                    const confirmationDelivered = await scope.sendDirect(userOpenId, answer.text);
                    if (!confirmationDelivered) {
                        scope.permissions.releaseAnswer(chatKey, answer.answerToken);
                        return;
                    }
                    if (!answer.canAdvance && !answer.retryPrompt)
                        return;
                    const nextPrompt = scope.permissions.takeNextPrompt(chatKey, answer.answerToken);
                    if (nextPrompt) {
                        const nextPromptRequestId = scope.permissions.getPromptRequestId(chatKey, answer.answerToken);
                        const delivered = await scope.sendDirect(userOpenId, nextPrompt);
                        scope.permissions.confirmNextPrompt(chatKey, delivered, nextPromptRequestId, answer.answerToken);
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/qq/QQChannel.QQChannel.handleC2CMessage:230", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, scope.logger);
                if (answerToken !== undefined)
                    scope.permissions.releaseAnswer(chatKey, answerToken);
            }
            return;
        }
        if (scope.activeChats.has(chatKey)) {
            scope.logger?.info?.(`qq: c2c ${chatKey} already active, skipping`);
            return;
        }
        const sessionKey = `qq:c2c:${userOpenId}:general`;
        scope.activeChats.add(chatKey);
        try {
            await this.processC2CMessage(userOpenId, sessionKey, rawText, event.id, scope);
        }
        finally {
            scope.activeChats.delete(chatKey);
        }
    }
    async processC2CMessage(userOpenId, sessionKey, message, msgId, scope) {
        if (!scope.accepting)
            return;
        const chatKey = `c2c:${userOpenId}`;
        let replyText = "";
        try {
            for await (const event of scope.gateway.submitTurn({
                sessionKey,
                channelKey: "qq",
                message,
            })) {
                if (!scope.accepting)
                    break;
                if (event.type === "elicitation_request") {
                    const questionText = scope.elicitation.capture(chatKey, sessionKey, event);
                    await scope.sendDirectChunked(userOpenId, questionText, msgId);
                    continue;
                }
                if (event.type === "permission_request") {
                    const questionText = scope.permissions.capture(chatKey, sessionKey, event);
                    if (questionText)
                        scope.permissions.confirmInitialPrompt(chatKey, await scope.sendDirectChunked(userOpenId, questionText, msgId), event.requestId);
                    continue;
                }
                const fragment = renderQQEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/qq/QQChannel.QQChannel.processC2CMessage:280", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, scope.logger);
            replyText = "处理消息时发生错误，请重试。";
        }
        scope.elicitation.clear(chatKey);
        scope.permissions.clearAfterTurn(chatKey);
        const finalText = replyText.trim();
        if (finalText) {
            await scope.sendDirectChunked(userOpenId, finalText, msgId);
        }
    }
    async sendC2CReply(userOpenId, text, msgId, msgSeq, selectedBot = this.botGateway) {
        return this.sendWithGateway(bot => bot.sendC2CMessage(userOpenId, text, msgId, msgSeq), selectedBot);
    }
    async sendC2CReplyChunked(userOpenId, text, msgId, selectedBot = this.botGateway) {
        const chunks = this.splitText(text, this.maxMessageLength);
        for (let i = 0; i < chunks.length; i++) {
            if (!await this.sendC2CReply(userOpenId, chunks[i], msgId, i + 1, selectedBot))
                return false;
            if (chunks.length > 1) {
                await this.sleep(500);
            }
        }
        return true;
    }
    extractText(raw) {
        for (const prefix of this.triggerPrefixes) {
            if (raw.startsWith(prefix)) {
                const text = raw.slice(prefix.length).trim();
                return text || null;
            }
        }
        // GROUP_AT_MESSAGE_CREATE already implies @bot, so all messages here are triggered
        return raw;
    }
    async processMessage(chatKey, groupOpenId, sessionKey, message, msgId, scope) {
        if (!scope.accepting)
            return;
        let replyText = "";
        try {
            for await (const event of scope.gateway.submitTurn({
                sessionKey,
                channelKey: "qq",
                message,
            })) {
                if (!scope.accepting)
                    break;
                if (event.type === "elicitation_request") {
                    const questionText = scope.elicitation.capture(chatKey, sessionKey, event);
                    await scope.sendGroupChunked(groupOpenId, questionText, msgId);
                    continue;
                }
                if (event.type === "permission_request") {
                    const questionText = scope.permissions.capture(chatKey, sessionKey, event);
                    if (questionText)
                        scope.permissions.confirmInitialPrompt(chatKey, await scope.sendGroupChunked(groupOpenId, questionText, msgId), event.requestId);
                    continue;
                }
                const fragment = renderQQEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/qq/QQChannel.QQChannel.processMessage:355", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, scope.logger);
            replyText = "处理消息时发生错误，请重试。";
        }
        scope.elicitation.clear(chatKey);
        scope.permissions.clearAfterTurn(chatKey);
        const finalText = replyText.trim();
        if (finalText) {
            await scope.sendGroupChunked(groupOpenId, finalText, msgId);
        }
    }
    async sendReply(groupOpenId, text, msgId, msgSeq, selectedBot = this.botGateway) {
        return this.sendWithGateway(bot => bot.sendGroupMessage(groupOpenId, text, msgId, msgSeq), selectedBot);
    }
    sendWithGateway(send, bot = this.botGateway) {
        if (!bot || this.botGateway !== bot)
            return Promise.resolve(false);
        let pending = this.pendingSends.get(bot);
        if (!pending)
            this.pendingSends.set(bot, pending = new Set());
        const task = Promise.resolve().then(async () => {
            try {
                await send(bot);
                return true;
            }
            catch (error) {
                logCaughtError("adapters/channel/qq/QQChannel.sendWithGateway", error, "error", {}, this.logger);
                return false;
            }
        });
        pending.add(task);
        void task.finally(() => pending.delete(task));
        return task;
    }
    async sendReplyChunked(groupOpenId, text, msgId, selectedBot = this.botGateway) {
        const chunks = this.splitText(text, this.maxMessageLength);
        for (let i = 0; i < chunks.length; i++) {
            if (!await this.sendReply(groupOpenId, chunks[i], msgId, i + 1, selectedBot))
                return false;
            if (chunks.length > 1) {
                await this.sleep(500);
            }
        }
        return true;
    }
    splitText(text, maxLen) {
        if (text.length <= maxLen)
            return [text];
        const chunks = [];
        let remaining = text;
        while (remaining.length > 0) {
            if (remaining.length <= maxLen) {
                chunks.push(remaining);
                break;
            }
            let splitAt = remaining.lastIndexOf("\n", maxLen);
            if (splitAt < maxLen * 0.3) {
                splitAt = maxLen;
            }
            chunks.push(remaining.slice(0, splitAt));
            remaining = remaining.slice(splitAt).replace(/^\n/, "");
        }
        return chunks;
    }
    isGroupAllowed(groupOpenId) {
        if (this.allowGroups.includes("*"))
            return true;
        return this.allowGroups.includes(groupOpenId);
    }
    parseEnvList(value) {
        if (!value)
            return undefined;
        return value.split(",").map((s) => s.trim()).filter(Boolean);
    }
    sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
