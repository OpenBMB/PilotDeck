import type { CanonicalModelEvent, CanonicalModelResponse } from "../protocol/canonical.js";

/** 将完整响应适配成内部事件流，不模拟逐 token 输出。 */
export function* modelResponseEvents(response: CanonicalModelResponse): Iterable<CanonicalModelEvent> {
  yield { type: "message_start", role: "assistant" };
  for (const block of response.content) {
    switch (block.type) {
      case "text":
        yield { type: "text_delta", text: block.text };
        break;
      case "thinking":
        yield { type: "thinking_delta", text: block.text, signature: block.signature, reasoningContent: block.reasoningContent };
        break;
      case "tool_call": {
        const { type: _type, ...toolCall } = block;
        yield { type: "tool_call_start", id: block.id, name: block.name };
        yield { type: "tool_call_delta", id: block.id, delta: JSON.stringify(block.input) ?? "{}" };
        yield { type: "tool_call_end", toolCall };
        break;
      }
    }
  }
  if (response.usage) yield { type: "usage", usage: response.usage };
  yield { type: "message_end", finishReason: response.finishReason };
}
