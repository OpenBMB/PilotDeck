import { isDeepStrictEqual } from "node:util";
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** Validate the whole prompt before returning any model-visible input. Never dereference URIs. */
export function projectAcpPrompt(prompt) {
    if (!Array.isArray(prompt)) {
        return { ok: false, issue: { index: -1, source: "prompt", reason: "Expected a content array" } };
    }
    const texts = [];
    for (const [index, block] of prompt.entries()) {
        if (!isRecord(block)) {
            return { ok: false, issue: { index, source: "prompt", reason: "Invalid content block" } };
        }
        if (block.type === "text" && typeof block.text === "string") {
            texts.push(block.text);
        }
        else if (block.type === "resource_link" && typeof block.name === "string" && typeof block.uri === "string"
            && (block.description == null || typeof block.description === "string")) {
            texts.push(`[User resource reference]\nName: ${block.name}\nURI: ${block.uri}`
                + (typeof block.description === "string" ? `\nDescription: ${block.description}` : ""));
        }
        else {
            return { ok: false, issue: { index, source: "prompt", reason: "Unsupported or malformed content block" } };
        }
    }
    return {
        ok: true,
        message: texts.join("\n\n"),
        canonical: { role: "user", content: texts.map(text => ({ type: "text", text })) },
    };
}
function toolContent(text) {
    return [{ type: "content", content: { type: "text", text } }];
}
/** Saved conversation projection only; tool effects and old run notifications are not replayed. */
export function projectAcpHistory(messages) {
    const updates = [];
    for (const message of messages) {
        for (const block of message.content) {
            if (block.type === "text")
                updates.push({ sessionUpdate: message.role === "user" ? "user_message_chunk" : "agent_message_chunk",
                    content: { type: "text", text: block.text } });
            else if (block.type === "thinking" && message.role === "assistant")
                updates.push({ sessionUpdate: "agent_thought_chunk",
                    content: { type: "text", text: block.text } });
        }
    }
    return updates;
}
export function acpToolCallId(runId, toolCallId) {
    return JSON.stringify([runId, toolCallId]);
}
/** Per-prompt delivery cursor, bounded without evicting replay identities. Not business history. */
export function createGatewayContentProjectionState(limits = { maxEvents: 8192, maxChars: 4 * 1024 * 1024 }) {
    if (!Number.isSafeInteger(limits.maxEvents) || limits.maxEvents < 1
        || !Number.isSafeInteger(limits.maxChars) || limits.maxChars < 1)
        throw new Error("Invalid projection limits");
    return {
        limits: { ...limits }, events: 0, chars: 0, exhausted: false,
        streams: new Map(),
        seen: new Map(), anonymousStreams: new Set(), snapshotScopes: new Set(),
    };
}
/**
 * Pure content projection; optional caller-owned cursor supports bounded incremental delivery.
 * The default cursor survives only this batch. Neither mode certifies completeness or drain.
 * Issues mark unsupported/ambiguous facts and must be handled before declaring success.
 */
