import { collectPluginPromptContributions, collectPluginToolContributions, } from "../../extension/plugins/runtime/PluginRuntime.js";
/**
 * Wraps a `PluginRuntime` (or compatible) so context can read plugin-derived
 * info without reaching into `PilotDeckLoadedPlugin` directly.
 *
 * Decision §3.2 — read-only resolver, no separate registry. When extension
 * owner ships the `ExtensionSnapshot` API this implementation should switch
 * to consume it (deferred `context-extension-snapshot`).
 */
export class PluginRuntimeExtensionResolver {
    contributions;
    constructor(runtime) {
        if (isSessionContributionSnapshot(runtime)) {
            this.contributions = fromSessionContributionSnapshot(runtime);
            return;
        }
        if (isContributionSnapshot(runtime)) {
            this.contributions = fromContributionSnapshot(runtime);
            return;
        }
        const sessionSnapshot = runtime.snapshotSessionContributions?.();
        if (sessionSnapshot) {
            this.contributions = fromSessionContributionSnapshot(sessionSnapshot);
            return;
        }
        const snapshot = runtime.snapshotContributions?.();
        if (snapshot) {
            this.contributions = fromContributionSnapshot(snapshot);
            return;
        }
        const plugins = runtime.snapshot();
        this.contributions = Object.freeze({
            generation: 0,
            tools: Object.freeze(collectPluginToolContributions(plugins).map(cloneToolContribution)),
            commands: Object.freeze((runtime.getAllCommands?.() ?? plugins.flatMap((plugin) => (plugin.commands ?? []).map((command) => ({
                name: command.name,
                description: typeof command.frontmatter?.description === "string" ? command.frontmatter.description : undefined,
                argumentHint: typeof command.frontmatter?.["argument-hint"] === "string" ? command.frontmatter["argument-hint"] : undefined,
                content: command.content,
                namespace: plugin.name,
            }))))),
            skills: Object.freeze((runtime.getAllSkills?.() ?? plugins.flatMap((plugin) => (plugin.skills ?? []).map((skill) => ({
                name: skill.name,
                description: typeof skill.frontmatter?.description === "string" ? skill.frontmatter.description : undefined,
                path: skill.path,
                namespace: plugin.name,
            }))))),
            prompts: Object.freeze(collectPluginPromptContributions(plugins)),
            mcpInstructions: Object.freeze(runtime.getAllMcpInstructions?.() ?? []),
        });
    }
    get generation() {
        return this.contributions.generation;
    }
    listCommands() {
        return this.contributions.commands.map((command) => ({ ...command }));
    }
    listSkills() {
        return this.contributions.skills.map((skill) => ({ ...skill }));
    }
    listToolContributions() {
        return this.contributions.tools.map(cloneToolContribution);
    }
    listPromptContributions() {
        return this.contributions.prompts.map((prompt) => ({ ...prompt }));
    }
    listMcpInstructions() {
        return this.contributions.mcpInstructions.map((entry) => ({ ...entry }));
    }
}
function fromSessionContributionSnapshot(snapshot) {
    return Object.freeze({
        generation: snapshot.generation,
        tools: Object.freeze(snapshot.tools.map(cloneToolContribution)),
        commands: Object.freeze(snapshot.commands.map((command) => ({ ...command }))),
        skills: Object.freeze(snapshot.skills.map((skill) => ({ ...skill }))),
        prompts: Object.freeze(snapshot.prompts.map((prompt) => ({ ...prompt }))),
        mcpInstructions: Object.freeze(snapshot.mcpInstructions.map((entry) => ({ ...entry }))),
    });
}
function fromContributionSnapshot(snapshot) {
    return Object.freeze({
        generation: snapshot.generation,
        tools: Object.freeze(snapshot.tools.map(cloneToolContribution)),
        commands: Object.freeze(snapshot.commands.map((command) => ({ ...command }))),
        skills: Object.freeze(snapshot.skills.map((skill) => ({ ...skill }))),
        prompts: Object.freeze(collectPluginPromptContributions(snapshot.plugins)),
        mcpInstructions: Object.freeze(snapshot.mcpInstructions.map((entry) => ({ ...entry }))),
    });
}
function isContributionSnapshot(source) {
    return "plugins" in source && "tools" in source && "generation" in source;
}
function isSessionContributionSnapshot(source) {
    return "prompts" in source && "tools" in source && "generation" in source;
}
function cloneToolContribution(contribution) {
    return {
        ...(contribution.namespace ? { namespace: contribution.namespace } : {}),
        tool: {
            ...contribution.tool,
            ...(contribution.tool.aliases ? { aliases: [...contribution.tool.aliases] } : {}),
            ...(contribution.tool.requiredRuntimeCapabilities
                ? { requiredRuntimeCapabilities: [...contribution.tool.requiredRuntimeCapabilities] }
                : {}),
        },
    };
}
