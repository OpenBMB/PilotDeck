import { snapshotCanonicalModelRequest } from "../../../model/index.js";
export function createHostModelBudgetPort(callModule, binding, methods, uuid = () => Math.random().toString(36).slice(2)) {
    const supported = new Set(methods);
    if (supported.size === 0)
        return undefined;
    const invoke = async (operation, payload, signal) => {
        const response = await callModule({
            ...binding,
            requestId: `budget-${operation}-${uuid()}`,
            module: "budget",
            ...(signal ? { abortSignal: signal } : {}),
            payload: { operation, ...payload },
        });
        if (!response.ok)
            throw moduleFailure(response, `Budget module ${operation} failed.`);
        return response.payload ?? {};
    };
    return Object.freeze({
        ...(supported.has("estimate_request_input") ? {
            estimateRequestInput: async (request) => {
                const payload = await invoke("estimate_request_input", {
                    request: snapshotCanonicalModelRequest(request),
                });
                return nonNegativeFinite(payload.tokens, "Budget input estimate");
            },
        } : {}),
        ...(supported.has("evaluate_request_budget") ? {
            evaluateRequestBudget: async (request, options) => {
                const { signal, ...serializableOptions } = options;
                signal?.throwIfAborted();
                const payload = await invoke("evaluate_request_budget", {
                    request: snapshotCanonicalModelRequest(request),
                    options: serializableOptions,
                }, signal);
                signal?.throwIfAborted();
                return tokenBudgetSnapshot(payload.snapshot);
            },
        } : {}),
        ...(supported.has("estimate_usage_cost") ? {
            estimateUsageCost: async (usage, provider, model) => {
                const payload = await invoke("estimate_usage_cost", { usage, provider, model });
                if (payload.costUsd === null || payload.costUsd === undefined)
                    return undefined;
                return nonNegativeFinite(payload.costUsd, "Budget usage cost");
            },
        } : {}),
    });
}
function tokenBudgetSnapshot(value) {
    if (!isRecord(value))
        throw invalidResponse("Budget evaluation response must contain a snapshot.");
    for (const field of ["tokens", "maxContextTokens", "warningRatio", "blockingRatio", "ratio"]) {
        nonNegativeFinite(value[field], `Budget snapshot ${field}`);
    }
    if (value.state !== "ok" && value.state !== "warning" && value.state !== "blocking") {
        throw invalidResponse("Budget snapshot state is invalid.");
    }
    return value;
}
function nonNegativeFinite(value, label) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        throw invalidResponse(`${label} must be a non-negative finite number.`);
    }
    return value;
}
function moduleFailure(response, fallback) {
    const failure = new Error(String(response.error?.message ?? response.code ?? fallback));
    failure.code = response.code;
    return failure;
}
function invalidResponse(message) {
    return Object.assign(new Error(message), { code: "INVALID_BUDGET_RESPONSE" });
}
function isRecord(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
