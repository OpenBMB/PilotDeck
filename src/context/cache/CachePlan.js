import { createHash } from "node:crypto";
export const RECENT_MESSAGE_BREAKPOINT_COUNT = 3;
/** Select the final non-system messages for the Anthropic recent-message layout. */
export function selectRecentMessageBreakpoints(messages) {
    return messages
        .map((message, index) => ({ message, index }))
        .filter(({ message }) => message.role !== "system")
        .slice(-RECENT_MESSAGE_BREAKPOINT_COUNT)
        .map(({ index }) => index);
}
/** Stable, non-cryptographic serialization for cache-plan identity. */
export function stableSerialize(value) {
    if (value === null || typeof value !== "object")
        return JSON.stringify(value);
    if (Array.isArray(value))
        return `[${value.map(stableSerialize).join(",")}]`;
    const record = value;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key])}`).join(",")}}`;
}
/**
 * Keep the cache plan compact even when recent messages contain base64 media.
 * The serialized value is used only as hash input and is never retained.
 */
function fingerprintFor(value) {
    return createHash("sha256").update(stableSerialize(value), "utf8").digest("hex");
}
export function buildCachePlan(input, generation) {
    if (!input.enabled)
        return undefined;
    const messages = selectRecentMessageBreakpoints(input.messages);
    const stableTools = [...input.tools].sort((left, right) => {
        const byName = left.name.localeCompare(right.name);
        return byName !== 0 ? byName : stableSerialize(left).localeCompare(stableSerialize(right));
    });
    return {
        provider: input.provider,
        model: input.model,
        system: Boolean(input.systemPrompt),
        tools: false,
        messages,
        fingerprint: fingerprintFor({
            provider: input.provider ?? "",
            model: input.model ?? "",
            system: input.systemPrompt ?? "",
            tools: stableTools,
            messages: messages.map((index) => input.messages[index]),
        }),
        generation,
    };
}
