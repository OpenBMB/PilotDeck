import { logCaughtError } from "../../../composition/catchLogging.js";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
import { TelegramSessionMapper } from "./TelegramSessionMapper.js";
import { renderTelegramEvent } from "./telegram-render.js";
let Bot;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Bot = require("grammy").Bot;
}
catch (caughtError) {
    logCaughtError("adapters/channel/telegram/TelegramChannel.callback:14", caughtError, "debug", {});
    // grammy not installed — start() will warn
}
const MAX_MESSAGE_LENGTH = 4096;
export class TelegramChannel {
    channelKey = "telegram";
    mapper;
    token;
    webhookUrl;
    gateway;
    logger;
    bot = null;
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new TelegramSessionMapper();
        this.token = options.token ?? process.env.TELEGRAM_BOT_TOKEN;
        this.webhookUrl = options.webhookUrl;
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!Bot) {
            this.logger?.error?.("telegram: grammy not installed; run `npm install grammy`");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        if (!this.token) {
            this.logger?.error?.("telegram: TELEGRAM_BOT_TOKEN not set");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        try {
            this.bot = new Bot(this.token);
            this.bot.on("message:text", (ctx) => this.handleTextMessage(ctx));
            this.bot.catch((err) => {
                logCaughtError("adapters/channel/telegram/TelegramChannel.TelegramChannel.start:62", err, () => err instanceof Error && (err.name === "AbortError" || err.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            });
            if (this.webhookUrl) {
                await this.bot.api.setWebhook(this.webhookUrl);
                this.logger?.info?.(`telegram: webhook mode at ${this.webhookUrl}`);
            }
            else {
                await this.bot.api.deleteWebhook();
                this.bot.start({ drop_pending_updates: false });
                this.logger?.info?.("telegram: long-polling started");
            }
            const me = await this.bot.api.getMe();
            this.logger?.info?.(`telegram: connected as @${me.username}`);
        }
        catch (e) {
            logCaughtError("adapters/channel/telegram/TelegramChannel.TelegramChannel.start:77", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        return {
            stop: async (reason) => {
                this.logger?.info?.(`telegram: stopping (${reason ?? "no reason"})`);
                if (this.bot) {
                    await this.bot.stop();
                    this.bot = null;
                }
            },
        };
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
    }
    async handleTextMessage(ctx) {
        const msg = ctx.message;
        if (!msg?.text)
            return;
        const chatId = String(msg.chat.id);
        if (this.elicitation.hasPending(chatId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(chatId, msg.text, this.gateway);
                if (confirmation)
                    await this.sendReply(chatId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/telegram/TelegramChannel.TelegramChannel.handleTextMessage:106", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            }
            return;
        }
        if (this.permissions.hasPending(chatId) && this.gateway) {
            let answerToken;
            try {
                const answer = await this.permissions.answerWithState(chatId, msg.text, this.gateway);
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
                logCaughtError("adapters/channel/telegram/TelegramChannel.TelegramChannel.handleTextMessage:132", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(chatId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(chatId)) {
            this.logger?.info?.(`telegram: chat ${chatId} already active, skipping`);
            return;
        }
        const mapped = this.mapper.resolve({ chatId, text: msg.text });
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
        void this.sendTyping(chatId);
        let replyText = "";
        try {
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "telegram",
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
                const fragment = renderTelegramEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/telegram/TelegramChannel.TelegramChannel.processMessage:184", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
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
        if (!this.bot)
            return false;
        const chunks = chunkText(text, MAX_MESSAGE_LENGTH);
        let ok = true;
        for (const chunk of chunks) {
            try {
                await this.bot.api.sendMessage(chatId, chunk);
            }
            catch (e) {
                logCaughtError("adapters/channel/telegram/TelegramChannel.TelegramChannel.sendReply:204", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                ok = false;
            }
        }
        return ok;
    }
    async sendTyping(chatId) {
        if (!this.bot)
            return;
        try {
            await this.bot.api.sendChatAction(chatId, "typing");
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/telegram/TelegramChannel.TelegramChannel.sendTyping:216", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* best effort */
        }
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
