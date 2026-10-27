const DEFAULT_LIVE_CARD_FALLBACK_TEXT = "处理完成，但没有可见回复。";
const DEFAULT_LIVE_CARD_MAX_TEXT_LENGTH = 4000;
export function renderFeishuLiveCard(options) {
    const isFinal = options.isFinal === true;
    const text = normalizeLiveCardText(options.text, {
        fallbackText: options.fallbackText ?? DEFAULT_LIVE_CARD_FALLBACK_TEXT,
        maxTextLength: options.maxTextLength ?? DEFAULT_LIVE_CARD_MAX_TEXT_LENGTH,
        useFallback: isFinal,
    });
    const elements = [];
    if (!isFinal) {
        elements.push(markdownElement(`**${activityLabel(options.activityKind ?? "thinking")}**`));
    }
    if (text) {
        elements.push(markdownElement(text));
    }
    return {
        config: { wide_screen_mode: false, update_multi: true },
        elements: elements.length > 0 ? elements : [markdownElement(options.fallbackText ?? DEFAULT_LIVE_CARD_FALLBACK_TEXT)],
    };
}
function normalizeLiveCardText(text, options) {
    const stripped = stripLiveCursor(text).trim();
    const visible = stripped || (options.useFallback ? options.fallbackText : "");
    if (visible.length <= options.maxTextLength)
        return visible;
    return `${visible.slice(0, Math.max(0, options.maxTextLength - 12)).trimEnd()}\n…（已截断）`;
}
function stripLiveCursor(text) {
    return text.replace(/\s*▉\s*$/u, "");
}
function activityLabel(kind) {
    switch (kind) {
        case "tool":
            return "正在执行工具…";
        case "subagent":
            return "正在处理子任务…";
        case "thinking":
        default:
            return "正在思考…";
    }
}
function markdownElement(content) {
    return {
        tag: "div",
        text: {
            tag: "lark_md",
            content,
        },
    };
}
export function renderFeishuEvent(event) {
    switch (event.type) {
        case "assistant_text_delta":
            return event.text;
        case "assistant_thinking_delta":
            return "";
        case "tool_call_started":
            return "";
        case "tool_call_finished":
            if (!event.ok) {
                const name = event.toolName ?? event.toolCallId;
                if (name === "send_attachment")
                    return "";
                const detail = typeof event.resultPreview === "string" && event.resultPreview.trim()
                    ? `${event.resultPreview.trim()}\n`
                    : "";
                return `\n⚠️ ${name} 执行失败\n${detail}`;
            }
            return "";
        case "elicitation_request": {
            const lines = [];
            for (const q of event.questions) {
                if (q.header)
                    lines.push(`**${q.header}**`);
                if (q.question)
                    lines.push(q.question);
                for (let i = 0; i < q.options.length; i++) {
                    lines.push(`${i + 1}. ${q.options[i].label}`);
                }
            }
            return lines.length > 0 ? `\n${lines.join("\n")}\n` : "";
        }
        case "error":
            return `\n❌ ${event.message}\n`;
        default:
            return undefined;
    }
}
