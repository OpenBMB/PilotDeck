import { randomUUID } from "node:crypto";
export class QQSessionMapper {
    state;
    uuid;
    constructor(state = { activeByChatKey: {} }, uuid = randomUUID) {
        this.state = state;
        this.uuid = uuid;
    }
    resolve(input) {
        const chatKey = `${input.groupId}:${input.userId}`;
        const trimmed = input.text.trim();
        if (trimmed === "/new" || trimmed.startsWith("/new ")) {
            const sessionKey = `qq:group=${input.groupId}:user=${input.userId}:s_${this.uuid()}`;
            this.state.activeByChatKey[chatKey] = sessionKey;
            return {
                sessionKey,
                command: "new",
                message: trimmed.slice("/new".length).trim(),
            };
        }
        return {
            sessionKey: this.state.activeByChatKey[chatKey] ??
                `qq:group=${input.groupId}:user=${input.userId}:general`,
            message: trimmed,
        };
    }
    snapshot() {
        return { activeByChatKey: { ...this.state.activeByChatKey } };
    }
}
