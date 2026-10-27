/**
 * Tools that require a live user response and therefore cannot be exposed
 * to unattended agent sessions such as Always-On and Cron.
 */
export const UNATTENDED_SESSION_EXCLUDED_TOOLS = [
    "enter_plan_mode",
    "exit_plan_mode",
    "ask_user_question",
];
/**
 * Keyed by `sessionKey`, this registry lets unattended runtimes override the
 * `cwd`, permission mode, and tool set of AgentSessions created by
 * `ProjectRuntimeRegistry`. Entries must be installed before the first turn
 * creates the session.
 *
 * The registry is intentionally minimal — it does not own AgentSessions, only
 * the per-session inputs that the factory needs at creation time.
 */
export class SessionConfigOverrides {
    map = new Map();
    set(sessionKey, override) {
        this.map.set(sessionKey, { ...override });
    }
    get(sessionKey) {
        const entry = this.map.get(sessionKey);
        return entry ? { ...entry } : undefined;
    }
    delete(sessionKey) {
        this.map.delete(sessionKey);
    }
    deletePrefix(prefix) {
        for (const sessionKey of this.map.keys()) {
            if (sessionKey.startsWith(prefix)) {
                this.map.delete(sessionKey);
            }
        }
    }
    clear() {
        this.map.clear();
    }
}
