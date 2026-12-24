import type { CanonicalContentBlock, CanonicalMessage, CanonicalToolResultContentBlock } from "../../model/index.js";
import { COMPUTER_USE_DIRECTORY } from "../../model/protocol/toolLoading.js";
import { toCanonicalToolResultBlock, type PilotDeckToolResult, type PilotDeckToolResultContent } from "../../tool/index.js";

function toCanonicalSupplementalBlock(content: PilotDeckToolResultContent): CanonicalToolResultContentBlock {
  if (content.type === "image") {
    return {
      type: "image",
      source: "base64",
      data: content.data,
      mimeType: content.mimeType,
      bytes: content.bytes,
      detail: content.detail,
    };
  }
  if (content.type === "pdf") {
    return {
      type: "pdf",
      source: "base64",
      data: content.data,
      mimeType: content.mimeType,
      bytes: content.bytes,
      pages: content.pages,
    };
  }
  return { type: "text", text: content.type === "text" ? content.text : JSON.stringify(content) };
}

export function projectToolResults(results: PilotDeckToolResult[]): CanonicalMessage[] {
  const messages: CanonicalMessage[] = [];
  const toolResultContent: CanonicalContentBlock[] = [];
  const toolSelections: { toolCallId: string; names: string[] }[] = [];
  for (const result of results) {
    toolResultContent.push(toCanonicalToolResultBlock(result));
    if (result.type === "success" && result.toolName === COMPUTER_USE_DIRECTORY) {
      const names = (result.data as { loadedTools?: unknown } | undefined)?.loadedTools;
      if (Array.isArray(names) && names.every(name => typeof name === "string")) {
        toolSelections.push({ toolCallId: result.toolCallId, names });
      }
    }
  }
  messages.push({ role: "user", content: toolResultContent, ...(toolSelections.length ? { metadata: { toolSelections } } : {}) });

  for (const result of results) {
    if (result.supplementalMessages) {
      for (const msg of result.supplementalMessages) {
        const blocks: CanonicalContentBlock[] = msg.content.map(toCanonicalSupplementalBlock);
        messages.push({
          role: "user",
          content: blocks,
          metadata: {
            synthetic: true,
            purpose: "tool_result_supplemental",
            toolCallId: result.toolCallId,
          },
        });
      }
    }
  }

  return messages;
}
