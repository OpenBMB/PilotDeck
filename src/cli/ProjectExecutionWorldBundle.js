import { isOptionalFeatureEnabled } from "../pilot/config/optionalFeature.js";
import { createBuiltinRegistry, createNodeExecutionWorldBundle, } from "../tool/index.js";
import { getURLMarkdownContent } from "../tool/builtin/web/urlFetcher.js";
import { WebFetchUrlCache } from "../tool/builtin/web/urlContentCache.js";
import { validateModuleAssembly } from "../composition/moduleAssembly.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
/**
 * Project-scoped execution provider composition. It selects the sandboxed
 * execution world and derives the one base ToolRegistry that sessions later
 * clone/filter. Per-session MCP, extension tools, and permission policy stay
 * with their existing consumers.
 */
export class ProjectExecutionWorldBundle {
    options;
    moduleAssemblyRecords;
    executionWorld;
    staged = false;
    disposePromise;
    constructor(options) {
        this.options = options;
        this.moduleAssemblyRecords = executionWorldAssemblyRecords(options);
    }
    stage() {
        if (this.staged) {
            throw new Error("ProjectExecutionWorldBundle.stage called more than once.");
        }
        if (this.disposePromise) {
            throw new Error("ProjectExecutionWorldBundle is already disposing.");
        }
        this.staged = true;
        const executionWorld = (this.options.executionWorldBundleFactory ?? createNodeExecutionWorldBundle)({
            observation: RuntimeObservation.current(),
            entityObservationSink: this.options.entityObservationSink,
            projectId: this.options.projectId,
            projectRoot: this.options.projectRoot,
            now: this.options.now,
            sandboxMode: this.options.profile.sandboxMode,
        });
        this.executionWorld = executionWorld;
        assertExecutionWorldPorts(executionWorld);
        const tools = this.createTools(executionWorld);
        return { executionWorld, tools };
    }
    /** Build a registry whose closures all point at the supplied execution world. */
    createTools(executionWorld, lsp = this.options.lsp) {
        const webOptions = resolveWebSearchOptions(this.options.snapshot);
        const network = executionWorld.network;
        const cache = new WebFetchUrlCache();
        const tools = createBuiltinRegistry({
            fs: executionWorld.fs,
            subprocess: executionWorld.subprocess,
            shell: executionWorld.shell,
            attachmentDelivery: executionWorld.attachmentDelivery,
            executionWorkspace: executionWorld.executionWorkspace,
            codeRuntime: executionWorld.codeRuntime,
            executionTransport: executionWorld.executionTransport,
            executeCodeSandbox: executionWorld.executeCodeSandbox,
            maxSubagentDepth: this.options.snapshot.config.agent.subagents?.maxDepth ?? 1,
            backgroundTasks: { runtime: executionWorld.backgroundTasks },
            ...(this.options.subagentIdFactory ? { agent: { uuid: this.options.subagentIdFactory } } : {}),
            readSkill: this.options.skills,
            ...(lsp ? { lsp } : {}),
            ...webOptions,
            ...(network ? {
                webFetch: {
                    fetchUrl: (url, signal) => getURLMarkdownContent(url, signal, {
                        cache,
                        fetchHook: async (target, init) => {
                            const response = await network.fetch(target, { ...init, redirect: "manual" });
                            return {
                                status: response.status, statusText: response.statusText,
                                headers: Object.fromEntries(response.headers), arrayBuffer: () => response.arrayBuffer(),
                            };
                        },
                    }),
                },
                ...(webOptions.webSearch ? { webSearch: { ...webOptions.webSearch, fetchImpl: network.fetch } } : {}),
            } : {}),
        });
        for (const tool of this.options.extraTools) {
            if (executionWorld.network) {
                if (!tool.bindExecutionWorld)
                    throw new Error(`Extra tool ${tool.name} has no session execution binding`);
                tools.register(tool.bindExecutionWorld(executionWorld));
            }
            else
                tools.register(tool);
        }
        return tools;
    }
    dispose() {
        return this.disposePromise ??= this.executionWorld?.dispose() ?? Promise.resolve();
    }
}
function assertExecutionWorldPorts(world) {
    const methods = {
        fs: ["readFile", "stat"], subprocess: ["execute"], shell: ["execute"], detachedShell: ["start"],
        attachmentDelivery: ["realpath", "stat"], executionWorkspace: ["create"], codeRuntime: ["resolveExecutable", "run"],
        executionTransport: ["create", "cleanup"], backgroundTasks: ["start", "get", "list", "getOutput", "wait", "stop", "dispose"],
    };
    if (typeof world?.dispose !== "function")
        throw new TypeError("ExecutionWorldBundle is missing dispose.");
    for (const [port, names] of Object.entries(methods)) {
        for (const method of names) {
            if (typeof world[port]?.[method] !== "function") {
                throw new TypeError(`ExecutionWorldBundle is missing ${port}.${method}.`);
            }
        }
    }
    if (typeof world.executeCodeSandbox?.port?.prepare !== "function" || typeof world.executeCodeSandbox.resolvePolicy !== "function") {
        throw new TypeError("ExecutionWorldBundle has an invalid executeCodeSandbox.");
    }
}
function executionWorldAssemblyRecords(options) {
    return validateModuleAssembly([{
            moduleId: "execution-world", instanceId: "execution-world", contract: "host.execution-world", contractVersion: "1",
            implementationId: options.executionWorldBundleFactory ? "application.executionWorldBundleFactory" : "createNodeExecutionWorldBundle",
            scope: { kind: "project", id: options.projectRoot }, instancePolicy: "single",
            provides: [{ port: "execution-world", version: "1", methods: ["dispose"], capabilities: ["fs", "subprocess", "shell", "detachedShell",
                        "attachmentDelivery", "planStorage", "executionWorkspace", "codeRuntime", "executionTransport", "backgroundTasks", "executeCodeSandbox"] }],
            requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: "ProjectExecutionWorldBundle",
            state: [{ entity: "execution.world", field: "resources", kind: "ephemeral", source: "selected world Port bundle", revision: "project generation", persistenceOwner: "original Port owners" }],
            lifecycle: { activate: "stage creates the selected world after record validation.", ready: "Factory returns the actual Port bundle.",
                stopAccepting: "World dispose seals dispatch synchronously.", drain: "World awaits admitted operations and owned providers.",
                dispose: "Project generation releases the original world once.", rollback: "Project resource cleanup disposes any staged world." },
            observation: { tracking: !options.executionWorldBundleFactory && RuntimeObservation.current() ? "runtime-record" : "incomplete", producer: "ExecutionWorldBundle", entities: ["execution.world"],
                queryScope: "Shared project/session sink; world lifecycle only.", gaps: "Port resource handles are internal execution substrates, not separate histories. Application factory identity names the host injection slot; internals and observations remain its responsibility. No OS isolation claim." },
        }, {
            moduleId: "tool-registry", instanceId: "tool-registry", contract: "host.tool-registry", contractVersion: "1",
            implementationId: "ToolRegistry", scope: { kind: "project", id: options.projectRoot }, instancePolicy: "single",
            provides: [{ port: "tools", version: "1", methods: ["register", "replace", "get", "list", "dispose"], capabilities: [] }],
            requires: [{ providerId: "execution-world", port: "execution-world", version: "1", methods: ["dispose"] }],
            requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: "ProjectExecutionWorldBundle",
            state: [{ entity: "tool.registry", field: "definitions", kind: "authority", source: "host builtin/extra tool contributions", revision: "registration identity", persistenceOwner: "none" }],
            lifecycle: { activate: "Create builtin registry after world construction.", ready: "All names and aliases are conflict-checked.",
                stopAccepting: "Registry dispose prevents further registrations.", drain: "Execution lifecycle is owned by session ToolRuntime, not the catalogue.",
                dispose: "Original scope clears local registrations only.", rollback: "Failed session composition disposes intermediate registries." },
            observation: { tracking: "runtime-record", producer: "ToolRuntime", entities: ["tool.execution"],
                queryScope: "Execution facts in the original session shared sink.", gaps: "Tool definitions are a capability catalogue, not independent business entities or receipts." },
        }]);
}
function resolveWebSearchOptions(snapshot) {
    const webSearch = snapshot.config.tools?.webSearch;
    if (!webSearch || !isOptionalFeatureEnabled(webSearch))
        return { webSearch: false };
    return {
        webSearch: {
            ...(webSearch.provider ? { provider: webSearch.provider } : {}),
            ...(webSearch.apiKey ? { apiKey: webSearch.apiKey } : {}),
            ...(webSearch.endpoint ? { endpoint: webSearch.endpoint } : {}),
            ...(webSearch.customProvider ? { customProvider: webSearch.customProvider } : {}),
        },
    };
}
