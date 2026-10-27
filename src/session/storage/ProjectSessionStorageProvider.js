import { JsonlSessionPersistence } from "../persistence/JsonlSessionPersistence.js";
import { JsonFileSessionProjectionCheckpointStore } from "../projection/checkpoint/JsonFileSessionProjectionCheckpointStore.js";
import { listProjectSessions } from "./SessionList.js";
import { nodeProjectSessionForkPort } from "../fork/NodeProjectSessionForkPort.js";
import { nodeProjectSessionReplacementPort } from "../replacement/NodeProjectSessionReplacementPort.js";
import { sessionModuleAssembly, sessionModuleAssemblySnapshot } from "./SessionModuleAssembly.js";
/** Native filesystem provider used when application composition selects none. */
export const nodeProjectSessionStorageProvider = Object.freeze({
    create(input) {
        return {
            persistence: new JsonlSessionPersistence({ path: input.transcriptPath }),
            projectionCheckpointStore: new JsonFileSessionProjectionCheckpointStore({
                path: input.projectionCheckpointPath,
            }),
        };
    },
    catalog: {
        list: listProjectSessions,
    },
    // Read the fork port after module initialization so direct fork imports do
    // not evaluate a live binding during the storage/provider cycle.
    get fork() {
        return nodeProjectSessionForkPort;
    },
    replacement: nodeProjectSessionReplacementPort,
    getModuleAssemblySnapshot: () => nativeProviderSnapshot,
});
const nativeProviderRecord = sessionModuleAssembly({ moduleId: "ProjectSessionPersistenceProvider", scope: { kind: "process", id: "native" },
    implementationId: "nodeProjectSessionStorageProvider", owner: "ProjectSessionStorageProvider", port: nodeProjectSessionStorageProvider, requiredMethods: ["create"],
    state: [{ entity: "session.storage", field: "backend-selection", kind: "ephemeral", source: "native provider", revision: "composition selection", persistenceOwner: "selected backend" }],
    entities: ["session.storage"], lifecycle: { activate: "provider selected", ready: "backend created on demand", stopAccepting: "caller cutoff",
        drain: "caller awaits backend operations", dispose: "provider owns no per-session resource", rollback: "propagate original backend error" } });
const nativeProviderSnapshot = sessionModuleAssemblySnapshot([nativeProviderRecord], [{ value: nodeProjectSessionStorageProvider, record: nativeProviderRecord }]);
