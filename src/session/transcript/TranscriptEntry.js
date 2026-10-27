export function validatePublicModelAdmission(value) {
    const record = (item) => !!item && typeof item === "object" && !Array.isArray(item);
    const text = (item) => typeof item === "string" && item.trim().length > 0;
    if (!record(value) || value.version !== 1
        || ![value.profileId, value.projectKey, value.requestId].every(text)
        || (value.operation !== "model_prepare" && value.operation !== "model_stream")
        || Object.keys(value).some(key => !["version", "profileId", "projectKey", "requestId", "operation", "principal"].includes(key))
        || !record(value.principal)
        || ![value.principal.pilotDeckUserId, value.principal.tenantId, value.principal.actorUserId].every(text)
        || (value.principal.agentId !== undefined && !text(value.principal.agentId))
        || Object.keys(value.principal).some(key => !["pilotDeckUserId", "tenantId", "actorUserId", "agentId"].includes(key))) {
        throw new TypeError("Session metadata publicModelAdmission is invalid.");
    }
}
/**
 * Soft caps for sidechain reference fields. The full directive / final report
 * lives in the sidechain transcript; the parent records only a truncated
 * preview so the parent transcript stays bounded.
 */
export const SUBAGENT_PROMPT_PREVIEW_BYTES = 1024;
export const SUBAGENT_SUMMARY_PREVIEW_BYTES = 4 * 1024;
export function truncatePreview(input, byteCap) {
    const total = Buffer.byteLength(input, "utf8");
    if (total <= byteCap)
        return { preview: input, truncated: false };
    // Walk codepoint-by-codepoint so we never cut inside a UTF-8 sequence.
    let bytes = 0;
    let out = "";
    for (const ch of input) {
        const chBytes = Buffer.byteLength(ch, "utf8");
        if (bytes + chBytes > byteCap)
            break;
        bytes += chBytes;
        out += ch;
    }
    return { preview: out, truncated: true };
}
export function classifyDurableMessageEntry(message) {
    if (message.role === "assistant") {
        return "assistant_message";
    }
    if (message.content.some((block) => block.type === "tool_result")) {
        return "tool_result_message";
    }
    return "durable_message";
}
