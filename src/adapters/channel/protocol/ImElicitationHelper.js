export class ImElicitationHelper {
    pending = new Map();
    /**
     * Call when the event stream yields an `elicitation_request`.
     * Returns the formatted question text to send to the user.
     */
    capture(chatId, sessionKey, event) {
        this.pending.set(chatId, {
            sessionKey,
            requestId: event.requestId,
            questions: event.questions,
        });
        const lines = [];
        for (const q of event.questions) {
            if (q.header)
                lines.push(`**${q.header}**`);
            if (q.question)
                lines.push(q.question);
            for (let i = 0; i < q.options.length; i++) {
                const opt = q.options[i];
                lines.push(`${i + 1}. ${opt.label}${opt.description ? ` — ${opt.description}` : ""}`);
            }
        }
        lines.push("", "回复数字选择（多选用逗号分隔），回复 0 取消。");
        return lines.join("\n");
    }
    hasPending(chatId) {
        return this.pending.has(chatId);
    }
    /**
     * Call when the user sends a message while an elicitation is pending.
     * Parses the reply, calls `gateway.respondElicitation`, and clears state.
     * Returns a confirmation string to send back, or undefined if nothing to say.
     */
    async answer(chatId, text, gateway) {
        const entry = this.pending.get(chatId);
        if (!entry)
            return undefined;
        this.pending.delete(chatId);
        const trimmed = text.trim();
        if (trimmed === "0") {
            await gateway.respondElicitation({
                sessionKey: entry.sessionKey,
                requestId: entry.requestId,
                answer: { type: "cancelled", reason: "user cancelled" },
            });
            return "已取消。";
        }
        const answers = {};
        for (const q of entry.questions) {
            const indices = trimmed.split(/[,，\s]+/).map((s) => Number.parseInt(s, 10)).filter((n) => !Number.isNaN(n));
            const selected = [];
            for (const idx of indices) {
                if (idx >= 1 && idx <= q.options.length) {
                    selected.push(q.options[idx - 1].label);
                }
            }
            if (selected.length === 0) {
                selected.push(trimmed);
            }
            answers[q.question] = q.multiSelect ? selected : (selected[0] ?? trimmed);
        }
        await gateway.respondElicitation({
            sessionKey: entry.sessionKey,
            requestId: entry.requestId,
            answer: { type: "answered", answers },
        });
        return undefined;
    }
    clear(chatId) {
        this.pending.delete(chatId);
    }
}
