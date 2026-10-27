import { randomUUID } from "node:crypto";
export class FeishuSessionMapper {
    state;
    uuid;
    constructor(state = { activeByChatId: {}, projectByChatId: {} }, uuid = randomUUID) {
        this.state = state;
        this.uuid = uuid;
    }
    resolve(input) {
        const trimmed = input.text.trim();
        if (trimmed === "/new" || trimmed.startsWith("/new ")) {
            const sessionKey = `feishu:chat=${input.chatId}:s_${this.uuid()}`;
            this.state.activeByChatId[input.chatId] = sessionKey;
            return {
                sessionKey,
                projectKey: this.state.projectByChatId[input.chatId],
                command: "new",
                message: trimmed.slice("/new".length).trim(),
            };
        }
        if (trimmed === "/projects") {
            return {
                sessionKey: this.currentSessionKey(input.chatId),
                projectKey: this.state.projectByChatId[input.chatId],
                command: "projects",
                message: "",
            };
        }
        if (trimmed === "/switch-project" || trimmed.startsWith("/switch-project ")) {
            const arg = trimmed.slice("/switch-project".length).trim();
            return {
                sessionKey: this.currentSessionKey(input.chatId),
                projectKey: this.state.projectByChatId[input.chatId],
                command: "switch-project",
                commandArg: arg || undefined,
                message: "",
            };
        }
        return {
            sessionKey: this.currentSessionKey(input.chatId),
            projectKey: this.state.projectByChatId[input.chatId],
            message: trimmed,
        };
    }
    bindProject(chatId, projectKey) {
        this.state.projectByChatId[chatId] = projectKey;
    }
    getProject(chatId) {
        return this.state.projectByChatId[chatId];
    }
    getSession(chatId) {
        return this.currentSessionKey(chatId);
    }
    currentSessionKey(chatId) {
        return this.state.activeByChatId[chatId] ?? `feishu:chat=${chatId}:general`;
    }
    snapshot() {
        return {
            activeByChatId: { ...this.state.activeByChatId },
            projectByChatId: { ...this.state.projectByChatId },
        };
    }
}
