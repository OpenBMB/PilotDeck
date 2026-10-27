import { logCaughtError } from "../../../composition/catchLogging.js";
import { join } from "node:path";
import { resolvePilotHome } from "../../../pilot/index.js";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { MatrixSessionMapper } from "./MatrixSessionMapper.js";
import { renderMatrixEvent } from "./matrix-render.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
let MatrixSdk;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    MatrixSdk = require("matrix-bot-sdk");
}
catch (caughtError) {
    logCaughtError("adapters/channel/matrix/MatrixChannel.callback:16", caughtError, "debug", {});
    // matrix-bot-sdk not installed — start() will warn
}
const MAX_MESSAGE_LENGTH = 4000;
export class MatrixChannel {
    channelKey = "matrix";
    mapper;
    accessToken;
    homeserver;
    userIdOption;
    storagePath;
    gateway;
    logger;
    client = null;
    userId = null;
    activeChats = new Set();
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new MatrixSessionMapper();
        this.accessToken = options.accessToken ?? process.env.MATRIX_ACCESS_TOKEN;
        this.homeserver = (options.homeserver ?? process.env.MATRIX_HOMESERVER ?? "").replace(/\/$/, "") || undefined;
        this.userIdOption = options.userId ?? process.env.MATRIX_USER_ID;
        const pilotHome = options.pilotHome ?? resolvePilotHome(process.env);
        this.storagePath = options.storagePath ?? join(pilotHome, "matrix-bot-storage.json");
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        if (!MatrixSdk) {
            this.logger?.error?.("matrix: matrix-bot-sdk not installed; run `npm install matrix-bot-sdk`");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        if (!this.homeserver) {
            this.logger?.error?.("matrix: homeserver not set (MATRIX_HOMESERVER)");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        if (!this.accessToken) {
            this.logger?.error?.("matrix: access token not set (MATRIX_ACCESS_TOKEN)");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        const { MatrixClient, SimpleFsStorageProvider } = MatrixSdk;
        try {
            const storage = new SimpleFsStorageProvider(this.storagePath);
            this.client = new MatrixClient(this.homeserver, this.accessToken, storage);
            try {
                this.userId = (await this.client.getUserId()) ?? this.userIdOption ?? null;
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/matrix/MatrixChannel.MatrixChannel.start:82", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                this.userId = this.userIdOption ?? null;
            }
            this.client.on("room.invite", async (roomId) => {
                try {
                    await this.client.joinRoom(roomId);
                }
                catch (e) {
                    logCaughtError("adapters/channel/matrix/MatrixChannel.MatrixChannel.start:89", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", {}, this.logger);
                }
            });
            this.client.on("room.message", (roomId, raw) => {
                void this.handleRoomMessage(roomId, raw).catch((e) => {
                    logCaughtError("adapters/channel/matrix/MatrixChannel.MatrixChannel.start:95", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                });
            });
            await this.client.start();
            this.logger?.info?.(`matrix: syncing as ${this.userId ?? "(unknown user)"}`);
        }
        catch (e) {
            logCaughtError("adapters/channel/matrix/MatrixChannel.MatrixChannel.start:102", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        return {
            stop: async (reason) => {
                this.logger?.info?.(`matrix: stopping (${reason ?? "no reason"})`);
                if (this.client) {
                    await this.client.stop();
                    this.client = null;
                }
                this.userId = null;
            },
        };
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
    }
    async handleRoomMessage(roomId, raw) {
        const sender = raw?.sender;
        if (!sender)
            return;
        if (this.userId && sender === this.userId)
            return;
        const content = raw.content ?? {};
        const relates = content["m.relates_to"] ?? {};
        if (relates["rel_type"] === "m.replace")
            return;
        const msgtype = content.msgtype || "m.text";
        if (msgtype !== "m.text")
            return;
        if (content.msgtype === "m.notice")
            return;
        const text = String(content.body ?? "").trim();
        if (!text)
            return;
        if (this.elicitation.hasPending(roomId) && this.gateway) {
            try {
                const confirmation = await this.elicitation.answer(roomId, text, this.gateway);
                if (confirmation)
                    await this.sendReply(roomId, confirmation);
            }
            catch (e) {
                logCaughtError("adapters/channel/matrix/MatrixChannel.MatrixChannel.handleRoomMessage:143", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            }
            return;
        }
        if (this.permissions.hasPending(roomId) && this.gateway) {
            let answerToken;
            try {
                const answer = await this.permissions.answerWithState(roomId, text, this.gateway);
                answerToken = answer?.answerToken;
                if (answer?.text) {
                    const confirmationDelivered = await this.sendReply(roomId, answer.text);
                    if (!confirmationDelivered) {
                        this.permissions.releaseAnswer(roomId, answer.answerToken);
                        return;
                    }
                    if (!answer.canAdvance && !answer.retryPrompt)
                        return;
                    const nextPrompt = this.permissions.takeNextPrompt(roomId, answer.answerToken);
                    if (nextPrompt) {
                        const nextPromptRequestId = this.permissions.getPromptRequestId(roomId, answer.answerToken);
                        const delivered = await this.sendReply(roomId, nextPrompt);
                        this.permissions.confirmNextPrompt(roomId, delivered, nextPromptRequestId, answer.answerToken);
                    }
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/matrix/MatrixChannel.MatrixChannel.handleRoomMessage:169", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (answerToken !== undefined)
                    this.permissions.releaseAnswer(roomId, answerToken);
            }
            return;
        }
        if (this.activeChats.has(roomId)) {
            this.logger?.info?.(`matrix: room ${roomId} already active, skipping`);
            return;
        }
        const mapped = this.mapper.resolve({ chatId: roomId, text });
        if (mapped.command === "new" && !mapped.message) {
            await this.sendReply(roomId, "已创建新会话。");
            return;
        }
        if (!mapped.message)
            return;
        this.activeChats.add(roomId);
        try {
            await this.processMessage(roomId, mapped.sessionKey, mapped.message);
        }
        finally {
            this.activeChats.delete(roomId);
        }
    }
    async processMessage(roomId, sessionKey, message) {
        if (!this.gateway)
            return;
        let replyText = "";
        try {
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "matrix",
                message,
            })) {
                if (event.type === "elicitation_request") {
                    const questionText = this.elicitation.capture(roomId, sessionKey, event);
                    await this.sendReply(roomId, questionText);
                    continue;
                }
                if (event.type === "permission_request") {
                    const questionText = this.permissions.capture(roomId, sessionKey, event);
                    if (questionText)
                        this.permissions.confirmInitialPrompt(roomId, await this.sendReply(roomId, questionText), event.requestId);
                    continue;
                }
                const fragment = renderMatrixEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/matrix/MatrixChannel.MatrixChannel.processMessage:219", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
            replyText = "处理消息时发生错误，请重试。";
        }
        this.elicitation.clear(roomId);
        this.permissions.clearAfterTurn(roomId);
        const finalText = replyText.trim();
        if (finalText) {
            await this.sendReply(roomId, finalText);
        }
    }
    async sendReply(roomId, text) {
        if (!this.client)
            return false;
        const chunks = chunkText(text, MAX_MESSAGE_LENGTH);
        let ok = true;
        for (const chunk of chunks) {
            try {
                await this.client.sendMessage(roomId, {
                    msgtype: "m.text",
                    body: chunk,
                });
            }
            catch (e) {
                logCaughtError("adapters/channel/matrix/MatrixChannel.MatrixChannel.sendReply:243", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                ok = false;
            }
        }
        return ok;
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
