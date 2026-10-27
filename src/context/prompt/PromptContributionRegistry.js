const VARIABLE_NAME = /^[a-z][a-z0-9_]*$/;
export class PromptContributionRegistry {
    name;
    sections = new Map();
    runtimeContexts = new Map();
    variables = new Map();
    children = new Set();
    clock = { value: 0 };
    parent;
    registryState = "active";
    constructor(options = {}) {
        this.name = options.name?.trim() || "prompt-contributions";
    }
    get state() {
        return this.registryState;
    }
    get generation() {
        return this.clock.value;
    }
    createChild(options = {}) {
        this.assertActive("create a child registry");
        const child = new PromptContributionRegistry(options);
        child.clock = this.clock;
        child.parent = this;
        this.children.add(child);
        return child;
    }
    registerSection(contribution) {
        const name = validateName(contribution.name, "prompt section");
        validateOrder(contribution.order, `prompt section "${name}"`);
        return this.register(this.sections, "section", name, Object.freeze({ ...contribution, name, complete: contribution.complete === true }));
    }
    registerRuntimeContext(contribution) {
        const name = validateName(contribution.name, "prompt runtime context");
        validateOrder(contribution.order, `prompt runtime context "${name}"`);
        return this.register(this.runtimeContexts, "runtime_context", name, Object.freeze({ ...contribution, name }));
    }
    registerVariable(name, provider) {
        const normalized = validateName(name, "prompt variable");
        if (!VARIABLE_NAME.test(normalized)) {
            throw new Error(`invalid prompt variable name "${normalized}" (must match ${String(VARIABLE_NAME)})`);
        }
        return this.register(this.variables, "variable", normalized, provider);
    }
    async snapshot(context, options = {}) {
        this.assertActive("capture a prompt contribution snapshot");
        context.abortSignal?.throwIfAborted();
        const generation = this.clock.value;
        const snapshotContext = captureContext(context);
        const sections = [...this.collectSections().values()].map((entry) => entry.value);
        const runtimeContexts = [...this.collectRuntimeContexts().values()].map((entry) => entry.value);
        const variables = [...this.collectVariables().entries()].map(([name, entry]) => ({
            name,
            provider: entry.value,
        }));
        const tools = captureToolSchemas(options.toolSchemas);
        sections.sort(compareOrderedContributions);
        runtimeContexts.sort(compareOrderedContributions);
        variables.sort((left, right) => compareNames(left.name, right.name));
        const completeSectionNames = sections
            .filter((section) => section.complete === true)
            .map((section) => section.name);
        if (completeSectionNames.length > 1) {
            throw new Error(`Multiple complete prompt sections are visible: ${completeSectionNames.join(", ")}`);
        }
        const assembledSections = [];
        for (const section of sections) {
            assembledSections.push(Object.freeze({
                name: section.name,
                order: section.order,
                text: await resolveText(section.text, snapshotContext, `prompt section "${section.name}"`),
                complete: section.complete === true,
            }));
        }
        const assembledRuntimeContexts = [];
        for (const contribution of runtimeContexts) {
            assembledRuntimeContexts.push(Object.freeze({
                name: contribution.name,
                order: contribution.order,
                text: await resolveText(contribution.text, snapshotContext, `prompt runtime context "${contribution.name}"`),
            }));
        }
        const assembledVariables = {
            ...options.variables,
        };
        for (const variable of variables) {
            snapshotContext.abortSignal?.throwIfAborted();
            const value = await variable.provider(snapshotContext);
            snapshotContext.abortSignal?.throwIfAborted();
            if (value !== undefined && typeof value !== "string") {
                throw new TypeError(`prompt variable "${variable.name}" must resolve to a string or undefined`);
            }
            assembledVariables[variable.name] = value;
        }
        return Object.freeze({
            generation,
            sections: Object.freeze(assembledSections),
            runtimeContexts: Object.freeze(assembledRuntimeContexts),
            variables: Object.freeze(assembledVariables),
            tools: Object.freeze(tools),
        });
    }
    dispose() {
        if (this.registryState === "disposed")
            return;
        for (const child of [...this.children].reverse())
            child.dispose();
        this.children.clear();
        for (const entry of this.sections.values())
            entry.registration.deactivate();
        for (const entry of this.runtimeContexts.values())
            entry.registration.deactivate();
        for (const entry of this.variables.values())
            entry.registration.deactivate();
        this.sections.clear();
        this.runtimeContexts.clear();
        this.variables.clear();
        this.registryState = "disposed";
        this.parent?.children.delete(this);
        this.touch();
    }
    register(entries, kind, name, value) {
        this.assertActive(`register ${kind} ${name}`);
        if (entries.has(name)) {
            throw new Error(`${kindLabel(kind)} "${name}" is already registered in ${this.name}`);
        }
        const generation = this.touch();
        let registration;
        registration = new PromptContributionRegistrationImpl(kind, name, generation, () => {
            const current = entries.get(name);
            if (current?.registration !== registration)
                return;
            entries.delete(name);
            this.touch();
        });
        entries.set(name, { value, registration });
        return registration;
    }
    collectSections() {
        return mergeNamed(this.parent?.collectSections(), this.sections);
    }
    collectRuntimeContexts() {
        return mergeNamed(this.parent?.collectRuntimeContexts(), this.runtimeContexts);
    }
    collectVariables() {
        return mergeNamed(this.parent?.collectVariables(), this.variables);
    }
    assertActive(action) {
        if (this.registryState !== "active") {
            throw new Error(`Cannot ${action}; prompt contribution registry ${this.name} is disposed.`);
        }
    }
    touch() {
        this.clock.value += 1;
        return this.clock.value;
    }
}
export function renderPromptContributionSections(snapshot) {
    const complete = snapshot.sections.find((section) => section.complete);
    const sections = complete ? [complete] : snapshot.sections;
    return sections
        .map((section) => interpolatePromptVariables(section.text, snapshot.variables, `prompt section "${section.name}"`))
        .filter((text) => text.length > 0);
}
export function renderPromptRuntimeContextSections(snapshot) {
    return snapshot.runtimeContexts.flatMap((context) => {
        const text = interpolatePromptVariables(context.text, snapshot.variables, `prompt runtime context "${context.name}"`);
        return text.length > 0 ? [{ ...context, text }] : [];
    });
}
export function createToolRegistryPromptSchemaSource(registry) {
    return Object.freeze({
        snapshot: () => registry.toCanonicalSchemas().map(cloneToolSchema),
    });
}
class PromptContributionRegistrationImpl {
    kind;
    name;
    generation;
    remove;
    activeState = true;
    constructor(kind, name, generation, remove) {
        this.kind = kind;
        this.name = name;
        this.generation = generation;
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
function mergeNamed(parent, local) {
    const merged = new Map(parent);
    for (const [name, entry] of local)
        merged.set(name, entry);
    return merged;
}
function validateName(name, label) {
    const normalized = name.trim();
    if (normalized.length === 0)
        throw new Error(`${label} name must not be empty`);
    if (normalized !== name)
        throw new Error(`${label} name must not contain surrounding whitespace`);
    return normalized;
}
function validateOrder(order, label) {
    if (!Number.isFinite(order))
        throw new TypeError(`${label} order must be a finite number`);
}
function kindLabel(kind) {
    switch (kind) {
        case "section":
            return "prompt section";
        case "runtime_context":
            return "prompt runtime context";
        case "variable":
            return "prompt variable";
    }
}
function compareOrderedContributions(left, right) {
    return left.order - right.order || compareNames(left.name, right.name);
}
function compareNames(left, right) {
    return left < right ? -1 : left > right ? 1 : 0;
}
const VARIABLE_REFERENCE = /^\{\{([^{}]*)\}\}/;
function interpolatePromptVariables(text, variables, owner) {
    let result = "";
    let last = 0;
    for (let open = text.indexOf("{{"); open >= 0; open = text.indexOf("{{", last)) {
        const group = VARIABLE_REFERENCE.exec(text.slice(open));
        if (!group) {
            if (text.indexOf("}}", open + 2) >= 0) {
                throw new Error(`malformed prompt variable reference in ${owner}`);
            }
            result += text.slice(last, open + 2);
            last = open + 2;
            continue;
        }
        const name = group[0].slice(2, -2);
        if (!VARIABLE_NAME.test(name)) {
            throw new Error(`malformed prompt variable reference "{{${name}}}" in ${owner}`);
        }
        if (!Object.hasOwn(variables, name)) {
            const known = Object.keys(variables);
            throw new Error(`unknown prompt variable "{{${name}}}" in ${owner}; registered variables: ${known.join(", ") || "(none)"}`);
        }
        const value = variables[name];
        if (value === undefined) {
            throw new Error(`prompt variable "{{${name}}}" has no value in ${owner}`);
        }
        result += text.slice(last, open) + value;
        last = open + group[0].length;
    }
    return result + text.slice(last);
}
async function resolveText(provider, context, label) {
    context.abortSignal?.throwIfAborted();
    const value = typeof provider === "function" ? await provider(context) : provider;
    context.abortSignal?.throwIfAborted();
    if (typeof value !== "string")
        throw new TypeError(`${label} must resolve to a string`);
    return value;
}
function captureToolSchemas(source) {
    if (!source)
        return [];
    const schemas = source.snapshot().map(cloneToolSchema);
    schemas.sort((left, right) => compareNames(left.name, right.name));
    const names = new Set();
    for (const schema of schemas) {
        if (schema.name.trim().length === 0)
            throw new Error("Prompt tool schema name must not be empty");
        if (names.has(schema.name))
            throw new Error(`Prompt tool schema "${schema.name}" is duplicated`);
        names.add(schema.name);
    }
    return schemas.map((schema) => Object.freeze(schema));
}
function cloneToolSchema(schema) {
    return {
        name: schema.name,
        ...(schema.description !== undefined ? { description: schema.description } : {}),
        inputSchema: structuredClone(schema.inputSchema),
    };
}
function captureContext(context) {
    return Object.freeze({
        sessionId: context.sessionId,
        turnId: context.turnId,
        cwd: context.cwd,
        provider: context.provider,
        model: context.model,
        permissionMode: context.permissionMode,
        ...(context.runMode !== undefined ? { runMode: context.runMode } : {}),
        additionalWorkingDirectories: Object.freeze([...context.additionalWorkingDirectories]),
        ...(context.abortSignal !== undefined ? { abortSignal: context.abortSignal } : {}),
    });
}
