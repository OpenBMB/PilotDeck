import { constructionScope, domainModuleAssembly, domainModuleAssemblySnapshot, combineDomainModuleAssemblySnapshots } from "../../agent/runtime/DomainModuleAssembly.js";
import { bindNativeAutomationStorageAssembly, readNativeAutomationDependencyAssembly } from "./NativeAutomationStorageAssembly.js";
import { createProjectSessionReadSideBundle, } from "../../session/index.js";
import { createAlwaysOnManager } from "./AlwaysOnManager.js";
import { createNativeAlwaysOnProjectStorageProvider, } from "./AlwaysOnProjectStorageProvider.js";
import { defaultAlwaysOnConfig } from "../config/parseAlwaysOnConfig.js";
/**
 * Adapt persisted-cycle apply to the original manager/runtime owner without
 * starting discovery scheduling. Admission, storage and drain remain there.
 */
export function createApplyHandler(deps) {
    const provider = deps.alwaysOnStorageProvider ?? createNativeAlwaysOnProjectStorageProvider();
    const producers = combineDomainModuleAssemblySnapshots([
        ...(deps.moduleAssembly ? [deps.moduleAssembly] : []),
        ...(provider.getModuleAssemblySnapshot ? [provider.getModuleAssemblySnapshot()] : []),
        ...readNativeAutomationDependencyAssembly({ port: 'SessionCatalogPort', value: deps.sessionCatalog, methods: ['list'] }),
        ...readNativeAutomationDependencyAssembly({ port: 'SessionTranscriptReaderPort', value: deps.sessionTranscriptReader, methods: ['read', 'readUserPromptDigest'] }),
    ]);
    const manager = createAlwaysOnManager({ ...deps, alwaysOnStorageProvider: provider, config: deps.alwaysOnConfig ?? defaultAlwaysOnConfig(),
        applyOnly: true, moduleAssembly: producers, skipToolCreation: true });
    manager.bindAgentGateway(deps.agentGateway, deps.moduleAssembly ? { moduleAssembly: deps.moduleAssembly } : undefined);
    const apply = (input) => {
        const operation = manager.applyCycle(input);
        return operation.then(result => {
            if (result.error?.code === "not_ready")
                throw new Error("Standalone Always-On apply is draining or stopped.");
            return result;
        });
    };
    return Object.assign(apply, {
        getModuleAssemblySnapshot: () => manager.getModuleAssemblySnapshot(),
        stop: () => manager.stop(),
    });
}
/**
 * Native fallback provider when Always-On discovery is disabled. It can still
 * apply a persisted work cycle, but has no scheduler-owned plan rerun state.
 */
export function createStandaloneAlwaysOnControl(deps) {
    const readSide = createProjectSessionReadSideBundle(deps);
    const provider = deps.alwaysOnStorageProvider ?? createNativeAlwaysOnProjectStorageProvider();
    let applyCycle;
    let assembly;
    const control = {
        applyCycle: input => applyCycle(input),
        stop: () => applyCycle.stop(),
        getModuleAssemblySnapshot: () => combineDomainModuleAssemblySnapshots([assembly, applyCycle.getModuleAssemblySnapshot()]),
        async abortRun(input) {
            return {
                aborted: false,
                sessionKey: input.sessionKey,
                error: {
                    code: "not_configured",
                    message: "Always-On abort requires an enabled Always-On runtime.",
                },
            };
        },
        async rerunPlan(_input) {
            return {
                runId: "",
                error: {
                    code: "not_configured",
                    message: "Always-On plan rerun requires an enabled Always-On runtime.",
                },
            };
        },
    };
    const dependencies = [
        { port: "AlwaysOnProjectStorageProvider", value: provider, methods: ["create"] },
        { port: "SessionCatalogPort", value: readSide.catalog, methods: ["list"] },
        { port: "SessionTranscriptReaderPort", value: readSide.transcriptReader, methods: ["read", "readUserPromptDigest"] },
        { port: "AlwaysOnAgentGatewayPort", value: deps.agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] },
    ];
    const records = domainModuleAssembly({ moduleId: "AlwaysOnControlPort", implementation: control, scope: constructionScope(),
        methods: ["applyCycle", "abortRun", "rerunPlan", "stop"], dependencies, state: [], entities: ["always-on.phase"],
        lifecycle: { activate: "Apply-only adapter delegates to AlwaysOnManager; scheduler is not started", ready: "Selected dependency graph validated before admission",
            stopAccepting: "Original manager/runtime stopping guards", drain: "Original runtime control promises and DiscoveryFire event drain",
            dispose: "Original manager stop promise; borrowed Gateway/read-side not disposed", rollback: "Original runtime/provider errors propagate; no adapter cleanup owner" } });
    assembly = bindNativeAutomationStorageAssembly(domainModuleAssemblySnapshot(records, control, dependencies), [
        ...(deps.moduleAssembly ? [deps.moduleAssembly] : []),
        ...(provider.getModuleAssemblySnapshot ? [provider.getModuleAssemblySnapshot()] : []),
        readSide.getModuleAssemblySnapshot(),
    ]);
    applyCycle = createApplyHandler({ ...deps, moduleAssembly: assembly, alwaysOnStorageProvider: provider,
        sessionCatalog: readSide.catalog, sessionTranscriptReader: readSide.transcriptReader });
    return control;
}
