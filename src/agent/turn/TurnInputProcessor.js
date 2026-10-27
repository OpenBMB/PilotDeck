import { snapshotCandidate } from "../../session/metadata/snapshotCandidate.js";
export class TurnInputProcessor {
    inputAdmission;
    constructor(inputAdmission) {
        this.inputAdmission = inputAdmission;
    }
    accept(input) {
        input = snapshotCandidate(input);
        if (input.type === "text" ? typeof input.text !== "string"
            : input.type !== "blocks" || !Array.isArray(input.content)) {
            throw new TypeError("Invalid agent input.");
        }
        if (input.type === "blocks")
            snapshotInputMessages([{ role: "user", content: input.content }]);
        const processed = this.inputAdmission?.accept(input);
        if (processed) {
            return {
                shouldCallModel: processed.shouldCallModel,
                messages: snapshotInputMessages(processed.messages),
            };
        }
        if (input.type === "text") {
            return {
                shouldCallModel: true,
                messages: [
                    {
                        role: "user",
                        content: [{ type: "text", text: input.text }],
                    },
                ],
            };
        }
        return {
            shouldCallModel: true,
            messages: [
                {
                    role: "user",
                    content: input.content,
                },
            ],
        };
    }
}
export function snapshotInputMessages(messages) {
    const stable = snapshotCandidate(messages);
    if (!Array.isArray(stable) || !stable.every(message => isRecord(message)
        && (message.role === "user" || message.role === "assistant")
        && (message.metadata === undefined || isRecord(message.metadata))
        && Array.isArray(message.content) && message.content.every(isContentBlock))) {
        throw new TypeError("Invalid input message content or metadata.");
    }
    return stable;
}
function isContentBlock(value) {
    if (!isRecord(value))
        return false;
    switch (value.type) {
        case "text":
        case "thinking":
            return typeof value.text === "string";
        case "image":
        case "audio":
            return (value.source === "base64" || value.source === "url")
                && typeof value.data === "string" && typeof value.mimeType === "string";
        case "pdf":
            return value.source === "base64" && typeof value.data === "string"
                && value.mimeType === "application/pdf" && typeof value.bytes === "number";
        case "tool_call":
            return typeof value.id === "string" && typeof value.name === "string";
        case "tool_result":
            return typeof value.toolCallId === "string" && Array.isArray(value.content)
                && value.content.every(block => isRecord(block)
                    && ["text", "image", "pdf"].includes(String(block.type)) && isContentBlock(block));
        case "tool_result_reference":
        case "media_reference":
            return typeof value.path === "string" && typeof value.originalBytes === "number"
                && typeof value.preview === "string" && typeof value.hasMore === "boolean"
                && (value.type === "tool_result_reference" ? typeof value.toolCallId === "string"
                    : typeof value.mimeType === "string" && ["image", "pdf", "audio"].includes(String(value.mediaType)));
        default:
            return false;
    }
}
function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
