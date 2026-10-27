import { randomUUID } from "node:crypto";
export class WeComCallbackSessionMapper {
    state;
    uuid;
    constructor(state = { activeByChatId: {} }, uuid = randomUUID) {
        this.state = state;
        this.uuid = uuid;
    }
    resolve(input) {
        const trimmed = input.text.trim();
        if (trimmed === "/new" || trimmed.startsWith("/new ")) {
            const sessionKey = `wecom_callback:chat=${input.chatId}:s_${this.uuid()}`;
            this.state.activeByChatId[input.chatId] = sessionKey;
            return {
                sessionKey,
                command: "new",
                message: trimmed.slice("/new".length).trim(),
            };
        }
        return {
            sessionKey: this.state.activeByChatId[input.chatId] ?? `wecom_callback:chat=${input.chatId}:general`,
            message: trimmed,
        };
    }
    snapshot() {
        return { activeByChatId: { ...this.state.activeByChatId } };
    }
}
