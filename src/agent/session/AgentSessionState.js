import { cloneMessages } from "../../model/index.js";
export function createInitialAgentSessionState(sessionId) {
    return {
        sessionId,
        messages: [],
        usage: {},
        permissionDenials: [],
        status: "idle",
        abortController: new AbortController(),
    };
}
export function snapshotAgentSessionState(state) {
    return {
        ...state,
        messages: cloneMessages(state.messages),
        usage: { ...state.usage },
        permissionDenials: state.permissionDenials.map((denial) => ({ ...denial })),
    };
}
export function cloneSessionStateForRuntimeReload(state) {
    return {
        ...snapshotAgentSessionState(state),
        status: "idle",
        currentTurnId: undefined,
        abortController: new AbortController(),
    };
}
export function mergeSessionUsage(first, second) {
    return {
        inputTokens: add(first.inputTokens, second.inputTokens),
        outputTokens: add(first.outputTokens, second.outputTokens),
        cacheReadTokens: add(first.cacheReadTokens, second.cacheReadTokens),
        cacheWriteTokens: add(first.cacheWriteTokens, second.cacheWriteTokens),
        totalTokens: add(first.totalTokens, second.totalTokens),
        nativeCost: add(first.nativeCost, second.nativeCost),
    };
}
export function appendPermissionDenials(first, second) {
    return [...first, ...second.map((denial) => ({ ...denial }))];
}
function add(first, second) {
    if (first === undefined && second === undefined) {
        return undefined;
    }
    return (first ?? 0) + (second ?? 0);
}
