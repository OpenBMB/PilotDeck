import { logCaughtError } from "../../../composition/catchLogging.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { SmsSessionMapper } from "./SmsSessionMapper.js";
import { renderSmsEvent } from "./sms-render.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
let twilioFactory;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    twilioFactory = require("twilio");
}
catch (caughtError) {
    logCaughtError("adapters/channel/sms/SmsChannel.callback:16", caughtError, "debug", {});
    // twilio not installed — start() will warn
}
const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 8790;
const DEFAULT_PATH = "/sms/incoming";
const MAX_BODY_BYTES = 1_048_576;
const TWIML_OK = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
export class SmsChannel {
    channelKey = "sms";
    mapper;
    extra;
    gateway;
    logger;
    client = null;
    server = null;
    accountSid = "";
    authToken = "";
    fromNumber = "";
    publicUrl = "";
    host = DEFAULT_HOST;
    port = DEFAULT_PORT;
    path = DEFAULT_PATH;
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new SmsSessionMapper();
        this.extra = options.extra ?? {};
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!twilioFactory) {
            this.logger?.error?.("sms: twilio not installed; run `npm install twilio`");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        this.accountSid = String(this.extra.accountSid ?? process.env.TWILIO_ACCOUNT_SID ?? "");
        this.authToken = String(this.extra.authToken ?? this.extra.apiKey ?? process.env.TWILIO_AUTH_TOKEN ?? this.extra.token ?? "");
        this.fromNumber = String(this.extra.phoneNumber ?? process.env.TWILIO_PHONE_NUMBER ?? "");
        this.host = String(this.extra.webhookHost ?? DEFAULT_HOST);
        this.port = Number(this.extra.webhookPort ?? process.env.TWILIO_WEBHOOK_PORT ?? DEFAULT_PORT);
        this.path = String(this.extra.webhookPath ?? DEFAULT_PATH);
        this.publicUrl = String(this.extra.publicUrl ?? "");
        if (!this.accountSid || !this.authToken || !this.fromNumber) {
            this.logger?.error?.("sms: missing config; need TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        try {
            this.client = twilioFactory(this.accountSid, this.authToken);
        }
        catch (e) {
            logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.start:83", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        try {
            this.server = createServer((req, res) => {
                void this.handleHttp(req, res);
            });
            await new Promise((resolve, reject) => {
                this.server.once("error", reject);
                this.server.listen(this.port, this.host, () => {
                    this.server.off("error", reject);
                    resolve();
                });
            });
            this.logger?.info?.(`sms: Twilio webhook http://${this.host}:${this.port}${this.path}` +
                (this.publicUrl ? ` (configure Twilio URL: ${this.publicUrl.replace(/\/$/, "")}${this.path})` : ""));
        }
        catch (e) {
            logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.start:103", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            this.server = null;
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        return {
            stop: async (reason) => {
                this.logger?.info?.(`sms: stopping (${reason ?? "no reason"})`);
                if (this.server) {
                    await new Promise((resolve) => {
                        this.server.close(() => resolve());
                    });
                    this.server = null;
                }
                this.client = null;
            },
        };
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
    }
    async handleHttp(req, res) {
        const url = new URL(req.url ?? "/", `http://${req.headers.host ?? `${this.host}:${this.port}`}`);
        if (url.pathname !== this.path || req.method !== "POST") {
            res.statusCode = 404;
            res.end("Not Found");
            return;
        }
        let bodyText;
        try {
            bodyText = await readRequestBody(req, MAX_BODY_BYTES);
        }
        catch (e) {
            logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.handleHttp:138", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", {});
            res.statusCode = 400;
            res.end(`Bad Request: ${e}`);
            return;
        }
        let params;
        try {
            const ct = String(req.headers["content-type"] ?? "");
            if (ct.includes("application/json")) {
                params = JSON.parse(bodyText);
            }
            else {
                params = Object.fromEntries(new URLSearchParams(bodyText));
            }
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.handleHttp:152", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            res.statusCode = 400;
            res.end("Bad Request");
            return;
        }
        const sig = String(req.headers["x-twilio-signature"] ?? "");
        const fullUrl = this.publicUrl
            ? `${this.publicUrl.replace(/\/$/, "")}${this.path}`
            : `http://${this.host}:${this.port}${this.path}`;
        if (this.authToken && sig) {
            if (!this.validateTwilioSignature(fullUrl, params, sig)) {
                this.logger?.warn?.("sms: invalid Twilio signature");
                res.statusCode = 401;
                res.end("Unauthorized");
                return;
            }
        }
        const body = params.Body ?? "";
        const from = params.From ?? "";
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/xml");
        res.end(TWIML_OK);
        if (!from || !body.trim())
            return;
        void this.handleIncoming(from, body).catch((e) => { logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.handleHttp:181", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger); return undefined; });
    }
    validateTwilioSignature(url, params, signature) {
        const keys = Object.keys(params).sort();
        let data = url;
        for (const k of keys) {
            data += k + params[k];
        }
        const hmac = createHmac("sha1", this.authToken).update(data).digest("base64");
        try {
            const a = Buffer.from(hmac);
            const b = Buffer.from(signature);
            return a.length === b.length && timingSafeEqual(a, b);
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.validateTwilioSignature:201", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            return false;
        }
    }
    async handleIncoming(chatId, text) {
        if (this.elicitation.hasPending(chatId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(chatId, text, this.gateway);
                if (confirmation)
                    await this.sendReply(chatId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.handleIncoming:211", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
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
                logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.handleIncoming:237", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(chatId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(chatId)) {
            this.logger?.info?.(`sms: chat ${chatId} already active, skipping`);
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
                channelKey: "sms",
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
                const fragment = renderSmsEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.processMessage:287", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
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
        try {
            await this.client.messages.create({
                body: text,
                from: this.fromNumber,
                to: chatId,
            });
            return true;
        }
        catch (e) {
            logCaughtError("adapters/channel/sms/SmsChannel.SmsChannel.sendReply:310", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return false;
        }
    }
}
function readRequestBody(req, max) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on("data", (chunk) => {
            size += chunk.length;
            if (size > max) {
                reject(new Error("payload too large"));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
        req.on("error", reject);
    });
}
