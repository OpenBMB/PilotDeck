import { randomUUID } from "node:crypto";
export class WeComSessionMapper {
    state;
    uuid;
    constructor(state = { activeByChatId: {} }, uuid = randomUUID) {
        this.state = state;
        this.uuid = uuid;
        this.state.projectByScopeKey ??= {};
    }
    resolve(input) {
        const trimmed = input.text.trim();
        const scopeKey = this.scopeKey(input);
        const projectKey = this.state.projectByScopeKey?.[scopeKey];
        if (trimmed === "/new" || trimmed.startsWith("/new ")) {
            const sessionKey = `${scopeKey}:s_${this.uuid()}`;
            this.state.activeByChatId[scopeKey] = sessionKey;
            return {
                sessionKey,
                projectKey,
                command: "new",
                message: trimmed.slice("/new".length).trim(),
            };
        }
        return {
            sessionKey: this.state.activeByChatId[scopeKey] ?? `${scopeKey}:general`,
            projectKey,
            message: trimmed,
        };
    }
    bindProject(input, projectKey) {
        this.state.projectByScopeKey ??= {};
        this.state.projectByScopeKey[this.scopeKey(input)] = projectKey;
    }
    getProject(input) {
        return this.state.projectByScopeKey?.[this.scopeKey(input)];
    }
    snapshot() {
        return {
            activeByChatId: { ...this.state.activeByChatId },
            projectByScopeKey: { ...this.state.projectByScopeKey },
        };
    }
    scopeKey(input) {
        const chatType = input.chatType ?? "dm";
        const chatId = input.chatId.trim();
        const userId = input.userId?.trim();
        if (chatType === "group") {
            const perUser = input.groupSessionsPerUser !== false;
            return perUser && userId
                ? `wecom:group=${chatId}:user=${userId}`
                : `wecom:group=${chatId}`;
        }
        return `wecom:dm=${userId || chatId}`;
    }
}