export function projectGatewayContent(events, state = createGatewayContentProjectionState()) {
    const updates = [];
    const unmappable = [];
    const { streams, seen, anonymousStreams, snapshotScopes } = state;
    for (const [index, event] of events.entries()) {
        const issue = (reason) => { unmappable.push({ index, source: event.type, reason }); };
        if (state.exhausted) {
            issue("Projection capacity exceeded");
            break;
        }
        const chars = JSON.stringify(event).length;
        if (++state.events > state.limits.maxEvents || state.chars + chars > state.limits.maxChars) {
            state.exhausted = true;
            streams.clear();
            seen.clear();
            anonymousStreams.clear();
            snapshotScopes.clear();
            issue("Projection capacity exceeded");
            break;
        }
        state.chars += chars;
        const isReplay = () => {
            if (!event.timeline)
                return false;
            const identity = JSON.stringify([event.runId, event.type, event.timeline.turnId, event.timeline.id, event.timeline.revision]);
            const previous = seen.get(identity);
            if (previous !== undefined) {
                if (!isDeepStrictEqual(previous, event))
                    issue("Conflicting replay for the same timeline identity");
                return true;
            }
            seen.set(identity, structuredClone(event));
            return false;
        };
        if (event.type === "assistant_text_delta" || event.type === "assistant_thinking_delta" || event.type === "assistant_block") {
            if (!event.runId) {
                issue("Missing source runId");
                continue;
            }
            const kind = event.type === "assistant_block" ? event.kind
                : event.type === "assistant_text_delta" ? "text" : "thinking";
            const scope = JSON.stringify([event.runId, kind]);
            if (event.type !== "assistant_block" && !event.blockId)
                anonymousStreams.add(scope);
            const key = event.blockId ? JSON.stringify([event.runId, kind, "block", event.blockId])
                : event.type !== "assistant_block" && event.timeline
                    ? JSON.stringify([event.runId, kind, "timeline", event.timeline.turnId, event.timeline.id]) : undefined;
            if (isReplay())
                continue;
            if (event.type === "assistant_block" && anonymousStreams.has(scope)) {
                issue("Cannot match snapshot to deltas without block identity");
                continue;
            }
            if (!event.blockId && snapshotScopes.has(scope)) {
                issue("Cannot match anonymous delta after snapshot");
                continue;
            }
            if (event.type === "assistant_block")
                snapshotScopes.add(scope);
            if (key) {
                const previous = streams.get(key);
                if (event.type === "assistant_block" && previous) {
                    if (previous.text !== event.text)
                        issue("Snapshot differs from already projected block content");
                    streams.set(key, { text: previous.text, snapshot: true });
                    continue;
                }
                if (previous?.snapshot) {
                    issue("Delta follows an already projected snapshot");
                    continue;
                }
                if (event.type !== "assistant_block" && event.timeline?.offset !== undefined
                    && event.timeline.offset !== (previous?.text.length ?? 0)) {
                    issue("Delta offset gap or overlap");
                    continue;
                }
                streams.set(key, { text: (previous?.text ?? "") + event.text, snapshot: event.type === "assistant_block" });
            }
            else if (event.type === "assistant_block") {
                issue("Missing source blockId");
                continue;
            }
            updates.push({ sessionUpdate: kind === "text" ? "agent_message_chunk" : "agent_thought_chunk",
                content: { type: "text", text: event.text } });
            continue;
        }
        switch (event.type) {
            case "tool_call_started":
            case "tool_progress":
            case "tool_call_finished":
            case "tool_result_detail_available": {
                if (!event.runId || !event.toolCallId) {
                    issue("Missing source runId or toolCallId");
                    break;
                }
                if (isReplay())
                    break;
                const id = acpToolCallId(event.runId, event.toolCallId);
                if (event.type === "tool_call_started") {
                    if (!event.name) {
                        issue("Missing source tool name");
                        break;
                    }
                    updates.push({ sessionUpdate: "tool_call", toolCallId: id, title: event.name, status: "pending",
                        ...(event.argsPreview !== undefined ? { content: toolContent(`[Arguments preview]\n${event.argsPreview}`) } : {}) });
                }
                else if (event.type === "tool_progress") {
                    updates.push({ sessionUpdate: "tool_call_update", toolCallId: id, status: "in_progress", content: toolContent(event.message) });
                }
                else if (event.type === "tool_call_finished") {
                    if (event.images?.length) {
                        issue("Tool media projection is unsupported");
                        break;
                    }
                    updates.push({ sessionUpdate: "tool_call_update", toolCallId: id, status: event.ok ? "completed" : "failed",
                        ...(event.resultPreview !== undefined ? { content: toolContent(`[Result preview]\n${event.resultPreview}`) } : {}) });
                }
                else if (event.fullText !== undefined) {
                    updates.push({ sessionUpdate: "tool_call_update", toolCallId: id, content: toolContent(event.fullText) });
                }
                else {
                    issue("Result path alone is not result content");
                }
                break;
            }
            case "turn_started":
            case "input_accepted":
            case "model_request_started":
            case "model_selection_changed":
            case "assistant_stream_end":
                break;
            default:
                issue("Outside supported content projection; no terminal or usage inference");
        }
    }
    return { updates, unmappable };
}
