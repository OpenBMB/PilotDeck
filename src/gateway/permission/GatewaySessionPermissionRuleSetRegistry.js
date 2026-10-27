/**
 * Owns fallback permission-rule arrays for live Gateway sessions.
 *
 * A gateway permission hook and PermissionContext must use the same array so
 * an allow-with-remember decision affects the following tool call. During a
 * dirty recreate the old and replacement handles briefly coexist, therefore
 * each handle acquires an exact retain on the same entry. The final release
 * removes fallback state instead of leaving a session-key map resident for
 * the process lifetime.
 */
export class GatewaySessionPermissionRuleSetRegistry {
    entries = new Map();
    get size() {
        return this.entries.size;
    }
    acquire(sessionKey, configured) {
        const entry = this.ensure(sessionKey, configured);
        entry.retains += 1;
        let released = false;
        const retainedEntry = entry;
        return {
            rules: retainedEntry.rules,
            release: () => {
                if (released)
                    return;
                released = true;
                retainedEntry.retains -= 1;
                this.deleteIfUnused(sessionKey, retainedEntry);
            },
        };
    }
    grant(sessionKey, rule) {
        const entry = this.ensure(sessionKey);
        entry.grantPinned = true;
        if (entry.rules.allow.some((existing) => sameRule(existing, rule)))
            return false;
        entry.rules.allow.push(rule);
        return true;
    }
    allowRules(sessionKey) {
        return this.entries.get(sessionKey)?.rules.allow ?? [];
    }
    /** Mutates an already-retained session rule set without creating fallback state. */
    updateAskRules(sessionKey, update) {
        const entry = this.entries.get(sessionKey);
        if (!entry)
            return false;
        update(entry.rules.ask);
        return true;
    }
    closeSession(sessionKey) {
        const entry = this.entries.get(sessionKey);
        if (!entry)
            return;
        entry.grantPinned = false;
        this.deleteIfUnused(sessionKey, entry);
    }
    dispose() {
        this.entries.clear();
    }
    ensure(sessionKey, configured) {
        let entry = this.entries.get(sessionKey);
        if (!entry) {
            entry = {
                rules: {
                    allow: configured?.allow?.map(rule => ({ ...rule })) ?? [],
                    deny: configured?.deny?.map(rule => ({ ...rule })) ?? [],
                    ask: configured?.ask?.map(rule => ({ ...rule })) ?? [],
                },
                retains: 0,
                grantPinned: false,
            };
            this.entries.set(sessionKey, entry);
            return entry;
        }
        // A grant may arrive before the first AgentHandle. Preserve it while
        // folding the later session override into the same live rule arrays.
        mergeRules(entry.rules.allow, configured?.allow);
        mergeRules(entry.rules.deny, configured?.deny);
        mergeRules(entry.rules.ask, configured?.ask);
        return entry;
    }
    deleteIfUnused(sessionKey, entry) {
        if (entry.retains !== 0 || entry.grantPinned)
            return;
        if (this.entries.get(sessionKey) === entry)
            this.entries.delete(sessionKey);
    }
}
function mergeRules(target, incoming) {
    if (!incoming)
        return;
    for (const rule of incoming) {
        if (!target.some((existing) => sameRule(existing, rule)))
            target.push({ ...rule });
    }
}
function sameRule(left, right) {
    return left.source === right.source
        && left.behavior === right.behavior
        && left.toolName === right.toolName
        && left.pattern === right.pattern;
}
