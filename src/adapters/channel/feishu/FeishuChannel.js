import { logCaughtError } from "../../../composition/catchLogging.js";
import { createDecipheriv, createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { executeChannelCommand } from "../protocol/ChannelCommandRegistry.js";
import { guessMimeTypeFromName, ImAttachmentDelivery } from "../protocol/ImAttachmentDelivery.js";
import { ImAttachmentStore } from "../protocol/ImAttachmentStore.js";
import { ImChatSessionState } from "../protocol/ImChatSessionState.js";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
import { ImLiveReplyController, } from "../protocol/ImLiveReplyController.js";
import { FeishuSessionMapper } from "./FeishuSessionMapper.js";
import { createVisibleErrorStatusDetail } from "../../../status/agentStatus.js";
let Lark = null;
let larkLoadAttempted = false;
async function loadLarkSdk() {
    if (Lark || larkLoadAttempted)
        return Lark;
    larkLoadAttempted = true;
    try {
        const mod = await import("@larksuiteoapi/node-sdk");
        Lark = mod.default ?? mod;
    }
    catch (caughtError) {
        logCaughtError("adapters/channel/feishu/FeishuChannel.loadLarkSdk:33", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        Lark = null;
    }
    return Lark;
}
const TENANT_TOKEN_PATH = "/open-apis/auth/v3/tenant_access_token/internal";
const SEND_MESSAGE_PATH = "/open-apis/im/v1/messages?receive_id_type=chat_id";
const FEISHU_IMAGE_UPLOAD_PATH = "/open-apis/im/v1/images";
const FEISHU_FILE_UPLOAD_PATH = "/open-apis/im/v1/files";
const FEISHU_MESSAGE_RESOURCE_PATH = "/open-apis/im/v1/messages";
const REACTION_PATH = "/open-apis/im/v1/messages";
const UPDATE_MESSAGE_PATH = "/open-apis/im/v1/messages";
const PROCESSING_EMOJI = "OnIt";
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;
const SEEN_EVENTS_MAX = 2000;
const MAX_TEXT_MESSAGE_LENGTH = 4000;
const DEFAULT_LIVE_REPLY_CURSOR = " ▉";
const FEISHU_MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;
const FEISHU_ATTACHMENT_FETCH_TIMEOUT_MS = 60_000;
const FEISHU_MAX_PENDING_TURNS_PER_CHAT = 20;
const FEISHU_MULTI_ATTACHMENT_BATCH_MS = 250;
export class FeishuChannel {
    channelKey = "feishu";
    mapper;
    explicitSend;
    liveReplyOptions;
    onStateChange;
    appId;
    appSecret;
    encryptKey;
    verifyToken;
    connectionMode;
    domainName;
    permissionMode;
    gateway;
    logger;
    sessionSearch;
    pilotHome;
    tokenCache;
    tokenInflight;
    seenEvents = new Set();
    activeChats = new Set();
    chatState = new ImChatSessionState({ maxPendingTurns: FEISHU_MAX_PENDING_TURNS_PER_CHAT });
    inboundBatches = new Map();
    permissionAnsweringChats = new Set();
    permissionAnsweringTokens = new Map();
    nextPermissionAnsweringToken = 1;
    elicitation = new ImElicitationHelper();
    permissions = new ImPermissionHelper();
    attachmentStore = new ImAttachmentStore({
        rootDir: join(homedir(), ".pilotdeck", "im-attachments"),
        channelKey: "feishu",
        maxBytes: FEISHU_MAX_ATTACHMENT_BYTES,
        fetchTimeoutMs: FEISHU_ATTACHMENT_FETCH_TIMEOUT_MS,
    });
    wsClient = null;
    streamStop;
    running = false;
    lifecycleGeneration = 0;
    turnCleanups = new Set();
    preparationCalls = new Set();
    preparationRetirement = Promise.resolve();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new FeishuSessionMapper();
        this.explicitSend = options.send;
        this.liveReplyOptions = options.liveReplyOptions;
        this.appId = options.appId ?? "";
        this.appSecret = options.appSecret ?? "";
        this.encryptKey = options.encryptKey;
        this.verifyToken = options.verifyToken;
        this.connectionMode = options.connectionMode ?? "stream";
        this.domainName = options.domainName ?? "feishu";
        this.permissionMode = options.permissionMode;
        this.onStateChange = options.onStateChange;
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        this.sessionSearch = deps.sessionSearch;
        this.pilotHome = deps.pilotHome;
        const cfg = deps.config?.adapters?.feishu;
        if (cfg) {
            this.appId = this.appId || cfg.appId || "";
            this.appSecret = this.appSecret || cfg.appSecret || "";
            this.encryptKey = this.encryptKey ?? cfg.encryptKey;
            this.verifyToken = this.verifyToken ?? cfg.verifyToken;
            this.permissionMode = this.permissionMode ?? cfg.permissionMode;
        }
        if (!this.explicitSend && (!this.appId || !this.appSecret)) {
            this.logger?.warn?.("feishu: appId/appSecret not configured; outbound replies will not be sent. " +
                "Configure adapters.feishu.appId/appSecret in pilotdeck.yaml.");
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        const generation = ++this.lifecycleGeneration;
        const retiredStreamStop = this.streamStop;
        const retiredCleanups = [...this.turnCleanups];
        const retiredPreparations = [...this.preparationCalls];
        const preparationRetirement = this.preparationRetirement = Promise.all([
            this.preparationRetirement, ...retiredPreparations,
            ...retiredCleanups.map(cleanup => Promise.resolve().then(cleanup)),
        ]).then(() => undefined);
        const preparationCalls = this.preparationCalls = new Set();
        const turnCleanups = this.turnCleanups = new Set();
        this.clearPendingBatches();
        this.activeChats.clear();
        this.chatState = new ImChatSessionState({ maxPendingTurns: FEISHU_MAX_PENDING_TURNS_PER_CHAT });
        this.elicitation = new ImElicitationHelper();
        this.permissions = new ImPermissionHelper();
        this.permissionAnsweringChats.clear();
        this.permissionAnsweringTokens.clear();
        this.running = false;
        try {
            await preparationRetirement;
            await retiredStreamStop?.();
        }
        catch (error) {
            if (generation === this.lifecycleGeneration)
                this.running = false;
            throw error;
        }
        if (generation === this.lifecycleGeneration)
            this.running = true;
        let readinessReason = "Feishu webhook handler is ready; platform callback configuration remains external.";
        if (this.connectionMode === "stream") {
            const ok = await this.startStreamMode(generation);
            readinessReason = ok ? "Feishu stream connected." : "Feishu stream unavailable; webhook-only fallback is ready.";
            if (!ok) {
                this.logger?.warn?.("feishu: stream mode failed to start; falling back to webhook-only " +
                    "(set adapters.feishu.connectionMode: webhook in pilotdeck.yaml to silence this).");
            }
        }
        else {
            this.logger?.info?.(`feishu: ready in webhook mode (appId=${maskAppId(this.appId)}); waiting for POST /feishu/webhook`);
        }
        let stopping;
        return {
            readiness: generation === this.lifecycleGeneration
                ? { state: "ready", reason: readinessReason }
                : { state: "failed", reason: "Feishu startup was replaced by a newer generation." },
            stop: (reason) => {
                if (stopping)
                    return stopping;
                if (generation !== this.lifecycleGeneration)
                    return stopping = Promise.resolve();
                this.running = false;
                this.lifecycleGeneration++;
                this.clearPendingBatches();
                const wsClient = this.wsClient;
                const streamStop = this.streamStop;
                this.wsClient = null;
                this.logger?.info?.(`feishu: stopping (${reason ?? "no reason"})`);
                stopping = Promise.resolve().then(async () => {
                    await Promise.all([preparationRetirement, ...preparationCalls, ...[...turnCleanups].map(cleanup => cleanup())]);
                    if (streamStop)
                        await streamStop();
                    else if (wsClient && typeof wsClient.stop === "function") {
                        try {
                            await wsClient.stop();
                        }
                        catch (caughtError) {
                            logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.start:230", caughtError, "warn");
                            throw caughtError;
                        }
                    }
                });
                return stopping;
            },
        };
    }
    clearPendingBatches() {
        for (const batch of this.inboundBatches.values()) {
            if (batch.timer)
                clearTimeout(batch.timer);
            batch.messages.length = 0;
        }
        this.inboundBatches.clear();
    }
    apiUrl(path) {
        return `${this.domainName === "lark" ? "https://open.larksuite.com" : "https://open.feishu.cn"}${path}`;
    }
    async startStreamMode(generation) {
        const sdk = await loadLarkSdk();
        if (!this.running || generation !== this.lifecycleGeneration)
            return false;
        if (!sdk) {
            this.logger?.error?.("feishu: @larksuiteoapi/node-sdk failed to load; run `npm install @larksuiteoapi/node-sdk` " +
                "or set adapters.feishu.connectionMode: webhook");
            return false;
        }
        let stop;
        try {
            const dispatcher = new sdk.EventDispatcher({}).register({
                "im.message.receive_v1": (data) => {
                    if (!this.running || generation !== this.lifecycleGeneration)
                        return;
                    this.logger?.info?.("feishu: ★ im.message.receive_v1 fired");
                    void this.handleStreamEvent(data).catch((e) => {
                        logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.startStreamMode.dispatcher:251", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                    });
                },
            });
            const domain = this.domainName === "lark"
                ? sdk.Domain?.Lark ?? "https://open.larksuite.com"
                : sdk.Domain?.Feishu ?? "https://open.feishu.cn";
            const client = new sdk.WSClient({
                appId: this.appId,
                appSecret: this.appSecret,
                domain,
                loggerLevel: sdk.LoggerLevel?.info ?? 2,
            });
            this.wsClient = client;
            const started = Promise.resolve().then(() => client.start({ eventDispatcher: dispatcher }));
            let stopping;
            stop = () => stopping ??= Promise.resolve().then(async () => {
                await started.catch(() => undefined);
                await client.stop?.();
                if (this.wsClient === client)
                    this.wsClient = null;
                if (this.streamStop === stop)
                    this.streamStop = undefined;
            });
            this.streamStop = stop;
            await started;
            if (!this.running || generation !== this.lifecycleGeneration) {
                await stop();
                return false;
            }
            this.logger?.info?.(`feishu: stream mode connected (appId=${maskAppId(this.appId)})`);
            return true;
        }
        catch (e) {
            logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.startStreamMode:272", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            try {
                await stop?.();
            }
            catch (cleanupError) {
                if (generation === this.lifecycleGeneration)
                    this.running = false;
                throw new AggregateError([e, cleanupError], "Feishu stream startup and rollback failed");
            }
            return false;
        }
    }
    async handleStreamEvent(data) {
        if (!this.running)
            return;
        if (!isFeishuRecord(data))
            return;
        const raw = data;
        const message = (raw.message ?? raw.event?.message);
        if (!isFeishuRecord(message))
            return;
        if (!isSupportedFeishuInboundType(message.message_type))
            return;
        const chatId = message.chat_id;
        if (typeof chatId !== "string" || !chatId || typeof message.content !== "string")
            return;
        if (message.message_id !== undefined && typeof message.message_id !== "string")
            return;
        const text = extractFeishuMessageText(message.message_type, message.content);
        const messageId = message.message_id;
        const eventId = messageId ?? `stream:${chatId}:${Date.now()}`;
        if (this.seenEvents.has(eventId))
            return;
        this.rememberEvent(eventId);
        this.enqueueInboundMessage({
            chatId,
            text,
            eventId,
            messageId,
            messageType: message.message_type,
            content: message.content,
        });
    }
    async handleWebhook(request, response, body) {
        if (!this.gateway || !this.running) {
            respondJson(response, 503, { error: "feishu_not_started" });
            return true;
        }
        const parsed = this.parseInbound(body);
        if (parsed.kind === "url_verification") {
            respondJson(response, 200, { challenge: parsed.challenge });
            return true;
        }
        if (parsed.kind === "ignore") {
            respondJson(response, 200, { ok: true });
            return true;
        }
        if (this.seenEvents.has(parsed.eventId)) {
            respondJson(response, 200, { ok: true, deduped: true });
            return true;
        }
        this.rememberEvent(parsed.eventId);
        respondJson(response, 200, { ok: true });
        this.enqueueInboundMessage(parsed);
        return true;
    }
    enqueueInboundMessage(input) {
        if (!this.running)
            return;
        if (this.tryHandlePendingInteraction(input))
            return;
        const batch = this.inboundBatches.get(input.chatId) ?? { messages: [], draining: false };
        batch.messages.push(input);
        if (batch.timer)
            clearTimeout(batch.timer);
        const generation = this.lifecycleGeneration;
        batch.timer = setTimeout(() => {
            if (!this.running || generation !== this.lifecycleGeneration || this.inboundBatches.get(input.chatId) !== batch)
                return;
            batch.timer = undefined;
            void this.drainInboundBatch(input.chatId).catch((error) => {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.enqueueInboundMessage:343", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "error", () => ({ messageId: input?.messageId }), this.logger);
            });
        }, shouldBatchFeishuMessage(input) ? FEISHU_MULTI_ATTACHMENT_BATCH_MS : 0);
        batch.timer.unref?.();
        this.inboundBatches.set(input.chatId, batch);
    }
    tryHandlePendingInteraction(input) {
        if (!this.gateway)
            return false;
        if (this.elicitation.hasPending(input.chatId)) {
            void this.answerPendingElicitation(input.chatId, input.text).catch((e) => {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.tryHandlePendingInteraction:354", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", () => ({ messageId: input?.messageId }), this.logger);
            });
            return true;
        }
        if (this.permissions.hasPending(input.chatId) || this.permissionAnsweringChats.has(input.chatId)) {
            if (this.permissionAnsweringChats.has(input.chatId))
                return true;
            const answeringToken = this.nextPermissionAnsweringToken++;
            this.permissionAnsweringChats.add(input.chatId);
            this.permissionAnsweringTokens.set(input.chatId, answeringToken);
            void this.answerPendingPermission(input.chatId, input.text)
                .catch((e) => {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.tryHandlePendingInteraction:364", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", () => ({ messageId: input?.messageId }), this.logger);
            })
                .finally(() => {
                if (this.permissionAnsweringTokens.get(input.chatId) !== answeringToken)
                    return;
                this.permissionAnsweringTokens.delete(input.chatId);
                this.permissionAnsweringChats.delete(input.chatId);
            });
            return true;
        }
        return false;
    }
    async answerPendingElicitation(chatId, text) {
        if (!this.gateway || !this.running)
            return;
        const finish = this.beginPreparation();
        try {
            const generation = this.lifecycleGeneration;
            const confirmation = await this.elicitation.answer(chatId, text, this.gateway);
            if (confirmation && this.running && generation === this.lifecycleGeneration)
                await this.send({ chatId, text: confirmation });
        }
        finally {
            finish();
        }
    }
    async answerPendingPermission(chatId, text) {
        if (!this.gateway || !this.running)
            return;
        const finish = this.beginPreparation();
        try {
            const generation = this.lifecycleGeneration;
            const permissions = this.permissions;
            const isCurrent = () => this.running && generation === this.lifecycleGeneration;
            let answerToken;
            try {
                const answer = await permissions.answerWithState(chatId, text, this.gateway);
                if (!isCurrent())
                    return;
                answerToken = answer?.answerToken;
                if (answer?.text) {
                    const confirmationDelivered = await this.send({ chatId, text: answer.text });
                    if (!isCurrent())
                        return;
                    if (!confirmationDelivered) {
                        permissions.releaseAnswer(chatId, answer.answerToken);
                        return;
                    }
                    if (!answer.canAdvance && !answer.retryPrompt)
                        return;
                    const nextPrompt = permissions.takeNextPrompt(chatId, answer.answerToken);
                    if (nextPrompt) {
                        const nextPromptRequestId = permissions.getPromptRequestId(chatId, answer.answerToken);
                        const delivered = await this.send({ chatId, text: nextPrompt });
                        if (isCurrent())
                            permissions.confirmNextPrompt(chatId, delivered, nextPromptRequestId, answer.answerToken);
                    }
                }
            }
            catch (error) {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.answerPendingPermission:405", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
                if (answerToken !== undefined)
                    permissions.releaseAnswer(chatId, answerToken);
                throw error;
            }
        }
        finally {
            finish();
        }
    }
    async drainInboundBatch(chatId) {
        const generation = this.lifecycleGeneration;
        const batch = this.inboundBatches.get(chatId);
        if (!this.running || !batch || batch.draining)
            return;
        batch.draining = true;
        try {
            while (this.running && generation === this.lifecycleGeneration && batch.messages.length > 0) {
                const messages = batch.messages.splice(0);
                const grouped = groupFeishuInboundMessages(messages);
                for (const group of grouped) {
                    if (!this.running || generation !== this.lifecycleGeneration)
                        break;
                    await this.processInboundMessages(group);
                }
            }
        }
        finally {
            batch.draining = false;
            if (this.inboundBatches.get(chatId) !== batch) {
                // A retired drain must not remove or republish a replacement batch.
            }
            else if (batch.messages.length === 0) {
                this.inboundBatches.delete(chatId);
            }
            else {
                this.inboundBatches.set(chatId, batch);
                void this.drainInboundBatch(chatId).catch((error) => {
                    logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.drainInboundBatch:429", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                });
            }
        }
    }
    async processInboundMessages(inputs) {
        if (!this.gateway || !this.running)
            return;
        const gateway = this.gateway;
        const generation = this.lifecycleGeneration;
        const isCurrent = () => this.running && generation === this.lifecycleGeneration;
        const first = inputs[0];
        if (!first)
            return;
        const finish = this.beginPreparation();
        try {
            const chatId = first.chatId;
            const prepared = await Promise.allSettled(inputs.map((input) => this.extractIncomingAttachments(input, isCurrent)));
            const failures = prepared.flatMap(result => result.status === "rejected" ? [result.reason] : []);
            if (failures.length === 1)
                throw failures[0];
            if (failures.length > 1)
                throw new AggregateError(failures, "Feishu attachment preparation failed.", { cause: failures[0] });
            const attachmentResults = prepared.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
            if (!this.running || generation !== this.lifecycleGeneration)
                return;
            const attachments = attachmentResults.flatMap((result) => result.attachments);
            const diagnostics = attachmentResults.flatMap((result) => result.diagnostics);
            const text = mergeTextAndDiagnostics(inputs.map((input) => input.text).filter(Boolean).join("\n"), diagnostics);
            const messageText = text.trim() || (attachments.length > 0 ? "请查看我发送的附件。" : "");
            if (!messageText.trim() && attachments.length === 0)
                return;
            if (this.elicitation.hasPending(chatId)) {
                try {
                    await this.answerPendingElicitation(chatId, messageText);
                }
                catch (e) {
                    logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.processInboundMessages:451", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                }
                return;
            }
            if (this.permissions.hasPending(chatId)) {
                try {
                    await this.answerPendingPermission(chatId, messageText);
                }
                catch (e) {
                    logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.processInboundMessages:460", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                }
                return;
            }
            const previousSessionKey = this.mapper.getSession(chatId);
            const mapped = this.mapper.resolve({ chatId, text: messageText });
            if (mapped.command === "new") {
                this.onStateChange?.(this.mapper.snapshot());
                const activeRun = this.chatState.activeRun(chatId);
                this.resetChatInteractionState(chatId);
                await gateway.abortTurn({
                    sessionKey: activeRun?.sessionKey ?? previousSessionKey,
                    ...(activeRun?.runId ? { runId: activeRun.runId } : {}),
                }).catch((error) => {
                    logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.processInboundMessages:473", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, this.logger);
                });
                if (!isCurrent())
                    return;
                if (!mapped.message) {
                    await this.send({ chatId, text: "已创建新会话。" });
                    return;
                }
            }
            // Delegate system-level commands (e.g. /projects, /update, /status) to
            // the centralized registry — no need to handle them individually here.
            if (messageText.trim().startsWith("/")) {
                const handled = await executeChannelCommand(messageText, {
                    gateway,
                    chatId,
                    channelKey: "feishu",
                    reply: async (msg) => { if (isCurrent())
                        await this.send({ chatId, text: msg }); },
                    bindProject: (projectKey) => { if (isCurrent()) {
                        this.mapper.bindProject(chatId, projectKey);
                        this.onStateChange?.(this.mapper.snapshot());
                    } },
                    getProject: () => this.mapper.getProject(chatId),
                    resetSession: () => { if (isCurrent()) {
                        this.mapper.resolve({ chatId, text: "/new" });
                        this.onStateChange?.(this.mapper.snapshot());
                    } },
                    sessionSearch: this.sessionSearch,
                    pilotHome: this.pilotHome,
                    logger: this.logger,
                });
                if (handled || !isCurrent())
                    return;
            }
            if (!mapped.message)
                return;
            if (this.activeChats.has(chatId)) {
                this.chatState.queueTurn(chatId, {
                    sessionKey: mapped.sessionKey,
                    message: mapped.message,
                    projectKey: mapped.projectKey,
                    attachments,
                    messageId: first.messageId,
                    generation: this.chatState.generation(chatId),
                });
                this.logger?.info?.(`feishu: chat ${chatId} already active, queued message`);
                return;
            }
            // Business Gateway turn settlement is separate from message preparation.
            finish();
            await this.runQueuedTurns(chatId, {
                sessionKey: mapped.sessionKey,
                message: mapped.message,
                projectKey: mapped.projectKey,
                attachments,
                messageId: first.messageId,
                generation: this.chatState.generation(chatId),
            });
        }
        finally {
            finish();
        }
    }
    beginPreparation() {
        const calls = this.preparationCalls;
        let resolve;
        const settled = new Promise(done => { resolve = done; });
        calls.add(settled);
        return () => { calls.delete(settled); resolve(); };
    }
    async withOutbound(operation, isAdmitted = () => true) {
        if (!this.running || !isAdmitted())
            return false;
        const generation = this.lifecycleGeneration;
        const finish = this.beginPreparation();
        try {
            return await operation(() => this.running && generation === this.lifecycleGeneration && isAdmitted());
        }
        finally {
            finish();
        }
    }
    resetChatInteractionState(chatId) {
        this.chatState.resetForNewSession(chatId);
        this.elicitation.clear(chatId);
        this.permissionAnsweringTokens.delete(chatId);
        this.permissionAnsweringChats.delete(chatId);
        this.permissions.clear(chatId);
        const batch = this.inboundBatches.get(chatId);
        if (batch?.timer)
            clearTimeout(batch.timer);
        this.inboundBatches.delete(chatId);
    }
    async runQueuedTurns(chatId, firstTurn) {
        const generation = this.lifecycleGeneration;
        const chatState = this.chatState;
        this.activeChats.add(chatId);
        try {
            let nextTurn = firstTurn;
            while (nextTurn && this.running && generation === this.lifecycleGeneration) {
                await this.processTurn(chatId, nextTurn);
                if (!this.running || generation !== this.lifecycleGeneration)
                    break;
                nextTurn = chatState.shiftTurn(chatId);
            }
        }
        finally {
            if (generation === this.lifecycleGeneration)
                this.activeChats.delete(chatId);
        }
    }
    async processTurn(chatId, turn) {
        const gateway = this.gateway;
        const generation = this.lifecycleGeneration;
        const chatState = this.chatState;
        const turnCleanups = this.turnCleanups;
        if (!gateway)
            return;
        const isCurrentTurn = () => this.running && generation === this.lifecycleGeneration && chatState.isCurrent(chatId, turn.generation);
        if (!isCurrentTurn())
            return;
        const reaction = Promise.resolve().then(() => isCurrentTurn() && turn.messageId ? this.addReaction(turn.messageId, isCurrentTurn) : undefined);
        let removingReaction;
        const cleanupReaction = () => removingReaction ??= reaction.then(async (reactionId) => {
            if (reactionId && turn.messageId)
                await this.removeReaction(turn.messageId, reactionId);
        });
        turnCleanups.add(cleanupReaction);
        try {
            await reaction;
            if (!isCurrentTurn())
                return;
            let activeRunId;
            let watchdogSettled = false;
            const liveReply = new ImLiveReplyController({
                ...this.liveReplyOptions,
                transport: this.createLiveReplyTransport(chatId, isCurrentTurn),
                onTransportError: (error, phase) => {
                    this.logger?.warn?.(`feishu: live reply ${phase} failed: ${error}`);
                },
            });
            const turnTimeoutMs = this.liveReplyOptions?.turnTimeoutMs ?? 600_000;
            const watchdog = turnTimeoutMs > 0
                ? setTimeout(() => {
                    if (watchdogSettled || !isCurrentTurn())
                        return;
                    watchdogSettled = true;
                    this.logger?.warn?.(`feishu: live reply timed out for chat ${chatId}`);
                    void liveReply.markTimedOut().catch((error) => {
                        logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.processTurn.watchdog:573", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, this.logger);
                    });
                    void gateway.abortTurn({ sessionKey: turn.sessionKey, ...(activeRunId ? { runId: activeRunId } : {}), reason: "system:timeout" })
                        .catch((error) => {
                        logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.processTurn.watchdog:576", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, this.logger);
                    });
                }, turnTimeoutMs)
                : undefined;
            watchdog?.unref?.();
            let clearing;
            const cleanup = () => {
                watchdogSettled = true;
                if (watchdog)
                    clearTimeout(watchdog);
                return clearing ??= liveReply.clear();
            };
            turnCleanups.add(cleanup);
            try {
                for await (const event of gateway.submitTurn({
                    sessionKey: turn.sessionKey,
                    channelKey: "feishu",
                    message: turn.message,
                    ...(turn.attachments.length > 0 ? { attachments: turn.attachments } : {}),
                    allowPlanModeTools: false,
                    ...(this.permissionMode ? { mode: this.permissionMode, basePermissionMode: this.permissionMode } : {}),
                    timeoutMs: turnTimeoutMs,
                    ...(turn.projectKey ? { projectKey: turn.projectKey } : {}),
                })) {
                    if (!isCurrentTurn())
                        break;
                    if (event.type === "turn_started") {
                        activeRunId = event.runId;
                        chatState.setActiveRun(chatId, { sessionKey: turn.sessionKey, runId: activeRunId, generation: turn.generation });
                    }
                    if (event.type === "elicitation_request") {
                        const questionText = this.elicitation.capture(chatId, turn.sessionKey, event);
                        await liveReply.pauseActivity();
                        if (isCurrentTurn())
                            await this.send({ chatId, text: questionText });
                        continue;
                    }
                    if (event.type === "permission_request") {
                        const questionText = this.permissions.capture(chatId, turn.sessionKey, event);
                        await liveReply.pauseActivity();
                        if (questionText && isCurrentTurn()) {
                            const delivered = await this.send({ chatId, text: questionText });
                            if (isCurrentTurn())
                                this.permissions.confirmInitialPrompt(chatId, delivered, event.requestId);
                        }
                        continue;
                    }
                    if (event.type === "error" && event.code === "agent_aborted") {
                        await liveReply.markAborted();
                        continue;
                    }
                    if (event.type === "error" && event.code === "turn_timeout") {
                        await liveReply.markTimedOut();
                        continue;
                    }
                    if (event.type === "assistant_attachment") {
                        await liveReply.flushFinal();
                        if (isCurrentTurn())
                            await this.sendAttachment(chatId, event.attachment, isCurrentTurn);
                        continue;
                    }
                    await liveReply.handleEvent(event);
                }
            }
            catch (e) {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.processTurn:626", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                if (isCurrentTurn())
                    await liveReply.handleEvent({
                        type: "agent_status",
                        event: "channel_submit_failed",
                        detail: createVisibleErrorStatusDetail({
                            message: "Failed to process this message. Please retry.",
                            code: "channel_submit_failed",
                            userHint: "PilotDeck failed before this IM turn could finish. Retry the message; if it repeats, check the channel and gateway logs.",
                            scope: "channel",
                            source: "im_channel",
                            detail: {
                                channel: "feishu",
                            },
                        }),
                    });
            }
            finally {
                watchdogSettled = true;
                if (watchdog)
                    clearTimeout(watchdog);
                if (!isCurrentTurn())
                    await cleanup();
            }
            try {
                if (isCurrentTurn()) {
                    this.elicitation.clear(chatId);
                    this.permissions.clearAfterTurn(chatId);
                    await liveReply.flushFinal();
                }
            }
            finally {
                turnCleanups.delete(cleanup);
            }
        }
        finally {
            try {
                await cleanupReaction();
            }
            finally {
                turnCleanups.delete(cleanupReaction);
            }
            const activeRun = chatState.activeRun(chatId);
            if (activeRun?.generation === turn.generation) {
                chatState.clearActiveRun(chatId);
            }
        }
    }
    async deliverCronResult(delivery) {
        return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendTextMessage({ chatId, text }));
    }
    createLiveReplyTransport(chatId, isCurrent = () => true) {
        const liveCursor = this.liveReplyOptions?.cursor ?? DEFAULT_LIVE_REPLY_CURSOR;
        let liveHandle;
        return {
            maxMessageLength: MAX_TEXT_MESSAGE_LENGTH,
            send: async (text) => {
                if (!isCurrent())
                    return false;
                const result = await this.sendLiveMessage({ chatId, text }, {
                    isFinal: !text.endsWith(liveCursor),
                    activityKind: this.liveActivityKindFromText(text),
                }, isCurrent);
                if (result === false)
                    return false;
                liveHandle = result ? { messageId: result.messageId, livePost: result.livePost } : undefined;
                return liveHandle;
            },
            edit: async (handle, text) => {
                if (!isCurrent())
                    return false;
                liveHandle = handle;
                return this.editLiveMessage(handle, text, {
                    isFinal: !text.endsWith(liveCursor),
                    activityKind: this.liveActivityKindFromText(text),
                }, isCurrent);
            },
        };
    }
    async send(message) {
        return (await this.sendTextMessage(message)) !== false;
    }
    async sendAttachment(chatId, attachment, isAdmitted = () => true) {
        return this.withOutbound(async (isCurrent) => {
            await Promise.resolve();
            if (!isCurrent())
                return false;
            return new ImAttachmentDelivery({
                maxBytes: FEISHU_MAX_ATTACHMENT_BYTES,
                logger: this.logger,
                sendTextFallback: async (text) => { if (isCurrent())
                    await this.sendTextMessage({ chatId, text }, isCurrent); },
                sendPrepared: async (prepared) => {
                    if (!isCurrent())
                        throw new Error("Feishu attachment delivery retired before upload");
                    await this.uploadAndSendFeishuAttachment(chatId, prepared, isCurrent);
                },
            }).send(attachment);
        }, isAdmitted);
    }
    async uploadAndSendFeishuAttachment(chatId, prepared, isCurrent = () => true) {
        if (!this.appId || !this.appSecret)
            throw new Error("feishu app credentials missing");
        if (prepared.fileType === "image") {
            const imageKey = await this.uploadFeishuImage(prepared, isCurrent);
            if (!isCurrent())
                return;
            const delivered = await this.sendRawMessage(chatId, "image", { image_key: imageKey }, isCurrent);
            if (delivered === false)
                throw new Error("Feishu image message delivery failed");
            return;
        }
        const fileKey = await this.uploadFeishuFile(prepared, isCurrent);
        if (!isCurrent())
            return;
        const delivered = await this.sendRawMessage(chatId, "file", { file_key: fileKey }, isCurrent);
        if (delivered === false)
            throw new Error("Feishu file message delivery failed");
    }
    async uploadFeishuImage(prepared, isCurrent = () => true) {
        const token = await this.getTenantAccessToken();
        if (!isCurrent())
            throw new Error("Feishu image upload retired before request");
        const form = new FormData();
        form.set("image_type", "message");
        form.set("image", new Blob([new Uint8Array(prepared.buffer)], { type: prepared.mimeType ?? "application/octet-stream" }), prepared.name);
        const res = await fetch(this.apiUrl(FEISHU_IMAGE_UPLOAD_PATH), {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
            body: form,
        });
        const json = (await res.json().catch((caughtError) => { logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.uploadFeishuImage.json:727", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ({}); }));
        if (!res.ok || json.code !== 0 || !json.data?.image_key) {
            if (json.code === 99991663 || json.code === 99991664)
                this.tokenCache = undefined;
            throw new Error(`feishu image upload failed code=${json.code} msg=${json.msg}`);
        }
        return json.data.image_key;
    }
    async uploadFeishuFile(prepared, isCurrent = () => true) {
        const token = await this.getTenantAccessToken();
        if (!isCurrent())
            throw new Error("Feishu file upload retired before request");
        const form = new FormData();
        form.set("file_type", inferFeishuFileType(prepared.name, prepared.mimeType));
        form.set("file_name", prepared.name);
        form.set("file", new Blob([new Uint8Array(prepared.buffer)], { type: prepared.mimeType ?? "application/octet-stream" }), prepared.name);
        const res = await fetch(this.apiUrl(FEISHU_FILE_UPLOAD_PATH), {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
            body: form,
        });
        const json = (await res.json().catch((caughtError) => { logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.uploadFeishuFile.json:746", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ({}); }));
        if (!res.ok || json.code !== 0 || !json.data?.file_key) {
            if (json.code === 99991663 || json.code === 99991664)
                this.tokenCache = undefined;
            throw new Error(`feishu file upload failed code=${json.code} msg=${json.msg}`);
        }
        return json.data.file_key;
    }
    async extractIncomingAttachments(input, isCurrent = () => true) {
        const messageType = input.messageType;
        if (messageType !== "image" && messageType !== "file") {
            if (messageType && !isSupportedFeishuInboundType(messageType)) {
                return { attachments: [], diagnostics: [`[Attachment diagnostics] 飞书 ${messageType} 消息暂不支持附件解析。`] };
            }
            return { attachments: [], diagnostics: [] };
        }
        if (!input.messageId) {
            return { attachments: [], diagnostics: ["[Attachment diagnostics] 飞书附件缺少 message_id，无法下载。"] };
        }
        try {
            const content = parseJsonObject(input.content);
            const token = await this.getTenantAccessToken().catch((error) => {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.extractIncomingAttachments.token:771", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ messageId: input?.messageId }));
                throw new Error(`tenant token unavailable: ${formatError(error)}`);
            });
            if (!isCurrent())
                return { attachments: [], diagnostics: [] };
            if (messageType === "image") {
                const imageKey = readString(content.image_key);
                if (!imageKey)
                    throw new Error("image_key missing");
                const url = `${this.apiUrl(FEISHU_MESSAGE_RESOURCE_PATH)}/${encodeURIComponent(input.messageId)}/resources/${encodeURIComponent(imageKey)}?type=image`;
                const attachment = await this.attachmentStore.saveFromUrl({
                    url,
                    chatId: input.chatId,
                    messageId: input.messageId,
                    type: "image",
                    name: imageKey,
                    metadata: { channelKey: "feishu", chatId: input.chatId, messageId: input.messageId, imageKey },
                    headers: { Authorization: `Bearer ${token}` },
                });
                return { attachments: [attachment], diagnostics: [] };
            }
            const fileKey = readString(content.file_key);
            if (!fileKey)
                throw new Error("file_key missing");
            const name = readString(content.file_name) ?? readString(content.name) ?? fileKey;
            const bytes = readNumber(content.size);
            const url = `${this.apiUrl(FEISHU_MESSAGE_RESOURCE_PATH)}/${encodeURIComponent(input.messageId)}/resources/${encodeURIComponent(fileKey)}?type=file`;
            const attachment = await this.attachmentStore.saveFromUrl({
                url,
                chatId: input.chatId,
                messageId: input.messageId,
                type: "file",
                name,
                bytes,
                mimeType: guessMimeTypeFromName(name),
                metadata: { channelKey: "feishu", chatId: input.chatId, messageId: input.messageId, fileKey },
                headers: { Authorization: `Bearer ${token}` },
            });
            return { attachments: [attachment], diagnostics: [] };
        }
        catch (error) {
            logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.extractIncomingAttachments:807", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ messageId: input?.messageId }), this.logger);
            return { attachments: [], diagnostics: [`[Attachment diagnostics] 飞书附件下载失败：${formatError(error)}`] };
        }
    }
    async sendLiveMessage(message, options, isAdmitted = () => true) {
        return this.withOutbound(async (isCurrent) => {
            const messageId = await this.sendPostMessage(message.chatId, message.text, options, isCurrent);
            if (messageId !== false)
                return { messageId, livePost: true };
            if (!isCurrent())
                return false;
            const fallbackMessageId = await this.sendTextMessage(message, isCurrent);
            if (fallbackMessageId === false || fallbackMessageId === undefined)
                return fallbackMessageId;
            return { messageId: fallbackMessageId, livePost: false };
        }, isAdmitted);
    }
    async sendTextMessage(message, isAdmitted = () => true) {
        return this.withOutbound(async (isCurrent) => {
            if (this.explicitSend) {
                try {
                    await this.explicitSend(message);
                    return undefined;
                }
                catch (error) {
                    logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.sendTextMessage:829", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                    return false;
                }
            }
            return this.sendRawMessage(message.chatId, "text", { text: message.text }, isCurrent);
        }, isAdmitted);
    }
    async sendRawMessage(chatId, msgType, content, isCurrent = () => true) {
        if (!this.appId || !this.appSecret) {
            this.logger?.warn?.("feishu: cannot send — appId/appSecret missing");
            return false;
        }
        try {
            const token = await this.getTenantAccessToken();
            if (!isCurrent())
                return false;
            const res = await fetch(this.apiUrl(SEND_MESSAGE_PATH), {
                method: "POST",
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    receive_id: chatId,
                    msg_type: msgType,
                    content: JSON.stringify(content),
                }),
            });
            const json = (await res.json().catch((caughtError) => { logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.sendRawMessage.json:857", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ({}); }));
            if (!res.ok || (json.code !== undefined && json.code !== 0)) {
                if (json.code === 99991663 || json.code === 99991664) {
                    this.tokenCache = undefined;
                }
                this.logger?.error?.(`feishu: send ${msgType} failed code=${json.code} msg=${json.msg}`);
                return false;
            }
            return json.data?.message_id;
        }
        catch (e) {
            logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.sendRawMessage:870", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
        }
        return false;
    }
    async editLiveMessage(handle, text, options, isAdmitted = () => true) {
        return this.withOutbound(async (isCurrent) => {
            if (!handle.messageId || !this.appId || !this.appSecret)
                return false;
            if (!handle.livePost)
                return this.editTextMessage(handle.messageId, text, isCurrent);
            const ok = await this.editPostMessage(handle.messageId, text, options, isCurrent);
            if (ok !== false)
                return true;
            if (!isCurrent())
                return false;
            handle.livePost = false;
            return this.editTextMessage(handle.messageId, text, isCurrent);
        }, isAdmitted);
    }
    async editTextMessage(messageId, text, isAdmitted = () => true) {
        return this.withOutbound(async (isCurrent) => {
            if (!messageId || !this.appId || !this.appSecret)
                return false;
            try {
                const token = await this.getTenantAccessToken();
                if (!isCurrent())
                    return false;
                const res = await fetch(`${this.apiUrl(UPDATE_MESSAGE_PATH)}/${encodeURIComponent(messageId)}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json; charset=utf-8",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        msg_type: "text",
                        content: JSON.stringify({ text }),
                    }),
                });
                const json = (await res.json().catch((caughtError) => { logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.editTextMessage.json:906", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { messageId: messageId }); return ({}); }));
                if (!res.ok || (json.code !== undefined && json.code !== 0)) {
                    if (json.code === 99991663 || json.code === 99991664) {
                        this.tokenCache = undefined;
                    }
                    this.logger?.warn?.(`feishu: update message failed code=${json.code} msg=${json.msg}`);
                    return false;
                }
                return true;
            }
            catch (e) {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.editTextMessage:915", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", { messageId: messageId }, this.logger);
                return false;
            }
        }, isAdmitted);
    }
    async sendPostMessage(chatId, text, options, isAdmitted = () => true) {
        return this.withOutbound(async (isCurrent) => {
            if (!this.appId || !this.appSecret)
                return false;
            try {
                const token = await this.getTenantAccessToken();
                if (!isCurrent())
                    return false;
                const res = await fetch(this.apiUrl(SEND_MESSAGE_PATH), {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json; charset=utf-8",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        receive_id: chatId,
                        msg_type: "post",
                        content: JSON.stringify(renderFeishuLivePost(text, options)),
                    }),
                });
                const json = (await res.json().catch((caughtError) => { logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.sendPostMessage.json:942", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ({}); }));
                if (!res.ok || (json.code !== undefined && json.code !== 0)) {
                    if (json.code === 99991663 || json.code === 99991664) {
                        this.tokenCache = undefined;
                    }
                    this.logger?.warn?.(`feishu: send post failed code=${json.code} msg=${json.msg}`);
                    return false;
                }
                return json.data?.message_id ?? false;
            }
            catch (e) {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.sendPostMessage:955", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", {}, this.logger);
                return false;
            }
        }, isAdmitted);
    }
    async editPostMessage(messageId, text, options, isAdmitted = () => true) {
        return this.withOutbound(async (isCurrent) => {
            if (!messageId || !this.appId || !this.appSecret)
                return false;
            try {
                const token = await this.getTenantAccessToken();
                if (!isCurrent())
                    return false;
                const res = await fetch(`${this.apiUrl(UPDATE_MESSAGE_PATH)}/${encodeURIComponent(messageId)}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json; charset=utf-8",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        msg_type: "post",
                        content: JSON.stringify(renderFeishuLivePost(text, options)),
                    }),
                });
                const json = (await res.json().catch((caughtError) => { logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.editPostMessage.json:981", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { messageId: messageId }); return ({}); }));
                if (!res.ok || (json.code !== undefined && json.code !== 0)) {
                    if (json.code === 99991663 || json.code === 99991664) {
                        this.tokenCache = undefined;
                    }
                    this.logger?.warn?.(`feishu: update post failed code=${json.code} msg=${json.msg}`);
                    return false;
                }
                return true;
            }
            catch (e) {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.editPostMessage:990", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", { messageId: messageId }, this.logger);
                return false;
            }
        }, isAdmitted);
    }
    liveActivityKindFromText(text) {
        if (text.includes("正在执行工具"))
            return "tool";
        if (text.includes("正在处理子任务"))
            return "subagent";
        return "thinking";
    }
    async addReaction(messageId, isCurrent = () => true) {
        if (!this.appId || !this.appSecret)
            return undefined;
        try {
            const token = await this.getTenantAccessToken();
            if (!isCurrent())
                return undefined;
            const res = await fetch(`${this.apiUrl(REACTION_PATH)}/${messageId}/reactions`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ reaction_type: { emoji_type: PROCESSING_EMOJI } }),
            });
            const json = (await res.json().catch((caughtError) => { logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.addReaction.json:1014", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { messageId: messageId }); return ({}); }));
            if (json.code === 0 && json.data?.reaction_id) {
                return json.data.reaction_id;
            }
            this.logger?.info?.(`feishu: addReaction non-zero code=${json.code}`);
        }
        catch (e) {
            logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.addReaction:1022", e, "info", { messageId: messageId }, this.logger);
        }
        return undefined;
    }
    async removeReaction(messageId, reactionId) {
        if (!this.appId || !this.appSecret)
            return;
        try {
            const token = await this.getTenantAccessToken();
            await fetch(`${this.apiUrl(REACTION_PATH)}/${messageId}/reactions/${reactionId}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            });
        }
        catch (e) {
            logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.removeReaction:1036", e, "info", { messageId: messageId }, this.logger);
        }
    }
    async getTenantAccessToken() {
        const now = Date.now();
        if (this.tokenCache && this.tokenCache.expiresAt - TOKEN_REFRESH_BUFFER_MS > now) {
            return this.tokenCache.value;
        }
        if (this.tokenInflight)
            return this.tokenInflight;
        this.tokenInflight = (async () => {
            try {
                const res = await fetch(this.apiUrl(TENANT_TOKEN_PATH), {
                    method: "POST",
                    headers: { "Content-Type": "application/json; charset=utf-8" },
                    body: JSON.stringify({ app_id: this.appId, app_secret: this.appSecret }),
                });
                const json = (await res.json());
                if (json.code !== 0 || !json.tenant_access_token) {
                    throw new Error(`tenant_access_token failed: code=${json.code} msg=${json.msg}`);
                }
                const expireSec = typeof json.expire === "number" ? json.expire : 7200;
                this.tokenCache = {
                    value: json.tenant_access_token,
                    expiresAt: Date.now() + expireSec * 1000,
                };
                return this.tokenCache.value;
            }
            finally {
                this.tokenInflight = undefined;
            }
        })();
        return this.tokenInflight;
    }
    parseInbound(body) {
        let raw;
        try {
            raw = JSON.parse(body);
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.parseInbound:1077", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            return { kind: "ignore" };
        }
        if (!isFeishuRecord(raw))
            return { kind: "ignore" };
        if (typeof raw.encrypt === "string" && this.encryptKey) {
            try {
                const decrypted = decryptFeishuPayload(raw.encrypt, this.encryptKey);
                raw = JSON.parse(decrypted);
            }
            catch (e) {
                logCaughtError("adapters/channel/feishu/FeishuChannel.FeishuChannel.parseInbound:1085", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
                return { kind: "ignore" };
            }
        }
        if (!isFeishuRecord(raw))
            return { kind: "ignore" };
        if (this.verifyToken) {
            const token = raw.token ?? (isFeishuRecord(raw.header) ? raw.header.token : undefined);
            if (token !== this.verifyToken) {
                this.logger?.warn?.("feishu: verifyToken mismatch — ignoring event");
                return { kind: "ignore" };
            }
        }
        if (raw.type === "url_verification" && typeof raw.challenge === "string") {
            return { kind: "url_verification", challenge: raw.challenge };
        }
        const direct = parseDirectShape(raw);
        if (direct)
            return direct;
        const v2 = parseV2Event(raw);
        if (v2)
            return v2;
        const v1 = parseV1Event(raw);
        if (v1)
            return v1;
        return { kind: "ignore" };
    }
    rememberEvent(eventId) {
        this.seenEvents.add(eventId);
        if (this.seenEvents.size > SEEN_EVENTS_MAX) {
            const first = this.seenEvents.values().next().value;
            if (first)
                this.seenEvents.delete(first);
        }
    }
}
function isFeishuRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
function parseDirectShape(raw) {
    if (typeof raw.chatId === "string" && typeof raw.text === "string") {
        return {
            kind: "message",
            eventId: typeof raw.eventId === "string" ? raw.eventId : `direct:${raw.chatId}:${Date.now()}`,
            chatId: raw.chatId,
            text: raw.text,
            messageType: "text",
        };
    }
    return undefined;
}
function parseV2Event(raw) {
    const header = raw.header;
    const event = raw.event;
    if (typeof header?.event_id !== "string" || !header.event_id || !isFeishuRecord(event?.message))
        return undefined;
    if (header.event_type !== "im.message.receive_v1")
        return { kind: "ignore" };
    if (!isSupportedFeishuInboundType(event.message.message_type))
        return { kind: "ignore" };
    const chatId = event.message.chat_id;
    const content = event.message.content;
    if (typeof chatId !== "string" || !chatId || typeof content !== "string")
        return undefined;
    if (event.message.message_id !== undefined && typeof event.message.message_id !== "string")
        return undefined;
    const text = extractFeishuMessageText(event.message.message_type, content);
    return {
        kind: "message",
        eventId: header.event_id,
        chatId,
        text,
        messageId: event.message.message_id,
        messageType: event.message.message_type,
        content,
    };
}
function parseV1Event(raw) {
    const event = raw.event;
    if (typeof event?.chat_id !== "string" || !event.chat_id || typeof event.text !== "string")
        return undefined;
    if (raw.uuid !== undefined && typeof raw.uuid !== "string")
        return undefined;
    if (event.uuid !== undefined && typeof event.uuid !== "string")
        return undefined;
    const eventId = raw.uuid ?? event.uuid ?? `v1:${event.chat_id}:${Date.now()}`;
    return { kind: "message", eventId, chatId: event.chat_id, text: event.text, messageType: "text" };
}
function isSupportedFeishuInboundType(messageType) {
    return messageType === "text" || messageType === "image" || messageType === "file";
}
function shouldBatchFeishuMessage(input) {
    return input.messageType === "image" || input.messageType === "file";
}
function groupFeishuInboundMessages(messages) {
    const groups = [];
    let attachmentGroup = [];
    for (const message of messages) {
        if (shouldBatchFeishuMessage(message)) {
            attachmentGroup.push(message);
            continue;
        }
        if (attachmentGroup.length > 0) {
            groups.push(attachmentGroup);
            attachmentGroup = [];
        }
        groups.push([message]);
    }
    if (attachmentGroup.length > 0)
        groups.push(attachmentGroup);
    return groups;
}
function extractFeishuMessageText(messageType, content) {
    if (messageType !== "text")
        return "";
    try {
        const parsed = JSON.parse(content);
        return parsed.text ?? "";
    }
    catch (caughtError) {
        logCaughtError("adapters/channel/feishu/FeishuChannel.extractFeishuMessageText:1206", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        return content;
    }
}
function mergeTextAndDiagnostics(text, diagnostics) {
    if (diagnostics.length === 0)
        return text;
    return [text.trim(), ...diagnostics].filter(Boolean).join("\n\n");
}
function parseJsonObject(content) {
    if (!content)
        return {};
    try {
        const parsed = JSON.parse(content);
        return parsed && typeof parsed === "object" ? parsed : {};
    }
    catch (caughtError) {
        logCaughtError("adapters/channel/feishu/FeishuChannel.parseJsonObject:1221", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        return {};
    }
}
function readString(value) {
    return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}
function readNumber(value) {
    if (typeof value === "number" && Number.isFinite(value))
        return value;
    if (typeof value === "string" && value.trim()) {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : undefined;
    }
    return undefined;
}
function inferFeishuFileType(name, mimeType) {
    const lower = name.toLowerCase();
    if (mimeType === "application/pdf" || lower.endsWith(".pdf"))
        return "pdf";
    if (lower.endsWith(".doc") || lower.endsWith(".docx"))
        return "doc";
    if (lower.endsWith(".xls") || lower.endsWith(".xlsx"))
        return "xls";
    if (lower.endsWith(".ppt") || lower.endsWith(".pptx"))
        return "ppt";
    return "stream";
}
function formatError(error) {
    if (error instanceof Error)
        return `${error.name}: ${error.message}`;
    return String(error);
}
function renderFeishuLivePost(text, options) {
    const content = normalizeLivePostText(text, options);
    return {
        zh_cn: {
            content: [[{ tag: "text", text: content }]],
        },
    };
}
function normalizeLivePostText(text, options) {
    const stripped = text.replace(/\s*▉\s*$/u, "").trim();
    const body = stripped || (options.isFinal ? "处理完成，但没有可见回复。" : livePostActivityLabel(options.activityKind ?? "thinking"));
    if (body.length <= MAX_TEXT_MESSAGE_LENGTH)
        return body;
    return `${body.slice(0, Math.max(0, MAX_TEXT_MESSAGE_LENGTH - 12)).trimEnd()}\n…（已截断）`;
}
function livePostActivityLabel(kind) {
    switch (kind) {
        case "tool":
            return "正在执行工具…";
        case "subagent":
            return "正在处理子任务…";
        case "thinking":
        default:
            return "正在思考…";
    }
}
function decryptFeishuPayload(encrypted, key) {
    const aesKey = createHash("sha256").update(key, "utf8").digest();
    const buf = Buffer.from(encrypted, "base64");
    const iv = buf.subarray(0, 16);
    const cipherText = buf.subarray(16);
    const decipher = createDecipheriv("aes-256-cbc", aesKey, iv);
    decipher.setAutoPadding(true);
    const decoded = Buffer.concat([decipher.update(cipherText), decipher.final()]);
    return decoded.toString("utf8");
}
function maskAppId(id) {
    if (id.length <= 8)
        return id;
    return `${id.slice(0, 4)}…${id.slice(-4)}`;
}
function respondJson(response, status, body) {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
}
