const MEDIA_MODALITY_ORDER = ["image", "pdf", "audio"];
export function collectRequiredInputModalities(messages) {
    const required = new Set();
    for (const message of messages) {
        for (const block of message.content) {
            collectFromBlock(block, required);
        }
    }
    return MEDIA_MODALITY_ORDER.filter((modality) => required.has(modality));
}
export function missingInputModalities(constraints, required) {
    if (required.length === 0) {
        return [];
    }
    const supported = new Set(constraints.input);
    return required.filter((modality) => !supported.has(modality));
}
export function supportsRequiredModalities(constraints, required) {
    return missingInputModalities(constraints, required).length === 0;
}
function collectFromBlock(block, required) {
    switch (block.type) {
        case "image":
            required.add("image");
            return;
        case "pdf":
            required.add("pdf");
            return;
        case "audio":
            required.add("audio");
            return;
        case "tool_result":
            for (const item of block.content) {
                if (item.type === "image" || item.type === "pdf") {
                    required.add(item.type);
                }
            }
            return;
        case "text":
        case "thinking":
        case "tool_call":
        case "tool_result_reference":
            return;
    }
}
