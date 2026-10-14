/** 工具结果的消息、补充消息关联和权限拒绝投影；不修改执行状态。 */
import type { ContextSupplementalToolResultMessage } from "../../../context/index.js";
import type { CanonicalContentBlock, CanonicalMessage, CanonicalToolResultContentBlock } from "../../../model/index.js";
import {
  toCanonicalToolResultBlock,
  type PilotDeckToolResult,
  type PilotDeckToolResultContent,
} from "../../../tool/index.js";
import type { AgentPermissionDenial } from "../../protocol/result.js";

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
  for (const result of results) {
    toolResultContent.push(toCanonicalToolResultBlock(result));
  }
  messages.push({ role: "user", content: toolResultContent });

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

/** 将拒绝、待授权及取消授权汇总到最终结果，保留触发它们的工具调用身份。 */
export function collectPermissionDenials(results: PilotDeckToolResult[]): AgentPermissionDenial[] {
  return results.flatMap((result) => {
    if (
      result.type === "error" &&
      (result.error.code === "permission_denied" ||
        result.error.code === "permission_required" ||
        result.error.code === "permission_cancelled")
    ) {
      return [
        {
          toolCallId: result.toolCallId,
          toolName: result.toolName,
          errorCode: result.error.code,
        },
      ];
    }
    return [];
  });
}

/** 按投影顺序为补充消息补上工具调用 ID，让上下文层能按调用管理其体积。 */
export function bindSupplementalMessagesToToolCalls(
  results: PilotDeckToolResult[],
  supplementalMessages: CanonicalMessage[],
): ContextSupplementalToolResultMessage[] {
  const bound: ContextSupplementalToolResultMessage[] = [];
  let index = 0;
  for (const result of results) {
    const count = result.supplementalMessages?.length ?? 0;
    for (let offset = 0; offset < count && index < supplementalMessages.length; offset += 1) {
      bound.push({ toolCallId: result.toolCallId, message: supplementalMessages[index] });
      index += 1;
    }
  }
  return bound;
}
