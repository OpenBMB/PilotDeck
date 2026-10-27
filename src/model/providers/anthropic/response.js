import { normalizeAnthropicFinishReason } from "../../response/normalizeFinishReason.js";
import { normalizeAnthropicUsage } from "../../response/normalizeUsage.js";
export function parseAnthropicResponse(raw) {
    const response = asRecord(raw);
    const content = Array.isArray(response.content)
        ? response.content.flatMap(toCanonicalContentBlock)
        : [];
    return {
        role: "assistant",
        content,
        usage: normalizeAnthropicUsage(response.usage),
        finishReason: normalizeAnthropicFinishReason(response.stop_reason),
        raw,
    };
}
function toCanonicalContentBlock(block) {
    const record = asRecord(block);
    switch (record.type) {
        case "text":
            return [{ type: "text", text: readString(record.text) ?? "" }];
        case "thinking": {
            const thinking = {
                type: "thinking",
                text: readString(record.thinking) ?? readString(record.text) ?? "",
            };
            const signature = readString(record.signature);
            if (signature) {
                thinking.signature = signature;
            }
            return [thinking];
        }
        case "tool_use":
            return [
                {
                    type: "tool_call",
                    id: readString(record.id) ?? "",
                    name: readString(record.name) ?? "",
                    input: record.input,
                    raw: block,
                },
            ];
        default:
            return [];
    }
}
function asRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? value
        : {};
}
function readString(value) {
    return typeof value === "string" ? value : undefined;
}
