import { logCaughtError } from "../../../composition/catchLogging.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
import { SlackSessionMapper } from "./SlackSessionMapper.js";
import { renderSlackEvent } from "./slack-render.js";
let BoltApp;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    BoltApp = require("@slack/bolt").App;
}
catch (caughtError) {
    logCaughtError("adapters/channel/slack/SlackChannel.callback:12", caughtError, "debug", {});
    // @slack/bolt not installed — start() will warn
}
const MAX_MESSAGE_LENGTH = 39000;
export class SlackChannel {
    channelKey = "slack";
    mapper;
    botToken;
    appToken;
    gateway;
    logger;
    app = null;
    botUserId = null;
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new SlackSessionMapper();
        this.botToken = options.botToken ?? process.env.SLACK_BOT_TOKEN;
        this.appToken = options.appToken ?? process.env.SLACK_APP_TOKEN;
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!BoltApp) {
            this.logger?.error?.("slack: @slack/bolt not installed; run `npm install @slack/bolt`");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        if (!this.botToken) {
            this.logger?.error?.("slack: SLACK_BOT_TOKEN not set");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        if (!this.appToken) {
            this.logger?.error?.("slack: SLACK_APP_TOKEN not set (required for Socket Mode)");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        try {
            this.app = new BoltApp({
                token: this.botToken,
                appToken: this.appToken,
                socketMode: true,
            });
            this.app.event("message", async ({ event }) => {
                try {
                    await this.handleSlackMessage(event);
                }
                catch (e) {
                    logCaughtError("adapters/channel/slack/SlackChannel.SlackChannel.start:72", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                }
            });
            this.app.error(async (err) => {
                this.logger?.error?.(`slack: bolt error: ${err}`);
            });
            await this.app.start();
            const auth = await this.app.client.auth.test({ token: this.botToken });
            this.botUserId = auth.user_id ?? null;
            this.logger?.info?.(`slack: Socket Mode connected as ${auth.user ?? auth.user_id}`);
        }
        catch (e) {
            logCaughtError("adapters/channel/slack/SlackChannel.SlackChannel.start:85", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        return {
            stop: async (reason) => {
                this.logger?.info?.(`slack: stopping (${reason ?? "no reason"})`);
                if (this.app) {
                    await this.app.stop();
                    this.app = null;
                }
                this.botUserId = null;
            },
        };
    }
    async handleSlackMessage(event) {
        if (!event)
            return;
        if (event.bot_id || event.subtype === "bot_message")
            return;
        if (event.subtype === "message_changed" || event.subtype === "message_deleted")
            return;
        const userId = event.user;
        if (userId && this.botUserId && userId === this.botUserId)
            return;
        const channelId = event.channel;
        if (!channelId)
            return;
        const text = String(event.text ?? "").replace(/<@[^>]+>/g, "").trim();
        const threadTs = event.thread_ts ?? undefined;
        const ts = event.ts;
        // Conversation key includes the thread root when present so each Slack thread
        // gets its own session bucket (DMs and channel parents share their own).
        const chatId = threadTs && threadTs !== ts ? `${channelId}:${threadTs}` : channelId;
        if (!text)
            return;
        if (this.elicitation.hasPending(chatId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(chatId, text, this.gateway);
                if (confirmation)
                    await this.sendReply({ channelId, threadTs }, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/slack/SlackChannel.SlackChannel.handleSlackMessage:127", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            }
            return;
        }
        if (this.permissions.hasPending(chatId) && this.gateway) {
            let answerToken;
            try {
                const answer = await this.permissions.answerWithState(chatId, text, this.gateway);
                answerToken = answer?.answerToken;
                if (answer?.text) {
                    const confirmationDelivered = await this.sendReply({ channelId, threadTs }, answer.text);
                    if (!confirmationDelivered) {
                        this.permissions.releaseAnswer(chatId, answer.answerToken);
                        return;
                    }
                    if (!answer.canAdvance && !answer.retryPrompt)
                        return;
                    const nextPrompt = this.permissions.takeNextPrompt(chatId, answer.answerToken);
                    if (nextPrompt) {
                        const nextPromptRequestId = this.permissions.getPromptRequestId(chatId, answer.answerToken);
                        const delivered = await this.sendReply({ channelId, threadTs }, nextPrompt);
                        this.permissions.confirmNextPrompt(chatId, delivered, nextPromptRequestId, answer.answerToken);
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/slack/SlackChannel.SlackChannel.handleSlackMessage:153", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(chatId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(chatId)) {
            this.logger?.info?.(`slack: chat ${chatId} already active, skipping`);
            return;
        }
        const mapped = this.mapper.resolve({ chatId, text });
        const sendCtx = { channelId, threadTs };
        if (mapped.command === "new" && !mapped.message) {
            await this.sendReply(sendCtx, "已创建新会话。");
            return;
        }
        if (!mapped.message)
            return;
        this.activeChats.add(chatId);
        try {
            await this.processMessage(sendCtx, mapped.sessionKey, mapped.message);
        }
        finally {
            this.activeChats.delete(chatId);
        }
    }
    async processMessage(ctx, sessionKey, message) {
        if (!this.gateway)
            return;
        const chatId = ctx.threadTs ? `${ctx.channelId}:${ctx.threadTs}` : ctx.channelId;
        let replyText = "";
        try {
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "slack",
                message,
            })) {
                if (event.type === "elicitation_request") {
                    const questionText = this.elicitation.capture(chatId, sessionKey, event);
                    await this.sendReply(ctx, questionText);
                    continue;
                }
                if (event.type === "permission_request") {
                    const questionText = this.permissions.capture(chatId, sessionKey, event);
                    if (questionText)
                        this.permissions.confirmInitialPrompt(chatId, await this.sendReply(ctx, questionText), event.requestId);
                    continue;
                }
                const fragment = renderSlackEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/slack/SlackChannel.SlackChannel.processMessage:210", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
            replyText = "处理消息时发生错误，请重试。";
        }
        this.elicitation.clear(chatId);
        this.permissions.clearAfterTurn(chatId);
        const finalText = replyText.trim();
        if (finalText) {
            await this.sendReply(ctx, finalText);
        }
    }
    async sendReply(ctx, text) {
        if (!this.app)
            return false;
        let delivered = true;
        const formatted = formatSlackMrkdwn(text);
        const chunks = chunkText(formatted, MAX_MESSAGE_LENGTH);
        for (const chunk of chunks) {
            try {
                await this.app.client.chat.postMessage({
                    channel: ctx.channelId,
                    text: chunk,
                    mrkdwn: true,
                    ...(ctx.threadTs ? { thread_ts: ctx.threadTs } : {}),
                });
            }
            catch (e) {
                logCaughtError("adapters/channel/slack/SlackChannel.SlackChannel.sendReply:239", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                delivered = false;
            }
        }
        return delivered;
    }
}
function formatSlackMrkdwn(content) {
    if (!content)
        return content;
    let t = content;
    t = t.replace(/\*\*(.+?)\*\*/g, "*$1*");
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "<$2|$1>");
    return t;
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
