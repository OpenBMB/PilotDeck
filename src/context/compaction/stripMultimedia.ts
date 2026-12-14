import type { CanonicalContentBlock, CanonicalMessage, CanonicalToolResultBlock } from "../../model/index.js";

/** Replace rejected images without changing the original conversation. */
export function stripImagesFromMessages(messages: CanonicalMessage[]): CanonicalMessage[] {
  let changed = false;
  const projected = messages.map(message => ({
    ...message,
    content: message.content.map(block => {
      if (block.type === "image" || (block.type === "media_reference" && block.mediaType === "image")) {
        changed = true;
        return { type: "text" as const, text: "[Image removed: multimodal processor error recovery]" };
      }
      if (block.type === "tool_result" && block.content.some(item => item.type === "image")) {
        changed = true;
        return {
          ...block,
          content: block.content.map(item => item.type === "image"
            ? { type: "text" as const, text: "[Image removed: multimodal processor error recovery]" }
            : item),
        };
      }
      return block;
    }),
  }));
  return changed ? projected : messages;
}

/**
 * Strip image and PDF/document blocks from messages before sending to the
 * compaction summarizer. This prevents the compaction API call itself from
 * hitting prompt-too-long limits due to accumulated base64 data.
 *
 * Replaces:
 * - Top-level `image` blocks → `[image]`
 * - Top-level `pdf` blocks → `[document]`
 * - `image`/`pdf` blocks nested inside `tool_result.content` → same markers
 *
 * Only user messages are processed (assistant messages don't contain media).
 */
export function stripMultimediaFromMessages(messages: CanonicalMessage[]): CanonicalMessage[] {
  return messages.map((message) => {
    if (message.role !== "user") return message;

    let hasMedia = false;
    const newContent: CanonicalContentBlock[] = message.content.map((block) => {
      if (block.type === "image") {
        hasMedia = true;
        return { type: "text" as const, text: "[image]" };
      }
      if (block.type === "pdf") {
        hasMedia = true;
        return { type: "text" as const, text: "[document]" };
      }
      if (block.type === "tool_result") {
        let toolHasMedia = false;
        const newToolContent = (block as CanonicalToolResultBlock).content.map((item) => {
          if (item.type === "image") {
            toolHasMedia = true;
            return { type: "text" as const, text: "[image]" };
          }
          if (item.type === "pdf") {
            toolHasMedia = true;
            return { type: "text" as const, text: "[document]" };
          }
          return item;
        });
        if (toolHasMedia) {
          hasMedia = true;
          return { ...block, content: newToolContent } as CanonicalContentBlock;
        }
      }
      return block;
    });

    return hasMedia ? { ...message, content: newContent } : message;
  });
}
