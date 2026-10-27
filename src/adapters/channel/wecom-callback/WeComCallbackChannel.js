import { logCaughtError } from "../../../composition/catchLogging.js";
import * as http from "node:http";
import * as crypto from "node:crypto";
import { URL } from "node:url";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { WeComCallbackSessionMapper } from "./WeComCallbackSessionMapper.js";
import { renderWeComCallbackEvent } from "./wecom-callback-render.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
const QYAPI = "https://qyapi.weixin.qq.com/cgi-bin";
const DEFAULT_PORT = 8780;
const TOKEN_TTL_MS = 7000 * 1000;
const MAX_MESSAGE_LENGTH = 2048;
function sha1Hex(s) {
    return crypto.createHash("sha1").update(s).digest("hex");
}
function verifyMsgSignature(token, timestamp, nonce, msgEncrypt, sig) {
    const sorted = [token, timestamp, nonce, msgEncrypt].sort().join("");
    return sha1Hex(sorted) === sig;
}
function decryptWxMessage(encodingAesKeyB43, ciphertextB64, expectCorpId) {
    const key = Buffer.from(encodingAesKeyB43 + "=", "base64");
    if (key.length !== 32)
        throw new Error("encodingAesKey must decode to 32 bytes");
    const iv = key.subarray(0, 16);
    const decipher = crypto.createDecipheriv("aes-256-cbc", key, iv);
    decipher.setAutoPadding(false);
    let raw = Buffer.concat([decipher.update(Buffer.from(ciphertextB64, "base64")), decipher.final()]);
    const pad = raw[raw.length - 1];
    if (pad > 32 || pad < 1)
        throw new Error("invalid PKCS#7 padding");
    raw = raw.subarray(0, raw.length - pad);
    const content = raw.subarray(16);
    const xmlLen = content.readUInt32BE(0);
    const tail = content.subarray(4 + xmlLen).toString("utf8");
    if (expectCorpId && tail && tail !== expectCorpId) {
        throw new Error("corpId mismatch after decrypt");
    }
    return content.subarray(4, 4 + xmlLen).toString("utf8");
}
function xmlTag(xml, tag) {
    const re = new RegExp(`<${tag}><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>|<${tag}>([^<]*)</${tag}>`, "i");
    const m = xml.match(re);
    if (!m)
        return undefined;
    return (m[1] ?? m[2] ?? "").trim();
}
function extractEncryptFromXml(xml) {
    const cdata = xml.match(/<Encrypt><!\[CDATA\[([\s\S]*?)\]\]><\/Encrypt>/i)?.[1]?.trim();
    if (cdata)
        return cdata;
    return xml.match(/<Encrypt>([^<]+)<\/Encrypt>/i)?.[1]?.trim();
}
function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on("data", (c) => chunks.push(Buffer.from(c)));
        req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
        req.on("error", reject);
    });
}
export class WeComCallbackChannel {
    channelKey = "wecom_callback";
    mapper;
    corpId;
    callbackToken;
    encodingAesKey;
    corpSecret;
    agentId;
    port;
    gateway;
    logger;
    server = null;
    accessToken = null;
    accessTokenExpires = 0;
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new WeComCallbackSessionMapper();
        this.corpId = String(options.corpId ?? process.env.WECOM_CORP_ID ?? "").trim();
        this.agentId = String(options.agentId ?? process.env.WECOM_AGENT_ID ?? "").trim();
        this.corpSecret = String(options.secret ?? process.env.WECOM_CB_SECRET ?? "").trim();
        this.callbackToken = String(options.token ?? process.env.WECOM_CB_TOKEN ?? "").trim();
        this.encodingAesKey = String(options.encodingAesKey ?? process.env.WECOM_ENCODING_AES_KEY ?? "").trim();
        const p = Number(options.port ?? process.env.WECOM_CB_PORT ?? DEFAULT_PORT);
        this.port = Number.isFinite(p) && p > 0 ? Math.floor(p) : DEFAULT_PORT;
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!this.corpId || !this.callbackToken || !this.encodingAesKey) {
            this.logger?.error?.("wecom_callback: corpId, token, and encodingAesKey are required");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        if (!this.corpSecret || !this.agentId) {
            this.logger?.error?.("wecom_callback: secret and agentId are required for outbound send");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        try {
            this.server = http.createServer((req, res) => void this.onHttp(req, res));
            await new Promise((resolve, reject) => {
                this.server.once("error", reject);
                this.server.listen(this.port, "0.0.0.0", () => resolve());
            });
            this.logger?.info?.(`wecom_callback: listening on 0.0.0.0:${this.port}`);
        }
        catch (e) {
            logCaughtError("adapters/channel/wecom-callback/WeComCallbackChannel.WeComCallbackChannel.start:129", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        return {
            stop: async (reason) => {
                this.logger?.info?.(`wecom_callback: stopping (${reason ?? "no reason"})`);
                if (this.server) {
                    await new Promise((resolve) => {
                        this.server.close(() => resolve());
                    });
                    this.server = null;
                }
            },
        };
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
    }
    async onHttp(req, res) {
        try {
            const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
            const q = url.searchParams;
            if (req.method === "GET") {
                const msgSig = q.get("msg_signature") ?? "";
                const timestamp = q.get("timestamp") ?? "";
                const nonce = q.get("nonce") ?? "";
                const echostr = q.get("echostr") ?? "";
                if (!echostr) {
                    res.writeHead(400).end("missing echostr");
                    return;
                }
                if (!verifyMsgSignature(this.callbackToken, timestamp, nonce, echostr, msgSig)) {
                    res.writeHead(403).end("signature");
                    return;
                }
                const plain = decryptWxMessage(this.encodingAesKey, echostr, this.corpId);
                res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
                res.end(plain);
                return;
            }
            if (req.method === "POST") {
                const body = await readBody(req);
                const msgSig = q.get("msg_signature") ?? "";
                const timestamp = q.get("timestamp") ?? "";
                const nonce = q.get("nonce") ?? "";
                const encryptNode = extractEncryptFromXml(body);
                if (!encryptNode) {
                    res.writeHead(400).end("no Encrypt");
                    return;
                }
                if (!verifyMsgSignature(this.callbackToken, timestamp, nonce, encryptNode, msgSig)) {
                    res.writeHead(403).end("signature");
                    return;
                }
                const innerXml = decryptWxMessage(this.encodingAesKey, encryptNode, this.corpId);
                res.writeHead(200, { "Content-Type": "text/plain" });
                res.end("success");
                void this.dispatchInboundXml(innerXml);
                return;
            }
            res.writeHead(405).end();
        }
        catch (e) {
            logCaughtError("adapters/channel/wecom-callback/WeComCallbackChannel.WeComCallbackChannel.onHttp:198", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            try {
                res.writeHead(500).end("error");
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/wecom-callback/WeComCallbackChannel.WeComCallbackChannel.onHttp:202", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* ignore */
            }
        }
    }
    async dispatchInboundXml(xml) {
        const msgType = xmlTag(xml, "MsgType") ?? "text";
        const from = xmlTag(xml, "FromUserName") ?? "";
        if (!from)
            return;
        if (msgType !== "text")
            return;
        const text = xmlTag(xml, "Content") ?? "";
        if (!text.trim())
            return;
        const chatId = from;
        if (this.elicitation.hasPending(chatId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(chatId, text, this.gateway);
                if (confirmation)
                    await this.sendReply(chatId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/wecom-callback/WeComCallbackChannel.WeComCallbackChannel.dispatchInboundXml:220", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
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
                logCaughtError("adapters/channel/wecom-callback/WeComCallbackChannel.WeComCallbackChannel.dispatchInboundXml:246", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(chatId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(chatId)) {
            this.logger?.info?.(`wecom_callback: chat ${chatId} already active, skipping`);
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
                channelKey: "wecom_callback",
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
                const fragment = renderWeComCallbackEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/wecom-callback/WeComCallbackChannel.WeComCallbackChannel.processMessage:296", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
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
        try {
            const token = await this.getAccessToken();
            const url = `${QYAPI}/message/send?access_token=${encodeURIComponent(token)}`;
            const body = {
                touser: chatId,
                msgtype: "text",
                agentid: Number(this.agentId),
                text: { content: text.slice(0, MAX_MESSAGE_LENGTH) },
            };
            const res = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(60_000),
            });
            const raw = (await res.json().catch((caughtError) => { logCaughtError("adapters/channel/wecom-callback/WeComCallbackChannel.WeComCallbackChannel.sendReply.raw:326", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ({}); }));
            const errcode = raw.errcode;
            if (!res.ok || (errcode != null && errcode !== 0)) {
                const err = raw.errmsg ?? res.statusText;
                this.logger?.error?.(`wecom_callback: sendReply failed (errcode=${errcode}): ${err}`);
                if (errcode === 40014 || errcode === 42001) {
                    this.accessToken = null;
                }
                return false;
            }
            return true;
        }
        catch (e) {
            logCaughtError("adapters/channel/wecom-callback/WeComCallbackChannel.WeComCallbackChannel.sendReply:337", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return false;
        }
    }
    async getAccessToken() {
        const now = Date.now();
        if (this.accessToken && now < this.accessTokenExpires)
            return this.accessToken;
        const url = `${QYAPI}/gettoken?corpid=${encodeURIComponent(this.corpId)}&corpsecret=${encodeURIComponent(this.corpSecret)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
        const data = (await res.json());
        if (!res.ok || (data.errcode != null && data.errcode !== 0)) {
            throw new Error(data.errmsg ?? `gettoken failed (${res.status})`);
        }
        if (!data.access_token)
            throw new Error("gettoken: no access_token");
        this.accessToken = data.access_token;
        const sec = typeof data.expires_in === "number" ? data.expires_in : 7200;
        this.accessTokenExpires = Date.now() + Math.min(sec * 1000 - 60_000, TOKEN_TTL_MS);
        return this.accessToken;
    }
}
