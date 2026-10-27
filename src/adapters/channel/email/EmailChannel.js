import { logCaughtError } from "../../../composition/catchLogging.js";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { EmailSessionMapper } from "./EmailSessionMapper.js";
import { renderEmailEvent } from "./email-render.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
let ImapFlow;
let nodemailer;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ImapFlow = require("imapflow").ImapFlow;
}
catch (caughtError) {
    logCaughtError("adapters/channel/email/EmailChannel.callback:15", caughtError, "debug", {});
    // imapflow not installed — start() will warn
}
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    nodemailer = require("nodemailer");
}
catch (caughtError) {
    logCaughtError("adapters/channel/email/EmailChannel.callback:21", caughtError, "debug", {});
    // nodemailer not installed — start() will warn
}
const DEFAULT_POLL_INTERVAL_MS = 45_000;
export class EmailChannel {
    channelKey = "email";
    mapper;
    extra;
    gateway;
    logger;
    imapClient = null;
    transporter = null;
    pollTimer = null;
    seenUids = new Set();
    ownAddress = "";
    defaultSubject = "Message";
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    stopped = false;
    constructor(options = {}) {
        this.mapper = options.mapper ?? new EmailSessionMapper();
        this.extra = options.extra ?? {};
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        this.stopped = false;
        if (!ImapFlow || !nodemailer) {
            this.logger?.error?.("email: imapflow and/or nodemailer not installed; run `npm install imapflow nodemailer`");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        this.ownAddress = String(this.extra.address ?? process.env.EMAIL_ADDRESS ?? "");
        const password = String(this.extra.password ?? process.env.EMAIL_PASSWORD ?? "");
        const imapHost = String(this.extra.imapHost ?? process.env.IMAP_HOST ?? "");
        const smtpHost = String(this.extra.smtpHost ?? process.env.SMTP_HOST ?? "");
        const imapPort = Number(this.extra.imapPort ?? process.env.IMAP_PORT ?? 993);
        const smtpPort = Number(this.extra.smtpPort ?? process.env.SMTP_PORT ?? 587);
        const pollIntervalMs = Number(this.extra.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS);
        const imapTls = this.extra.imapTls !== false;
        const smtpTls = this.extra.smtpTls !== false;
        this.defaultSubject = String(this.extra.defaultSubject ?? "Message");
        if (!this.ownAddress || !password || !imapHost || !smtpHost) {
            this.logger?.error?.("email: missing config; need extra.address, password, imapHost, smtpHost (or env equivalents)");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        try {
            this.imapClient = new ImapFlow({
                host: imapHost,
                port: imapPort,
                secure: imapTls,
                auth: { user: this.ownAddress, pass: password },
                logger: false,
            });
            await this.imapClient.connect();
            await this.imapClient.mailboxOpen("INBOX");
            try {
                const st = await this.imapClient.status("INBOX", { uidNext: true });
                const next = st.uidNext ?? 1;
                if (next > 1) {
                    const from = Math.max(1, next - 300);
                    for await (const msg of this.imapClient.fetch(`${from}:${next - 1}`, { uid: true })) {
                        this.seenUids.add(msg.uid);
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.start:103", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", {}, this.logger);
            }
            this.transporter = nodemailer.createTransport({
                host: smtpHost,
                port: smtpPort,
                secure: smtpPort === 465,
                requireTLS: smtpTls && smtpPort !== 465,
                auth: { user: this.ownAddress, pass: password },
            });
            await this.transporter.verify();
            await this.pollOnce();
            this.pollTimer = setInterval(() => {
                void this.pollOnce();
            }, pollIntervalMs);
            this.logger?.info?.(`email: IMAP+SMTP connected (${imapHost} / ${smtpHost})`);
        }
        catch (e) {
            logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.start:122", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            await this.cleanupImap();
            this.transporter = null;
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        return {
            stop: async (reason) => {
                this.logger?.info?.(`email: stopping (${reason ?? "no reason"})`);
                this.stopped = true;
                if (this.pollTimer) {
                    clearInterval(this.pollTimer);
                    this.pollTimer = null;
                }
                this.transporter = null;
                await this.cleanupImap();
            },
        };
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
    }
    async cleanupImap() {
        if (this.imapClient) {
            try {
                await this.imapClient.logout();
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.cleanupImap:149", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* best effort */
            }
            this.imapClient = null;
        }
    }
    async pollOnce() {
        if (!this.imapClient || this.stopped)
            return;
        let lock;
        try {
            lock = await this.imapClient.getMailboxLock("INBOX");
        }
        catch (e) {
            logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.pollOnce:159", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return;
        }
        try {
            for await (const msg of this.imapClient.fetch({ unseen: true }, { envelope: true, source: true, uid: true })) {
                const uid = msg.uid;
                if (this.seenUids.has(uid))
                    continue;
                this.seenUids.add(uid);
                const env = msg.envelope;
                const from = env?.from;
                const replyAddr = from?.[0]?.address ?? "unknown";
                let text = "";
                try {
                    const raw = msg.source instanceof Buffer
                        ? msg.source.toString("utf8")
                        : String(msg.source ?? "");
                    text = this.extractPlainText(raw);
                }
                catch (caughtError) {
                    logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.pollOnce:183", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                    text = "[Could not decode message body]";
                }
                if (!text.trim())
                    continue;
                void this.handleIncoming(replyAddr, text);
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.pollOnce:191", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
        }
        finally {
            try {
                lock?.release?.();
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.pollOnce:194", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* best effort */
            }
        }
    }
    extractPlainText(raw) {
        if (!raw.includes("Content-Type:")) {
            return raw.trim();
        }
        const plain = raw.match(/Content-Type:\s*text\/plain[^\r\n]*[\r\n]+([\s\S]*?)(?=--[a-f0-9]{8,}|Content-Type:|$)/i);
        if (plain?.[1]) {
            let body = plain[1].replace(/^\r?\n/, "");
            const te = body.match(/^Content-Transfer-Encoding:\s*quoted-printable\r?\n([\s\S]*)/i);
            if (te) {
                body = te[1].replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
            }
            return body.trim();
        }
        return raw.slice(0, 8000).trim();
    }
    async handleIncoming(chatId, text) {
        if (!chatId || chatId === "unknown")
            return;
        if (this.elicitation.hasPending(chatId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(chatId, text, this.gateway);
                if (confirmation)
                    await this.sendReply(chatId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.handleIncoming:223", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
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
                logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.handleIncoming:249", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(chatId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(chatId)) {
            this.logger?.info?.(`email: chat ${chatId} already active, skipping`);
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
                channelKey: "email",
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
                const fragment = renderEmailEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.processMessage:299", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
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
        if (!this.transporter)
            return false;
        try {
            await this.transporter.sendMail({
                from: this.ownAddress,
                to: chatId,
                subject: this.defaultSubject,
                text,
            });
            return true;
        }
        catch (e) {
            logCaughtError("adapters/channel/email/EmailChannel.EmailChannel.sendReply:323", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return false;
        }
    }
}
