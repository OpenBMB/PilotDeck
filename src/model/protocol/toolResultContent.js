export function toolResultContentBlockToText(block) {
    switch (block.type) {
        case "text":
            return block.text;
        case "image":
            return block.source === "url"
                ? `[Image: ${block.mimeType}, ${block.data}]`
                : `[Image: ${block.mimeType}, ${block.data.length} base64 characters]`;
        case "pdf":
            return `[PDF: ${block.mimeType}, ${block.data.length} base64 characters${block.pages ? `, ${block.pages} pages` : ""}]`;
    }
}
export function flattenToolResultContentText(content) {
    return content.map(toolResultContentBlockToText).join("\n");
}
export function flattenToolResultBlockText(block) {
    return flattenToolResultContentText(block.content);
}
