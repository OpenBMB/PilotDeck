export class ToolRegistry {
    toolsByName = new Map();
    aliases = new Map();
    unavailable = new Map();
    /** Deferred tools remain executable only after search_tools reveals them. */
    hidden = new Set();
    registrations = new Map();
    parent;
    policy;
    registryState = "active";
    constructor(options = {}) {
        this.parent = options.parent;
        this.policy = options.policy;
    }
    get state() {
        return this.registryState;
    }
    register(tool) {
        this.assertActive("register a tool");
        if (this.toolsByName.has(tool.name)) {
            throw new Error(`Tool ${tool.name} is already registered.`);
        }
        if (this.aliases.has(tool.name)) {
            throw new Error(`Tool ${tool.name} conflicts with an existing alias.`);
        }
        for (const alias of tool.aliases ?? []) {
            if (this.toolsByName.has(alias)) {
                throw new Error(`Alias ${alias} conflicts with an existing tool name.`);
            }
            if (this.aliases.has(alias)) {
                throw new Error(`Alias ${alias} is already registered.`);
            }
        }
        this.toolsByName.set(tool.name, tool);
        this.unavailable.delete(tool.name);
        for (const alias of tool.aliases ?? []) {
            this.aliases.set(alias, tool.name);
            this.unavailable.delete(alias);
        }
        let registration;
        registration = new ToolRegistrationImpl(tool.name, () => {
            if (this.toolsByName.get(tool.name) !== tool)
                return;
            this.removeLocalTool(tool);
        });
        this.registrations.set(tool.name, registration);
        return registration;
    }
    get(name) {
        if (this.registryState !== "active")
            return undefined;
        const realName = this.aliases.get(name) ?? name;
        const local = this.toolsByName.get(realName);
        if (local)
            return this.isVisible(local) ? local : undefined;
        const inherited = this.parent?.get(name);
        if (!inherited)
            return undefined;
        const shadow = this.toolsByName.get(inherited.name);
        if (shadow)
            return this.isVisible(shadow) ? shadow : undefined;
        return this.isVisible(inherited) ? inherited : undefined;
    }
    has(name) {
        return this.get(name) !== undefined;
    }
    list() {
        return this.listAll().filter((tool) => !this.hidden.has(tool.name));
    }
    /** Includes deferred tools so host setup can validate and reveal them. */
    listAll() {
        if (this.registryState !== "active")
            return [];
        const visible = new Map();
        for (const tool of this.parent?.listAll() ?? []) {
            if (this.isVisible(tool))
                visible.set(tool.name, tool);
        }
        for (const tool of this.toolsByName.values()) {
            if (this.isVisible(tool))
                visible.set(tool.name, tool);
            else
                visible.delete(tool.name);
        }
        return [...visible.values()].sort((a, b) => a.name.localeCompare(b.name));
    }
    hide(name) {
        const tool = this.get(name);
        if (!tool)
            return false;
        this.hidden.add(tool.name);
        return true;
    }
    reveal(name) {
        const realName = this.aliases.get(name) ?? name;
        return this.hidden.delete(realName);
    }
    isHidden(name) {
        const realName = this.aliases.get(name) ?? name;
        return this.hidden.has(realName);
    }
    markUnavailable(diagnostic, aliases = []) {
        this.assertActive("mark a tool unavailable");
        this.unavailable.set(diagnostic.toolName, diagnostic);
        for (const alias of aliases) {
            this.unavailable.set(alias, diagnostic);
        }
    }
    getUnavailable(name) {
        if (this.registryState !== "active")
            return undefined;
        const realName = this.aliases.get(name) ?? name;
        return this.unavailable.get(realName)
            ?? this.unavailable.get(name)
            ?? this.parent?.getUnavailable(name);
    }
    listUnavailable() {
        return this.listUnavailableEntries().map(({ diagnostic }) => diagnostic);
    }
    listUnavailableEntries() {
        if (this.registryState !== "active")
            return [];
        const entries = new Map();
        for (const entry of this.parent?.listUnavailableEntries() ?? []) {
            entries.set(entry.diagnostic.toolName, {
                diagnostic: entry.diagnostic,
                aliases: [...entry.aliases],
            });
        }
        for (const [name, diagnostic] of this.unavailable) {
            let entry = entries.get(diagnostic.toolName);
            if (!entry) {
                entry = { diagnostic, aliases: [] };
                entries.set(diagnostic.toolName, entry);
            }
            if (name !== diagnostic.toolName && !entry.aliases.includes(name)) {
                entry.aliases.push(name);
            }
        }
        return [...entries.values()]
            .map((entry) => ({ ...entry, aliases: [...entry.aliases].sort() }))
            .sort((a, b) => a.diagnostic.toolName.localeCompare(b.diagnostic.toolName));
    }
    toCanonicalSchemas() {
        return this.list().map((tool) => ({
            name: tool.name,
            description: tool.description,
            inputSchema: tool.inputSchema,
        }));
    }
    /**
     * Shallow-clone this registry so the caller can register additional tools
     * (or replace existing ones) without mutating the original.  Tool
     * definitions are shared by reference — only the lookup maps are copied.
     */
    clone() {
        this.assertActive("clone a tool registry");
        const copy = new ToolRegistry();
        for (const tool of this.listAll()) {
            copy.register(tool);
        }
        for (const { diagnostic, aliases } of this.listUnavailableEntries()) {
            copy.markUnavailable(diagnostic, aliases);
        }
        for (const name of this.hidden) {
            copy.hidden.add(name);
        }
        return copy;
    }
    createScopedView(policy) {
        this.assertActive("create a scoped tool view");
        return new ToolRegistry({ parent: this, policy });
    }
    /**
     * Remove a tool (and its aliases) from the registry.
     * Returns true if the tool was found and removed, false otherwise.
     */
    unregister(name) {
        this.assertActive("unregister a tool");
        const tool = this.toolsByName.get(name);
        if (!tool)
            return false;
        this.removeLocalTool(tool);
        return true;
    }
    /**
     * Replace an existing tool definition in-place.  Unlike `register()`,
     * this overwrites the entry keyed by `tool.name` (which must already
     * exist).  Aliases from the *previous* definition are removed and
     * replaced with those from the new one.
     */
    replace(tool) {
        this.assertActive("replace a tool");
        const existing = this.toolsByName.get(tool.name);
        if (!existing) {
            throw new Error(`Tool ${tool.name} is not registered — cannot replace.`);
        }
        for (const alias of tool.aliases ?? []) {
            if (this.toolsByName.has(alias) && alias !== existing.name) {
                throw new Error(`Alias ${alias} conflicts with an existing tool name.`);
            }
            const owner = this.aliases.get(alias);
            if (owner !== undefined && owner !== existing.name) {
                throw new Error(`Alias ${alias} is already registered.`);
            }
        }
        this.removeLocalTool(existing);
        this.toolsByName.set(tool.name, tool);
        this.unavailable.delete(tool.name);
        for (const alias of tool.aliases ?? []) {
            this.aliases.set(alias, tool.name);
        }
        let registration;
        registration = new ToolRegistrationImpl(tool.name, () => {
            if (this.toolsByName.get(tool.name) !== tool)
                return;
            this.removeLocalTool(tool);
        });
        this.registrations.set(tool.name, registration);
        return registration;
    }
    /**
     * Register a local definition or replace the existing local definition.
     * An inherited definition is shadowed without mutating the parent registry.
     */
    registerOrReplace(tool) {
        return this.toolsByName.has(tool.name)
            ? this.replace(tool)
            : this.register(tool);
    }
    /** Dispose local registrations without affecting a parent registry. */
    dispose() {
        if (this.registryState === "disposed")
            return;
        this.registryState = "disposed";
        for (const registration of this.registrations.values())
            registration.deactivate();
        this.registrations.clear();
        this.toolsByName.clear();
        this.aliases.clear();
        this.unavailable.clear();
    }
    isVisible(tool) {
        return this.policy?.evaluate(tool).allowed ?? true;
    }
    removeLocalTool(tool, deactivate = true) {
        for (const alias of tool.aliases ?? []) {
            this.aliases.delete(alias);
            this.unavailable.delete(alias);
        }
        this.toolsByName.delete(tool.name);
        this.unavailable.delete(tool.name);
        const registration = this.registrations.get(tool.name);
        this.registrations.delete(tool.name);
        if (deactivate)
            registration?.deactivate();
    }
    assertActive(action) {
        if (this.registryState !== "active") {
            throw new Error(`Cannot ${action}; tool registry is disposed.`);
        }
    }
}
class ToolRegistrationImpl {
    name;
    remove;
    activeState = true;
    constructor(name, remove) {
        this.name = name;
        this.remove = remove;
    }
    get active() {
        return this.activeState;
    }
    dispose() {
        if (!this.activeState)
            return;
        this.activeState = false;
        this.remove();
    }
    deactivate() {
        this.activeState = false;
    }
}
