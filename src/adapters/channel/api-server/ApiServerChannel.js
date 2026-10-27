import { logCaughtError } from "../../../composition/catchLogging.js";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { ApiServerSessionMapper } from "./ApiServerSessionMapper.js";
import { renderApiServerEvent } from "./api-server-render.js";
import { createAgentStatusHttpErrorBody, isVisibleFailureStatusDetail, } from "../../../status/agentStatus.js";
const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 8642;
const MAX_REQUEST_BYTES = 1_000_000;
const DEFAULT_MODEL_NAME = "pilotdeck-gateway";
const REQUEST_TIMEOUT_MS = 300_000;
const CORS_HEADERS = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS, DELETE",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Hermes-Session-Id",
    "Access-Control-Expose-Headers": "X-Hermes-Session-Id",
};
export class ApiServerChannel {
    channelKey = "api_server";
    mapper;
    host;
    port;
    apiKey;
    modelName;
    corsOrigins;
    gateway;
    logger;
    server = null;
    activeChats = new Set();
    constructor(options = {}) {
        this.mapper = options.mapper ?? new ApiServerSessionMapper();
        this.host = options.host ?? process.env.API_SERVER_HOST ?? DEFAULT_HOST;
        this.port = Number(options.port ?? process.env.API_SERVER_PORT ?? DEFAULT_PORT);
        this.apiKey = options.apiKey ?? process.env.API_SERVER_KEY ?? "";
        this.modelName = options.modelName ?? process.env.API_SERVER_MODEL_NAME ?? DEFAULT_MODEL_NAME;
        this.corsOrigins = parseCorsOrigins(options.corsOrigins ?? process.env.API_SERVER_CORS_ORIGINS ?? "");
    }
    async start(deps) {
        this.gateway = deps.gateway;
        this.logger = deps.logger;
        try {
            this.server = createServer((req, res) => {
                void this.handleRequest(req, res);
            });
            await new Promise((resolve, reject) => {
                this.server.once("error", reject);
                this.server.listen(this.port, this.host, () => {
                    this.server.off("error", reject);
                    resolve();
                });
            });
            this.logger?.info?.(`api-server: listening on http://${this.host}:${this.port}`);
        }
        catch (e) {
            logCaughtError("adapters/channel/api-server/ApiServerChannel.ApiServerChannel.start:73", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
            this.server = null;
            return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
        }
        return {
            stop: async (reason) => {
                this.logger?.info?.(`api-server: stopping (${reason ?? "no reason"})`);
                if (this.server) {
                    await new Promise((resolve) => {
                        this.server.close(() => resolve());
                    });
                    this.server = null;
                }
            },
        };
    }
    getCorsHeaders(origin) {
        if (!origin || this.corsOrigins.length === 0)
            return null;
        if (this.corsOrigins.includes("*")) {
            return { ...CORS_HEADERS, "Access-Control-Allow-Origin": "*" };
        }
        if (this.corsOrigins.includes(origin)) {
            return { ...CORS_HEADERS, "Access-Control-Allow-Origin": origin, Vary: "Origin" };
        }
        return null;
    }
    applyCors(res, cors) {
        if (!cors)
            return;
        for (const [k, v] of Object.entries(cors)) {
            res.setHeader(k, v);
        }
    }
    checkAuth(req) {
        if (!this.apiKey)
            return { ok: true };
        const auth = String(req.headers["authorization"] ?? "");
        if (auth.startsWith("Bearer ")) {
            const token = auth.slice(7).trim();
            try {
                const a = Buffer.from(token);
                const b = Buffer.from(this.apiKey);
                if (a.length === b.length && timingSafeEqual(a, b))
                    return { ok: true };
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/api-server/ApiServerChannel.ApiServerChannel.checkAuth:119", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                // fallthrough
            }
        }
        return {
            ok: false,
            status: 401,
            body: createApiServerErrorBody({
                event: "api_auth_failed",
                message: "Invalid API key",
                code: "invalid_api_key",
                status: 401,
                userHint: "Check the API key and retry.",
            }),
        };
    }
    async handleRequest(req, res) {
        const url = new URL(req.url ?? "/", `http://${req.headers.host ?? `${this.host}:${this.port}`}`);
        const origin = req.headers["origin"] ?? null;
        const cors = this.getCorsHeaders(origin);
        if (req.method === "OPTIONS") {
            this.applyCors(res, cors);
            res.statusCode = 204;
            res.end();
            return;
        }
        this.applyCors(res, cors);
        if (url.pathname === "/health") {
            sendJson(res, 200, { status: "ok", platform: "api-server" });
            return;
        }
        if (url.pathname === "/v1/models") {
            sendJson(res, 200, {
                object: "list",
                data: [
                    {
                        id: this.modelName,
                        object: "model",
                        created: Math.floor(Date.now() / 1000),
                        owned_by: "gateway",
                    },
                ],
            });
            return;
        }
        if (url.pathname === "/v1/chat/completions" && req.method === "POST") {
            const auth = this.checkAuth(req);
            if (!auth.ok) {
                sendJson(res, auth.status, auth.body);
                return;
            }
            await this.handleChatCompletions(req, res);
            return;
        }
        res.statusCode = 404;
        res.end("Not Found");
    }
    async handleChatCompletions(req, res) {
        let bodyText;
        try {
            bodyText = await readRequestBody(req, MAX_REQUEST_BYTES);
        }
        catch (e) {
            logCaughtError("adapters/channel/api-server/ApiServerChannel.ApiServerChannel.handleChatCompletions:188", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", {});
            sendJson(res, 413, createApiServerErrorBody({
                event: "api_request_too_large",
                message: `Request too large or unreadable: ${e}`,
                code: "request_too_large",
                status: 413,
                userHint: "Reduce the request size and retry.",
            }));
            return;
        }
        let parsedBody;
        try {
            parsedBody = JSON.parse(bodyText);
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/api-server/ApiServerChannel.ApiServerChannel.handleChatCompletions:202", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            sendJson(res, 400, createApiServerErrorBody({
                event: "api_invalid_json",
                message: "Invalid JSON",
                code: "invalid_json",
                status: 400,
                userHint: "Send a valid JSON request body.",
            }));
            return;
        }
        if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
            sendJson(res, 400, createApiServerErrorBody({
                event: "api_invalid_request_body",
                message: "Request body must be a JSON object",
                code: "invalid_request_body",
                status: 400,
                userHint: "Send a JSON object containing chat messages.",
            }));
            return;
        }
        const body = parsedBody;
        const messages = body.messages;
        if (!messages || !Array.isArray(messages) || messages.length === 0) {
            sendJson(res, 400, createApiServerErrorBody({
                event: "api_messages_required",
                message: "messages is required",
                code: "messages_required",
                status: 400,
                userHint: "Send at least one chat message.",
            }));
            return;
        }
        const lastMsg = messages[messages.length - 1];
        const userText = normalizeContent(lastMsg?.content);
        if (userText === undefined) {
            sendJson(res, 400, createApiServerErrorBody({
                event: "api_invalid_message_content",
                message: "Message content must contain text strings",
                code: "invalid_message_content",
                status: 400,
                userHint: "Send text content or text parts with string values.",
            }));
            return;
        }
        if (!userText) {
            sendJson(res, 400, createApiServerErrorBody({
                event: "api_empty_message",
                message: "Empty message",
                code: "empty_message",
                status: 400,
                userHint: "Send a non-empty user message.",
            }));
            return;
        }
        const sessionIdHeader = String(req.headers["x-hermes-session-id"] ?? "").trim();
        const chatId = sessionIdHeader || `api-${randomUUID()}`;
        const streaming = body.stream === true;
        if (this.activeChats.has(chatId)) {
            this.logger?.info?.(`api-server: chat ${chatId} already active, rejecting`);
            sendJson(res, 429, createApiServerErrorBody({
                event: "session_busy",
                message: "Session already processing a request",
                code: "session_busy",
                status: 429,
                type: "rate_limit_error",
                scope: "session",
                userHint: "Wait for the current request to finish or start a new session.",
            }));
            return;
        }
        const mapped = this.mapper.resolve({ chatId, text: userText });
        if (mapped.command === "new" && !mapped.message) {
            const ack = "已创建新会话。";
            if (streaming) {
                writeChatCompletionStream(res, this.modelName, ack);
            }
            else {
                sendJson(res, 200, buildChatCompletion(this.modelName, ack));
            }
            return;
        }
        if (!mapped.message) {
            sendJson(res, 400, createApiServerErrorBody({
                event: "api_empty_message",
                message: "Empty message",
                code: "empty_message",
                status: 400,
                userHint: "Send a non-empty user message.",
            }));
            return;
        }
        this.activeChats.add(chatId);
        try {
            if (streaming) {
                await this.streamTurn(res, chatId, mapped.sessionKey, mapped.message);
            }
            else {
                await this.bufferedTurn(res, chatId, mapped.sessionKey, mapped.message);
            }
        }
        finally {
            this.activeChats.delete(chatId);
        }
    }
    async streamTurn(res, chatId, sessionKey, message) {
        if (!this.gateway) {
            sendJson(res, 503, createApiServerErrorBody({
                event: "gateway_unavailable",
                message: "Gateway not ready",
                code: "gateway_unavailable",
                status: 503,
                type: "server_error",
                scope: "preflight",
                userHint: "Start or reconnect the PilotDeck gateway, then retry.",
            }));
            return;
        }
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Hermes-Session-Id", chatId);
        res.statusCode = 200;
        res.flushHeaders?.();
        const timeout = setTimeout(() => {
            this.logger?.warn?.(`api-server: stream timeout for ${chatId}`);
            try {
                res.end();
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/api-server/ApiServerChannel.ApiServerChannel.streamTurn.timeout:312", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey }); /* best effort */
            }
        }, REQUEST_TIMEOUT_MS);
        try {
            let hasVisibleFailureStatus = false;
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "api_server",
                message,
            })) {
                if (event.type === "error" && event.code === "result_unknown") {
                    res.write(`data: ${JSON.stringify({ error: { code: event.code, message: event.message, type: "server_error" } })}\n\n`);
                    return;
                }
                if (isVisibleFailureGatewayEvent(event)) {
                    hasVisibleFailureStatus = true;
                }
                if (event.type === "error" && hasVisibleFailureStatus) {
                    continue;
                }
                const fragment = renderApiServerEvent(event);
                if (fragment != null && fragment.length > 0) {
                    writeStreamChunk(res, this.modelName, fragment);
                }
            }
            writeStreamDone(res, this.modelName);
        }
        catch (e) {
            logCaughtError("adapters/channel/api-server/ApiServerChannel.ApiServerChannel.streamTurn:334", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
            try {
                res.write(`data: ${JSON.stringify(createApiServerErrorBody({
                    event: "channel_submit_failed",
                    message: String(e),
                    code: "channel_submit_failed",
                    status: 500,
                    type: "server_error",
                    scope: "channel",
                    userHint: "PilotDeck failed before this API request could finish. Retry the request; if it repeats, check the API server and gateway logs.",
                }))}\n\n`);
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/api-server/ApiServerChannel.ApiServerChannel.streamTurn:346", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey }); /* best effort */
            }
        }
        finally {
            clearTimeout(timeout);
            try {
                res.end();
            }
            catch (caughtError) {
                logCaughtError("adapters/channel/api-server/ApiServerChannel.ApiServerChannel.streamTurn:349", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey }); /* best effort */
            }
        }
    }
    async bufferedTurn(res, chatId, sessionKey, message) {
        if (!this.gateway) {
            sendJson(res, 503, createApiServerErrorBody({
                event: "gateway_unavailable",
                message: "Gateway not ready",
                code: "gateway_unavailable",
                status: 503,
                type: "server_error",
                scope: "preflight",
                userHint: "Start or reconnect the PilotDeck gateway, then retry.",
            }));
            return;
        }
        let replyText = "";
        const timeout = setTimeout(() => {
            this.logger?.warn?.(`api-server: buffered turn timeout for ${chatId}`);
        }, REQUEST_TIMEOUT_MS);
        try {
            let hasVisibleFailureStatus = false;
            for await (const event of this.gateway.submitTurn({
                sessionKey,
                channelKey: "api_server",
                message,
            })) {
                if (event.type === "error" && event.code === "result_unknown") {
                    clearTimeout(timeout);
                    sendJson(res, 500, { error: { code: event.code, message: event.message, type: "server_error" } });
                    return;
                }
                if (isVisibleFailureGatewayEvent(event)) {
                    hasVisibleFailureStatus = true;
                }
                if (event.type === "error" && hasVisibleFailureStatus) {
                    continue;
                }
                const fragment = renderApiServerEvent(event);
                if (fragment != null)
                    replyText += fragment;
            }
        }
        catch (e) {
            logCaughtError("adapters/channel/api-server/ApiServerChannel.ApiServerChannel.bufferedTurn:388", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);
            clearTimeout(timeout);
            sendJson(res, 500, createApiServerErrorBody({
                event: "channel_submit_failed",
                message: String(e),
                code: "channel_submit_failed",
                status: 500,
                type: "server_error",
                scope: "channel",
                userHint: "PilotDeck failed before this API request could finish. Retry the request; if it repeats, check the API server and gateway logs.",
            }));
            return;
        }
        clearTimeout(timeout);
        res.setHeader("X-Hermes-Session-Id", chatId);
        sendJson(res, 200, buildChatCompletion(this.modelName, replyText.trim()));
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
function sendJson(res, status, body) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(body));
}
function createApiServerErrorBody(input) {
    return createAgentStatusHttpErrorBody({
        ...input,
        scope: input.scope ?? "http",
        source: "api_server",
    });
}
function isVisibleFailureGatewayEvent(event) {
    return event.type === "agent_status" && isVisibleFailureStatusDetail(event.detail);
}
function parseCorsOrigins(value) {
    if (!value)
        return [];
    if (typeof value === "string")
        return value.split(",").map((s) => s.trim()).filter(Boolean);
    if (Array.isArray(value))
        return value.map(String).filter(Boolean);
    return [];
}
function normalizeContent(content) {
    if (!content)
        return "";
    if (typeof content === "string")
        return content;
    if (Array.isArray(content)) {
        const text = [];
        for (const item of content) {
            if (typeof item === "string") {
                if (item)
                    text.push(item);
            }
            else if (item && typeof item === "object") {
                const part = item;
                if (part.type === "text" || part.type === "input_text") {
                    if (part.text == null)
                        continue;
                    if (typeof part.text !== "string")
                        return undefined;
                    if (part.text)
                        text.push(part.text);
                }
            }
        }
        return text.join("\n");
    }
    if (typeof content === "object")
        return undefined;
    return String(content);
}
function buildChatCompletion(model, content) {
    return {
        id: `chatcmpl-${Date.now()}`,
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [
            {
                index: 0,
                message: { role: "assistant", content },
                finish_reason: "stop",
            },
        ],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    };
}
function writeStreamChunk(res, model, content) {
    const chunk = {
        id: `chatcmpl-${Date.now()}`,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [{ index: 0, delta: { content }, finish_reason: null }],
    };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
}
function writeStreamDone(res, model) {
    const doneChunk = {
        id: `chatcmpl-${Date.now()}`,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
    };
    res.write(`data: ${JSON.stringify(doneChunk)}\n\ndata: [DONE]\n\n`);
}
function writeChatCompletionStream(res, model, content) {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.statusCode = 200;
    writeStreamChunk(res, model, content);
    writeStreamDone(res, model);
    res.end();
}
