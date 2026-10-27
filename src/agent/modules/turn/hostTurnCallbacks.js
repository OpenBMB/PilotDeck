export function createHostTurnCallbacks(callModule, binding, methods, uuid = () => Math.random().toString(36).slice(2)) {
    const supported = new Set(methods);
    const invoke = async (operation, payload = {}) => {
        const response = await callModule({
            ...binding,
            requestId: `turn-${operation}-${uuid()}`,
            module: "turn",
            payload: { operation, ...payload },
        });
        if (!response.ok) {
            const failure = new Error(String(response.error?.message ?? response.code ?? `Turn module ${operation} failed.`));
            failure.code = response.code;
            throw failure;
        }
        return response.payload ?? {};
    };
    return Object.freeze({
        steer: {
            ...(supported.has("persist_steer") ? {
                commitSteerMessage: async (itemId, message) => {
                    const payload = await invoke("persist_steer", { itemId, message });
                    if (!isCanonicalMessage(payload.message))
                        throw invalidResponse("Turn persist response must contain message.");
                    const receipt = payload.receipt;
                    return { message: payload.message, receipt: receipt ?? { receiptId: `legacy-steer:${itemId}`,
                            operationId: `legacy-steer:${itemId}`, owner: "host.steer", confirmation: "confirmation-only", entries: [] } };
                },
                persistSteerMessage: async (itemId, message) => {
                    const payload = await invoke("persist_steer", { itemId, message });
                    if (!isCanonicalMessage(payload.message))
                        throw invalidResponse("Turn persist response must contain message.");
                    return payload.message;
                },
            } : {}),
            ...(supported.has("drain_steer") ? {
                drainSteerMessages: async () => steerMessages((await invoke("drain_steer")).messages),
            } : {}),
            ...(supported.has("drain_or_close_steer") ? {
                drainOrCloseSteerMailbox: async () => {
                    const payload = await invoke("drain_or_close_steer");
                    if (typeof payload.closed !== "boolean")
                        throw invalidResponse("Turn drain response must contain closed.");
                    return { messages: steerMessages(payload.messages), closed: payload.closed };
                },
            } : {}),
        },
        persistence: {
            ...(supported.has("commit_compaction") ? {
                commitCompaction: async (input, operationId) => {
                    const payload = await invoke("commit_compaction", { ...input, commitOperationId: operationId });
                    const receipt = payload.receipt;
                    if (!receipt || receipt.operationId !== operationId || typeof receipt.receiptId !== "string")
                        throw invalidResponse("Invalid compaction receipt");
                    return receipt;
                },
            } : {}),
            ...(supported.has("persist_message") ? {
                commitMessage: async (message, operationId) => {
                    const payload = await invoke("persist_message", { message, commitOperationId: operationId });
                    const receipt = payload.receipt;
                    if (!receipt || receipt.operationId !== operationId || typeof receipt.receiptId !== "string")
                        throw invalidResponse("Invalid commit receipt");
                    return receipt;
                },
            } : {}),
            ...(supported.has("persist_compaction") ? {
                onCompactPersisted: async (input) => {
                    await invoke("persist_compaction", { boundary: input.boundary, messages: input.messages });
                },
            } : {}),
        },
    });
}
function steerMessages(value) {
    if (!Array.isArray(value))
        throw invalidResponse("Turn steer response must contain messages.");
    return value.map((item) => {
        if (!isRecord(item) || typeof item.itemId !== "string" || !isCanonicalMessage(item.message)) {
            throw invalidResponse("Turn steer response contains an invalid message.");
        }
        if (item.allowedReadFiles !== undefined && (!Array.isArray(item.allowedReadFiles) || item.allowedReadFiles.some((path) => typeof path !== "string"))) {
            throw invalidResponse("Turn steer response contains invalid allowedReadFiles.");
        }
        return item;
    });
}
function isCanonicalMessage(value) {
    return isRecord(value)
        && (value.role === "user" || value.role === "assistant")
        && Array.isArray(value.content);
}
function invalidResponse(message) {
    return Object.assign(new Error(message), { code: "INVALID_TURN_RESPONSE" });
}
function isRecord(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
