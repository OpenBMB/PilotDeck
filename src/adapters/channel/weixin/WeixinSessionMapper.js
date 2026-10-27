import { randomUUID } from "node:crypto";
export class WeixinSessionMapper {
    state;
    uuid;
    constructor(state = { activeByChatId: {}, projectByChatId: {} }, uuid = randomUUID) {
        this.state = state;
        this.uuid = uuid;
        this.state.projectByChatId ??= {};
    }
    resolve(input) {
        const trimmed = input.text.trim();
        if (trimmed === "/new" || trimmed.startsWith("/new ")) {
            const sessionKey = `weixin:chat=${input.chatId}:s_${this.uuid()}`;
            this.state.activeByChatId[input.chatId] = sessionKey;
            return {
                sessionKey,
                projectKey: this.state.projectByChatId?.[input.chatId],
                command: "new",
                message: trimmed.slice("/new".length).trim(),
            };
        }
        return {
            sessionKey: this.state.activeByChatId[input.chatId] ?? `weixin:chat=${input.chatId}:general`,
            projectKey: this.state.projectByChatId?.[input.chatId],
            message: trimmed,
        };
    }
    bindProject(chatId, projectKey) {
        this.state.projectByChatId ??= {};
        this.state.projectByChatId[chatId] = projectKey;
    }
    getProject(chatId) {
        return this.state.projectByChatId?.[chatId];
    }
    getSession(chatId) {
        return this.state.activeByChatId[chatId] ?? `weixin:chat=${chatId}:general`;
    }
    snapshot() {
        return {
            activeByChatId: { ...this.state.activeByChatId },
            projectByChatId: { ...this.state.projectByChatId },
        };
    }
}
