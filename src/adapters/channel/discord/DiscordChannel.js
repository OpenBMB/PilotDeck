import { logCaughtError } from "../../../composition/catchLogging.js";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
import { DiscordSessionMapper } from "./DiscordSessionMapper.js";
import { renderDiscordEvent } from "./discord-render.js";
let DiscordLib;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    DiscordLib = require("discord.js");
}
catch (caughtError) {
    logCaughtError("adapters/channel/discord/DiscordChannel.callback:14", caughtError, "debug", {});
    // discord.js not installed — start() will warn
}
const MAX_MESSAGE_LENGTH = 2000;
export class DiscordChannel {
    channelKey = "discord";
    mapper;
    token;
    gateway;
    logger;
    client = null;
    botUserId = null;
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new DiscordSessionMapper();
        this.token = options.token ?? process.env.DISCORD_BOT_TOKEN;
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!DiscordLib) {
            this.logger?.error?.("discord: discord.js not installed; run `npm install discord.js`");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        if (!this.token) {
            this.logger?.error?.("discord: DISCORD_BOT_TOKEN not set");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        const { Client, GatewayIntentBits, Partials } = DiscordLib;
        try {
            this.client = new Client({
                intents: [
                    GatewayIntentBits.Guilds,
                    GatewayIntentBits.GuildMessages,
                    GatewayIntentBits.DirectMessages,
                    GatewayIntentBits.MessageContent,
                ],
                partials: [Partials.Channel, Partials.Message],
            });
            this.client.on("ready", (c) => {
                this.botUserId = c.user?.id ?? null;
                this.logger?.info?.(`discord: logged in as ${c.user?.tag ?? this.botUserId}`);
            });
            this.client.on("messageCreate", (message) => {
                void this.handleMessageCreate(message).catch((e) => {
                    logCaughtError("adapters/channel/discord/DiscordChannel.DiscordChannel.start:76", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                });
            });
            this.client.on("error", (err) => {
                this.logger?.error?.(`discord: client error: ${err}`);
            });
            await this.client.login(this.token);
        }
        catch (e) {
            logCaughtError("adapters/channel/discord/DiscordChannel.DiscordChannel.start:86", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        return {
            stop: async (reason) => {
                this.logger?.info?.(`discord: stopping (${reason ?? "no reason"})`);
                if (this.client) {
                    await this.client.destroy();
                    this.client = null;
                }
                this.botUserId = null;
            },
        };
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
    }
    async handleMessageCreate(message) {
        if (!message?.author || message.author.bot)
            return;
        if (message.system)
            return;
        if (this.botUserId && message.author.id === this.botUserId)
            return;
        const text = String(message.content ?? "").trim();
        if (!text)
            return;
        const chatId = String(message.channel?.id ?? "");
        if (!chatId)
            return;
        if (this.elicitation.hasPending(chatId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(chatId, text, this.gateway);
                if (confirmation)
                    await this.sendReply(chatId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/discord/DiscordChannel.DiscordChannel.handleMessageCreate:122", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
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
                logCaughtError("adapters/channel/discord/DiscordChannel.DiscordChannel.handleMessageCreate:148", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(chatId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(chatId)) {
            this.logger?.info?.(`discord: chat ${chatId} already active, skipping`);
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
        void this.sendTyping(chatId);
        let replyText = "";
        try {
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "discord",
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
                const fragment = renderDiscordEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/discord/DiscordChannel.DiscordChannel.processMessage:200", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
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
        if (!this.client)
            return false;
        let channel;
        try {
            channel = await this.client.channels.fetch(chatId);
        }
        catch (e) {
            logCaughtError("adapters/channel/discord/DiscordChannel.DiscordChannel.sendReply:218", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return false;
        }
        if (!channel || typeof channel.send !== "function") {
            this.logger?.warn?.(`discord: channel ${chatId} not sendable`);
            return false;
        }
        const chunks = chunkText(text, MAX_MESSAGE_LENGTH);
        let ok = true;
        for (const chunk of chunks) {
            try {
                await channel.send({ content: chunk });
            }
            catch (e) {
                logCaughtError("adapters/channel/discord/DiscordChannel.DiscordChannel.sendReply:231", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                ok = false;
            }
        }
        return ok;
    }
    async sendTyping(chatId) {
        if (!this.client)
            return;
        try {
            const channel = await this.client.channels.fetch(chatId);
            if (channel && typeof channel.sendTyping === "function") {
                await channel.sendTyping();
            }
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/discord/DiscordChannel.DiscordChannel.sendTyping:246", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* best effort */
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
